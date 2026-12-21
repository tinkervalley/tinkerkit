<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Toolbar {
	public static function toolbar_assets() {
		if ( ! is_admin_bar_showing() || ! current_user_can( 'manage_options' ) || is_multisite() || ! self::config()['cache'] ) return;
		wp_enqueue_script( 'tvkit-toolbar', plugins_url( 'assets/cache-toolbar.js', PLUGIN_FILE ), array(), VERSION, true );
		wp_localize_script( 'tvkit-toolbar', 'tvkitBar', array( 'ajax'=>admin_url( 'admin-ajax.php' ), 'nonce'=>wp_create_nonce( 'tvkit_bar' ) ) );
	}

	public static function toolbar( $bar ) {
		if ( ! current_user_can( 'manage_options' ) || is_multisite() ) return;
		$settings = admin_url( 'options-general.php?page=tinkerkit&tab=cache' );
		$bar->add_node( array( 'id'=>'tvkit', 'title'=>'TinkerKit', 'href'=>$settings ) );
		if ( self::config()['cache'] ) {
			$url = '';
			if ( ! is_admin() && ! is_preview() && ! is_404() ) {
				$path = wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ?? '' ), PHP_URL_PATH );
				if ( $path && '/' === $path[0] ) $url = home_url( $path );
			} elseif ( is_admin() && 'post' === ( get_current_screen()->base ?? '' ) && ! empty( $_GET['post'] ) ) {
				$id = absint( $_GET['post'] );
				if ( 'publish' === get_post_status( $id ) ) $url = get_permalink( $id );
			}
			$page = $url && self::page_file( $url );
			foreach ( array( 'page'=>'this page', 'site'=>'entire site' ) as $scope=>$label ) {
				if ( 'page' === $scope && ! $page ) continue;
				foreach ( array( 'clear'=>'Clear', 'preload'=>'Preload', 'refresh'=>'Clear & preload' ) as $op=>$name ) {
					$bar->add_node( array( 'parent'=>'tvkit', 'id'=>"tvkit-$scope-$op",
						'title'=>esc_html( "$name · $label" ), 'href'=>$settings, 'meta'=>array( 'title'=>'page' === $scope ? $url : 'Entire site' ) ) );
				}
			}
		}
		$bar->add_node( array( 'parent'=>'tvkit', 'id'=>'tvkit-monitor', 'title'=>'Cache dashboard', 'href'=>$settings ) );
	}

	public static function toolbar_action() {
		if ( ! current_user_can( 'manage_options' ) || is_multisite() || ! self::config()['cache'] ) wp_send_json_error( 'Cache unavailable.', 403 );
		check_ajax_referer( 'tvkit_bar', 'nonce' );
		$scope = $_POST['scope'] ?? '';
		$op = $_POST['op'] ?? '';
		$url = wp_unslash( $_POST['url'] ?? '' );
		$site = 'site' === $scope;
		$file = self::page_file( $url );
		if ( ( ! $site && ( 'page' !== $scope || ! $file ) ) || ! in_array( $op, array( 'preload','clear','refresh' ), true ) )
			wp_send_json_error( 'Invalid cache target.', 400 );
		try {
			if ( 'preload' !== $op ) {
				$lock = @fopen( self::dir() . '/worker.lock', 'c' );
				if ( ! $lock || ! flock( $lock, LOCK_EX | LOCK_NB ) ) throw new \RuntimeException( 'Preloading in progress. Try again after the batch finishes.' );
				try {
					if ( $site ) self::purge();
					elseif ( ! self::delete_cache_file( $file ) ) throw new \RuntimeException( 'Cannot remove the cached page.' );
					self::cache_update( static function ( &$state ) use ( $site, $url ) {
						if ( $site ) $state = array();
						else {
							unset( $state['pending'][$url], $state['retries'][$url] );
							if ( ( $state['current'] ?? '' ) === $url ) $state['current'] = '';
						}
					} );
					delete_transient( 'tvkit_disk_count' );
				} finally { fclose( $lock ); }
			}
			if ( 'clear' !== $op ) {
				if ( $site ) self::target( array( 'action'=>'all' ) );
				else self::queue( array( 'url'=>$url ) );
			}
		} catch ( \Throwable $e ) { wp_send_json_error( $e->getMessage(), 500 ); }
		wp_send_json_success( array( 'clear'=>'Cache cleared', 'preload'=>'Preload queued', 'refresh'=>'Cleared · preload queued' )[$op] );
	}

	public static function refresh_headers() {
		if ( ! current_user_can( 'manage_options' ) || is_multisite() || wp_doing_ajax() ) return;
		$s = self::config();
		if ( ! $s['cache'] && ! $s['images'] ) return;
		if ( '6' === get_option( 'tvkit_header_rules' ) ) return;
		try {
			// Older versions could store personalized HTML. Stop serving those files
			// before switching rules, and leave the flag off if migration fails.
			$flag = self::dir() . '/cache.enabled';
			if ( $s['cache'] ) {
				if ( is_file( $flag ) && ! unlink( $flag ) ) throw new \RuntimeException( 'Cannot disable old cache. Check permissions immediately.' );
				update_option( 'tvkit_epoch', wp_generate_uuid4(), false );
				self::purge();
				delete_transient( 'tvkit_disk_count' );
			}
			self::install_rules( $s );
			if ( $s['cache'] && ! touch( $flag ) ) throw new \RuntimeException( 'Cannot enable new cache rules.' );
			update_option( 'tvkit_header_rules', '6', false );
			if ( $s['cache'] ) self::target( array( 'action'=>'all' ) );
		} catch ( \RuntimeException $e ) {
			add_action( 'admin_notices', static function () use ( $e ) {
				echo '<div class="notice notice-warning"><p>TinkerKit response headers: ' . esc_html( $e->getMessage() ) . '</p></div>';
			} );
		}
	}
}
