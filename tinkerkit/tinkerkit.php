<?php
/**
 * Plugin Name: TinkerKit
 * Description: Forms, GSAP Visual, sticky headers, hotspots, sliders and menus for Bricks, plus site-wide WordPress SMTP.
 * Version: 0.31.0
 * Author: Tinker Valley
 * Requires PHP: 7.4
 * Requires at least: 6.2
 * Update URI: https://github.com/tinkervalley/tinkerkit
 */
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;
const VERSION = '0.31.0';
const LIBRARY = 'tvkit_library_v1';
const PLUGIN_FILE = __FILE__;
require_once __DIR__ . '/includes/updates.php';
require_once __DIR__ . '/includes/settings.php';
require_once __DIR__ . '/includes/performance.php';
require_once __DIR__ . '/includes/seo.php';
require_once __DIR__ . '/includes/bundles.php';
require_once __DIR__ . '/includes/flash.php';
register_deactivation_hook( PLUGIN_FILE, array( Performance::class, 'deactivate' ) );
require_once __DIR__ . '/includes/mail.php';
require_once __DIR__ . '/includes/forms.php';
require_once __DIR__ . '/includes/effects.php';
require_once __DIR__ . '/includes/hotspots.php';
require_once __DIR__ . '/includes/class-menu-item.php';
require_once __DIR__ . '/includes/mega-menu.php';
require_once __DIR__ . '/includes/class-menu-hierarchy.php';
require_once __DIR__ . '/includes/class-menu-repository.php';
require_once __DIR__ . '/includes/class-bricks-integration.php';

function conflicting_plugin() {
	return defined( 'TV_GSAP_VERSION' ) || defined( 'TinkerValley\\Visual\\VERSION' ) || defined( 'TV_BMH_VERSION' );
}
add_action( 'plugins_loaded', function () {
	if ( conflicting_plugin() ) return;
	Settings::init();
	Performance::init();
	SEO::init();
	Mail::init();
	Forms::init();
	TV_BMH_Bricks_Integration::init();
	Mega_Menu::init();
} );

function allowed() {
	return current_user_can( 'manage_options' ) && current_user_can( 'unfiltered_html' );
}

function library() {
	return get_option( LIBRARY, array( 'revision' => 0, 'items' => array() ) );
}

function clean_sliders( $rows ) {
	if ( ! is_array( $rows ) ) return false;
	$result = array();
	foreach ( $rows as $row ) {
		$id = $row['id'] ?? '';
		if ( ! is_string( $id ) || ! preg_match( '/^[a-zA-Z0-9_-]+$/D', $id ) || isset( $result[$id] ) ) return false;
		if ( ! is_string( $row['selector'] ?? null ) || ! trim( $row['selector'] ) || ! is_string( $row['name'] ?? null ) ) return false;
		$rules = array();
		foreach ( array( 'desktop','tablet','landscape','portrait' ) as $key ) {
			$r = $row['rules'][$key] ?? null;
			if ( null === $r && 'desktop' !== $key ) continue;
			if ( ! is_array( $r ) || ! in_array( $r['edge'] ?? '', array( 'contained','both','left','right' ), true ) ) return false;
			$count = $r['count'] ?? 0;
			if ( ! is_numeric( $count ) || $count < 1 || $count > 100 ) return false;
			$rules[$key] = array( 'edge' => $r['edge'], 'count' => (float) $count );
			$rules[$key]['jsSwipe'] = true === ( $r['jsSwipe'] ?? false );
			$rules[$key]['loop'] = true === ( $r['loop'] ?? false );
			$rules[$key]['ticker'] = true === ( $r['ticker'] ?? false );
			$rules[$key]['followScroll'] = true === ( $r['followScroll'] ?? false );
			$rules[$key]['scrubTicker'] = true === ( $r['scrubTicker'] ?? false );
			$ratio = $r['scrubRatio'] ?? 0.5;
			if ( ! is_numeric( $ratio ) || ! is_finite( (float) $ratio ) || $ratio < 0.01 || $ratio > 10 ) return false;
			$rules[$key]['scrubRatio'] = (float) $ratio;
			$rules[$key]['reverseTicker'] = true === ( $r['reverseTicker'] ?? false );
			$rules[$key]['pauseHover'] = true === ( $r['pauseHover'] ?? false );
			$speed = $r['tickerSpeed'] ?? 40;
			if ( ! is_numeric( $speed ) || ! is_finite( (float) $speed ) || $speed < 1 || $speed > 1000 ) return false;
			$rules[$key]['tickerSpeed'] = (float) $speed;
			$rules[$key]['inactive'] = true === ( $r['inactive'] ?? false );
			if ( isset( $r['inactiveFrom'] ) || $rules[$key]['inactive'] ) {
				$duration = $r['inactiveDuration'] ?? 0.5;
				if ( ! is_numeric( $duration ) || $duration < 0 || $duration > 60 ) return false;
				$rules[$key]['inactiveDuration'] = (float) $duration;
				$rules[$key]['inactiveEase'] = sanitize_text_field( $r['inactiveEase'] ?? 'expo.out' );
				$rules[$key]['inactiveFrom'] = sanitize_textarea_field( $r['inactiveFrom'] ?? '' );
			}
			foreach ( array( 'enabled','auto','snap','mouse','touch','bar','dots' ) as $flag ) {
				$rules[$key][$flag] = ! empty( $r[$flag] );
			}
		}
		$result[$id] = array( 'id' => $id, 'name' => sanitize_text_field( $row['name'] ), 'selector' => trim( $row['selector'] ), 'published' => ! empty( $row['published'] ), 'rules' => $rules );
	}
	return array_values( $result );
}

