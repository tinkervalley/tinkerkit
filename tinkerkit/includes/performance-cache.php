<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Cache {
	public static function page_file( $url ) {
		$home = trailingslashit( home_url() );
		if ( ! is_string( $url ) || 0 !== strpos( $url, $home ) ) return false;
		$rest = substr( $url, strlen( $home ) );
		$query = '';
		$split = strpos( $rest, '?' );
		if ( false !== $split ) {
			$query = substr( $rest, $split + 1 );
			$rest = substr( $rest, 0, $split );
		}
		if ( ! self::query_cacheable( $query ) ) return false;
		$path = $rest;
		if ( ! preg_match( '~^(?:[a-zA-Z0-9_-]+/)*$~D', $path ) ||
			preg_match( '~^(wp-|feed/|author/|search/|cart/|checkout/|my-account/|wc-api/|account/|login/|logout/)~i', $path ) ) return false;
		foreach ( explode( "\n", self::config()['exclude'] ) as $prefix ) {
			$prefix = trim( $prefix, " /\r\t" );
			if ( '' !== $prefix && 0 === strpos( $path, $prefix . '/' ) ) return false;
		}
		return self::dir() . '/cache/' . $path . 'index.html';
	}

	private static function query_cacheable( $query ) {
		if ( '' === (string) $query ) return true;
		$names = array_flip( self::param_names( self::config()['params'] ?? '' ) );
		if ( ! $names ) return false;
		foreach ( explode( '&', $query ) as $part ) {
			if ( '' === $part ) continue;
			$name = strstr( $part, '=', true );
			if ( false === $name ) $name = $part;
			if ( ! isset( $names[$name] ) ) return false;
		}
		return true;
	}

	private static function is_public_view() {
		if ( ! self::config()['cache'] || is_user_logged_in()
			|| is_404() || is_feed() || is_search() || is_preview() || is_embed() || is_trackback()
			|| ( defined( 'DONOTCACHEPAGE' ) && DONOTCACHEPAGE )
			|| ! ( is_front_page() || is_home() || is_archive() || is_singular() ) ) return false;
		if ( is_singular() ) {
			$post = get_queried_object();
			if ( ! $post || ! is_post_publicly_viewable( $post ) || $post->post_password ) return false;
		}
		foreach ( array( 'is_cart','is_checkout','is_account_page' ) as $check ) if ( function_exists( $check ) && $check() ) return false;
		return true;
	}

	public static function mark_public() {
		if ( empty( $_SERVER['HTTP_X_TINKERKIT_WARM'] ) || ! self::is_public_view() ) return;
		if ( self::session_active() && ! headers_sent() ) header( 'X-TinkerKit-Session: yes' );
		if ( ! headers_sent() ) header( 'X-TinkerKit-Public: yes' );
	}

	private static function session_active() {
		return function_exists( 'session_status' ) && PHP_SESSION_ACTIVE === session_status();
	}

	private static function current_url() {
		$path = rawurldecode( (string) strtok( $_SERVER['REQUEST_URI'] ?? '/', '?' ) );
		if ( '' === $path || '/' !== $path[0] ) $path = '/';
		return home_url( $path );
	}

	private static function can_capture() {
		if ( 'GET' !== ( $_SERVER['REQUEST_METHOD'] ?? '' ) ) return false;
		// Ignored query parameters and analytics cookies are for static reads only.
		if ( '' !== ( $_SERVER['QUERY_STRING'] ?? '' ) || ! empty( $_SERVER['HTTP_AUTHORIZATION'] ) || ! empty( $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ) ) return false;
		if ( ! empty( $_COOKIE ) || '' !== ( $_SERVER['HTTP_COOKIE'] ?? '' ) ) return false;
		if ( self::session_active() || ! is_file( self::dir() . '/cache.enabled' ) || ! self::is_public_view() ) return false;
		return (bool) self::page_file( self::current_url() );
	}

	public static function begin_capture() {
		if ( ! self::can_capture() ) return;
		$GLOBALS['tvkit_capture_epoch'] = get_option( 'tvkit_epoch' );
		$GLOBALS['tvkit_capture'] = '';
		ob_start( array( __CLASS__, 'capture_buffer' ) );
	}

	public static function capture_buffer( $chunk, $phase ) {
		$GLOBALS['tvkit_capture'] = ( $GLOBALS['tvkit_capture'] ?? '' ) . $chunk;
		if ( PHP_OUTPUT_HANDLER_FINAL & $phase ) {
			$html = $GLOBALS['tvkit_capture'];
			$GLOBALS['tvkit_capture'] = '';
			if ( self::can_capture() ) {
				$headers = self::header_map();
				if ( '' === ( $headers['content-type'] ?? '' ) ) $headers['content-type'] = 'text/html';
				$headers['x-tinkerkit-public'] = 'yes';
				$reason = null;
				self::store( self::page_file( self::current_url() ), $html, (int) http_response_code(), $headers, $GLOBALS['tvkit_capture_epoch'] ?? '', $reason );
			}
		}
		return $chunk;
	}

	private static function header_map() {
		$out = array();
		foreach ( headers_list() as $line ) {
			$parts = explode( ':', $line, 2 );
			if ( count( $parts ) < 2 ) continue;
			$name = strtolower( trim( $parts[0] ) );
			$value = trim( $parts[1] );
			$out[$name] = isset( $out[$name] ) ? $out[$name] . ', ' . $value : $value;
		}
		return $out;
	}

	private static function reject_reason( $code, $headers, $html ) {
		$get = static function ( $key ) use ( $headers ) {
			return (string) ( $headers[strtolower( $key )] ?? '' );
		};
		if ( 200 !== (int) $code ) return 'HTTP ' . (int) $code . ( $code >= 300 && $code < 400 ? ' redirect' : '' );
		$cookie = '' !== $get( 'set-cookie' );
		if ( preg_match( '/private|no-store|no-cache/i', $get( 'cache-control' ) ) ) {
			return 'Cache-Control: ' . $get( 'cache-control' ) . ( $cookie ? ' · Set-Cookie present' : '' )
				. ( 'yes' === $get( 'x-tinkerkit-session' ) ? ' · PHP session active' : '' );
		}
		if ( $cookie ) return 'Response sets a cookie';
		if ( 'yes' === $get( 'x-tinkerkit-session' ) ) return 'PHP session active';
		$vary = 'cookie|authorization|user-agent|\*';
		if ( preg_match( '/' . $vary . '/i', $get( 'vary' ), $m ) ) return 'Vary: ' . $m[0];
		if ( 'yes' !== strtolower( $get( 'x-tinkerkit-public' ) ) ) return 'Missing X-TinkerKit-Public header';
		if ( 0 !== stripos( $get( 'content-type' ), 'text/html' ) ) return 'Not HTML';
		if ( strlen( $html ) >= 5242880 ) return 'Reached the 5 MiB response limit';
		if ( false === stripos( $html, '</html>' ) ) return 'Incomplete HTML';
		if ( preg_match( '/_wpnonce|name=["\x27]post_password/i', $html, $m ) ) return 'Protected or personalized markup: ' . $m[0];
		// Page Transitions includes #wpadminbar in its public link exclusions.
		if ( false !== stripos( $html, 'wpadminbar' ) ) {
			$tags = new \WP_HTML_Tag_Processor( $html );
			while ( $tags->next_tag() ) {
				if ( 0 === strcasecmp( (string) $tags->get_attribute( 'id' ), 'wpadminbar' ) )
					return 'Protected or personalized markup: wpadminbar';
			}
		}
		return '';
	}

	private static function upload_rel( $url ) {
		$host = (string) wp_parse_url( $url, PHP_URL_HOST );
		if ( $host && 0 !== strcasecmp( $host, (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) ) return '';
		if ( ! preg_match( '~^/wp-content/uploads/((?:[\w-]+/)*[\w.-]+\.(?:jpe?g|png))$~D', (string) wp_parse_url( $url, PHP_URL_PATH ), $m ) ) return '';
		return $m[1];
	}

	private static function converted_url( $original, $rel, $ext ) {
		$path = '/wp-content/uploads/' . $rel . '.' . $ext;
		$host = wp_parse_url( $original, PHP_URL_HOST );
		if ( ! $host ) return $path;
		$scheme = wp_parse_url( $original, PHP_URL_SCHEME );
		return ( $scheme ? $scheme . '://' : '//' ) . $host . $path;
	}

	// Empty unless a converted sibling exists. The original stays last so image-set() can fall back.
	private static function image_sources( $url ) {
		$rel = self::upload_rel( $url );
		if ( '' === $rel ) return array();
		$s = self::config();
		$found = array();
		foreach ( array( 'avif'=>'image/avif', 'webp'=>'image/webp' ) as $ext=>$mime ) {
			if ( empty( $s[$ext] ) || ! is_file( wp_get_upload_dir()['basedir'] . '/' . $rel . '.' . $ext ) ) continue;
			$found[] = array( self::converted_url( $url, $rel, $ext ), $mime );
		}
		if ( ! $found ) return array();
		$mime = 'png' === strtolower( pathinfo( $rel, PATHINFO_EXTENSION ) ) ? 'image/png' : 'image/jpeg';
		$found[] = array( $url, $mime );
		return $found;
	}

	private static function image_set( $sources ) {
		$parts = array();
		foreach ( $sources as $row ) $parts[] = 'url("' . $row[0] . '") type("' . $row[1] . '")';
		return 'image-set(' . implode( ', ', $parts ) . ')';
	}

	private static function map_srcset( $value, $ext ) {
		$items = array();
		foreach ( preg_split( '/\s*,\s*/', trim( $value ) ) as $part ) {
			if ( ! preg_match( '/^(\S+)(.*)$/D', $part, $m ) ) continue;
			foreach ( self::image_sources( $m[1] ) as $row ) {
				if ( substr( $row[0], -strlen( $ext ) - 1 ) === '.' . $ext ) $items[] = $row[0] . $m[2];
			}
		}
		return implode( ', ', $items );
	}

	private static function embed_css( $css ) {
		return preg_replace_callback( '#background-image\s*:\s*url\(\s*(["\']?)([^"\')\s]+)\1\s*\)#i', static function ( $m ) {
			$sources = self::image_sources( $m[2] );
			return $sources ? $m[0] . ';background-image:' . self::image_set( $sources ) : $m[0];
		}, $css );
	}

	private static function embed_img( $tag ) {
		$sources = array();
		if ( preg_match( '/\bsrc\s*=\s*(["\'])([^"\']+)\1/i', $tag, $m ) ) $sources = self::image_sources( $m[2] );
		$extra = array();
		if ( preg_match( '/\bsrcset\s*=\s*(["\'])([^"\']+)\1/i', $tag, $m ) ) {
			foreach ( array( 'avif'=>'image/avif', 'webp'=>'image/webp' ) as $ext=>$mime ) {
				$list = self::map_srcset( $m[2], $ext );
				if ( '' !== $list ) $extra[] = '<source type="' . $mime . '" srcset="' . $list . '">';
			}
		} else {
			foreach ( $sources as $row ) if ( $row[1] !== 'image/jpeg' && $row[1] !== 'image/png' ) $extra[] = '<source type="' . $row[1] . '" srcset="' . $row[0] . '">';
		}
		return $extra ? '<picture>' . implode( '', $extra ) . $tag . '</picture>' : $tag;
	}

	private static function embed_preload( $tag ) {
		if ( ! preg_match( '/\brel\s*=\s*(["\']?)preload\1/i', $tag ) || ! preg_match( '/\bas\s*=\s*(["\']?)image\1/i', $tag ) ) return $tag;
		if ( ! preg_match( '/\bhref\s*=\s*(["\'])([^"\']+)\1/i', $tag, $m ) ) return $tag;
		$sources = self::image_sources( $m[2] );
		if ( ! $sources || ( 'image/jpeg' === $sources[0][1] || 'image/png' === $sources[0][1] ) ) return $tag;
		$tag = preg_replace( '/\bhref\s*=\s*(["\'])([^"\']+)\1/i', 'href=$1' . $sources[0][0] . '$1', $tag, 1 );
		if ( ! preg_match( '/\btype\s*=/i', $tag ) ) $tag = preg_replace( '/\s*\/?>$/', ' type="' . $sources[0][1] . '">', $tag, 1 );
		return $tag;
	}

	private static function embed_images( $html ) {
		$s = self::config();
		if ( empty( $s['embed'] ) || empty( $s['images'] ) ) return $html;
		$html = preg_replace_callback( '#<style\b[^>]*>.*?</style>#is', static function ( $m ) {
			return self::embed_css( $m[0] );
		}, $html );
		$html = preg_replace_callback( '#\bstyle\s*=\s*([\'"])(.*?)\1#is', static function ( $m ) {
			return 'style=' . $m[1] . self::embed_css( $m[2] ) . $m[1];
		}, $html );
		$parts = preg_split( '#(<picture\b[^>]*>.*?</picture>)#is', $html, -1, PREG_SPLIT_DELIM_CAPTURE );
		foreach ( $parts as $i=>$part ) {
			if ( 0 === $i % 2 ) $parts[$i] = preg_replace_callback( '#<img\b[^>]*>#i', static function ( $m ) {
				return self::embed_img( $m[0] );
			}, $part );
		}
		$html = implode( '', $parts );
		return preg_replace_callback( '#<link\b[^>]*>#i', static function ( $m ) {
			return self::embed_preload( $m[0] );
		}, $html );
	}

	private static function detect_origin_ip() {
		$ip = '';
		$reporting = error_reporting( 0 );
		$buffer = ob_start();
		try {
			if ( function_exists( 'socket_create' ) && ( $sock = socket_create( AF_INET, SOCK_DGRAM, SOL_UDP ) ) ) {
				if ( socket_connect( $sock, '1.1.1.1', 53 ) ) socket_getsockname( $sock, $ip );
				socket_close( $sock );
			}
		} catch ( \Throwable $e ) {
			$ip = '';
		}
		if ( $buffer ) ob_end_clean();
		error_reporting( $reporting );
		if ( ! is_string( $ip ) || ! filter_var( $ip, FILTER_VALIDATE_IP ) || in_array( $ip, array( '127.0.0.1', '::1' ), true ) )
			$ip = (string) ( $_SERVER['SERVER_ADDR'] ?? '' );
		return is_string( $ip ) && filter_var( $ip, FILTER_VALIDATE_IP ) && ! in_array( $ip, array( '127.0.0.1', '::1' ), true ) ? $ip : '';
	}

	private static function origin_ip() {
		$set = trim( (string) ( self::config()['origin'] ?? '' ) );
		return filter_var( $set, FILTER_VALIDATE_IP ) ? $set : self::detect_origin_ip();
	}

	// Keep the public hostname for the request. Connect to the origin IP and skip certificate checks, because Cloudflare terminates the public certificate.
	private static function fetch( $url ) {
		$host = wp_parse_url( $url, PHP_URL_HOST );
		$scheme = wp_parse_url( $url, PHP_URL_SCHEME );
		$port = wp_parse_url( $url, PHP_URL_PORT ) ?: ( 'https' === $scheme ? 443 : 80 );
		$ip = self::origin_ip();
		$filter = static function ( $handle ) use ( $host, $port, $ip ) {
			if ( $host && $ip && defined( 'CURLOPT_RESOLVE' ) ) {
				$addr = false !== strpos( $ip, ':' ) ? "[$ip]" : $ip;
				curl_setopt( $handle, CURLOPT_RESOLVE, array( "$host:$port:$addr" ) );
				curl_setopt( $handle, CURLOPT_SSL_VERIFYPEER, false );
				curl_setopt( $handle, CURLOPT_SSL_VERIFYHOST, 0 );
			}
			curl_setopt( $handle, CURLOPT_CONNECTTIMEOUT, 5 );
		};
		$hooked = function_exists( 'add_action' );
		if ( $hooked ) add_action( 'http_api_curl', $filter, 10, 1 );
		try {
			return wp_safe_remote_get( $url, array( 'timeout'=>15, 'redirection'=>0, 'limit_response_size'=>5242880, 'sslverify'=>! $ip,
				'headers'=>array( 'X-TinkerKit-Warm'=>'1', 'Accept'=>'text/html', 'Accept-Encoding'=>'identity' ), 'cookies'=>array() ) );
		} finally { if ( $hooked ) remove_action( 'http_api_curl', $filter, 10 ); }
	}

	private static function put( $dest, $contents ) {
		$tmp = tempnam( dirname( $dest ), '.tk-' );
		if ( ! $tmp ) return false;
		try {
			return file_put_contents( $tmp, $contents ) === strlen( $contents ) && chmod( $tmp, 0644 ) && rename( $tmp, $dest );
		} finally { if ( is_file( $tmp ) ) unlink( $tmp ); }
	}

	private static function store( $file, $html, $code, $headers, $epoch, &$reason ) {
		$reason = 'Excluded path or unsupported permalink';
		if ( ! $file ) return 'skipped';
		$reason = self::reject_reason( $code, $headers, $html );
		if ( $reason ) return (int) $code >= 400 ? 'failed' : 'skipped';
		$html = self::embed_images( $html );
		$reason = 'Cannot create cache directory';
		if ( ! wp_mkdir_p( dirname( $file ) ) ) return 'failed';
		wp_cache_delete( 'tvkit_epoch', 'options' );
		if ( $epoch !== get_option( 'tvkit_epoch' ) || ! is_file( self::dir() . '/cache.enabled' ) ) {
			$reason = 'Content changed or cache disabled during fetch';
			return 'skipped';
		}
		$reason = 'Cannot write cache file. Check space and permissions.';
		if ( ! self::put( $file, $html ) ) return 'failed';
		$gz = function_exists( 'gzencode' ) ? gzencode( $html, 6 ) : false;
		if ( false === $gz || ! self::put( $file . '.gz', $gz ) ) @unlink( $file . '.gz' );
		$reason = size_format( strlen( $html ) ) . ' HTML';
		return 'cached';
	}

	public static function warm( $url, &$reason = null ) {
		$file = self::page_file( $url );
		$reason = 'Excluded path or unsupported permalink';
		if ( ! $file ) return 'skipped';
		$epoch = get_option( 'tvkit_epoch' );
		$r = self::fetch( $url );
		if ( is_wp_error( $r ) ) {
			$reason = $r->get_error_message();
			return 'failed';
		}
		$html = wp_remote_retrieve_body( $r );
		if ( is_string( $html ) && strlen( $html ) > 2 && "\x1f\x8b" === substr( $html, 0, 2 ) ) {
			$plain = gzdecode( $html );
			if ( false !== $plain ) $html = $plain;
		}
		$headers = array();
		foreach ( array( 'set-cookie', 'cache-control', 'vary', 'x-tinkerkit-public', 'x-tinkerkit-session', 'content-type' ) as $key )
			$headers[$key] = implode( ', ', (array) wp_remote_retrieve_header( $r, $key ) );
		return self::store( $file, $html, (int) wp_remote_retrieve_response_code( $r ), $headers, $epoch, $reason );
	}

	private static function delete_cache_file( $file ) {
		$ok = true;
		foreach ( array( $file, $file . '.gz' ) as $path )
			if ( is_file( $path ) && ! @unlink( $path ) ) $ok = false;
		if ( ! $ok ) @unlink( self::dir() . '/cache.enabled' );
		return $ok;
	}
	private static function purge() {
		$root = self::dir() . '/cache';
		if ( ! is_dir( $root ) ) return;
		if ( is_link( $root ) || is_link( self::dir() ) ) throw new \RuntimeException( 'Cache directories cannot be symbolic links.' );
		$it = new \RecursiveDirectoryIterator( $root, \FilesystemIterator::SKIP_DOTS );
		foreach ( new \RecursiveIteratorIterator( $it ) as $entry ) {
			if ( ! $entry->isLink() && in_array( $entry->getFilename(), array( 'index.html', 'index.html.gz' ), true ) && ! unlink( $entry->getPathname() ) )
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
		$urls = array_values( array_filter( $urls ) );
		if ( ! empty( $job['missing'] ) ) {
			$urls = array_values( array_filter( $urls, static function ( $url ) {
				$file = self::page_file( $url );
				return $file && ! is_file( $file );
			} ) );
		}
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

	private static function target( $rule ) {
		switch ( $rule['action'] ) {
			case 'all':
			case 'missing':
				$only = 'missing' === $rule['action'] ? array( 'missing'=>true ) : array();
				self::queue( array( 'url'=>home_url( '/' ) ) + $only );
				foreach ( self::types() as $type=>$label ) self::queue( array( 'type'=>$type ) + $only );
				break;
			case 'type': self::queue( array( 'type'=>$rule['type'] ) ); break;
			case 'archive': self::queue( array( 'url'=>self::archive_url( $rule['type'] ) ) ); break;
			case 'page': self::queue( array( 'id'=>$rule['page'] ) ); break;
		}
	}

	// Accept pre-upgrade cron jobs without creating a second worker.
	public static function preload( $job ) {
		self::queue( $job );
	}

	public static function preload_site() {
		if ( self::config()['cache'] ) self::target( array( 'action'=>'all' ) );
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

	private static $previous_pages = array();

	// Resolve the old path before WordPress changes slugs, parents or visibility.
	public static function before_update( $id ) {
		unset( self::$previous_pages[$id] );
		$post = get_post( $id );
		if ( ! $post || 'publish' !== $post->post_status || ! isset( self::types()[$post->post_type] ) ) return;
		self::$previous_pages[$id] = array( self::page_file( get_permalink( $post ) ), $post->post_type );
	}

	private static function remove_page( $file, $type ) {
		self::delete_cache_file( $file );
		// A parent's slug can change every descendant permalink, even without a child save.
		if ( is_post_type_hierarchical( $type ) && dirname( $file ) !== self::dir() . '/cache' ) {
			$dir = dirname( $file );
			if ( is_dir( $dir ) && ! is_link( $dir ) ) {
				$it = new \RecursiveDirectoryIterator( $dir, \FilesystemIterator::SKIP_DOTS );
				foreach ( new \RecursiveIteratorIterator( $it ) as $child ) {
					if ( ! $child->isLink() && in_array( $child->getFilename(), array( 'index.html', 'index.html.gz' ), true ) && ! @unlink( $child->getPathname() ) )
						@unlink( self::dir() . '/cache.enabled' );
				}
			}
		}
	}

	public static function changed( $new, $old, $post ) {
		$s = self::config();
		$previous = self::$previous_pages[$post->ID] ?? null;
		unset( self::$previous_pages[$post->ID] );
		if ( ! $s['cache'] ) return;
		// Explicit dependencies also apply to private, inherited and custom statuses.
		$event = in_array( $new, array( 'deleted', 'trash' ), true ) || ( 'publish' === $old && 'publish' !== $new )
			? 'delete' : ( 'publish' === $new && 'publish' !== $old ? 'add' : 'update' );
		if ( 'auto-draft' !== $new ) {
			foreach ( $s['rules'] as $r )
				if ( in_array( $r['event'], array( 'change', $event ), true ) && in_array( $post->post_type, (array) $r['source'], true ) ) self::target( $r );
		}
		if ( 'publish' !== $new && 'publish' !== $old ) return;
		$supported = isset( self::types()[$post->post_type] );
		if ( ! $supported && ! $previous ) return;
		update_option( 'tvkit_epoch', wp_generate_uuid4(), false );
		$url = $supported ? get_permalink( $post ) : false;
		$file = self::page_file( $url );
		$public = 'publish' === $new && '' === $post->post_password;
		// Keep a working copy until store() replaces it, but never serve a retired URL.
		if ( $previous && $previous[0] && $previous[0] !== $file )
			self::remove_page( $previous[0], $previous[1] );
		if ( ! $supported ) return;
		if ( $file && $public ) self::queue( array( 'url'=>$url ) );
		elseif ( $file ) self::remove_page( $file, $post->post_type );
	}
}
