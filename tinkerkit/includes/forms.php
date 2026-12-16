<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

final class Forms {
	const ELEMENTS = array( 'form', 'field', 'group', 'choice', 'step', 'button', 'message' );
	private static $stack = array();

	public static function init() {
		add_action( 'init', array( self::class, 'register' ), 11 );
		add_filter( 'bricks/builder/i18n', static function( $labels ) {
			$labels['tinkerkitforms'] = 'TinkerKit Forms';
			return $labels;
		} );
		foreach ( array( 'wp_ajax_tvkit_submit', 'wp_ajax_nopriv_tvkit_submit' ) as $hook ) {
			add_action( $hook, array( self::class, 'submit' ) );
		}
		add_action( 'wp_enqueue_scripts', static function() {
			$url = plugin_dir_url( PLUGIN_FILE ) . 'assets/';
			wp_enqueue_style( 'tvkit-forms', $url . 'forms.css', array(), VERSION );
			if ( ! builder() && ! canvas() ) wp_enqueue_script( 'tvkit-forms', $url . 'forms.js', array(), VERSION, true );
		} );
	}

	public static function register() {
		register_post_type( 'tvkit_entry', array(
			'label' => 'TK Submissions', 'public' => false, 'show_ui' => true,
			'show_in_rest' => false, 'supports' => array( 'title' ),
			'menu_icon' => 'dashicons-feedback', 'map_meta_cap' => false,
			'capabilities' => array_fill_keys( array( 'read_post','edit_post','delete_post','edit_posts','edit_others_posts','read_private_posts','delete_posts','delete_private_posts','delete_others_posts','edit_private_posts','publish_posts','create_posts' ), 'manage_options' ),
		) );
		add_action( 'add_meta_boxes_tvkit_entry', static function() {
			add_meta_box( 'tk_entry_data', 'Submitted fields', static function( $post ) {
				echo '<pre style="white-space:pre-wrap">' . esc_html( get_post_meta( $post->ID, '_tk_details', true ) ) . '</pre>';
			}, 'tvkit_entry' );
		} );
		if ( ! class_exists( '\Bricks\Elements' ) ) return;
		$file = __DIR__ . '/form-elements.php';
		require_once $file;
		foreach ( self::ELEMENTS as $type ) {
			\Bricks\Elements::register_element( $file, 'tk-' . $type, __NAMESPACE__ . '\TK_' . ucfirst( $type ) );
		}
	}

	// Collect the rendered options, including nested query results. Never accept
	// recipients, rules or option lists from the visitor.
	public static function begin( $settings ) {
		self::$stack[] = (object) array( 'settings' => $settings, 'fields' => array(), 'group' => '', 'invalid' => false );
	}
	public static function field( $name, $rules ) {
		$form = end( self::$stack );
		if ( ! $form ) return;
		if ( isset( $form->fields[$name] ) || ! preg_match( '/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/D', $name ) ) $form->invalid = true;
		$form->fields[$name] = $rules;
	}
	public static function group( $name = null ) {
		$form = end( self::$stack );
		if ( ! $form ) return '';
		if ( null !== $name ) $form->group = $name;
		return $form->group;
	}
	public static function choice( $value, $label, $disabled ) {
		$form = end( self::$stack );
		if ( ! $form || ! $form->group ) return false;
		$field = &$form->fields[$form->group];
		if ( ! $disabled ) {
			if ( '' === $value || isset( $field['options'][$value] ) ) $form->invalid = true;
			$field['options'][$value] = $label;
		}
		return 'checkbox' === $field['type'];
	}
	public static function finish() {
		$form = array_pop( self::$stack );
		if ( $form->invalid || ! $form->fields ) return '';
		$schema = array( 'settings' => $form->settings, 'fields' => $form->fields );
		$key = hash_hmac( 'sha256', wp_json_encode( $schema ), wp_salt() );
		$cached = get_transient( 'tkf_' . $key );
		if ( ( $cached['refresh'] ?? 0 ) < time() ) {
			$schema['refresh'] = time() + DAY_IN_SECONDS;
			set_transient( 'tkf_' . $key, $schema, 7 * DAY_IN_SECONDS );
		}
		return $key;
	}