function clean_transitions( $row ) {
	if ( ! is_array( $row ) || ! is_string( $row['links'] ?? null ) || ! trim( $row['links'] ) ||
		! is_string( $row['exclude'] ?? null ) ||
		! in_array( $row['screen'] ?? '', array( 'all','desktop','aboveMobile','tablet','tabletDown','mobileLandscape','mobileDown','mobilePortrait' ), true ) ||
		! in_array( $row['start'] ?? '', array( 'immediate','begin','complete','progress' ), true ) ||
		! is_numeric( $row['progress'] ?? null ) || $row['progress'] < 0 || $row['progress'] > 100 ) return false;
	return array(
		'enabled'=>! empty( $row['enabled'] ), 'direct'=>! empty( $row['direct'] ), 'motion'=>! empty( $row['motion'] ),
		'links'=>trim( $row['links'] ), 'exclude'=>trim( $row['exclude'] ), 'screen'=>$row['screen'],
		'start'=>$row['start'], 'progress'=>(float) $row['progress'],
	);
}

function clean_header( $row ) {
	if ( ! is_array( $row ) ) return false;
	$result = array();
	foreach ( array( 'published', 'sticky', 'hide', 'visualHide' ) as $flag ) {
		$result[ $flag ] = ! empty( $row[ $flag ] );
	}
	foreach ( array( 'selector', 'top', 'scrolled', 'ease' ) as $key ) {
		if ( ! is_string( $row[ $key ] ?? null ) ) return false;
		$result[ $key ] = sanitize_textarea_field( $row[ $key ] );
	}
	if ( $result['published'] && ! trim( $result['selector'] ) ) return false;
	foreach ( array( 'offset', 'hideOffset', 'duration' ) as $key ) {
		$value = $row[ $key ] ?? null;
		if ( ! is_numeric( $value ) || $value < 0 || ! is_finite( (float) $value ) ) return false;
		$result[ $key ] = (float) $value;
	}
	foreach ( array( 'desktop', 'tablet', 'mobileLandscape', 'mobilePortrait' ) as $screen ) {
		foreach ( array( 'offset', 'hideOffset' ) as $key ) {
			$value = $row['offsets'][ $screen ][ $key ] ?? '';
			if ( '' === $value ) continue;
			if ( ! is_numeric( $value ) || $value < 0 || ! is_finite( (float) $value ) ) return false;
			$result['offsets'][ $screen ][ $key ] = (float) $value;
		}
	}
	return $result;
}

