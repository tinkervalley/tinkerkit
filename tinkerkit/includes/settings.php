<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class Settings {
	const OPTION = 'tvkit_hide_toolbar_roles';

	public static function init() {
		add_action( 'admin_menu', static function () {
			add_options_page( 'TinkerKit', 'TinkerKit', 'manage_options', 'tinkerkit', array( __CLASS__, 'render' ) );
		} );
		add_action( 'admin_init', static function () {
			register_setting( 'tvkit_settings', self::OPTION, array(
				'type'              => 'array',
				'default'           => array(),
				'sanitize_callback' => array( __CLASS__, 'sanitize_roles' ),
			) );
		} );
		add_filter( 'show_admin_bar', array( __CLASS__, 'toolbar' ), 99 );
	}

	public static function sanitize_roles( $roles ) {
		if ( ! is_array( $roles ) ) return array();
		return array_values( array_intersect( array_keys( wp_roles()->get_names() ), array_filter( $roles, 'is_string' ) ) );
	}

	public static function toolbar( $show ) {
		if ( ! $show || is_admin() || ! is_user_logged_in() ) return $show;
		$hidden = get_option( self::OPTION, array() );
		return array_intersect( wp_get_current_user()->roles, $hidden ) ? false : $show;
	}

	public static function render() {
		if ( ! current_user_can( 'manage_options' ) ) return;
		$hidden = get_option( self::OPTION, array() );
		?>
		<div class="wrap">
			<h1>TinkerKit</h1>
			<?php
			$tab = isset( $_GET['mail_notice'] ) ? 'mail' : sanitize_key( $_GET['tab'] ?? 'general' );
			$tabs = array( 'general'=>'General', 'cron'=>'WP-Cron', 'cache'=>'Page cache', 'images'=>'Images', 'mail'=>'SMTP & log' );
			if ( ! isset( $tabs[$tab] ) ) $tab = 'general';
			echo '<nav class="nav-tab-wrapper">';
			foreach ( $tabs as $key=>$label ) {
				echo '<a class="nav-tab' . ( $tab === $key ? ' nav-tab-active' : '' ) . '" href="' . esc_url( admin_url( 'options-general.php?page=tinkerkit&tab=' . $key ) ) . '">' . esc_html( $label ) . '</a>';
			}
			echo '</nav>';
			if ( 'mail' === $tab ) Mail::render();
			elseif ( 'general' !== $tab ) Performance::render( $tab );
			else {
			?>
			<form action="options.php" method="post">
				<?php settings_fields( 'tvkit_settings' ); ?>
				<h2><?php esc_html_e( 'WordPress admin bar', 'tinkerkit' ); ?></h2>
				<p><?php esc_html_e( 'Hide the admin bar when viewing the site. This does not affect the dashboard or change user permissions.', 'tinkerkit' ); ?></p>
				<fieldset>
					<legend><strong><?php esc_html_e( 'Hide for these roles', 'tinkerkit' ); ?></strong></legend>
					<input type="hidden" name="<?php echo esc_attr( self::OPTION ); ?>[]" value="">
					<?php foreach ( wp_roles()->get_names() as $role => $name ) : ?>
						<p><label>
							<input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[]" value="<?php echo esc_attr( $role ); ?>" <?php checked( in_array( $role, $hidden, true ) ); ?>>
							<?php echo esc_html( translate_user_role( $name ) ); ?>
						</label></p>
					<?php endforeach; ?>
					<p class="description"><?php esc_html_e( 'If a user has multiple roles, any checked role hides the bar. Clear all roles to use the usual WordPress preferences.', 'tinkerkit' ); ?></p>
				</fieldset>
				<?php submit_button(); ?>
			</form>
			<?php } ?>
		</div>
		<?php
	}
}
