<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class Settings {
	const OPTION = 'tvkit_hide_toolbar_roles';

	public static function init() {
		add_action( 'admin_enqueue_scripts', static function ( $page ) {
			if ( 'settings_page_tinkerkit' === $page )
				wp_enqueue_style( 'tvkit-settings', plugins_url( 'assets/settings.css', PLUGIN_FILE ), array(), VERSION );
		} );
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
		<div class="wrap tk-admin">
			<div class="tk-brand">
				<h1><svg aria-hidden="true" width="28" height="28" viewBox="0 0 28 28"><rect width="28" height="28" rx="7" fill="currentColor"/><path d="M6 6h16v4H6zm6 6h4v10h-4zm6 0h4v4h-4z" fill="#182227"/></svg>TinkerKit</h1>
				<span>Tinker Valley &nbsp; / &nbsp; v<?php echo esc_html( VERSION ); ?></span>
			</div>
			<div class="wp-header-end"></div>
			<?php
			$tab = isset( $_GET['mail_notice'] ) ? 'mail' : sanitize_key( $_GET['tab'] ?? 'general' );
			$tabs = array( 'general'=>'General', 'cron'=>'WP-Cron', 'cache'=>'Page cache', 'images'=>'Images', 'mail'=>'SMTP & log' );
			if ( ! isset( $tabs[$tab] ) ) $tab = 'general';
			echo '<nav class="tk-nav" aria-label="TinkerKit settings">';
			foreach ( $tabs as $key=>$label ) {
				echo '<a' . ( $tab === $key ? ' aria-current="page"' : '' ) . ' href="' . esc_url( admin_url( 'options-general.php?page=tinkerkit&tab=' . $key ) ) . '">' . esc_html( $label ) . '</a>';
			}
			echo '</nav>';
			$panel = in_array( $tab, array( 'general','cron','mail' ), true );
			if ( $panel ) echo '<div class="tk-config">';
			if ( 'mail' === $tab ) Mail::render();
			elseif ( 'general' !== $tab ) Performance::render( $tab );
			else {
			?>
			<form action="options.php" method="post">
				<?php settings_fields( 'tvkit_settings' ); ?>
				<div class="tk-heading"><span>General / Visibility</span><h2><?php esc_html_e( 'WordPress admin bar', 'tinkerkit' ); ?></h2></div>
				<p><?php esc_html_e( 'Hide the admin bar when viewing the site. This does not affect the dashboard or change user permissions.', 'tinkerkit' ); ?></p>
				<fieldset class="tk-roles">
					<legend><strong><?php esc_html_e( 'Hide for these roles', 'tinkerkit' ); ?></strong></legend>
					<div>
					<input type="hidden" name="<?php echo esc_attr( self::OPTION ); ?>[]" value="">
					<?php foreach ( wp_roles()->get_names() as $role => $name ) : ?>
						<p><label>
							<input type="checkbox" name="<?php echo esc_attr( self::OPTION ); ?>[]" value="<?php echo esc_attr( $role ); ?>" <?php checked( in_array( $role, $hidden, true ) ); ?>>
							<?php echo esc_html( translate_user_role( $name ) ); ?>
						</label></p>
					<?php endforeach; ?>
					</div>
					<p class="description"><?php esc_html_e( 'If a user has multiple roles, any checked role hides the bar. Clear all roles to use the usual WordPress preferences.', 'tinkerkit' ); ?></p>
				</fieldset>
				<?php submit_button(); ?>
			</form>
			<?php }
			if ( $panel ) echo '</div>'; ?>
		</div>
		<?php
	}
}
