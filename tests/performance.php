<?php
use TinkerValley\Kit\Performance as P;
define( 'ABSPATH', __DIR__ . '/' );
define( 'WP_CONTENT_DIR', sys_get_temp_dir() . '/tk-' . uniqid() );
require __DIR__ . '/../tinkerkit/includes/performance.php';
function home_url( $path = '' ) { return 'https://example.test' . $path; }
function wp_parse_url( $url, $key ) { return parse_url( $url, $key ); }
function get_option( $key, $default = null ) { return P::OPTION === $key ? ( $GLOBALS['options'] ?? array( 'exclude'=>"/members/\n/private" ) ) : ( $GLOBALS['written'][$key] ?? $default ); }
function size_format( $bytes ) { return "$bytes B"; }
function get_transient() { return false; }
function set_transient() {}
function delete_transient() {}
function wp_next_scheduled( $hook, $args = array() ) { return $GLOBALS['tasks'][$hook][serialize( $args )] ?? false; }
function wp_schedule_single_event( $time, $hook, $args = array() ) { $GLOBALS['tasks'][$hook][serialize( $args )] = $time; }
function wp_date() { return 'now'; }
function get_post_meta( $id, $key, $single ) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function update_post_meta( $id, $key, $value ) { $GLOBALS['meta'][$id][$key] = $value; }
function get_post_mime_type() { return 'image/jpeg'; }
function trailingslashit( $url ) { return rtrim( $url, '/' ) . '/'; }
function test_tk( $value ) { if ( ! $value ) throw new Exception( 'Failed at ' . debug_backtrace()[0]['line'] ); }
$s = P::config();
test_tk( ! $s['bundle_js'] && ! $s['bundle_css'] && '' === P::rules( $s ) );
$assets = array( 'gzip'=>true, 'browser_cache'=>true ) + $s;
$headers = P::rules( $assets );
test_tk( false !== strpos( $headers, 'AddOutputFilterByType DEFLATE' ) );
test_tk( false !== strpos( $headers, 'ExpiresByType text/css A2592000' ) );
test_tk( false !== strpos( $headers, 'ExpiresByType image/avif A31536000' ) );
test_tk( false === strpos( $headers, 'ExpiresByType text/html' ) );
$assets['expires'] = array( 'CSS'=>array( 'value'=>2,'unit'=>'hours' ), 'Video'=>array( 'value'=>0 ) );
test_tk( false !== strpos( P::rules( $assets ), 'text/css A7200' ) && false === strpos( P::rules( $assets ), 'video/mp4' ) );
$assets['expires']['CSS']['unit'] = 'bogus';
try { P::rules( $assets ); test_tk( false ); } catch ( RuntimeException $expected ) {}
test_tk( ! $s['cache'] && ! $s['images'] && ! $s['refresh'] && ! $s['analytics'] && '' === $s['params'] );
$s['cache'] = $s['images'] = true;
$rules = P::rules( $s );
test_tk( strpos( $rules, 'index.html.gz' ) !== false && strpos( $rules, 'TK_CACHE' ) !== false );
test_tk( false !== strpos( $rules, "RewriteCond %{HTTPS} ^on$\nRewriteCond %{QUERY_STRING} ^$\nRewriteCond %{HTTP:Cookie} ^$" ) );
$analytics = $s;
$analytics['analytics'] = true;
test_tk( preg_match( '/RewriteCond %{HTTP:Cookie} (\S+)/', P::rules( $analytics ), $m ) === 1 );
foreach ( array( '', '_ga=GA1.2', '_ga=123; _gid=456', '_ga_ABC=GS2.3$abc' ) as $cookie ) test_tk( preg_match( '#' . $m[1] . '#D', $cookie ) === 1 );
foreach ( array( 'PHPSESSID=abc','wordpress_logged_in_abc=1','_ga=1; wp_woocommerce_session_test=abc','wp-postpass_test=abc' ) as $cookie ) test_tk( preg_match( '#' . $m[1] . '#D', $cookie ) === 0 );
$strict = $s;
$strict['cookies'] = false;
$strict['params'] = "utm_source\nfbclid";
$rules = P::rules( $strict );
test_tk( false !== strpos( $rules, "RewriteCond %{HTTPS} ^on$\nRewriteCond %{QUERY_STRING}" ) );
test_tk( false !== strpos( $rules, "RewriteCond %{HTTP:Cookie} ^$\nRewriteCond %{HTTP:Authorization}" ) );
test_tk( preg_match( '/RewriteCond %{QUERY_STRING} (\S+)/', $rules, $m ) === 1 );
$pattern = '#' . $m[1] . '#D';
foreach ( array( '', 'utm_source=a', 'fbclid=1', 'utm_source=a&fbclid=b', 'fbclid=&utm_source=x' ) as $q )
	test_tk( preg_match( $pattern, $q ) === 1 );
