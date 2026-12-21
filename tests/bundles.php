<?php
namespace TinkerValley\Kit;
define( 'ABSPATH', __DIR__ );
const PLUGIN_FILE = __DIR__ . '/../tinkerkit/tinkerkit.php';
const VERSION = 'test';
function add_action() {}
function is_admin() { return false; }
function conflicting_plugin() { return false; }
function canvas() { return false; }
function builder() { return false; }
function plugin_dir_url() { return '/tk/'; }
function wp_scripts() { return $GLOBALS['js']; }
function wp_styles() { return $GLOBALS['css']; }
function wp_json_encode( $v ) { return json_encode( $v ); }
function get_option() { return array( 'bundle_js'=>true, 'bundle_css'=>true ); }
function wp_register_script( $handle, $src, $deps ) {
	wp_scripts()->registered[$handle] = (object) compact( 'src','deps' );
	return true;
}
function wp_register_style( $handle, $src ) {
	wp_styles()->registered[$handle] = (object) compact( 'src' );
	return true;
}
function wp_add_inline_script( $handle, $code ) { wp_scripts()->registered[$handle]->extra['before'][] = $code; }
function check( $ok ) { if ( ! $ok ) throw new \Exception( 'Bundle failure on line ' . debug_backtrace()[0]['line'] ); }
require __DIR__ . '/../tinkerkit/includes/performance.php';
require __DIR__ . '/../tinkerkit/includes/bundles.php';
foreach ( array( true,false ) as $external ) {
	$js = (object) array( 'registered'=>array(), 'done'=>array() );
	$css = clone $js;
	foreach ( array( 'forms','effects','runtime' ) as $name ) {
		$handle = 'tvkit-' . $name;
		$js->registered[$handle] = (object) array( 'src'=>"/tk/assets/$name.js", 'deps'=>array(), 'extra'=>array( 'group'=>1 ) );
		if ( 'runtime' !== $name ) $css->registered[$handle] = (object) array( 'src'=>"/tk/assets/$name.css", 'deps'=>array(), 'extra'=>array(), 'args'=>'all' );
	}
	foreach ( array( 'gsap','ScrollTrigger','SplitText','Flip' ) as $name ) {
		$handle = 'gsap' === $name ? $name : 'gsap-' . strtolower( $name );
		$js->registered[$handle] = (object) array( 'src'=>"/tk/vendor/gsap/$name.min.js", 'deps'=>array(), 'extra'=>array() );
	}
	$js->queue = array_keys( $js->registered );
	$css->queue = array_keys( $css->registered );
	if ( $external ) $js->registered['gsap']->src = '/other/gsap.js';
	wp_add_inline_script( 'tvkit-runtime', 'window.TVGSAP_CONFIG=[];' );
	bundle_assets();
	check( false === $css->registered['tvkit-forms']->src && isset( $css->registered['tvkit-bundle'] ) );
	if ( $external ) {
		check( ! isset( $js->registered['tvkit-bundle'] ) && '/other/gsap.js' === $js->registered['gsap']->src );
		continue;
	}
	check( false === $js->registered['tvkit-runtime']->src && false === $js->registered['gsap-flip']->src );
	check( '/tk/assets/dist/tinkerkit-gsap.min.js' === $js->registered['gsap']->src );
	check( array( 'gsap' ) === $js->registered['tvkit-bundle']->deps );
	$code = $js->registered['tvkit-bundle']->extra['before'][0];
	check( false !== strpos( $code, 'TVGSAP_CONFIG' ) && false === strpos( $code, 'prefetch' ) );
}
echo "Bundle checks passed.\n";
