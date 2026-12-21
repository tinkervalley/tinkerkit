<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Cache {
	public static function page_file( $url ) {
		$home = trailingslashit( home_url() );
		if ( ! is_string( $url ) || 0 !== strpos( $url, $home ) ) return false;
		$path = substr( $url, strlen( $home ) );
		if ( ! preg_match( '~^(?:[a-zA-Z0-9_-]+/)*$~D', $path ) ||
			preg_match( '~^(wp-|feed/|author/|search/|cart/|checkout/|my-account/|wc-api/|account/|login/|logout/)~i', $path ) ) return false;
		foreach ( explode( "\n", self::config()['exclude'] ) as $prefix ) {
			$prefix = trim( $prefix, " /\r\t" );
			if ( '' !== $prefix && 0 === strpos( $path, $prefix . '/' ) ) return false;
		}
		return self::dir() . '/cache/' . $path . 'index.html';
	}

	public static function mark_public() {
		if ( empty( $_SERVER['HTTP_X_TINKERKIT_WARM'] ) || ! self::config()['cache'] || is_user_logged_in()
			|| is_404() || is_feed() || is_search() || is_preview() || is_embed() || is_trackback()
			|| ( defined( 'DONOTCACHEPAGE' ) && DONOTCACHEPAGE )
			|| ! ( is_front_page() || is_home() || is_archive() || is_singular() ) ) return;
		if ( is_singular() ) {
			$post = get_queried_object();
			if ( ! $post || ! is_post_publicly_viewable( $post ) || $post->post_password ) return;
		}
		foreach ( array( 'is_cart','is_checkout','is_account_page' ) as $check ) if ( function_exists( $check ) && $check() ) return;
		if ( ! headers_sent() ) header( 'X-TinkerKit-Public: yes' );
	}

	public static function warm( $url, &$reason = null ) {
		$file = self::page_file( $url );
		$reason = 'Excluded path or unsupported permalink';
		if ( ! $file ) return 'skipped';
		$epoch = get_option( 'tvkit_epoch' );
		$r = wp_safe_remote_get( $url, array( 'timeout'=>15, 'redirection'=>0, 'limit_response_size'=>5242880,
			'headers'=>array( 'X-TinkerKit-Warm'=>'1', 'Accept'=>'text/html' ), 'cookies'=>array() ) );
		if ( is_wp_error( $r ) ) {
			$reason = $r->get_error_message();
			return 'failed';
		}
		$html = wp_remote_retrieve_body( $r );
		$code = wp_remote_retrieve_response_code( $r );
		$reason = '';
		if ( 200 !== $code ) $reason = "HTTP $code" . ( $code >= 300 && $code < 400 ? ' redirect' : '' );
		elseif ( wp_remote_retrieve_header( $r, 'set-cookie' ) ) $reason = 'Response sets a cookie';
		elseif ( preg_match( '/private|no-store|no-cache/i', wp_remote_retrieve_header( $r, 'cache-control' ), $m ) ) $reason = 'Cache-Control: ' . $m[0];
		elseif ( preg_match( '/cookie|authorization|user-agent|\*/i', wp_remote_retrieve_header( $r, 'vary' ), $m ) ) $reason = 'Vary: ' . $m[0];
		elseif ( 'yes' !== wp_remote_retrieve_header( $r, 'x-tinkerkit-public' ) ) $reason = 'Missing X-TinkerKit-Public header';
		elseif ( 0 !== stripos( wp_remote_retrieve_header( $r, 'content-type' ), 'text/html' ) ) $reason = 'Not HTML';
		elseif ( strlen( $html ) >= 5242880 ) $reason = 'Reached the 5 MiB response limit';
		elseif ( false === stripos( $html, '</html>' ) ) $reason = 'Incomplete HTML';
		elseif ( preg_match( '/_wpnonce|wpadminbar|name=["\x27]post_password/i', $html, $m ) ) $reason = 'Protected or personalized markup: ' . $m[0];
		if ( $reason ) {
			if ( is_file( $file ) ) @unlink( $file );
			return $code >= 400 ? 'failed' : 'skipped';
		}
		$reason = 'Cannot create cache directory';
		if ( ! wp_mkdir_p( dirname( $file ) ) ) return 'failed';
		$reason = 'Cannot write cache file. Check space and permissions.';
		$tmp = tempnam( dirname( $file ), '.tk-' );
		if ( ! $tmp ) return 'failed';
		try {
			if ( file_put_contents( $tmp, $html ) !== strlen( $html ) || ! chmod( $tmp, 0644 ) ) return 'failed';
			wp_cache_delete( 'tvkit_epoch', 'options' );
			if ( $epoch !== get_option( 'tvkit_epoch' ) || ! is_file( self::dir() . '/cache.enabled' ) ) {
				$reason = 'Content changed or cache disabled during fetch';
				return 'skipped';
			}
			if ( ! rename( $tmp, $file ) ) return 'failed';
			$reason = size_format( strlen( $html ) ) . ' HTML';
			return 'cached';
		} finally { if ( file_exists( $tmp ) ) unlink( $tmp ); }
	}
	private static function purge() {
		$root = self::dir() . '/cache';
		if ( ! is_dir( $root ) ) return;
		if ( is_link( $root ) || is_link( self::dir() ) ) throw new \RuntimeException( 'Cache directories cannot be symbolic links.' );
		$it = new \RecursiveDirectoryIterator( $root, \FilesystemIterator::SKIP_DOTS );
		foreach ( new \RecursiveIteratorIterator( $it ) as $entry ) {
			if ( ! $entry->isLink() && 'index.html' === $entry->getFilename() && ! unlink( $entry->getPathname() ) )
				throw new \RuntimeException( 'Cannot clear cache. Check disk permissions.' );
		}
	}

	private static function queue( $job ) {
		if ( ! self::config()['cache'] ) return;
		$urls = array();
		if ( isset( $job['type'] ) ) {
			$urls[] = self::archive_url( $job['type'] );
			$ids = get_posts( array( 'post_type'=>$job['type'], 'post_status'=>'publish', 'has_password'=>false,
				'fields'=>'ids', 'posts_per_page'=>-1, 'orderby'=>'ID', 'order'=>'ASC' ) );
			foreach ( $ids as $id ) $urls[] = get_permalink( $id );
		} elseif ( ! empty( $job['id'] ) ) {
			if ( 'publish' === get_post_status( $job['id'] ) ) $urls[] = get_permalink( $job['id'] );
		} else $urls[] = $job['url'] ?? '';
		$urls = array_filter( $urls );
		if ( ! $urls ) return;
		self::cache_update( static function ( &$state ) use ( $urls ) {
			if ( empty( $state['pending'] ) && empty( $state['current'] ) )
				$state = array( 'pending'=>array(), 'current'=>'', 'cached'=>0, 'failed'=>0, 'skipped'=>0, 'log'=>array() );
			foreach ( $urls as $url ) $state['pending'][$url] = true;
		} );
		self::schedule_worker();
	}

	private static function schedule_worker() {
		if ( ! wp_next_scheduled( 'tvkit_cache_batch' ) ) wp_schedule_single_event( time(), 'tvkit_cache_batch' );
	}

	// Never hold the queue lock across a loopback: post changes can enqueue more URLs during a fetch.
	private static function cache_update( $fn ) {
		$lock = @fopen( self::dir() . '/queue.lock', 'c' );
		if ( ! $lock || ! flock( $lock, LOCK_EX ) ) return false;
		try {
			wp_cache_delete( 'tvkit_cache_state', 'options' );
			wp_cache_delete( 'notoptions', 'options' );
			$state = get_option( 'tvkit_cache_state', array() );
			$result = $fn( $state );
			update_option( 'tvkit_cache_state', $state, false );
			return $result;
		} finally { fclose( $lock ); }
	}
	private static function archive_url( $type ) {
		if ( 'post' === $type ) return get_option( 'page_for_posts' ) ? get_permalink( get_option( 'page_for_posts' ) ) : home_url( '/' );
		return get_post_type_archive_link( $type );
	}

	private static function target( $rule, $id = 0 ) {
		switch ( $rule['action'] ) {
			case 'all':
				self::queue( array( 'url'=>home_url( '/' ) ) );
				foreach ( self::types() as $type=>$label ) self::queue( array( 'type'=>$type ) );
				break;
			case 'type': self::queue( array( 'type'=>$rule['type'] ) ); break;
			case 'archive': self::queue( array( 'url'=>self::archive_url( $rule['type'] ) ) ); break;
			case 'page': self::queue( array( 'id'=>$rule['page'] ) ); break;
			case 'changed': if ( $id ) self::queue( array( 'id'=>$id ) ); break;
		}
	}

	// Accept pre-upgrade cron jobs without creating a second worker.
	public static function preload( $job ) {
		self::queue( $job );
	}

	public static function cache_batch( $limit = 5 ) {
		if ( ! self::config()['cache'] ) return;
		$lock = @fopen( self::dir() . '/worker.lock', 'c' );
		if ( ! $lock || ! flock( $lock, LOCK_EX | LOCK_NB ) ) return;
		try {
			$start = microtime( true );
			while ( $limit-- && microtime( true ) - $start < 10 ) {
				$url = self::cache_update( static function ( &$state ) {
					if ( ! empty( $state['current'] ) ) return $state['current'];
					if ( empty( $state['pending'] ) ) return false;
					$url = array_key_first( $state['pending'] );
					unset( $state['pending'][$url] );
					return $state['current'] = $url;
				} );
				if ( ! $url ) break;
				try {
					$status = self::warm( $url, $reason );
				} catch ( \Throwable $e ) {
					$status = 'failed';
					$reason = $e->getMessage();
				}
				self::cache_update( static function ( &$state ) use ( $url, $status, $reason ) {
					if ( ( $state['current'] ?? '' ) !== $url ) return;
					$state['current'] = '';
					if ( 'failed' === $status && false !== stripos( $reason, 'cURL error 28:' ) && empty( $state['retries'][$url] ) ) {
						$state['retries'][$url] = true;
						$state['pending'][$url] = true;
						$state['log'][] = array( 'status'=>'retry', 'item'=>wp_parse_url( $url, PHP_URL_PATH ), 'reason'=>'Connection timeout · requeued once', 'time'=>current_time( 'H:i:s' ) );
						$state['log'] = array_slice( $state['log'], -100 );
						return;
					}
					unset( $state['retries'][$url] );
					self::record( $state, $status, wp_parse_url( $url, PHP_URL_PATH ), $reason );
				} );
			}
			$state = get_option( 'tvkit_cache_state', array() );
			delete_transient( 'tvkit_disk_count' );
			if ( ! empty( $state['pending'] ) ) self::schedule_worker();
		} finally { fclose( $lock ); }
	}
	public static function invalidate( $post ) {
		if ( ! self::config()['cache'] || 'publish' !== $post->post_status || ! isset( self::types()[$post->post_type] ) ) return;
		update_option( 'tvkit_epoch', wp_generate_uuid4(), false );
		$url = get_permalink( $post );
		$file = self::page_file( $url );
		if ( $file && is_file( $file ) && ! @unlink( $file ) ) @unlink( self::dir() . '/cache.enabled' );
		// A parent's slug can change every descendant permalink, even without a child save.
		if ( $file && is_post_type_hierarchical( $post->post_type ) && dirname( $file ) !== self::dir() . '/cache' ) {
			$dir = dirname( $file );
			if ( is_dir( $dir ) && ! is_link( $dir ) ) {
				$it = new \RecursiveDirectoryIterator( $dir, \FilesystemIterator::SKIP_DOTS );
				foreach ( new \RecursiveIteratorIterator( $it ) as $child ) {
					if ( 'index.html' === $child->getFilename() && ! $child->isLink() && ! @unlink( $child->getPathname() ) ) @unlink( self::dir() . '/cache.enabled' );
				}
			}
		}
	}

	public static function changed( $new, $old, $post ) {
		$s = self::config();
		if ( ! $s['cache'] || ! isset( self::types()[$post->post_type] ) || ( 'publish' !== $new && 'publish' !== $old ) ) return;
		self::invalidate( $post );
		$id = 'publish' === $new ? $post->ID : 0;
		self::target( array( 'action'=>'changed' ), $id );
		if ( is_post_type_hierarchical( $post->post_type ) ) self::queue( array( 'type'=>$post->post_type ) );
		self::queue( array( 'url'=>home_url( '/' ) ) );
		self::target( array( 'action'=>'archive', 'type'=>$post->post_type ) );
		$event = ! $id ? 'delete' : ( 'publish' === $old ? 'update' : 'add' );
		foreach ( $s['rules'] as $r ) {
			if ( in_array( $r['event'], array( 'change', $event ), true ) && $r['source'] === $post->post_type ) self::target( $r, $id );
		}
	}
}