	public static function validate( $fields, $input ) {
		$values = $errors = array();
		foreach ( $fields as $name => $rule ) {
			$type = $rule['type'];
			$multi = 'checkbox' === $type;
			$raw = $input[$name] ?? ( $multi ? array() : '' );
			if ( $multi !== is_array( $raw ) ) {
				$errors[$name] = 'Invalid field.';
				continue;
			}
			$options = $rule['options'] ?? array();
			$items = array();
			foreach ( (array) $raw as $value ) {
				if ( ! is_string( $value ) || strlen( $value ) > 8000 ) {
					$errors[$name] = 'Invalid or too long.';
					continue;
				}
				$value = trim( $value );
				if ( '' === $value ) continue;
				if ( in_array( $type, array( 'radio', 'checkbox', 'select' ), true ) && ! isset( $options[$value] ) ) $errors[$name] = 'Choose a listed option.';
				if ( 'email' === $type && ! is_email( $value ) ) $errors[$name] = 'Enter a valid email address.';
				if ( 'url' === $type && ! filter_var( $value, FILTER_VALIDATE_URL ) ) $errors[$name] = 'Enter a valid URL.';
				if ( 'number' === $type && ! is_numeric( $value ) ) $errors[$name] = 'Enter a number.';
				if ( 'date' === $type && ( ! preg_match( '/^(\d{4})-(\d\d)-(\d\d)$/D', $value, $parts ) || ! checkdate( $parts[2], $parts[3], $parts[1] ) ) ) $errors[$name] = 'Enter a valid date.';
				$items[] = sanitize_textarea_field( $value );
			}
			$items = array_values( array_unique( $items ) );
			if ( ! empty( $rule['required'] ) && ! $items ) $errors[$name] = 'This field is required.';
			if ( $multi && ( count( $items ) < $rule['min'] || ( $rule['max'] && count( $items ) > $rule['max'] ) ) ) $errors[$name] = 'Check the number of selections.';
			$values[$name] = $items;
		}
		foreach ( $fields as $name => $rule ) {
			$depends = $rule['when'] ?? '';
			if ( $depends && ! in_array( $rule['equals'], $values[$depends] ?? array(), true ) ) unset( $values[$name], $errors[$name] );
		}
		return array( $values, $errors );
	}

	public static function submit() {
		$post = wp_unslash( $_POST );
		$key = $post['token'] ?? '';
		if ( ! is_string( $key ) || ! preg_match( '/^[a-f0-9]{64}$/D', $key ) || ! empty( $post['website_check'] ) ) wp_send_json_error( 'Invalid submission.', 400 );
		$schema = get_transient( 'tkf_' . $key );
		if ( ! $schema ) wp_send_json_error( 'This form expired. Reload the page and try again.', 410 );
		$bucket = 'tk_rate_' . hash_hmac( 'sha256', $_SERVER['REMOTE_ADDR'] ?? '', wp_salt() );
		$count = (int) get_transient( $bucket );
		if ( $count >= 10 ) wp_send_json_error( 'Please wait before submitting again.', 429 );
		set_transient( $bucket, $count + 1, MINUTE_IN_SECONDS );
		list( $values, $errors ) = self::validate( $schema['fields'], (array) ( $post['fields'] ?? array() ) );
		if ( $errors ) wp_send_json_error( $errors, 422 );
		$s = $schema['settings'];
		$lines = array();
		foreach ( $values as $name => $items ) {
			$field = $schema['fields'][$name];
			$display = array();
			foreach ( $items as $value ) {
				$label = $field['options'][$value] ?? $value;
				$display[] = $label === $value ? $value : "$label ($value)";
			}
			$lines[] = ( $field['label'] ?: $name ) . ': ' . implode( ', ', $display );
		}
		$body = implode( "\n\n", $lines );
		$saved = false;
		if ( $s['store'] ) {
			$id = wp_insert_post( wp_slash( array( 'post_type'=>'tvkit_entry', 'post_status'=>'private', 'post_title'=>$s['title'], 'post_author'=>0 ) ) );
			$saved = $id && add_post_meta( $id, '_tk_details', wp_slash( $body ), true );
		}
		$sent = $s['notify'] && wp_mail( $s['recipient'] ?: get_option( 'admin_email' ), $s['title'], $body );
		if ( ! $saved && ! $sent ) wp_send_json_error( 'Unable to submit. Please try again.', 500 );
		wp_send_json_success( $s['success'] );
	}
}
