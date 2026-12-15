<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

function clean_hotspots( $maps ) {
	if ( ! is_array( $maps ) ) return false;
	$out = array();
	$ids = array();
	foreach ( $maps as $map ) {
		if ( ! is_string( $map['selector'] ?? null ) || ! is_string( $map['name'] ?? null ) ) return false;
		$key = trim( $map['selector'] );
		$id = $map['id'] ?? 'hotspot-' . ( count( $out ) + 1 );
		if ( ! is_string( $id ) || ! preg_match( '/^[a-zA-Z][a-zA-Z0-9_-]*$/D', $id ) || isset( $ids[$id] ) ) return false;
		$ids[$id] = true;
		if ( '' === $key || isset( $out[$key] ) || ! isset( $map['rules']['desktop'] ) ) return false;
		$rules = array();
		foreach ( array( 'desktop', 'tablet', 'landscape', 'portrait' ) as $bp ) {
			if ( ! isset( $map['rules'][$bp] ) ) continue;
			$r = $map['rules'][$bp];
			if ( ! is_array( $r['points'] ?? null ) ) return false;
			$rule = array( 'points' => array() );
			$rule['color'] = $r['color'] ?? '#ffffff';
			$rule['thickness'] = $r['thickness'] ?? 2;
			if ( ! is_string( $rule['color'] ) || ! preg_match( '/^#[0-9a-fA-F]{6}$/D', $rule['color'] ) ) return false;
			if ( ! is_int( $rule['thickness'] ) || $rule['thickness'] < 1 || $rule['thickness'] > 12 ) return false;
			foreach ( array( 'enabled', 'pan', 'enter', 'autoplay', 'swipe', 'buttons', 'progress' ) as $flag ) {
				$rule[$flag] = ! empty( $r[$flag] );
			}
			foreach ( array( 'duration' => array( 0, 10 ), 'hold' => array( 1, 120 ) ) as $field => $range ) {
				$value = $r[$field] ?? null;
				if ( ! is_numeric( $value ) || $value < $range[0] || $value > $range[1] ) return false;
				$rule[$field] = (float) $value;
			}
			foreach ( $r['points'] as $point ) {
				if ( ! is_string( $point['title'] ?? null ) || ! is_string( $point['caption'] ?? null ) ) return false;
				$p = array( 'title' => sanitize_text_field( $point['title'] ), 'caption' => sanitize_textarea_field( $point['caption'] ) );
				foreach ( array( 'x', 'y', 'zoom' ) as $field ) {
					$value = $point[$field] ?? null;
					$zoom = 'zoom' === $field;
					if ( ! is_numeric( $value ) || $value < ( $zoom ? 1 : 0 ) || $value > ( $zoom ? 6 : 100 ) ) return false;
					$p[$field] = (float) $value;
				}
				$rule['points'][] = $p;
			}
			$rules[$bp] = $rule;
		}
		$out[$key] = array( 'selector' => $key, 'name' => sanitize_text_field( $map['name'] ), 'published' => ! empty( $map['published'] ), 'rules' => $rules );
		$out[$key]['id'] = $id;
	}
	return array_values( $out );
}
