<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

// Keep the original handles as aliases so existing dependencies continue to resolve.
function bundle_assets() {
	if ( is_admin() || builder() || canvas() || conflicting_plugin() ) return;
	$s = Performance::config();
	if ( ! $s['bundle_js'] && ! $s['bundle_css'] ) return;
	$url = plugin_dir_url( PLUGIN_FILE );
	$dist = dirname( PLUGIN_FILE ) . '/assets/dist/';
	if ( $s['bundle_css'] && is_file( $dist . 'tinkerkit.min.css' ) ) {
		$styles = wp_styles();
		$handles = array_intersect( array( 'tvkit-forms','tvkit-effects','tvkit-sliders','tvkit-hotspots' ), $styles->queue );
		$combine = count( $handles ) > 1;
		foreach ( $handles as $handle ) {
			$item = $styles->registered[$handle] ?? null;
			if ( ! $item || $item->src !== $url . 'assets/' . substr( $handle, 6 ) . '.css' || $item->deps || $item->extra || $item->args !== 'all' ) $combine = false;
		}
		if ( $combine && wp_register_style( 'tvkit-bundle', $url . 'assets/dist/tinkerkit.min.css', array(), VERSION ) ) {
			foreach ( $handles as $handle ) {
				$styles->registered[$handle]->src = false;
				$styles->registered[$handle]->deps = array( 'tvkit-bundle' );
			}
		}
	}
	if ( ! $s['bundle_js'] || ! is_file( $dist . 'tinkerkit.min.js' ) ) return;
	$scripts = wp_scripts();
	$vendor = array( 'gsap'=>'gsap', 'gsap-scrolltrigger'=>'ScrollTrigger', 'gsap-splittext'=>'SplitText', 'gsap-flip'=>'Flip' );
	$modules = array( 'tk-prefetch'=>'prefetch','tvkit-forms'=>'forms','tvkit-effects'=>'effects','tvkit-runtime'=>'runtime','tvkit-header'=>'header','tvkit-sliders'=>'sliders','tvkit-hotspots'=>'hotspots' );
	$active = array_intersect_key( $modules, array_flip( $scripts->queue ) );
	if ( count( $active ) < 2 ) return;
	$gsap = array_intersect_key( $vendor, array_flip( $scripts->queue ) );
	if ( $gsap && ( ! isset( $active['tvkit-runtime'] ) || count( $gsap ) !== count( $vendor ) || ! is_file( $dist . 'tinkerkit-gsap.min.js' ) ) ) return;
	$before = array();
	foreach ( $active + $gsap as $handle=>$name ) {
		$item = $scripts->registered[$handle] ?? null;
		$path = isset( $gsap[$handle] ) ? "vendor/gsap/$name.min.js" : "assets/$name.js";
		if ( ! $item || $item->src !== $url . $path || array_diff( $item->deps, array_keys( $active + $gsap ) ) ||
			array_diff( array_keys( $item->extra ), array( 'group','before' ) ) || in_array( $handle, $scripts->done, true ) ) return;
		if ( isset( $gsap[$handle] ) && ! empty( $item->extra['before'] ) ) return;
		foreach ( $item->extra['before'] ?? array() as $code ) $before[] = $code;
	}
	if ( ! wp_register_script( 'tvkit-bundle', $url . 'assets/dist/tinkerkit.min.js', $gsap ? array( 'gsap' ) : array(), VERSION, true ) ) return;
	if ( $gsap ) {
		$scripts->registered['gsap']->src = $url . 'assets/dist/tinkerkit-gsap.min.js';
		$scripts->registered['gsap']->ver = VERSION;
		foreach ( $gsap as $handle=>$name ) {
			if ( 'gsap' !== $handle ) $scripts->registered[$handle]->src = false;
		}
	}
	$before[] = 'window.tkModules=' . wp_json_encode( array_fill_keys( array_values( $active ), true ) ) . ';';
	wp_add_inline_script( 'tvkit-bundle', implode( "\n", $before ), 'before' );
	foreach ( $active as $handle=>$name ) {
		$item = $scripts->registered[$handle];
		unset( $item->extra['before'] );
		$item->src = false;
		$item->deps = array( 'tvkit-bundle' );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\\bundle_assets', 100 );