foreach ( array( 'gclid=1', 'utm_source=a&gclid=1', 'utm_sourcex=1', 'xutm_source=1' ) as $q )
	test_tk( preg_match( $pattern, $q ) === 0 );
test_tk( strpos( $rules, 'uploads/$1.avif' ) < strpos( $rules, 'uploads/$1.webp' ) );
$custom = "# Custom\n# BEGIN WordPress\nRewriteEngine On\n# END WordPress\n";
$installed = P::merge_rules( $custom, $rules );
test_tk( P::merge_rules( $headers . $installed, $rules ) === $installed );
test_tk( P::merge_rules( $headers . $installed, '' ) === $custom );
test_tk( P::merge_rules( $headers . $installed, $headers . $rules ) === $headers . $installed );
test_tk( $installed === $rules . $custom );
test_tk( P::merge_rules( $installed, $rules ) === $installed );
test_tk( P::merge_rules( $installed, '' ) === $custom );
test_tk( false === P::merge_rules( "# BEGIN TinkerKit Cache\n" . $custom, '' ) );
test_tk( P::page_file( home_url() . '/products/item-1/' ) === WP_CONTENT_DIR . '/tinkerkit/cache/products/item-1/index.html' );
foreach ( array( '/members/abc/', '/private/', '/../foo/', '/foo%2Fbar/', '/wp-admin/', '/cart/', '/foo/?x=1', '.invalid/foo/' ) as $bad )
	test_tk( ! P::page_file( home_url() . $bad ) );
