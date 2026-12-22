<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

// Only selectors that can be resolved by CSS before the body has been parsed.
function flash_selector( $target, $trigger, $separate ) {
	if ( is_string( $target ) ) $target = array( 'selector'=>$target );
	if ( ! is_array( $target ) || ! is_string( $target['selector'] ?? '' ) || false === ( $target['all'] ?? true ) ) return '';
	$scope = $target['scope'] ?? 'document';
	$selector = trim( $target['selector'] ?? '' );
	$root = $trigger ? ":is($trigger)" : ':root';
	if ( 'document' === $scope ) {
		if ( ! $selector ) return '';
		$selector = ":is($selector)";
		if ( $trigger && ! in_array( $trigger, array( 'html',':root' ), true ) ) $selector = ":root:has($trigger) $selector";
	} elseif ( $trigger && ! $separate && ! preg_match( '/^#[\w-]+$/D', $trigger ) ) {
		if ( ! in_array( $trigger, array( 'body','html',':root','main' ), true ) ) return '';
	} elseif ( 'trigger' === $scope && ( '&' === $selector || '' === $selector ) ) {
		$selector = $root;
	} elseif ( $selector && in_array( $scope, array( 'trigger','children','directChildren' ), true ) ) {
		$selector = $root . ( 'directChildren' === $scope ? ' > ' : ' ' ) . ":is($selector)";
	} else return '';
	if ( ! empty( $target['exclude'] ) ) $selector .= ':not(' . $target['exclude'] . ')';
	return preg_match( '/[{};]|>>/', $selector ) ? '' : $selector;
}

function flash_styles( $vars ) {
	$css = $transform = array();
	$units = array( 'xPercent'=>'%', 'yPercent'=>'%', 'x'=>'px', 'y'=>'px', 'rotation'=>'deg', 'scale'=>'', 'scaleX'=>'', 'scaleY'=>'' );
	$names = array( 'xPercent'=>'translateX', 'yPercent'=>'translateY', 'x'=>'translateX', 'y'=>'translateY', 'rotation'=>'rotate' );
	foreach ( $units as $key=>$unit ) {
		if ( ! isset( $vars[$key] ) || ! is_scalar( $vars[$key] ) ) continue;
		$value = trim( (string) $vars[$key] );
		if ( is_numeric( $value ) ) $value .= $unit;
		$transform[] = ( $names[$key] ?? $key ) . "($value)";
	}
	if ( $transform ) $css['transform'] = implode( ' ', $transform );
	foreach ( (array) $vars as $key=>$value ) {
		if ( ! is_scalar( $value ) ) continue;
		if ( 'autoAlpha' === $key && is_numeric( $value ) ) {
			$css['opacity'] = $value;
			$css['visibility'] = (float) $value ? 'visible' : 'hidden';
		} elseif ( preg_match( '/^--[\w-]+$/D', $key ) ) {
			$css[$key] = $value;
		} else {
			$name = strtolower( preg_replace( '/[A-Z]/', '-$0', $key ) );
			if ( in_array( $name, array( 'opacity','display','visibility','transform','transform-origin','clip-path','filter','background-color','color','width','height','border-radius' ), true ) ) {
				$css[$name] = is_numeric( $value ) && in_array( $name, array( 'width','height','border-radius' ), true ) ? $value . 'px' : $value;
			}
		}
	}
	return $css;
}

