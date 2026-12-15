<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

function clean_hotspots( $maps ) {
	if ( ! is_array( $maps ) ) return false;
	$out = array();
	foreach ( $maps as $map ) {
		if ( ! is_string( $map['selector'] ?? null ) || ! is_string( $map['name'] ?? null ) ) return false;
		$key = trim( $map['selector'] );
		if ( '' === $key || isset( $out[$key] ) || ! isset( $map['rules']['desktop'] ) ) return false;
		$rules = array();
		foreach ( array( 'desktop', 'tablet', 'landscape', 'portrait' ) as $bp ) {
			if ( ! isset( $map['rules'][$bp] ) ) continue;
			$r = $map['rules'][$bp];
			if ( ! is_array( $r['points'] ?? null ) ) return false;
			$rule = array( 'points' => array() );
			foreach ( array( 'enabled', 'pan', 'enter', 'autoplay', 'swipe', 'buttons' ) as $flag ) {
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
	}
	return array_values( $out );
}
