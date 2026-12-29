<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

final class SEO_Admin {
	const TABS = array( 'overview'=>'Overview', 'bulk'=>'Bulk editor', 'home'=>'Homepage', 'appearance'=>'Appearance', 'indexing'=>'Indexing', 'analytics'=>'Analytics' );
	const GAPS = array( 'description'=>'Missing description', 'duplicate'=>'Duplicate description', 'title'=>'No custom title' );

	public static function init() {
		add_action( 'admin_menu', static function () {
			$hook = add_menu_page( 'TinkerKit SEO', 'SEO', 'manage_options', 'tk-seo', array( __CLASS__, 'render' ), 'dashicons-chart-line', 81 );
			add_action( 'load-' . $hook, static function () {
				wp_enqueue_style( 'tvkit-settings', plugins_url( 'assets/settings.css', PLUGIN_FILE ), array(), VERSION );
				wp_enqueue_style( 'tk-seo', plugins_url( 'assets/seo.css', PLUGIN_FILE ), array( 'tvkit-settings' ), VERSION );
				wp_enqueue_script( 'tk-seo', plugins_url( 'assets/seo.js', PLUGIN_FILE ), array(), VERSION, true );
				if ( in_array( $_GET['tab'] ?? '', array( 'home','appearance','bulk' ), true ) ) wp_enqueue_media();
			} );
		} );
		add_action( 'admin_post_tk_seo', array( __CLASS__, 'save' ) );
	}

	private static function types( $public = false ) {
		$types = array();
		foreach ( get_post_types( array(), 'objects' ) as $type ) {
			if ( $public && ! is_post_type_viewable( $type ) ) continue;
			if ( ! $public && ! current_user_can( $type->cap->edit_posts ) ) continue;
			$types[$type->name] = $type->labels->name . ' (' . $type->name . ')';
		}
		natcasesort( $types );
		return $types;
	}

	private static function image( $id ) {
		$id = absint( $id );
		if ( $id && ( ! wp_attachment_is_image( $id ) || ! current_user_can( 'read_post', $id ) ) ) wp_die( 'Choose an accessible image from the Media Library.' );
		return $id;
	}

	private static function stamp( $fields ) {
		return md5( wp_json_encode( array( $fields['title'], $fields['description'], (int) $fields['image'] ) ) );
	}

	private static function save_rows( $rows, $tab, &$s ) {
		$updates = array();
		$types = self::types();
		foreach ( $rows as $id=>$row ) {
			if ( ! is_int( $id ) || $id < 0 || ( ! $id && 'bulk' === $tab ) ||
				( 'home' === $tab && $id !== SEO::front_id() ) ||
				( $id && ( ! isset( $types[get_post_type( $id )] ) || ! current_user_can( 'edit_post', $id ) ) ) )
				wp_die( 'Page missing or not editable. Reload and try again.' );
			if ( ! isset( $row['title'], $row['description'], $row['image'] ) ) wp_die( 'Incomplete submission. Reload the editor.' );
			$values = array( 'title'=>sanitize_text_field( $row['title'] ), 'description'=>sanitize_text_field( $row['description'] ), 'image'=>absint( $row['image'] ) );
			if ( ( $row['original'] ?? '' ) === self::stamp( $values ) ) continue;
			if ( ( $row['original'] ?? '' ) !== self::stamp( SEO::fields( $id ) ) ) wp_die( 'SEO fields changed in another editor. Reload before saving.' );
			self::image( $values['image'] );
			$updates[$id] = $values;
		}
		foreach ( $updates as $id=>$values ) {
			if ( ! $id ) {
				$s['home'] = $values;
				continue;
			}
			foreach ( $values as $key=>$value ) {
				if ( '' === $value || 0 === $value ) delete_post_meta( $id, SEO::META . $key );
				else update_post_meta( $id, SEO::META . $key, wp_slash( $value ) );
			}
			if ( is_post_publicly_viewable( $id ) ) Performance::preload( array( 'id'=>$id ) );
		}
	}

	public static function save() {
		if ( ! current_user_can( 'manage_options' ) ) wp_die( 'Administrator access required.' );
		$p = wp_unslash( $_POST );
		$tab = sanitize_key( $p['tab'] ?? '' );
		check_admin_referer( 'tk_seo_' . $tab );
		$s = SEO::settings();
		$old = $s;
		switch ( $tab ) {
			case 'home':
			case 'bulk':
				self::save_rows( $p['rows'] ?? array(), $tab, $s );
				break;
			case 'appearance':
				$s['enabled'] = isset( $p['enabled'] );
				$s['social'] = isset( $p['social'] );
				$s['separator'] = sanitize_text_field( $p['separator'] ?? '' ) ?: '–';
				$s['image'] = self::image( $p['image'] ?? 0 );
				$s['fallback'] = in_array( $p['fallback'] ?? '', array( 'featured','default','none' ), true ) ? $p['fallback'] : 'featured';
				break;
			case 'indexing':
				$s['noindex'] = array_values( array_intersect( array_keys( self::types( true ) ), (array) ( $p['noindex'] ?? array() ) ) );
				break;
			case 'analytics':
				if ( ! allowed() ) wp_die( 'Unfiltered HTML permission is required to configure tracking.' );
				foreach ( array( 'google'=>'/^G-[A-Z0-9]+$/D', 'gtm'=>'/^GTM-[A-Z0-9]+$/D', 'plausible'=>'~^(?:https://plausible\.io/js/pa-[a-zA-Z0-9_-]+\.js|(?:[a-z0-9-]+\.)+[a-z]{2,})$~D' ) as $key=>$pattern ) {
					$value = trim( $p[$key] ?? '' );
					if ( '' !== $value && ! preg_match( $pattern, $value ) ) wp_die( 'Enter a valid tracking ID or Plausible domain/script URL, not script markup.' );
					$s[$key] = $value;
				}
				break;
			default: wp_die( 'Unknown SEO section.' );
		}
		if ( $old !== $s ) {
			update_option( SEO::OPTION, $s );
			if ( 'home' === $tab ) Performance::preload( array( 'url'=>home_url( '/' ) ) );
			else Performance::preload_site();
		}
		wp_safe_redirect( self::url( $tab, self::filters( $p ) + array( 'saved'=>1 ) ) );
		exit;
	}