$options = array( 'params'=>"utm_source\nfbclid" );
test_tk( P::page_file( home_url() . '/?utm_source=a&fbclid=b' ) === WP_CONTENT_DIR . '/tinkerkit/cache/index.html' );
test_tk( P::page_file( home_url() . '/products/?utm_source=a' ) === WP_CONTENT_DIR . '/tinkerkit/cache/products/index.html' );
test_tk( ! P::page_file( home_url() . '/?utm_source=a&gclid=1' ) );
unset( $options );
function wp_safe_remote_get() {
	if ( ! empty( $GLOBALS['timeout'] ) ) return new class {
		function get_error_message() { return 'cURL error 28: Failed to connect'; }
	};
	return array();
}
function is_wp_error( $v ) { return is_object( $v ) && method_exists( $v, 'get_error_message' ); }
function wp_remote_retrieve_header( $r, $key ) { return $GLOBALS['headers'][$key] ?? ''; }
function wp_remote_retrieve_body() { return $GLOBALS['body'] ?? '<html>Guest</html>'; }
function wp_remote_retrieve_response_code() { return $GLOBALS['code'] ?? 200; }
function wp_cache_delete() {}
if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
	class WP_HTML_Tag_Processor {
		private $tags;
		private $index = -1;
		function __construct( $html ) {
			$doc = new DOMDocument();
			$doc->loadHTML( $html );
			$this->tags = $doc->getElementsByTagName( '*' );
		}
		function next_tag() { return ++$this->index < $this->tags->length; }
		function get_attribute( $name ) { return $this->tags->item( $this->index )->getAttribute( $name ); }
	}
}
function wp_mkdir_p( $dir ) { return is_dir( $dir ) || mkdir( $dir, 0755, true ); }
function wp_get_upload_dir() { return array( 'basedir'=>WP_CONTENT_DIR . '/uploads' ); }
$headers = array( 'content-type'=>'text/html', 'x-tinkerkit-public'=>'yes' );
$root = WP_CONTENT_DIR . '/tinkerkit';
wp_mkdir_p( $root );
touch( $root . '/cache.enabled' );
$url = home_url() . '/';
$guest = '<html><style>#wpadminbar{display:none}</style><script>window.config={"exclude":".no-transition, #wpadminbar"};</script><div data-id="wpadminbar"></div></html>';
$body = $guest;
test_tk( 'cached' === P::warm( $url ) );
foreach ( array( '<div class="bar" id="wpadminbar"></div>', "<div ID = 'wpadminbar'></div>", '<div id=wpadminbar></div>', '<input name="_wpnonce">', '<input name="post_password">' ) as $protected ) {
	$body = str_replace( '</html>', $protected . '</html>', $guest );
	test_tk( 'skipped' === P::warm( $url, $reason ) && file_get_contents( P::page_file( $url ) ) === $guest );
}
unset( $body );
test_tk( 'cached' === P::warm( $url ) );
test_tk( file_get_contents( P::page_file( $url ) ) === wp_remote_retrieve_body() );
test_tk( gzdecode( file_get_contents( P::page_file( $url ) . '.gz' ) ) === wp_remote_retrieve_body() );
$options = array( 'cookies'=>true, 'analytics'=>true );
foreach ( array( 'set-cookie'=>'session=1', 'vary'=>'Cookie', 'cache-control'=>'no-store, no-cache, must-revalidate', 'x-tinkerkit-session'=>'yes' ) as $key=>$value ) {
	$old = $headers;
	$headers[$key] = $value;
	test_tk( 'skipped' === P::warm( $url ) );
	$headers = $old;
}
$options = array( 'cookies'=>false );
foreach ( array( 'set-cookie'=>'session=1', 'vary'=>'Cookie', 'cache-control'=>'no-store' ) as $key=>$value ) {
	$old = $headers;
	$headers[$key] = $value;
	test_tk( 'skipped' === P::warm( $url ) && file_get_contents( P::page_file( $url ) ) === wp_remote_retrieve_body() );
	$headers = $old;
}
unset( $options );
foreach ( array( 'vary'=>'User-Agent', 'x-tinkerkit-public'=>'' ) as $key=>$value ) {
	$old = $headers;
	$headers[$key] = $value;
	test_tk( 'skipped' === P::warm( $url ) && file_get_contents( P::page_file( $url ) ) === wp_remote_retrieve_body() );
	$headers = $old;
}
$options = array( 'cache'=>true );
foreach ( array( '/', '/', '/example/', '/login/' ) as $path ) P::preload( array( 'url'=>home_url() . $path ) );
test_tk( 3 === P::status( 'cache' )['pending'] );
P::cache_batch( 1 );
$snapshot = P::status( 'cache' );
test_tk( 1 === $snapshot['disk'] && 1 === $snapshot['success'] && 2 === $snapshot['pending'] );
$code = 503;
P::cache_batch();
$snapshot = P::status( 'cache' );
test_tk( 3 === $snapshot['done'] && ! $snapshot['running'] && 1 === $snapshot['failed'] && 1 === $snapshot['skipped'] );
test_tk( 'HTTP 503' === $snapshot['log'][1]['reason'] && '/example/' === $snapshot['log'][1]['item'] );
$timeout = true;
P::preload( array( 'url'=>$url ) );
P::cache_batch( 1 );
test_tk( 1 === P::status( 'cache' )['pending'] && 0 === P::status( 'cache' )['failed'] );
P::cache_batch( 1 );
test_tk( 0 === P::status( 'cache' )['pending'] && 1 === P::status( 'cache' )['failed'] );
$timeout = false;
$code = 200;
$test_types = array( (object) array( 'name'=>'post', 'labels'=>(object) array( 'name'=>'Posts' ) ) );
$article = (object) array( 'ID'=>42, 'post_type'=>'post', 'post_status'=>'publish', 'post_password'=>'', 'url'=>home_url( '/article/' ) );
$article_file = P::page_file( $article->url );
P::changed( 'publish', 'draft', $article );
test_tk( 1 === P::status( 'cache' )['pending'] );
P::cache_batch();
$body = '<html>Updated</html>';
foreach ( array( 503, 200 ) as $code ) {
	P::before_update( 42 );
	P::changed( 'publish', 'publish', $article );
	test_tk( 1 === P::status( 'cache' )['pending'] && '<html>Guest</html>' === file_get_contents( $article_file ) );
	P::cache_batch();
	$expected = 200 === $code ? $body : '<html>Guest</html>';
	test_tk( $expected === file_get_contents( $article_file ) && $expected === gzdecode( file_get_contents( $article_file . '.gz' ) ) );
}
P::before_update( 42 );
$article->url = home_url( '/renamed/' );
P::changed( 'publish', 'publish', $article );
test_tk( ! file_exists( $article_file ) && ! file_exists( $article_file . '.gz' ) );
rmdir( dirname( $article_file ) );
P::cache_batch();
$article_file = P::page_file( $article->url );
test_tk( $body === file_get_contents( $article_file ) );
foreach ( array( 'publish', 'private', 'deleted' ) as $status ) {
	if ( 'deleted' !== $status ) P::before_update( 42 );
	$article->post_password = 'publish' === $status ? 'protected' : '';
	P::changed( $status, 'publish', $article );
	test_tk( ! file_exists( $article_file ) && ! file_exists( $article_file . '.gz' ) && ! P::status( 'cache' )['pending'] );
	if ( 'deleted' !== $status ) {
		$article->post_password = '';
		P::changed( 'publish', $status, $article );
		P::cache_batch();
		test_tk( is_file( $article_file ) );
	}
}
rmdir( dirname( $article_file ) );
// Non-public sources refresh only their public dependency, once per pending URL.
$test_types[] = (object) array( 'name'=>'antaris_class', 'labels'=>(object) array( 'name'=>'Classes' ) );
$test_types[] = (object) array( 'name'=>'antaris_session', 'labels'=>(object) array( 'name'=>'Sessions' ) );
$options['rules'] = array( array( 'event'=>'change', 'source'=>array( 'antaris_class','antaris_session' ), 'action'=>'page', 'page'=>99 ) );
ob_start();
P::render( 'cache' );
$markup = ob_get_clean();
test_tk( false !== strpos( $markup, 'rules[0][source][]' ) && false !== strpos( $markup, 'Classes (antaris_class)' ) );
test_tk( false === strpos( $markup, '<option value="antaris_class"' ) );
$article->post_type = 'unrelated';
P::changed( 'publish', 'publish', $article );
test_tk( ! P::status( 'cache' )['pending'] );
foreach ( array( 'antaris_class'=>'publish', 'antaris_session'=>'private' ) as $source=>$status ) {
	$article->post_type = $source;
	P::changed( $status, $status, $article );
	P::changed( $status, $status, $article );
	test_tk( array_keys( get_option( 'tvkit_cache_state' )['pending'] ) === array( home_url( '/' ) ) );
	P::cache_batch();
}
$options['rules'][0]['source'] = 'antaris_session';
P::changed( 'deleted', 'private', $article );
test_tk( 1 === P::status( 'cache' )['pending'] );
P::cache_batch();
unset( $options['rules'] );
unset( $test_types, $article, $body );
wp_mkdir_p( WP_CONTENT_DIR . '/uploads/2026' );
file_put_contents( WP_CONTENT_DIR . '/uploads/2026/photo.jpg.avif', 'avif' );
file_put_contents( WP_CONTENT_DIR . '/uploads/2026/photo.jpg.webp', 'webp' );
$options = array( 'cache'=>true, 'images'=>true, 'embed'=>true, 'avif'=>true, 'webp'=>true );
$body = '<html><head><link rel="preload" as="image" href="https://example.test/wp-content/uploads/2026/photo.jpg"></head><style>#a{background-image:url("https://example.test/wp-content/uploads/2026/photo.jpg")}#b{background-image:url("https://example.test/wp-content/uploads/2026/missing.jpg")}</style><body><img src="/wp-content/uploads/2026/photo.jpg" srcset="/wp-content/uploads/2026/photo.jpg 100w"></body></html>';
test_tk( 'cached' === P::warm( $url ) );
$stored = file_get_contents( P::page_file( $url ) );
test_tk( false !== strpos( $stored, 'background-image:url("https://example.test/wp-content/uploads/2026/photo.jpg");background-image:image-set(' ) );
test_tk( false !== strpos( $stored, 'url("https://example.test/wp-content/uploads/2026/photo.jpg.avif") type("image/avif")' ) );
test_tk( false !== strpos( $stored, 'url("https://example.test/wp-content/uploads/2026/photo.jpg.webp") type("image/webp")' ) );
test_tk( false !== strpos( $stored, 'missing.jpg")}' ) && false === strpos( $stored, 'missing.jpg.avif' ) );
test_tk( false !== strpos( $stored, '<picture><source type="image/avif" srcset="/wp-content/uploads/2026/photo.jpg.avif 100w"><source type="image/webp" srcset="/wp-content/uploads/2026/photo.jpg.webp 100w"><img ' ) );
test_tk( false !== strpos( $stored, 'href="https://example.test/wp-content/uploads/2026/photo.jpg.avif" type="image/avif"' ) );
test_tk( gzdecode( file_get_contents( P::page_file( $url ) . '.gz' ) ) === $stored );
$options['embed'] = false;
test_tk( 'cached' === P::warm( $url ) && file_get_contents( P::page_file( $url ) ) === $body );
unset( $body );
foreach ( array( 'avif', 'webp' ) as $ext ) unlink( WP_CONTENT_DIR . '/uploads/2026/photo.jpg.' . $ext );
$options = array( 'cache'=>true );
function current_user_can() { return true; }
function is_admin() { return false; }
function is_preview() { return false; }
function is_404() { return false; }
function wp_unslash( $v ) { return $v; }
function check_ajax_referer() {}
function wp_send_json_success( $message ) { throw new Exception( $message ); }
$bar = new class {
	public $nodes = array();
	function add_node( $node ) { $this->nodes[$node['id']] = $node; }
};
$_SERVER['REQUEST_URI'] = '/products/?ref=test';
P::toolbar( $bar );
test_tk( 8 === count( $bar->nodes ) && home_url() . '/products/' === $bar->nodes['tvkit-page-refresh']['meta']['title'] );
$_POST = array( 'op'=>'refresh', 'scope'=>'page', 'url'=>$url );
try { P::toolbar_action(); } catch ( Exception $e ) { test_tk( 'Cleared · preload queued' === $e->getMessage() ); }
test_tk( ! file_exists( P::page_file( $url ) ) && 1 === P::status( 'cache' )['pending'] );
$code = 200;
P::cache_batch( 1 );
test_tk( is_file( P::page_file( $url ) ) );
unlink( $root . '/worker.lock' );
unlink( $root . '/queue.lock' );
unlink( $root . '/cache/index.html' );
unlink( $root . '/cache/index.html.gz' );
unlink( $root . '/cache.enabled' );
rmdir( $root . '/cache' );
rmdir( $root );
// The upload directory is reused by the conversion checks below.
function is_multisite() { return false; }
function esc_url( $s ) { return $s; }
function esc_attr( $s ) { return htmlspecialchars( $s ); }
function esc_html( $s ) { return htmlspecialchars( $s ); }
function esc_textarea( $s ) { return $s; }
function admin_url( $s ) { return $s; }
function wp_nonce_field() {}
function submit_button() {}
function checked() { return ''; }
function selected() { return ''; }
function get_post_types( $args = array() ) {
	$types = $GLOBALS['test_types'] ?? array();
	return empty( $args['public'] ) ? $types : array_slice( $types, 0, 1 );
}
function is_post_type_viewable() { return true; }
function is_post_type_hierarchical() { return false; }
function get_post( $id ) { return $GLOBALS['article'] ?? null; }
function get_post_status( $id ) { return 99 === $id ? 'publish' : 'draft'; }
function get_permalink( $post ) { return 99 === $post ? home_url( '/' ) : $post->url; }
function get_pages() { return array(); }
function wp_image_editor_supports() { return ! empty( $GLOBALS['codec'] ); }
function get_attached_file( $id ) { return WP_CONTENT_DIR . '/uploads/2026/photo.jpg'; }
function wp_get_attachment_metadata( $id ) { return array( 'sizes'=>array( array( 'file'=>'photo-100.jpg' ) ) ); }
function wp_generate_uuid4() { return uniqid(); }
function wp_get_image_mime( $file ) { return 'image/' . pathinfo( $file, PATHINFO_EXTENSION ); }
function wp_get_image_editor() {
	return new class {
		function set_quality( $quality ) {}
		function save( $path, $mime ) {
			file_put_contents( $path, $mime );
			return array( 'path'=>$path );
		}
	};
}
function current_time() { return 'now'; }
function update_option( $key, $value ) { $GLOBALS['written'][$key] = $value; }
function wp_timezone_string() { return 'UTC'; }
foreach ( array( 'cron'=>'*/5 * * * *', 'cache'=>'tk-template', 'images'=>'WordPress editor' ) as $tab=>$needle ) {
	ob_start();
	P::render( $tab );
	$html = ob_get_clean();
	test_tk( false !== strpos( $html, $needle ) );
}
$wpdb = new class {
	public $posts = 'posts';
	function prepare( $q, ...$args ) { return $q; }
	function get_col() { return array( 1 ); }
	function get_var( $q ) { return strpos( $q, 'ID >' ) === false ? 1 : 0; }
};
$codec = true;
$options = array( 'images'=>true );
wp_mkdir_p( $root );
wp_mkdir_p( WP_CONTENT_DIR . '/uploads/2026' );
foreach ( P::image_paths( 1 ) as $file=>$dest ) file_put_contents( $file, 'source' );
file_put_contents( WP_CONTENT_DIR . '/uploads/2026/old.jpg.avif', 'old' );
wp_mkdir_p( $root . '/images/2026' );
file_put_contents( $root . '/images/2026/stale.jpg.avif', 'stale' );
for ( $i = 1; $i <= 4; ++$i ) {
	P::images( false, true );
	test_tk( $i === $written['tvkit_image_state']['converted'] );
	test_tk( ( $i < 4 ) === $written['tvkit_image_state']['running'] );
	if ( 1 === $i ) test_tk( is_file( WP_CONTENT_DIR . '/uploads/2026/old.jpg.avif' ) && is_file( $root . '/images/2026/stale.jpg.avif' ) );
}
test_tk( is_file( WP_CONTENT_DIR . '/uploads/2026/old.jpg.avif' ) && is_file( $root . '/images/2026/stale.jpg.avif' ) );
unlink( WP_CONTENT_DIR . '/uploads/2026/old.jpg.avif' );
unlink( $root . '/images/2026/stale.jpg.avif' );
test_tk( is_file( WP_CONTENT_DIR . '/uploads/2026/photo.jpg.avif' ) );
test_tk( 4 === $written['tvkit_image_state']['converted'] );
test_tk( 1 === P::status( 'images' )['done'] && 4 === P::status( 'images' )['success'] );
P::images( false );
test_tk( 4 === $written['tvkit_image_state']['skipped'] );
test_tk( 'Already up to date' === P::status( 'images' )['log'][0]['reason'] );
P::remove_images( 1 );
$written['tvkit_image_state'] = array( 'running'=>true,'current'=>'2026/photo.jpg.avif','id'=>0,'offset'=>0,'failed'=>0,'converted'=>0,'skipped'=>0 );
P::images( false );
test_tk( 1 === P::status( 'images' )['failed'] && 3 === P::status( 'images' )['success'] && ! P::status( 'images' )['running'] );
P::remove_images( 1 );
$options['upload'] = false;
P::convert_upload( 1 );
foreach ( P::image_paths( 1 ) as $dest ) test_tk( ! is_file( $dest . '.avif' ) );
$options['upload'] = true;
P::queue_upload( 10, 1, '_wp_attachment_metadata' );
test_tk( wp_next_scheduled( 'tvkit_convert_upload', array( 1, 0 ) ) > 0 );
P::convert_upload( 1 );
foreach ( P::image_paths( 1 ) as $dest ) test_tk( is_file( $dest . '.avif' ) && is_file( $dest . '.webp' ) );
$other = WP_CONTENT_DIR . '/uploads/2026/photo.jpg.webp';
file_put_contents( $other, 'other tool' );
P::remove_images( 1 );
test_tk( 'other tool' === file_get_contents( $other ) );
unlink( $other );
foreach ( P::image_paths( 1 ) as $file=>$dest ) {
	test_tk( ! file_exists( $dest . '.avif' ) && ! file_exists( $dest . '.webp' ) && 'source' === file_get_contents( $file ) );
	unlink( $file );
}
unlink( $root . '/images.lock' );
foreach ( array( '/uploads/2026','/uploads','/tinkerkit/images/2026','/tinkerkit/images','/tinkerkit','' ) as $dir ) if ( is_dir( WP_CONTENT_DIR . $dir ) ) rmdir( WP_CONTENT_DIR . $dir );
echo "Performance checks passed.\n";
