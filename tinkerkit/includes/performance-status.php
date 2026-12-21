<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Status {
	private static function record( &$state, $status, $item, $reason ) {
		++$state[$status];
		$state['time'] = current_time( 'mysql' );
		$state['log'][] = array( 'status'=>$status, 'item'=>$item, 'reason'=>substr( $reason, 0, 300 ), 'time'=>substr( $state['time'], -8 ) );
		$state['log'] = array_slice( $state['log'], -100 );
	}

	public static function status( $tab ) {
		global $wpdb;
		$cache = 'cache' === $tab;
		$s = self::config();
		$state = get_option( $cache ? 'tvkit_cache_state' : 'tvkit_image_state', array() );
		$done = ( $state['cached'] ?? 0 ) + ( $state['skipped'] ?? 0 ) + ( $state['failed'] ?? 0 );
		$disk = null;
		if ( $cache ) {
			$pending = count( $state['pending'] ?? array() );
			$total = $done + $pending + (int) ! empty( $state['current'] );
			$disk = get_transient( 'tvkit_disk_count' );
			if ( false === $disk ) {
				$disk = 0;
				$root = self::dir() . '/cache';
				if ( is_dir( $root ) && ! is_link( $root ) ) {
					$it = new \RecursiveDirectoryIterator( $root, \FilesystemIterator::SKIP_DOTS );
					foreach ( new \RecursiveIteratorIterator( $it ) as $entry )
						if ( ! $entry->isLink() && 'index.html' === $entry->getFilename() ) ++$disk;
				}
				set_transient( 'tvkit_disk_count', $disk, 5 );
			}
		} else {
			$where = "post_type='attachment' AND post_status='inherit' AND post_mime_type IN ('image/jpeg','image/png')";
			$total = (int) $wpdb->get_var( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE $where" );
			$pending = (int) $wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->posts} WHERE $where AND ID > %d", $state['id'] ?? 0 ) );
			$done = $total - $pending;
		}
		$next = wp_next_scheduled( $cache ? 'tvkit_cache_batch' : 'tvkit_image_batch' );
		if ( $cache && $total === $done ) $next = false;
		if ( ! $cache && ! $next ) $next = wp_next_scheduled( 'tvkit_image_start' );
		return array(
			'enabled'=>$s[$tab], 'disk'=>$disk, 'pending'=>$pending, 'total'=>$total, 'done'=>$done,
			'current'=>$cache ? wp_parse_url( $state['current'] ?? '', PHP_URL_PATH ) : ( $state['current'] ?? '' ),
			'running'=>$cache ? $total > $done : ! empty( $state['running'] ),
			'success'=>$state[$cache ? 'cached' : 'converted'] ?? 0, 'skipped'=>$state['skipped'] ?? 0,
			'failed'=>$state['failed'] ?? 0, 'time'=>$state['time'] ?? '', 'log'=>array_reverse( $state['log'] ?? array() ),
			'next'=>$next ? wp_date( 'M j, H:i', $next ) : '',
		);
	}

	public static function ajax() {
		if ( ! current_user_can( 'manage_options' ) || is_multisite() ) wp_send_json_error( 'Access denied.', 403 );
		if ( ! check_ajax_referer( 'tvkit_monitor', 'nonce', false ) ) wp_send_json_error( 'Session expired. Refresh the page and sign in again.', 403 );
		$tab = $_POST['tab'] ?? '';
		$op = $_POST['op'] ?? '';
		if ( ! in_array( $tab, array( 'cache','images' ), true ) || ! in_array( $op, array( 'status','start','step','batch' ), true ) )
			wp_send_json_error( 'Invalid request.', 400 );
		try {
			if ( 'status' !== $op && self::config()[$tab] ) {
				if ( ! is_writable( self::dir() ) ) throw new \RuntimeException( 'Check write access to wp-content/tinkerkit.' );
				if ( 'cache' === $tab ) {
					if ( ! is_file( self::dir() . '/cache.enabled' ) ) throw new \RuntimeException( 'Disk serving is disabled. Check permissions and save the cache settings again.' );
					$state = get_option( 'tvkit_cache_state', array() );
					if ( 'start' === $op && empty( $state['pending'] ) && empty( $state['current'] ) ) {
						self::target( array( 'action'=>'all' ) );
					} else self::cache_batch( 1 );
				} else {
					$state = get_option( 'tvkit_image_state', array() );
					if ( 'step' !== $op || ! empty( $state['running'] ) ) self::images( false, 'batch' !== $op );
				}
			}
			$data = self::status( $tab );
		} catch ( \Throwable $e ) { wp_send_json_error( $e->getMessage(), 500 ); }
		wp_send_json_success( $data );
	}
}