function flash_guard( $config ) {
	$mode = $config['flashMode'] ?? ( empty( $config['preventFouc'] ) ? 'none' : 'hide' );
	$trigger = trim( $config['trigger']['selector'] ?? '' );
	$entrance = 'pageEntrance' === $config['trigger']['type'];
	if ( $entrance && ( $config['timeline']['repeat'] ?? 0 ) < 0 ) return null;
	$rows = array();
	if ( 'hide' === $mode ) {
		$selector = trim( $config['foucSelector'] ?? '' ) ?: $trigger;
		if ( $selector ) $rows[] = array( 'all', array( $selector ), array( 'visibility'=>'hidden' ), 'hide', 0 );
	} elseif ( 'initial' === $mode ) {
		foreach ( $config['steps'] as $step ) {
			$method = $step['method'];
			$vars = 'fromTo' === $method ? ( $step['fromVars'] ?? array() ) : ( $step['toVars'] ?? array() );
			$targets = array();
			if ( in_array( $method, array( 'from','fromTo','set' ), true ) && empty( $step['splitText']['enabled'] ) && false !== ( $step['toVars']['immediateRender'] ?? true ) ) {
				$list = $step['targets'] ?? array( 'scope'=>'trigger','selector'=>'&' );
				if ( is_string( $list ) || isset( $list['scope'] ) || isset( $list['selector'] ) ) $list = array( $list );
				foreach ( $list as $target ) {
					$selector = flash_selector( $target, $trigger, ! empty( $config['trigger']['separate'] ) );
					if ( $selector ) $targets[] = $selector;
				}
			}
			$rows[] = array( $step['condition'] ?? 'all', $targets, $targets ? flash_styles( $vars ) : array(),
				$method, $step['position'] ?? '>', ! empty( $step['toVars']['delay'] ) );
		}
	}
	if ( ! $rows ) return null;
	return array( $entrance, $config['condition'] ?? 'all', $config['respectReducedMotion'] ?? true, $rows );
}

// This runs in cached HTML too. Never consume the navigation marker before GSAP.
function print_flash_guards( $guards, $transition ) {
	$data = wp_json_encode( array( $guards, $transition ), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT );
	if ( ! $data ) return;
	echo '<script id="tk-flash-init">';
	echo <<<'JS'
(([guards,page])=>{
 const mq=q=>matchMedia(q).matches, reduced=mq('(prefers-reduced-motion: reduce)');
 const screens={all:true,desktop:mq('(min-width:992px)'),aboveMobile:mq('(min-width:768px)'),tablet:mq('(min-width:768px) and (max-width:991px)'),tabletDown:mq('(max-width:991px)'),mobileLandscape:mq('(min-width:478px) and (max-width:767px)'),mobileDown:mq('(max-width:767px)'),mobilePortrait:mq('(max-width:477px)')};
 let pending;
 try{pending=JSON.parse(sessionStorage.getItem('tk:page-entrance'));}catch{}
 const nav=performance.getEntriesByType('navigation')[0];
 const incoming=page?.enabled && screens[page.screen] && !(reduced && page.motion) && (!nav || nav.type==='navigate') &&
   ((pending?.url===location.href && Date.now()-pending.time<60000) || (page.direct && !document.referrer));
 const style=document.createElement('style');
 style.id='tk-flash-styles';
 document.head.append(style);
 setTimeout(()=>style.remove(),4000);
 for(const [entrance,screen,motion,rows] of guards){
   if((entrance && !incoming)||!screens[screen]||(motion && reduced))continue;
   const rules=new Map();
   let empty=true,previous=true;
   for(const [condition,targets,css,method,pos,delay] of rows){
     if(!screens[condition])continue;
     previous=!delay && (Number(pos)===0 && pos!=='' || (pos==='<'?previous:(pos==='>'||pos==='') && empty));
     if(method!=='set'||!previous)empty=false;
     if(method==='set'&&!previous)continue;
     for(const selector of targets){
       try{
         if(!rules.has(selector)){
           document.querySelector(selector);
           const sheet=style.sheet;
           const index=sheet.insertRule(selector+'{}',sheet.cssRules.length);
           rules.set(selector,sheet.cssRules[index].style);
         }
         const rule=rules.get(selector);
         for(const [key,value] of Object.entries(css)){
           if(!rule.getPropertyValue(key))rule.setProperty(key,value,'important');
         }
       }catch{}
     }
   }
 }
})
JS;
	echo '(' . $data . ');</script>';
}