function workspace() {
	check_ajax_referer( LIBRARY, 'nonce' );
	if ( ! allowed() ) wp_send_json_error( 'Administrator access required.', 403 );
	$current = library();
	if ( ! isset( $_POST['payload'] ) ) wp_send_json_success( $current );
	$next = json_decode( wp_unslash( $_POST['payload'] ), true, 64 );
	if ( ! is_array( $next['items'] ?? null ) ) wp_send_json_error( 'Invalid library.', 400 );
	if ( $current['revision'] !== ( $next['revision'] ?? null ) ) wp_send_json_error( 'Library changed in another editor. Export your changes before reloading.', 409 );
	$items = array();
	$folders = array();
	foreach ( (array) ( $next['folders'] ?? array() ) as $name ) {
		$clean = is_string( $name ) ? sanitize_text_field( $name ) : '';
		if ( '' === $clean || $clean !== $name || in_array( $clean, $folders, true ) ) {
			wp_send_json_error( 'Use unique, plain-text folder names.', 400 );
		}
		$folders[] = $clean;
	}
	$folder_rules = array();
	foreach ( $next['folderPages'] ?? $current['folderPages'] ?? array() as $name=>$rule ) {
		if ( ! in_array( (string) $name, $folders, true ) ) continue;
		$folder_rules[$name] = clean_page_rule( $rule );
	}
	foreach ( $next['items'] as $item ) {
		$c = $item['config'] ?? null;
		if ( ! is_array( $c['steps'] ?? null ) || ! is_array( $c['trigger'] ?? null ) || ! is_string( $item['title'] ?? null ) || ! is_string( $item['id'] ?? null ) ) {
			wp_send_json_error( 'Invalid timeline.', 400 );
		}
		if ( isset( $c['pages'] ) ) $c['pages'] = clean_page_rule( $c['pages'], true );
		foreach ( $c['steps'] as $step ) {
			if ( ! is_array( $step ) || ! in_array( $step['method'] ?? '', array( 'to','from','fromTo','set','flip' ), true ) ) wp_send_json_error( 'Unknown animation method.', 400 );
		}
		$items[] = array(
			'id' => sanitize_key( $item['id'] ), 'title' => sanitize_text_field( $item['title'] ),
			'status' => 'publish' === ( $item['status'] ?? '' ) ? 'publish' : 'draft',
			'folder' => in_array( $item['folder'] ?? '', $folders, true ) ? $item['folder'] : '',
			'folders' => array_map( 'sanitize_text_field', (array) ( $item['folders'] ?? array() ) ),
			'config' => $c,
		);
	}
	$result = array( 'revision' => $current['revision'] + 1, 'items' => $items, 'folders' => $folders );
	$result['folderPages'] = $folder_rules;
	$transitions = $next['transitions'] ?? $current['transitions'] ?? null;
	if ( null !== $transitions ) {
		$result['transitions'] = clean_transitions( $transitions );
		if ( false === $result['transitions'] ) wp_send_json_error( 'Check page transition selectors, screen and timing.', 400 );
	}
	$header = $next['header'] ?? $current['header'] ?? null;
	if ( null !== $header ) {
		$result['header'] = clean_header( $header );
		if ( false === $result['header'] ) wp_send_json_error( 'Check header selector, offsets and timing.', 400 );
	}
	$result['effects'] = clean_effects( $next['effects'] ?? $current['effects'] ?? array() );
	if ( false === $result['effects'] ) wp_send_json_error( 'Check the background and button settings.', 400 );
	$result['sliders'] = clean_sliders( $next['sliders'] ?? $current['sliders'] ?? array() );
	if ( false === $result['sliders'] ) wp_send_json_error( 'Check slider IDs, selectors and card counts.', 400 );
	$result['hotspots'] = clean_hotspots( $next['hotspots'] ?? $current['hotspots'] ?? array() );
	if ( false === $result['hotspots'] ) wp_send_json_error( 'Check hotspot IDs, selectors, coordinates and timer settings.', 400 );
	if ( ! update_option( LIBRARY, $result, false ) ) wp_send_json_error( 'Library save failed.', 500 );
	wp_send_json_success( $result );
}
add_action( 'wp_ajax_tvkit_workspace', __NAMESPACE__ . '\\workspace' );

