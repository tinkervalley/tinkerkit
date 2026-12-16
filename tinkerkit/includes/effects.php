<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

function clean_effects( $rows ) {
	if ( ! is_array( $rows ) ) return false;
	$types = array(
		'backgrounds'=>array( 'mesh','aurora','dots','lines','particles','spotlight','grain','glass','shader' ),
		'buttons'=>array( 'arrowSlide','arrowUp','arrowCircle','arrowRotate','arrowLong','arrowDouble','arrowDrop','arrowBox','arrowSwitch','arrow','mask','ripple','edge','center','twin','wave','rings','bubble','dot','dotGrow','dotswap','flip','flipDown','flipSide','reel','marquee','marqueeBack','blur','split','prism','prismSide','sweep','anyside','pixels','stripes','strip','layers','rainbow','crystal','micro','shine','outline','lift','press','magnet','stretch','glow','soft','nudge' ),
	);
	$out = array();
	foreach ( $rows as $row ) {
		$kind = $row['kind'] ?? '';
		if ( ! is_string( $kind ) || ! isset( $types[$kind] ) || ! in_array( $row['effect'] ?? '', $types[$kind], true ) ) return false;
		$item = array( 'kind'=>$kind, 'effect'=>$row['effect'] );
		foreach ( array( 'published','interactive','forceColor','keepInk' ) as $key ) $item[$key] = ! empty( $row[$key] );
		foreach ( array( 'name','selector','source','color','accent','text','base','image','shader','hoverLabel' ) as $key ) {
			$value = $row[$key] ?? '';
			if ( ! is_string( $value ) || strlen( $value ) > ( 'shader' === $key ? 16000 : 1024 ) ) return false;
			$item[$key] = trim( $value );
		}
		if ( $item['published'] && ! $item['selector'] ) return false;
		foreach ( array(
			'screen'=>array( 'all','desktop','tablet','mobileLandscape','mobilePortrait','mobileDown','aboveMobile','tabletDown' ),
			'blend'=>array( 'normal','screen','multiply','overlay','soft-light','difference' ),
			'arrowSide'=>array( 'after','before' ),
			'arrowSize'=>array( 'small','medium','large' ),
			'direction'=>array( 'left','right','top','bottom' ),
			'trigger'=>array( 'pointer','scroll','click','ambient' ),
			'texture'=>array( 'generated','background','image','url' ),
		) as $key=>$choices ) {
			$value = $row[$key] ?? $choices[0];
			if ( ! in_array( $value, $choices, true ) ) return false;
			$item[$key] = $value;
		}
		foreach ( array( 'opacity'=>array(0,1), 'speed'=>array(0,5), 'scale'=>array(.1,5), 'strength'=>array(0,3), 'radius'=>array(10,1200), 'duration'=>array(0,5), 'fps'=>array(1,60), 'quality'=>array(.25,2) ) as $key=>$limits ) {
			$n = $row[$key] ?? null;
			if ( ! is_numeric( $n ) || ! is_finite( (float) $n ) || $n < $limits[0] || $n > $limits[1] ) return false;
			$item[$key] = (float) $n;
		}
		$out[] = $item;
	}
	return $out;
}
