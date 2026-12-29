<?php
// CLI only. Use a disposable WP install with TK_SEO_DISPOSABLE defined in wp-config.php.
use TinkerValley\Kit\SEO;
use TinkerValley\Kit\SEO_Admin;
if ( PHP_SAPI !== 'cli' || ! getenv( 'TK_SEO_TEST_WP' ) ) exit( "Set TK_SEO_TEST_WP to a disposable WordPress root.\n" );
define( 'WP_ADMIN', true );
$_SERVER['HTTP_HOST'] = 'seo.test';
$_SERVER['REQUEST_URI'] = '/';
require getenv( 'TK_SEO_TEST_WP' ) . '/wp-load.php';
if ( ! defined( 'TK_SEO_DISPOSABLE' ) || ! TK_SEO_DISPOSABLE ) exit( 1 );
require_once ABSPATH . 'wp-admin/includes/admin.php';
function verify_seo( $ok, $message ) {
	if ( ! $ok ) throw new Exception( $message );
}
wp_set_current_user( 1 );
if ( ! is_plugin_active( 'tinkerkit/tinkerkit.php' ) ) {
	verify_seo( ! is_wp_error( activate_plugin( 'tinkerkit/tinkerkit.php' ) ), 'Activation' );
	SEO::init();
}
update_option( 'blog_public', 1 );
update_option( SEO::OPTION, array( 'enabled'=>true, 'separator'=>'|', 'noindex'=>array( 'post' ), 'google'=>'G-TEST' ) );
if ( ! has_action( 'wp_head', array( SEO::class, 'head' ) ) ) SEO::register();
$ids = array();
foreach ( array( 'Front','About','Contact','Sample' ) as $name ) {
	$ids[] = wp_insert_post( array( 'post_title'=>$name, 'post_status'=>'publish', 'post_type'=>'Sample' === $name ? 'post' : 'page' ) );
}
update_option( 'page_on_front', $ids[0] );
update_option( 'show_on_front', 'page' );
function seo_save( $data ) {
	$_POST = wp_slash( $data );
	$_REQUEST['_wpnonce'] = wp_create_nonce( 'tk_seo_' . $data['tab'] );
	$stop = static function () { throw new Exception( 'Saved' ); };
	add_filter( 'wp_redirect', $stop );
	try { SEO_Admin::save(); } catch ( Exception $e ) {
		if ( 'Saved' !== $e->getMessage() ) throw $e;
	} finally { remove_filter( 'wp_redirect', $stop ); }
}
$rows = array();
foreach ( array_slice( $ids, 0, 2 ) as $id ) {
	$rows[$id] = array( 'original'=>md5( wp_json_encode( array( '', '', 0 ) ) ), 'title'=>'Custom & safe', 'description'=>'Same description', 'image'=>0 );
}
wp_mkdir_p( WP_CONTENT_DIR.'/tinkerkit' );
update_option( 'tvkit_performance', array( 'cache'=>true ) );
delete_option( 'tvkit_cache_state' );
seo_save( array( 'tab'=>'bulk', 'rows'=>$rows ) );
verify_seo( isset( get_option( 'tvkit_cache_state' )['pending'][get_permalink( $ids[1] )] ), 'Refresh changed page' );
seo_save( array( 'tab'=>'analytics', 'google'=>'G-TEST', 'plausible'=>'https://plausible.io/js/pa-TEST.js' ) );
verify_seo( isset( get_option( 'tvkit_cache_state' )['pending'][get_permalink( $ids[2] )] ), 'Refresh site' );
update_option( 'tvkit_performance', array( 'cache'=>false ) );
verify_seo( SEO::fields( SEO::front_id() )['title'] === 'Custom & safe', 'Shared homepage values' );
foreach ( SEO_Admin::TABS as $tab=>$name ) {
	$_GET = array( 'tab'=>$tab );
	ob_start();
	SEO_Admin::render();
	$html = ob_get_clean();
	verify_seo( strpos( $html, '<h2>'.$name.'</h2>' ) !== false, $tab );
	if ( 'overview' === $tab ) {
		verify_seo( strpos( $html, 'gap=duplicate' ) !== false, 'Duplicate link' );
		verify_seo( strpos( $html, 'type=post' ) === false, 'Excluded type' );
	}
}
$_GET = array( 'tab'=>'bulk', 'gap'=>'duplicate' );
ob_start();
SEO_Admin::render();
$html = ob_get_clean();
verify_seo( strpos( $html, 'rows['.$ids[1].']' ) !== false && strpos( $html, 'rows['.$ids[2].']' ) === false, 'Duplicate drilldown' );
$_GET = array();
query_posts( array( 'page_id'=>$ids[0] ) );
verify_seo( is_front_page(), 'Static front page' );
ob_start();
SEO::head();
$markup = ob_get_clean();
verify_seo( substr_count( $markup, 'name="description"' ) === 1 && strpos( $markup, 'og:title' ) !== false, 'Social output' );
verify_seo( false !== strpos( wp_get_document_title(), 'Custom &amp; safe' ), 'Title' );
$GLOBALS['post'] = get_post( $ids[1] );
query_posts( array( 'p'=>$ids[3] ) );
verify_seo( ! empty( apply_filters( 'wp_robots', array() )['noindex'] ), 'Noindex' );
verify_seo( ! isset( apply_filters( 'wp_sitemaps_post_types', get_post_types( array(), 'objects' ) )['post'] ), 'Sitemap' );
wp_set_current_user( 0 );
ob_start();
SEO::analytics();
$scripts = ob_get_clean();
verify_seo( strpos( $scripts, 'G-TEST' ) !== false && strpos( $scripts, 'pa-TEST.js' ) !== false, 'Analytics' );
$images = array();
foreach ( array( 'default','featured','custom' ) as $label ) {
	$images[$label] = wp_insert_attachment( array( 'post_title'=>$label, 'post_mime_type'=>'image/png', 'guid'=>'https://seo.test/'.$label.'.png', 'post_status'=>'inherit' ) );
	update_post_meta( $images[$label], '_wp_attached_file', $label.'.png' );
}
update_option( SEO::OPTION, array( 'image'=>$images['default'], 'google'=>'G-TEST' ) );
verify_seo( false !== strpos( SEO::image_url( $ids[1], 0 ), '/default.png' ), 'Default image' );
update_post_meta( $ids[1], '_thumbnail_id', $images['featured'] );
verify_seo( false !== strpos( SEO::image_url( $ids[1], 0 ), '/featured.png' ), 'Featured image' );
verify_seo( false !== strpos( SEO::image_url( $ids[1], $images['custom'] ), '/custom.png' ), 'Manual override' );
update_option( 'blog_public', 0 );
ob_start();
SEO::analytics();
verify_seo( '' === ob_get_clean(), 'Privacy' );
update_option( 'blog_public', 1 );
update_option( SEO::OPTION, array( 'enabled'=>true, 'noindex'=>array( 'post' ) ) );
echo "SEO integration checks passed.\n";