function builder() {
	return function_exists( 'bricks_is_builder_main' ) && bricks_is_builder_main();
}
function canvas() {
	return function_exists( 'bricks_is_builder_iframe' ) && bricks_is_builder_iframe();
}
function clean_page_rule( $rule, $timeline = false ) {
	$modes = array( 'all','include','exclude' );
	if ( $timeline ) $modes[] = 'inherit';
	if ( ! in_array( $rule['mode'] ?? '', $modes, true ) || ! is_array( $rule['ids'] ?? null ) ) {
		wp_send_json_error( 'Check the timeline and folder page selections.', 400 );
	}
	$ids = array();
	foreach ( $rule['ids'] as $id ) {
		if ( ! is_int( $id ) || $id < 1 ) wp_send_json_error( 'Invalid page ID.', 400 );
		$ids[$id] = $id;
	}
	return array( 'mode'=>$rule['mode'], 'ids'=>array_values( $ids ) );
}

function matches_page( $item, $lib, $page_id ) {
	$rule = $item['config']['pages'] ?? null;
	if ( ! $rule || 'inherit' === $rule['mode'] ) $rule = $lib['folderPages'][$item['folder'] ?? ''] ?? null;
	if ( ! $rule || 'all' === $rule['mode'] ) return true;
	$selected = in_array( $page_id, $rule['ids'], true );
	return 'include' === $rule['mode'] ? $selected : ! $selected;
}

