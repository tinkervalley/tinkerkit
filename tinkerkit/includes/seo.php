<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

final class SEO {
	const OPTION = 'tvkit_seo';
	const META = '_tvkit_seo_';

	public static function init() {
		if ( is_admin() ) {
			require_once __DIR__ . '/seo-admin.php';
			SEO_Admin::init();
		}
		add_action( 'init', array( __CLASS__, 'register' ) );
	}

	public static function settings() {
		return get_option( self::OPTION, array() ) + array(
			'enabled'=>false, 'separator'=>'–', 'social'=>true, 'image'=>0, 'fallback'=>'featured',
			'noindex'=>array(), 'home'=>array(), 'google'=>'', 'plausible'=>'', 'gtm'=>'',
		);
	}

	public static function conflict() {
		return defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || defined( 'AIOSEO_VERSION' )
			|| defined( 'SEOPRESS_VERSION' ) || defined( 'THE_SEO_FRAMEWORK_VERSION' );
	}

	public static function register() {
		$s = self::settings();
		if ( $s['google'] || $s['plausible'] || $s['gtm'] ) add_action( 'wp_head', array( __CLASS__, 'analytics' ), 30 );
		if ( ! $s['enabled'] || self::conflict() ) return;
		add_filter( 'wp_sitemaps_post_types', static function ( $types ) {
			return array_diff_key( $types, array_flip( self::settings()['noindex'] ) );
		} );
		add_filter( 'wp_robots', static function ( $robots ) {
			// WordPress puts the latest-posts homepage in the Pages sitemap.
			$type = is_home() ? 'page' : '';
			if ( is_singular() ) $type = get_post_type( get_queried_object_id() );
			if ( is_post_type_archive() ) $type = get_queried_object()->name ?? '';
			if ( ! get_option( 'blog_public' ) || in_array( $type, self::settings()['noindex'], true ) ) {
				unset( $robots['index'] );
				$robots['noindex'] = true;
			}
			return $robots;
		}, 99 );
		add_filter( 'document_title_separator', static function () { return esc_html( self::settings()['separator'] ); } );
		add_filter( 'document_title_parts', static function ( $parts ) {
			$data = self::current();
			if ( ! empty( $data['title'] ) ) {
				$parts['title'] = esc_html( $data['title'] );
				unset( $parts['tagline'], $parts['site'] );
			}
			return $parts;
		} );
		add_action( 'wp_head', array( __CLASS__, 'head' ), 5 );
	}

	public static function front_id() {
		return 'page' === get_option( 'show_on_front' ) ? (int) get_option( 'page_on_front' ) : 0;
	}

	public static function fields( $id ) {
		$values = $id ? array() : self::settings()['home'];
		if ( $id ) {
			foreach ( array( 'title','description','image' ) as $key )
				$values[$key] = get_post_meta( $id, self::META . $key, true );
		}
		return $values + array( 'title'=>'', 'description'=>'', 'image'=>0 );
	}

	private static function current() {
		if ( is_feed() || is_preview() || is_404() || ( ! is_front_page() && ! is_home() && ! is_singular() ) ) return null;
		$id = is_front_page() ? self::front_id() : get_queried_object_id();
		if ( $id && ( ! is_post_publicly_viewable( $id ) || get_post_field( 'post_password', $id, 'raw' ) !== '' ) ) return null;
		if ( ! $id && ! is_front_page() ) return null;
		return self::fields( $id ) + array( 'id'=>$id );
	}

	public static function image_url( $id, $manual ) {
		$s = self::settings();
		$images = array( $manual );
		if ( $id && 'featured' === $s['fallback'] ) $images[] = get_post_thumbnail_id( $id );
		if ( 'none' !== $s['fallback'] ) $images[] = $s['image'];
		foreach ( array_filter( $images ) as $image ) {
			$url = wp_get_attachment_image_url( $image, 'full' );
			if ( $url ) return $url;
		}
		return '';
	}

	public static function head() {
		$data = self::current();
		if ( ! $data ) return;
		$description = $data['description'];
		if ( $description ) echo '<meta name="description" content="' . esc_attr( $description ) . '">' . "\n";
		// Core already handles singular canonicals.
		$url = $data['id'] ? wp_get_canonical_url( $data['id'] ) : home_url( '/' );
		if ( is_home() && get_query_var( 'paged' ) > 1 ) {
			global $wp_rewrite;
			$url = $wp_rewrite->using_permalinks()
				? user_trailingslashit( trailingslashit( $url ) . $wp_rewrite->pagination_base . '/' . absint( get_query_var( 'paged' ) ), 'paged' )
				: add_query_arg( 'paged', absint( get_query_var( 'paged' ) ), $url );
		}
		if ( is_home() && ! is_singular() ) echo '<link rel="canonical" href="' . esc_url( $url ) . '">' . "\n";
		if ( ! self::settings()['social'] || ! get_option( 'blog_public' ) ) return;
		$image = self::image_url( $data['id'], $data['image'] );
		$tags = array(
			'type'=>is_singular( 'post' ) ? 'article' : 'website', 'title'=>wp_get_document_title(),
			'description'=>$description, 'url'=>$url, 'site_name'=>get_bloginfo( 'name' ), 'image'=>$image,
		);
		foreach ( $tags as $key=>$value ) {
			if ( $value ) echo '<meta property="og:' . $key . '" content="' . esc_attr( $value ) . '">' . "\n";
		}
		echo '<meta name="twitter:card" content="' . ( $image ? 'summary_large_image' : 'summary' ) . '">' . "\n";
	}

	public static function analytics() {
		if ( ! get_option( 'blog_public' ) || is_preview() || is_user_logged_in() || is_customize_preview()
			|| ! apply_filters( 'tvkit_allow_analytics', true ) ) return;
		$s = self::settings();
		if ( $s['google'] ) {
			echo '<script async src="https://www.googletagmanager.com/gtag/js?id=' . esc_attr( $s['google'] ) . '"></script>';
			echo '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config",'.wp_json_encode( $s['google'], JSON_HEX_TAG ).');</script>';
		}
		if ( $s['gtm'] ) {
			echo '<script>window.dataLayer=window.dataLayer||[];window.dataLayer.push({"gtm.start":Date.now(),event:"gtm.js"});</script>';
			echo '<script async src="https://www.googletagmanager.com/gtm.js?id=' . esc_attr( $s['gtm'] ) . '"></script>';
		}
		if ( $s['plausible'] ) {
			if ( 0 === strpos( $s['plausible'], 'https://' ) ) {
				echo '<script async src="' . esc_url( $s['plausible'] ) . '"></script>';
				echo '<script>window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)};plausible.init=plausible.init||function(o){plausible.o=o||{}};plausible.init();</script>';
			} else echo '<script defer data-domain="' . esc_attr( $s['plausible'] ) . '" src="https://plausible.io/js/script.js"></script>';
		}
	}
}
