<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

final class Mega_Group {
	public $id, $heading, $heading_slug, $mega_id;
	public $thumbnail_count = 0, $link_count = 0, $feature_count = 0;
	public $items = array();

	public function __construct( $item ) {
		$this->id = 'mega-group-' . $item->id;
		$this->mega_id = $item->parent_id;
		$this->heading = $item->heading;
		$this->heading_slug = sanitize_title( $item->heading );
	}
}

final class Mega_Menu {
	const TYPES = array( 'thumbnail', 'link', 'feature' );
	const KEY = '_tvkit_mega';

	public static function init() {
		add_action( 'wp_nav_menu_item_custom_fields', array( __CLASS__, 'fields' ) );
		add_action( 'wp_update_nav_menu_item', array( __CLASS__, 'save' ), 10, 2 );
		add_action( 'admin_enqueue_scripts', static function ( $page ) {
			if ( 'nav-menus.php' !== $page ) return;
			wp_enqueue_media();
			wp_enqueue_script( 'tvkit-menu-fields', plugin_dir_url( PLUGIN_FILE ) . 'assets/menu-fields.js', array(), VERSION, true );
		} );
	}

	public static function settings( $id ) {
		$data = (array) get_post_meta( $id, self::KEY, true );
		return array(
			'enabled' => ! empty( $data['enabled'] ),
			'heading' => trim( $data['heading'] ?? '' ),
			'display' => in_array( $data['display'] ?? '', self::TYPES, true ) ? $data['display'] : 'link',
			'image' => absint( $data['image'] ?? 0 ),
			'badge' => $data['badge'] ?? '',
		);
	}

	public static function save( $menu, $id ) {
		if ( ! isset( $_POST['tkmega'][ $id ]['display'], $_POST['update-nav-menu-nonce'] ) ||
			! current_user_can( 'edit_theme_options' ) ||
			! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['update-nav-menu-nonce'] ) ), 'update-nav_menu' ) ) return;
		$data = wp_unslash( $_POST['tkmega'][ $id ] );
		$image = absint( $data['image'] ?? 0 );
		update_post_meta( $id, self::KEY, array(
			'enabled' => ! empty( $data['enabled'] ),
			'heading' => sanitize_text_field( $data['heading'] ?? '' ),
			'display' => in_array( $data['display'], self::TYPES, true ) ? $data['display'] : 'link',
			'image' => $image && wp_attachment_is_image( $image ) ? $image : 0,
			'badge' => sanitize_text_field( $data['badge'] ?? '' ),
		) );
	}

	public static function fields( $id ) {
		$d = self::settings( $id );
		$name = 'tkmega[' . absint( $id ) . ']';
		?>
		<div class="description description-wide tk-menu-fields">
			<div class="tk-parent"><label><input type="checkbox" name="<?php echo $name; ?>[enabled]" value="1" <?php checked( $d['enabled'] ); ?>> TinkerKit · Enable mega menu</label></div>
			<div class="tk-child">
				<strong>TinkerKit · Mega menu</strong>
				<p><label>Heading <input class="widefat tk-heading" list="tk-headings-<?php echo absint( $id ); ?>" name="<?php echo $name; ?>[heading]" value="<?php echo esc_attr( $d['heading'] ); ?>"></label>
				<datalist id="tk-headings-<?php echo absint( $id ); ?>"></datalist></p>
				<p><label>Display as <select name="<?php echo $name; ?>[display]">
				<?php foreach ( self::TYPES as $type ) : ?>
					<option value="<?php echo $type; ?>" <?php selected( $d['display'], $type ); ?>><?php echo ucfirst( $type ); ?></option>
				<?php endforeach; ?>
				</select></label></p>
				<label>Badge <input class="widefat" name="<?php echo $name; ?>[badge]" value="<?php echo esc_attr( $d['badge'] ); ?>"></label>
				<p><img width="64" alt="" <?php if ( $d['image'] ) echo 'src="' . esc_url( wp_get_attachment_image_url( $d['image'], 'thumbnail' ) ) . '"'; ?>>
				<input type="hidden" name="<?php echo $name; ?>[image]" value="<?php echo $d['image']; ?>">
				<button type="button" class="button tk-image">Choose thumbnail</button>
				<button type="button" class="button tk-clear">Clear</button></p>
				<p>Defaults to the linked post’s featured image. Use the native Description field for supporting text.</p>
			</div>
		</div>
		<?php
	}

	public static function groups( $items ) {
		$groups = array();
		foreach ( $items as $item ) {
			$key = function_exists( 'mb_strtolower' ) ? mb_strtolower( $item->heading ) : strtolower( $item->heading );
			if ( ! isset( $groups[ $key ] ) ) $groups[ $key ] = new Mega_Group( $item );
			$group = $groups[ $key ];
			$group->items[] = $item;
			++$group->{$item->display . '_count'};
		}
		return array_values( $groups );
	}
}