function live_configs( &$excluded = null ) {
	$lib = library();
	$page_id = is_page() || is_home() ? (int) get_queried_object_id() : 0;
	$list = array();
	foreach ( $lib['items'] as $item ) {
		if ( 'publish' !== $item['status'] || empty( $item['config']['enabled'] ) ) continue;
		if ( ! matches_page( $item, $lib, $page_id ) ) {
			$excluded[] = $item['config'];
			continue;
		}
		$config = $item['config'];
		unset( $config['pages'] );
		$list[] = array_merge( $config, array( 'id' => $item['id'], 'name' => $item['title'] ) );
	}
	return $list;
}
function assets() {
	if ( is_admin() || conflicting_plugin() ) return;
	$url = plugin_dir_url( __FILE__ );
	$json = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
	if ( builder() ) {
		if ( ! allowed() ) return;
		wp_enqueue_script( 'tvkit-clock', $url . 'vendor/gsap/gsap.min.js', array(), '3.15.0', true );
		wp_enqueue_script( 'tvkit-menus', $url . 'assets/menus.js', array(), VERSION, true );
		wp_enqueue_script( 'tvkit-slider-editor', $url . 'assets/slider-editor.js', array(), VERSION, true );
		wp_enqueue_script( 'tvkit-hotspot-editor', $url . 'assets/hotspot-editor.js', array(), VERSION, true );
		wp_enqueue_script( 'tvkit-effects', $url . 'assets/effects.js', array(), VERSION, true );
		wp_enqueue_script( 'tvkit-effects-editor', $url . 'assets/effects-editor.js', array( 'tvkit-effects' ), VERSION, true );
		wp_enqueue_script( 'tvkit-editor', $url . 'assets/editor.js', array( 'tvkit-clock', 'tvkit-menus', 'tvkit-slider-editor', 'tvkit-hotspot-editor', 'tvkit-effects-editor' ), VERSION, true );
		$settings = array( 'ajax' => admin_url( 'admin-ajax.php' ), 'nonce' => wp_create_nonce( LIBRARY ), 'css' => $url . 'assets/editor.css?ver=' . VERSION );
		$settings['effectsCss'] = $url . 'assets/effects.css?ver=' . VERSION;
		$settings['pages'] = array();
		foreach ( get_pages( array( 'post_status'=>array( 'publish','private','draft','pending','future' ), 'hierarchical'=>false, 'sort_column'=>'post_title' ) ) as $page ) {
			if ( 'publish' !== $page->post_status && ! current_user_can( 'read_post', $page->ID ) ) continue;
			$settings['pages'][] = array( 'id'=>(int) $page->ID, 'title'=>$page->post_title, 'status'=>$page->post_status );
		}
		$settings['pageId'] = (int) get_queried_object_id();
		$settings['menus'] = array();
		foreach ( TV_BMH_Menu_Repository::menus() as $menu ) {
			$settings['menus'][] = array(
				'id' => absint( $menu->term_id ),
				'name' => $menu->name,
				'items' => array_map( static function ( $item ) {
					return array( 'id' => $item->id, 'title' => $item->title, 'depth' => $item->depth, 'parent' => $item->parent_id, 'children' => $item->has_children, 'mega' => $item->has_mega_menu );
				}, TV_BMH_Menu_Repository::items( $menu->term_id ) ),
			);
		}
		wp_add_inline_script( 'tvkit-editor', 'window.TVKIT=' . wp_json_encode( $settings, $json ) . ';', 'before' );
		return;
	}
	$preview = canvas() && allowed();
	$effects = $preview ? array() : array_values( array_filter( library()['effects'] ?? array(), static function( $row ) {
		return ! empty( $row['published'] );
	} ) );
	if ( $preview || $effects ) {
		wp_enqueue_style( 'tvkit-effects', $url . 'assets/effects.css', array(), VERSION );
		wp_enqueue_script( 'tvkit-effects', $url . 'assets/effects.js', array(), VERSION, true );
		wp_add_inline_script( 'tvkit-effects', 'window.TVKitEffectsConfig=' . wp_json_encode( $effects, $json ) . ';', 'before' );
	}
	$excluded = array();
	$configs = $preview ? array() : live_configs( $excluded );
	$header = $preview ? null : ( library()['header'] ?? null );
	// Don't revive legacy module animations when their Visual timeline is excluded.
	foreach ( $excluded as $config ) {
		if ( ! $header || empty( $config['stickyHeader'] ) ) continue;
		if ( 'hide' === $config['stickyHeader'] ) $header['visualHide'] = true;
		else $header['top'] = $header['scrolled'] = '';
	}
	if ( $preview || ! empty( $header['published'] ) ) {
		wp_enqueue_script( 'gsap', $url . 'vendor/gsap/gsap.min.js', array(), '3.15.0', true );
		$deps = array( 'gsap' );
		if ( $preview || array_filter( $configs, static function ( $config ) { return ! empty( $config['stickyHeader'] ); } ) ) {
			$deps[] = 'tvkit-runtime';
		}
		wp_enqueue_script( 'tvkit-header', $url . 'assets/header.js', $deps, VERSION, true );
		wp_add_inline_script( 'tvkit-header', 'window.TVKitHeaderConfig=' . wp_json_encode( $header, $json ) . ';', 'before' );
	}
	$sliders = $preview ? array() : array_values( array_filter( library()['sliders'] ?? array(), static function ( $slider ) {
		return ! empty( $slider['published'] );
	} ) );
	if ( $preview || $sliders ) {
		foreach ( $excluded as $config ) {
			if ( empty( $config['sliderCard'] ) ) continue;
			$card = $config['sliderCard'];
			foreach ( $sliders as $i=>$slider ) {
				if ( $slider['id'] === $card['id'] && isset( $slider['rules'][$card['viewport']] ) )
					$sliders[$i]['rules'][$card['viewport']]['inactiveFrom'] = '';
			}
		}
		$slider_deps = array();
		if ( $preview || array_filter( $sliders, static function ( $slider ) {
			return in_array( true, array_column( $slider['rules'], 'inactive' ), true );
		} ) ) {
			wp_enqueue_script( 'gsap', $url . 'vendor/gsap/gsap.min.js', array(), '3.15.0', true );
			$slider_deps[] = 'gsap';
		}
		wp_enqueue_style( 'tvkit-sliders', $url . 'assets/sliders.css', array(), VERSION );
		wp_enqueue_script( 'tvkit-sliders', $url . 'assets/sliders.js', $slider_deps, VERSION, true );
		wp_add_inline_script( 'tvkit-sliders', 'window.TVKitSliderConfig=' . wp_json_encode( $sliders, $json ) . ';', 'before' );
	}
	$hotspots = $preview ? array() : array_values( array_filter( library()['hotspots'] ?? array(), static function ( $map ) {
		return ! empty( $map['published'] );
	} ) );
	if ( $preview || $hotspots ) {
		wp_enqueue_script( 'gsap', $url . 'vendor/gsap/gsap.min.js', array(), '3.15.0', true );
		wp_enqueue_style( 'tvkit-hotspots', $url . 'assets/hotspots.css', array(), VERSION );
		wp_enqueue_script( 'gsap-splittext', $url . 'vendor/gsap/SplitText.min.js', array( 'gsap' ), '3.15.0', true );
		wp_enqueue_script( 'tvkit-hotspots', $url . 'assets/hotspots.js', array( 'gsap', 'gsap-splittext' ), VERSION, true );
		wp_add_inline_script( 'tvkit-hotspots', 'window.TVKitHotspotConfig=' . wp_json_encode( $hotspots, $json ) . ';', 'before' );
	}
	$transitions = library()['transitions'] ?? null;
	// Even when the source has no exit, record navigation for a destination-only entrance.
	$destination_entrance = ! empty( $transitions['enabled'] ) && in_array( 'pageEntrance', array_column( array_column( $excluded, 'trigger' ), 'type' ), true );
	if ( ! $preview && ! $configs && ! $destination_entrance ) return;
	$handles = array();
	foreach ( array( 'gsap', 'ScrollTrigger', 'SplitText', 'Flip' ) as $file ) {
		$handle = 'gsap' === $file ? 'gsap' : 'gsap-' . strtolower( $file );
		wp_enqueue_script( $handle, $url . 'vendor/gsap/' . $file . '.min.js', $handles ? array( 'gsap' ) : array(), '3.15.0', true );
		$handles[] = $handle;
	}
	wp_enqueue_script( 'tvkit-runtime', $url . 'assets/runtime.js', $handles, VERSION, true );
	if ( ! $preview && ! empty( $transitions['enabled'] ) ) {
		wp_add_inline_script( 'tvkit-runtime', 'window.TVKitTransitions=' . wp_json_encode( $transitions, $json ) . ';', 'before' );
	}
	wp_add_inline_script( 'tvkit-runtime', 'window.TVGSAP_CONFIG=' . wp_json_encode( $configs, $json ) . ';window.TVGSAP_VISUAL_PREVIEW=' . ( $preview ? 'true' : 'false' ) . ';', 'before' );
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\\assets', 20 );

add_action( 'wp_head', function () {
	if ( builder() || canvas() || conflicting_plugin() ) return;
	$guards = array();
	$rules = array();
	foreach ( live_configs() as $config ) {
		if ( in_array( $config['trigger']['type'] ?? '', array( 'load','pageEntrance' ), true ) ) {
			$guard = flash_guard( $config );
			if ( $guard ) $guards[] = $guard;
			continue;
		}
		if ( 'pageExit' === ( $config['trigger']['type'] ?? '' ) ) continue;
		if ( 'open' === ( $config['menuRole'] ?? '' ) ) {
			$desktop = 'desktop' === ( $config['menuSet'] ?? '' );
			// A desktop panel row can expand Chrome's mobile scrollable viewport.
			if ( $desktop ) {
				echo '<style>@media (max-width:991px){:where(#menu-panels):has(> [data-menu-panel]){overflow-x:clip}}</style>';
			}
			$media = $desktop ? '(min-width:992px)' : 'not all and (min-width:992px)';
			$panel = $desktop ? '[data-menu-panel]:not([data-menu-root="1"])' : '[data-menu-panel]';
			echo '<style>@media ' . $media . '{' . $panel . ':not([data-tk-shown]),[data-menu-backdrop]:not([data-tk-shown]){display:none!important}}</style>';
		}
		if ( empty( $config['preventFouc'] ) ) continue;
		$selector = $config['foucSelector'] ?? '';
		if ( ! $selector ) $selector = $config['trigger']['selector'] ?? '';
		if ( $selector && ! preg_match( '/[{}<]/', $selector ) ) $rules[] = 'html.tv-gsap-loading :is(' . $selector . '){visibility:hidden!important}';
	}
	if ( $rules ) echo '<style>' . implode( '', $rules ) . '</style><script>document.documentElement.classList.add("tv-gsap-loading");setTimeout(()=>document.documentElement.classList.remove("tv-gsap-loading"),4000)</script>';
	if ( $guards ) print_flash_guards( $guards, library()['transitions'] ?? null );
}, 1 );

add_action( 'admin_notices', function () {
	if ( conflicting_plugin() ) echo '<div class="notice notice-warning"><p>TinkerKit is paused. Export your timelines and deactivate GSAP Visual, GSAP Animator and Bricks Menu Helper before using TinkerKit.</p></div>';
} );
