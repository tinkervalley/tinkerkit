<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

function clean_effects( $rows ) {
	if ( ! is_array( $rows ) ) return false;
	$types = array(
		'sticky'=>array( 'fixed' ),
		'borders'=>array( 'profile','box','grid' ),
		'backgrounds'=>array( 'mesh','waves','grainWaves','bloom','aurora','dots','dotField','crosshair','vectors','topography','edgeGlow','drafting','lines','particles','spotlight','rays','beam','tiles','pulse','diamond','cubes','grain','glass','shader' ),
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
		if ( 'sticky' === $kind ) {
			$screen = $row['screen'] ?? 'mobileDown';
			if ( ! in_array( $screen, array( 'mobileDown', 'tabletDown', 'mobilePortrait' ), true ) ) return false;
			$height = $row['viewportHeight'] ?? 'lvh';
			if ( ! in_array( $height, array( 'lvh', 'svh' ), true ) ) return false;
			$out[] = array_intersect_key( $item, array_flip( array( 'kind', 'effect', 'published', 'name', 'selector' ) ) ) + array( 'screen'=>$screen, 'viewportHeight'=>$height );
			continue;
		}
		if ( 'borders' === $kind ) {
			if ( 'grid' === $item['effect'] || isset($row['lineWidth']) ) {
				foreach ( array('edges'=>array('inner','outer','both'),'axes'=>array('both','vertical','horizontal'),'lineStyle'=>array('solid','dashed','dotted')) as $key=>$options ) {
					if ( ! in_array($row[$key] ?? null,$options,true) ) return false;
					$item[$key]=$row[$key];
				}
				$width=$row['lineWidth'] ?? null;
				if ( ! is_numeric($width) || ! is_finite((float)$width) || $width<.25 || $width>30 ) return false;
				$item['lineWidth']=(float)$width;
				$ink=$row['lineColor'] ?? '';
				if ( ! is_string($ink) || ! trim($ink) || strlen($ink)>256 || preg_match('/[;{}<>]|url\\s*\\(/i',$ink) ) return false;
				$item['lineColor']=$ink;
				$item['subgrids']=! empty($row['subgrids']);
			}
			if ( empty( $row['palette'] ) ) return false;
			foreach ( array( 'follow','hoverOnly','breathe' ) as $flag ) $item[$flag] = ! empty( $row[$flag] );
			foreach ( array( 'blur'=>array(0,120),'offsetX'=>array(-200,200),'offsetY'=>array(-200,200),'period'=>array(.2,60),'glowAngle'=>array(-360,360) ) as $key=>$bounds ) {
				$value = $row[$key] ?? null;
				if ( ! is_numeric($value) || ! is_finite((float)$value) || $value<$bounds[0] || $value>$bounds[1] ) return false;
				$item[$key] = (float)$value;
			}
		}
		if ( isset($row['palette']) ) {
			if ( ! is_array($row['palette']) || count($row['palette'])<2 ) return false;
			foreach ( $row['palette'] as $stop ) {
				if ( ! is_string($stop) || strlen($stop)>256 || ! trim($stop) || preg_match('/[;{}<>]/',$stop) ) return false;
				$item['palette'][]=trim($stop);
			}
		}
		if ( isset($row['stopOpacity']) ) {
			if ( ! isset($item['palette']) || ! is_array($row['stopOpacity']) || count($row['stopOpacity'])!==count($item['palette']) ) return false;
			foreach ( $row['stopOpacity'] as $opacity ) {
				if ( ! is_numeric($opacity) || ! is_finite((float)$opacity) || $opacity<0 || $opacity>100 ) return false;
				$item['stopOpacity'][]=(float)$opacity;
			}
		}
		if ( isset($row['stopPositions']) ) {
			if ( ! isset($item['palette']) || ! is_array($row['stopPositions']) || count($row['stopPositions'])!==count($item['palette']) ) return false;
			$last=0;
			foreach ( $row['stopPositions'] as $position ) {
				if ( ! is_numeric($position) || ! is_finite((float)$position) || $position<$last || $position>100 ) return false;
				$last=(float)$position;
				$item['stopPositions'][]=$last;
			}
		}
		if ( isset( $row['hideOnLeave'] ) ) $item['hideOnLeave'] = true === $row['hideOnLeave'];
		if ( isset( $row['dotMode'] ) ) {
			if ( ! in_array( $row['dotMode'], array( 'Field','Magnetic','Displace','Breathe','Ripple','Trail','Connect','Orbit' ), true ) ) return false;
			$item['dotMode'] = $row['dotMode'];
		}
		foreach ( array( 'params', 'gridParams', 'waveParams', 'dotFieldParams', 'crosshairParams', 'vectorsParams', 'topographyParams', 'edgeGlowParams' ) as $group ) {
			if ( empty( $row[$group] ) ) continue;
			if ( ! is_array( $row[$group] ) || count( $row[$group] ) > 16 ) return false;
			foreach ( $row[$group] as $name=>$value ) {
				if ( ! preg_match( '/^u_[A-Za-z][A-Za-z0-9_]{0,39}$/D', $name ) ) return false;
				if ( ! is_bool( $value ) && ! is_int( $value ) && ! ( is_float( $value ) && is_finite( $value ) )
					&& ! ( is_string( $value ) && strlen($value)<=256 && preg_match( '/^(?:#[a-fA-F0-9]{6}|var\(\s*--[\w-]+\s*(?:,\s*#[a-fA-F0-9]{6}\s*)?\))$/D', $value ) ) ) return false;
				$item[$group][$name] = $value;
			}
		}
		foreach ( array('tileSize'=>array(8,240),'tileGap'=>array(0,32),'trailTime'=>array(.1,8),'frequency'=>array(.1,10)) as $key=>$range ) {
			if ( ! isset($row[$key]) ) continue;
			$n=$row[$key];
			if ( ! is_numeric($n) || ! is_finite((float)$n) || $n<$range[0] || $n>$range[1] ) return false;
			$item[$key]=(float)$n;
		}
		foreach ( array(
			'screen'=>array( 'all','desktop','tablet','mobileLandscape','mobilePortrait','mobileDown','aboveMobile','tabletDown' ),
			'blend'=>array( 'normal','screen','multiply','overlay','soft-light','difference' ),
			'arrowSide'=>array( 'after','before' ),
			'arrowSize'=>array( 'small','medium','large' ),
			'direction'=>array( 'left','right','top','bottom' ),
			'trigger'=>array( 'pointer','scroll','click','ambient','always' ),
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
		if ( 'buttons' === $kind && isset( $row['layout'] ) ) {
			foreach ( array(
				'layout'=>array('inline','inset','attached','detached','overlap','reveal'),
				'motion'=>array('slide','drop','double','extend','rotate','none'),
				'shape'=>array('circle','rounded','square'),
				'ease'=>array('expo.out','power2.out','sine.inOut','linear','back'),
			) as $key=>$allowed ) {
				if ( ! in_array( $row[$key] ?? null, $allowed, true ) ) return false;
				$item[$key] = $row[$key];
			}
			foreach ( array('gap'=>array(0,120),'badgePx'=>array(0,200),'iconPx'=>array(4,128),'strokePx'=>array(0,16),'angle'=>array(-360,360),'hoverAngle'=>array(-360,360)) as $key=>$range ) {
				$n = $row[$key] ?? null;
				if ( ! is_numeric( $n ) || ! is_finite( (float) $n ) || $n < $range[0] || $n > $range[1] ) return false;
				$item[$key] = (float) $n;
			}
			foreach ( array('badgeColor','iconColor','badgeHover','iconHover','borderColor','svg') as $key ) {
				if ( ! is_string( $row[$key] ?? null ) || strlen( $row[$key] ) > ( 'svg' === $key ? 16000 : 256 ) ) return false;
				$item[$key] = trim( $row[$key] );
			}
			$item['swap'] = ! empty( $row['swap'] );
		}
		$out[] = $item;
	}
	return $out;
}
