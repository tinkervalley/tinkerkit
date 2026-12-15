<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

function hotspot_focus( $input, &$output ) {
	foreach ( array( 'focusX', 'focusY' ) as $key ) {
		if ( ! isset( $input[$key] ) ) continue;
		$value = $input[$key];
		if ( ! is_numeric( $value ) || $value < 0 || $value > 100 ) return false;
		$output[$key] = (float) $value;
	}
	return true;
}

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
			if ( ! hotspot_focus( $r, $rule ) ) return false;
			$rule['barPosition'] = ( $r['barPosition'] ?? '' ) === 'top' ? 'top' : 'bottom';
			foreach ( array( 'color', 'innerColor', 'outerColor', 'numberColor', 'activeInnerColor', 'activeOuterColor' ) as $field ) {
				if ( ! isset( $r[$field] ) ) continue;
				if ( ! is_string( $r[$field] ) || ! preg_match( '/^#[0-9a-fA-F]{6}$/D', $r[$field] ) ) return false;
				$rule[$field] = $r[$field];
			}
			foreach ( array( 'thickness' => array(1,12,2), 'innerSize' => array(2,160,36), 'outerSize' => array(2,240,48), 'outerOpacity' => array(0,100,32) ) as $field => $range ) {
				$value = $r[$field] ?? $range[2];
				if ( ! is_int( $value ) || $value < $range[0] || $value > $range[1] ) return false;
				$rule[$field] = $value;
				$active = 'active' . ucfirst( $field );
				if ( 'thickness' !== $field && isset( $r[$active] ) ) {
					if ( ! is_int( $r[$active] ) || $r[$active] < $range[0] || $r[$active] > $range[1] ) return false;
					$rule[$active] = $r[$active];
				}
			}
			if ( $rule['outerSize'] < $rule['innerSize'] ) return false;
			$rule['activeStyle'] = ! empty( $r['activeStyle'] );
			if ( $rule['activeStyle'] && ( $rule['activeOuterSize'] ?? $rule['outerSize'] ) < ( $rule['activeInnerSize'] ?? $rule['innerSize'] ) ) return false;
			$rule['numbers'] = ! isset( $r['numbers'] ) || ! empty( $r['numbers'] );
			foreach ( array( 'enabled', 'pan', 'enter', 'autoplay', 'swipe', 'pulse', 'progress' ) as $flag ) {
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
				if ( ! hotspot_focus( $point, $p ) ) return false;
				$rule['points'][] = $p;
			}
			$rules[$bp] = $rule;
		}
		$out[$key] = array( 'selector' => $key, 'name' => sanitize_text_field( $map['name'] ), 'published' => ! empty( $map['published'] ), 'rules' => $rules );
		$out[$key]['id'] = $id;
	}
	return array_values( $out );
}