	private static function url( $tab, $args = array() ) {
		return add_query_arg( array( 'page'=>'tk-seo','tab'=>$tab ) + $args, admin_url( 'admin.php' ) );
	}

	private static function filters( $p ) {
		$types = self::types();
		return array(
			'type'=>isset( $types[$p['type'] ?? ''] ) ? $p['type'] : 'page',
			'q'=>sanitize_text_field( $p['q'] ?? '' ),
			'gap'=>sanitize_key( $p['gap'] ?? '' ),
			'pg'=>max( 1, absint( $p['pg'] ?? 1 ) ),
		);
	}

	private static function scope( $s ) {
		global $wpdb;
		$types = array_diff( array_keys( self::types( true ) ), $s['noindex'] );
		if ( ! $types || ! get_option( 'blog_public' ) ) return '1=0';
		$list = implode( ',', array_fill( 0, count( $types ), '%s' ) );
		return $wpdb->prepare( "p.post_status='publish' AND p.post_password='' AND p.post_type IN ($list)", $types );
	}

	private static function duplicates( $where ) {
		global $wpdb;
		return "SELECT m.meta_value val FROM $wpdb->postmeta m JOIN $wpdb->posts p ON m.post_id=p.ID
			WHERE $where AND m.meta_key='_tvkit_seo_description' AND m.meta_value<>'' GROUP BY m.meta_value HAVING COUNT(DISTINCT p.ID)>1";
	}

	private static function report( $s ) {
		global $wpdb;
		$where = self::scope( $s );
		$duplicates = self::duplicates( $where );
		return $wpdb->get_results( "SELECT p.post_type, COUNT(DISTINCT p.ID) total,
			COUNT(DISTINCT CASE WHEN COALESCE(d.meta_value,'')='' THEN p.ID END) description,
			COUNT(DISTINCT CASE WHEN COALESCE(t.meta_value,'')='' THEN p.ID END) title,
			COUNT(DISTINCT CASE WHEN dup.val IS NOT NULL THEN p.ID END) duplicates
			FROM $wpdb->posts p
			LEFT JOIN $wpdb->postmeta d ON d.post_id=p.ID AND d.meta_key='_tvkit_seo_description'
			LEFT JOIN $wpdb->postmeta t ON t.post_id=p.ID AND t.meta_key='_tvkit_seo_title'
			LEFT JOIN ($duplicates) dup ON dup.val=d.meta_value WHERE $where GROUP BY p.post_type" );
	}

	private static function bulk( $filters, $s ) {
		global $wpdb;
		$type = $filters['type'];
		$args = array( 'post_type'=>$type, 'post_status'=>'attachment' === $type ? 'inherit' : array( 'publish','draft','pending','future','private' ),
			'posts_per_page'=>20, 'paged'=>$filters['pg'], 's'=>$filters['q'], 'orderby'=>'ID', 'order'=>'DESC', 'perm'=>'editable' );
		$gap = $filters['gap'];
		if ( isset( self::GAPS[$gap] ) ) {
			$args['post_status'] = 'publish';
			$args['has_password'] = false;
			if ( ! get_option( 'blog_public' ) || ! isset( self::types( true )[$type] ) || in_array( $type, $s['noindex'], true ) ) $args['post__in'] = array( 0 );
			elseif ( 'duplicate' === $gap ) {
				$values = $wpdb->get_col( self::duplicates( self::scope( $s ) ) );
				if ( ! $values ) $args['post__in'] = array( 0 );
				else $args['meta_query'] = array( array( 'key'=>SEO::META . 'description', 'value'=>$values, 'compare'=>'IN' ) );
			} else {
				$key = SEO::META . $gap;
				$args['meta_query'] = array( 'relation'=>'OR', array( 'key'=>$key,'compare'=>'NOT EXISTS' ), array( 'key'=>$key,'value'=>'' ) );
			}
		}
		return new \WP_Query( $args );
	}

	public static function render() {
		if ( ! current_user_can( 'manage_options' ) ) return;
		$tab = isset( self::TABS[$_GET['tab'] ?? ''] ) ? $_GET['tab'] : 'overview';
		$s = SEO::settings();
		$filters = self::filters( wp_unslash( $_GET ) );
		require __DIR__ . '/seo-view.php';
	}
}
