<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/performance-rewrites.php';
require_once __DIR__ . '/performance-cache.php';
require_once __DIR__ . '/performance-images.php';
require_once __DIR__ . '/performance-status.php';
require_once __DIR__ . '/performance-toolbar.php';

final class Performance {
	use Performance_Rewrites, Performance_Cache, Performance_Images, Performance_Status, Performance_Toolbar;

	const OPTION = 'tvkit_performance';

	public static function config() {
		return get_option( self::OPTION, array() ) + array(
			'cron'=>false, 'cache'=>false, 'hover'=>false, 'refresh'=>0, 'rules'=>array(), 'exclude'=>'',
			'images'=>false, 'avif'=>true, 'webp'=>true, 'frequency'=>'manual', 'day'=>1, 'time'=>'02:00', 'batch'=>10,
		);
	}

	private static function dir() { return WP_CONTENT_DIR . '/tinkerkit'; }

	private static function types() {
		$out = array();
		foreach ( get_post_types( array( 'public'=>true ), 'objects' ) as $type ) {
			if ( 'attachment' !== $type->name && is_post_type_viewable( $type ) ) $out[$type->name] = $type->labels->name;
		}
		return $out;
	}

	public static function init() {
		$s = self::config();
		if ( $s['cron'] && ! defined( 'DISABLE_WP_CRON' ) ) define( 'DISABLE_WP_CRON', true );
		add_action( 'admin_post_tvkit_performance', array( __CLASS__, 'save' ) );
		add_action( 'wp_ajax_tvkit_monitor', array( __CLASS__, 'ajax' ) );
		add_action( 'admin_bar_menu', array( __CLASS__, 'toolbar' ), 90 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'toolbar_assets' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'toolbar_assets' ) );
		add_action( 'wp_ajax_tvkit_bar', array( __CLASS__, 'toolbar_action' ) );
		add_action( 'admin_init', array( __CLASS__, 'refresh_headers' ) );
		add_action( 'tvkit_cache_batch', array( __CLASS__, 'cache_batch' ), 10, 0 );
		add_action( 'admin_enqueue_scripts', static function ( $hook ) {
			if ( 'settings_page_tinkerkit' !== $hook || ! in_array( $_GET['tab'] ?? '', array( 'cache','images' ), true ) ) return;
			wp_enqueue_style( 'tvkit-monitor', plugins_url( 'assets/monitor.css', PLUGIN_FILE ), array(), VERSION );
			wp_enqueue_script( 'tvkit-monitor', plugins_url( 'assets/monitor.js', PLUGIN_FILE ), array(), VERSION, true );
			wp_localize_script( 'tvkit-monitor', 'tvkitMonitor', array( 'nonce'=>wp_create_nonce( 'tvkit_monitor' ) ) );
		} );
		add_action( 'tvkit_preload', array( __CLASS__, 'preload' ) );
		add_action( 'tvkit_refresh', array( __CLASS__, 'refresh' ) );
		add_action( 'tvkit_image_batch', array( __CLASS__, 'images' ), 10, 0 );
		add_action( 'tvkit_image_start', static function () {
			self::schedule_images();
			self::images();
		} );
		add_action( 'delete_attachment', array( __CLASS__, 'remove_images' ) );
		if ( $s['hover'] ) add_action( 'wp_enqueue_scripts', static function () use ( $s ) {
			if ( is_user_logged_in() || is_preview() ) return;
			wp_enqueue_script( 'tk-prefetch', plugins_url( 'assets/prefetch.js', PLUGIN_FILE ), array(), VERSION, true );
			$paths = array();
			foreach ( explode( "\n", $s['exclude'] ) as $line ) {
				$path = trim( $line, " /\r\t" );
				if ( '' !== $path ) $paths[] = '/' . $path . '/';
			}
			wp_add_inline_script( 'tk-prefetch', 'window.tkExcludedPaths=' . wp_json_encode( $paths, JSON_HEX_TAG ) . ';', 'before' );
		} );
		if ( ! $s['cache'] ) return;
		add_action( 'template_redirect', array( __CLASS__, 'mark_public' ), 999 );
		add_action( 'pre_post_update', static function ( $id ) {
			$post = get_post( $id );
			if ( $post ) self::invalidate( $post );
		} );
		add_action( 'transition_post_status', array( __CLASS__, 'changed' ), 10, 3 );
		add_action( 'before_delete_post', static function ( $id, $post ) {
			self::changed( 'deleted', $post->post_status, $post );
		}, 10, 2 );
		foreach ( array( 'update_option_' . LIBRARY, 'wp_update_nav_menu', 'switch_theme' ) as $hook )
			add_action( $hook, static function () { self::target( array( 'action'=>'all' ) ); } );
	}

	public static function refresh( $key ) {
		$s = self::config();
		if ( ! $s['cache'] ) return;
		$r = 'site' === $key ? array( 'action'=>'all', 'minutes'=>$s['refresh'] ) : ( $s['rules'][$key] ?? null );
		if ( ! $r || empty( $r['minutes'] ) ) return;
		self::target( $r );
		wp_schedule_single_event( time()+60*$r['minutes'], 'tvkit_refresh', array( $key ) );
	}

	private static function clear_jobs( $tab ) {
		$hooks = 'cache' === $tab ? array( 'tvkit_refresh', 'tvkit_preload','tvkit_cache_batch' ) : array( 'tvkit_image_start', 'tvkit_image_batch' );
		if ( 'cache' === $tab ) {
			delete_option( 'tvkit_cache_state' );
			delete_transient( 'tvkit_disk_count' );
		}
		foreach ( $hooks as $hook ) wp_unschedule_hook( $hook );
	}

	public static function deactivate() {
		foreach ( array( 'cache', 'images' ) as $tab ) {
			self::clear_jobs( $tab );
			$flag = self::dir() . "/$tab.enabled";
			if ( is_file( $flag ) ) @unlink( $flag );
		}
		$s = self::config();
		if ( $s['cache'] || $s['images'] ) {
			$cache_was_enabled = $s['cache'];
			$s['cache'] = $s['images'] = false;
			update_option( self::OPTION, $s, false );
			try {
				if ( $cache_was_enabled ) self::purge();
				self::install_rules( $s );
			} catch ( \RuntimeException $e ) { error_log( 'TinkerKit: ' . $e->getMessage() ); }
		}
	}

	private static function save_settings( $tab, $p ) {
		$s = self::config();
		$s[$tab] = ! empty( $p[$tab] );
		if ( 'cron' === $tab ) {
			update_option( self::OPTION, $s, false );
			return;
		}
		if ( 'cache' === $tab ) {
			$s['hover'] = ! empty( $p['hover'] );
			$s['exclude'] = sanitize_textarea_field( $p['exclude'] ?? '' );
			$s['refresh'] = empty( $p['refresh'] ) ? 0 : max( 5, absint( $p['refresh'] ) );
			$s['rules'] = array();
			$types = self::types();
			foreach ( (array) ( $p['rules'] ?? array() ) as $row ) {
				$r = array_map( 'sanitize_key', array_intersect_key( $row, array_flip( array( 'event','source','action','type' ) ) ) );
				if ( ! in_array( $r['event'], array( 'interval','change','add','update','delete' ), true ) ||
					! in_array( $r['action'], array( 'changed','page','type','archive','all' ), true ) ||
					! isset( $types[$r['source']], $types[$r['type']] ) ) throw new \RuntimeException( 'Check the rule selections.' );
				$r['minutes'] = max( 5, absint( $row['minutes'] ) );
				$r['page'] = absint( $row['page'] );
				if ( 'page' === $r['action'] && ! $r['page'] ) throw new \RuntimeException( 'Choose a page for each page rule.' );
				if ( 'changed' === $r['action'] && in_array( $r['event'], array( 'interval','delete' ), true ) ) throw new \RuntimeException( 'Choose an existing target for deletion and interval triggers.' );
				if ( 'archive' === $r['action'] && ! self::archive_url( $r['type'] ) ) throw new \RuntimeException( 'This post type has no archive.' );
				$s['rules'][] = $r;
			}
		} else {
			foreach ( array( 'webp','avif' ) as $ext ) $s[$ext] = ! empty( $p[$ext] );
			if ( $s['images'] && ! $s['webp'] && ! $s['avif'] ) throw new \RuntimeException( 'Select an image format.' );
			$s['frequency'] = in_array( $p['frequency'], array( 'daily','weekly' ), true ) ? $p['frequency'] : 'manual';
			$s['day'] = min( 6, absint( $p['day'] ) );
			$s['batch'] = max( 1, min( 50, absint( $p['batch'] ) ) );
			$s['time'] = preg_match( '/^([01]\d|2[0-3]):[0-5]\d$/D', $p['time'] ) ? $p['time'] : '02:00';
		}
		$flag = self::dir() . "/$tab.enabled";
		if ( $s[$tab] && ( ! wp_mkdir_p( self::dir() . "/$tab" ) || ! is_writable( self::dir() ) ) )
			throw new \RuntimeException( 'wp-content/tinkerkit must be writable.' );
		$was_enabled = self::config()[$tab];
		if ( 'cache' === $tab && $was_enabled && ! $s[$tab] ) {
			update_option( 'tvkit_epoch', wp_generate_uuid4(), false );
			if ( is_file( $flag ) && ! unlink( $flag ) ) throw new \RuntimeException( 'Cannot disable cache. Check permissions.' );
			self::purge();
		}
		if ( $s[$tab] || $was_enabled ) self::install_rules( $s );
		if ( is_file( $flag ) && ! unlink( $flag ) ) throw new \RuntimeException( 'Cannot disable disk serving. Check permissions.' );
		if ( 'cache' === $tab && $s['cache'] ) {
			update_option( 'tvkit_epoch', wp_generate_uuid4(), false );
			self::purge();
		}
		if ( $s[$tab] && ! touch( $flag ) ) throw new \RuntimeException( 'Cannot enable disk serving.' );
		self::clear_jobs( $tab );
		update_option( self::OPTION, $s, false );
		if ( 'images' === $tab ) {
			delete_option( 'tvkit_image_state' );
			self::schedule_images();
		} elseif ( $s['cache'] ) {
			self::target( array( 'action'=>'all' ) );
			if ( $s['refresh'] ) wp_schedule_single_event( time()+60*$s['refresh'], 'tvkit_refresh', array( 'site' ) );
			foreach ( $s['rules'] as $i=>$r ) if ( 'interval' === $r['event'] )
				wp_schedule_single_event( time()+60*$r['minutes'], 'tvkit_refresh', array( $i ) );
		}
	}

	public static function save() {
		if ( ! current_user_can( 'manage_options' ) || is_multisite() ) wp_die( 'Single-site administrator required.' );
		check_admin_referer( 'tvkit_performance' );
		$p = wp_unslash( $_POST );
		$tab = $p['tab'] ?? '';
		if ( ! in_array( $tab, array( 'cron','images','cache' ), true ) ) wp_die( 'Invalid tab.' );
		$task = $p['task'] ?? 'save';
		try {
			if ( 'batch' === $task && 'images' === $tab ) self::images( false );
			elseif ( 'preload' === $task && 'cache' === $tab ) self::target( array( 'action'=>'all' ) );
			else self::save_settings( $tab, $p );
		} catch ( \RuntimeException $e ) { wp_die( esc_html( $e->getMessage() ), '', array( 'back_link'=>true ) ); }
		wp_safe_redirect( admin_url( 'options-general.php?page=tinkerkit&tab=' . $tab . '&done=' . sanitize_key( $task ) ) );
		exit;
	}

	public static function render( $tab ) {
		$s = self::config();
		require __DIR__ . '/performance-admin.php';
	}
}
