<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Rewrites {
	public static function rules( $s ) {
		$host = preg_quote( wp_parse_url( home_url(), PHP_URL_HOST ), '#' );
		$scheme = 'https' === wp_parse_url( home_url(), PHP_URL_SCHEME ) ? 'on' : 'off';
		$root = 'wp-content/tinkerkit';
		$out = '';
		if ( $s['cache'] ) {
			$query = self::query_rule( $s['params'] ?? '' );
			$cookie = "\nRewriteCond %{HTTP:Cookie} ^$";
			if ( ! empty( $s['analytics'] ) ) {
				$pair = '(?:_ga(?:_[A-Z0-9]+)?|_gid)=[A-Za-z0-9.$_-]+';
				$cookie = "\nRewriteCond %{HTTP:Cookie} ^(?:$pair(?:;[[:blank:]]*$pair)*)?$";
			}
			$out .= <<<RULES
# BEGIN TinkerKit Cache
<IfModule mod_headers.c>
Header set X-TinkerKit-Cache "HIT" "expr=%{REQUEST_FILENAME} =~ m#/$root/cache/(?:[a-zA-Z0-9_-]+/)*index\.html(?:\.gz)?$#"
Header set Content-Type "text/html; charset=UTF-8" "expr=%{REQUEST_FILENAME} =~ m#/$root/cache/(?:[a-zA-Z0-9_-]+/)*index\.html\.gz$#"
Header set Content-Encoding "gzip" "expr=%{REQUEST_FILENAME} =~ m#/$root/cache/(?:[a-zA-Z0-9_-]+/)*index\.html\.gz$#"
Header merge Vary "Accept-Encoding" "expr=%{REQUEST_FILENAME} =~ m#/$root/cache/(?:[a-zA-Z0-9_-]+/)*index\.html(?:\.gz)?$#"
</IfModule>
<FilesMatch "index\.html\.gz$">
SetEnv no-gzip 1
</FilesMatch>
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteRule ^wp-content/tinkerkit/cache(?:/|$) - [F,NC]
RewriteCond %{REQUEST_METHOD} ^(GET|HEAD)$
RewriteCond %{HTTP_HOST} ^{$host}$ [NC]
RewriteCond %{HTTPS} ^{$scheme}$
{$query}{$cookie}
RewriteCond %{HTTP:Authorization} ^$
RewriteCond %{HTTP:X-TinkerKit-Warm} ^$
RewriteCond %{DOCUMENT_ROOT}/{$root}/cache.enabled -f
RewriteRule ^((?:[a-zA-Z0-9_-]+/)*)$ - [E=TK_CACHE:/$1]
RewriteCond %{ENV:TK_CACHE} ^/
RewriteCond %{HTTP:Accept-Encoding} gzip [NC]
RewriteCond %{DOCUMENT_ROOT}/{$root}/cache%{ENV:TK_CACHE}index.html.gz -f
RewriteRule ^ {$root}/cache%{ENV:TK_CACHE}index.html.gz [END,E=no-gzip:1]
RewriteCond %{ENV:TK_CACHE} ^/
RewriteCond %{DOCUMENT_ROOT}/{$root}/cache%{ENV:TK_CACHE}index.html -f
RewriteRule ^ {$root}/cache%{ENV:TK_CACHE}index.html [END]
</IfModule>
# END TinkerKit Cache

RULES;
		}
		if ( $s['images'] ) {
			$out .= "# BEGIN TinkerKit Images\n<IfModule mod_mime.c>\nAddType image/avif .avif\nAddType image/webp .webp\n</IfModule>\n";
			$out .= "<IfModule mod_headers.c>\n<FilesMatch \"(?i)\\.(jpe?g|png|avif|webp)$\">\nHeader merge Vary Accept\n</FilesMatch>\n</IfModule>\n";
			$out .= <<<RULES
<IfModule mod_headers.c>
Header set X-TinkerKit-Image "AVIF" "expr=%{REQUEST_FILENAME} =~ m#/wp-content/uploads/.+\.(?:jpe?g|png)\.avif$#"
Header set X-TinkerKit-Image "WebP" "expr=%{REQUEST_FILENAME} =~ m#/wp-content/uploads/.+\.(?:jpe?g|png)\.webp$#"
</IfModule>

RULES;
			$out .= "<IfModule mod_rewrite.c>\nRewriteEngine On\n";
			foreach ( array( 'avif', 'webp' ) as $type ) {
				if ( ! $s[$type] ) continue;
				$out .= <<<RULES
RewriteCond %{HTTP_ACCEPT} image/{$type} [NC]
RewriteCond %{REQUEST_FILENAME} -f
RewriteCond %{DOCUMENT_ROOT}/{$root}/images.enabled -f
RewriteCond %{DOCUMENT_ROOT}/wp-content/uploads/$1.{$type} -f
RewriteRule ^wp-content/uploads/((?:[\w-]+/)*[\w.-]+\.(?:jpe?g|png))$ wp-content/uploads/$1.{$type} [END,NC]

RULES;
			}
			$out .= "</IfModule>\n# END TinkerKit Images\n";
		}
		return $out;
	}

	private static function param_names( $text ) {
		$names = array();
		foreach ( explode( "\n", (string) $text ) as $line ) {
			$name = trim( $line );
			if ( preg_match( '/^[A-Za-z0-9_-]{1,64}$/D', $name ) ) $names[$name] = $name;
		}
		uasort( $names, static function ( $a, $b ) { return strlen( $b ) <=> strlen( $a ); } );
		return array_values( $names );
	}

	// Empty query strings pass. A listed name may repeat. Any other parameter misses.
	private static function query_rule( $text ) {
		$names = self::param_names( $text );
		if ( ! $names ) return 'RewriteCond %{QUERY_STRING} ^$';
		$alt = implode( '|', array_map( static function ( $name ) { return preg_quote( $name, '#' ); }, $names ) );
		return 'RewriteCond %{QUERY_STRING} ^(?:(?:' . $alt . ')(?:=[^&]*)?(?:&(?:' . $alt . ')(?:=[^&]*)?)*)?$';
	}

	public static function merge_rules( $original, $rules ) {
		foreach ( array( 'Cache', 'Images' ) as $name ) {
			$begin = "# BEGIN TinkerKit $name";
			$end = "# END TinkerKit $name";
			if ( false === strpos( $original, $begin ) && false === strpos( $original, $end ) ) continue;
			if ( substr_count( $original, $begin ) !== 1 || substr_count( $original, $end ) !== 1 ) return false;
			$original = preg_replace( "/^$begin\r?\n(?:^(?!# (?:BEGIN|END) ).*\n)*^$end\r?(\n|$)/m", '', $original, 1, $count );
			if ( ! $count ) return false;
		}
		return $rules . $original;
	}

	private static function install_rules( $s ) {
		$rules = self::rules( $s );
		$file = ABSPATH . '.htaccess';
		if ( ! $rules && ! file_exists( $file ) ) return;
		if ( $rules && ( is_multisite() || wp_parse_url( home_url(), PHP_URL_PATH ) && '/' !== wp_parse_url( home_url(), PHP_URL_PATH )
			|| realpath( $_SERVER['DOCUMENT_ROOT'] ?? '' ) !== realpath( ABSPATH )
			|| realpath( WP_CONTENT_DIR ) !== realpath( ABSPATH . 'wp-content' )
			|| ( $s['images'] && wp_get_upload_dir()['basedir'] !== WP_CONTENT_DIR . '/uploads' )
			|| ( $s['cache'] && '/' !== substr( get_option( 'permalink_structure' ), -1 ) ) ) ) {
			throw new \RuntimeException( 'Requires single-site WordPress at the document root, standard wp-content/uploads and trailing-slash pretty permalinks for caching.' );
		}
		if ( is_link( $file ) || ! ( $handle = @fopen( $file, 'c+' ) ) ) throw new \RuntimeException( 'Cannot edit .htaccess. Check permissions.' );
		try {
			if ( ! flock( $handle, LOCK_EX ) ) throw new \RuntimeException( 'Could not lock .htaccess.' );
			$old = stream_get_contents( $handle );
			if ( false === $old || false === ( $new = self::merge_rules( $old, $rules ) ) ) throw new \RuntimeException( 'Check existing TinkerKit markers in .htaccess.' );
			if ( $new === $old ) return;
			$tmp = @tempnam( ABSPATH, '.tk-' );
			if ( ! $tmp || dirname( $tmp ) !== realpath( ABSPATH ) || file_put_contents( $tmp, $new ) !== strlen( $new )
				|| ! chmod( $tmp, fileperms( $file ) & 0777 ) || ! rename( $tmp, $file ) ) {
				if ( $tmp && is_file( $tmp ) ) unlink( $tmp );
				throw new \RuntimeException( 'Cannot replace .htaccess safely. Original preserved.' );
			}
		} finally { fclose( $handle ); }
	}
}
