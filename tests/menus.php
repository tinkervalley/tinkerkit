<?php
use TinkerValley\Kit\TV_BMH_Bricks_Integration as Menus;
require __DIR__ . '/visual-updater.php';
define( 'ARRAY_A', 'ARRAY_A' );
function absint( $v ) { return abs( (int) $v ); }
function wp_strip_all_tags( $s ) { return strip_tags( $s ); }
function esc_url_raw( $s ) { return $s; }
function sanitize_html_class( $s ) { return $s; }
function esc_html__( $s, $domain ) { return $s; }
function esc_html( $s ) { return $s; }
function sanitize_title( $s ) { return strtolower( $s ); }
function get_post_meta( $id, $key, $single ) {
	return array(
		12 => array( 'enabled' => true ),
		13 => array( 'heading' => ' Windows ', 'display' => 'thumbnail', 'image' => 42 ),
		15 => array( 'heading' => 'windows', 'display' => 'link', 'badge' => 'New' ),
	)[ $id ] ?? array();
}
function wp_attachment_is_image( $id ) { return 42 === $id; }
function wp_get_nav_menu_object( $id ) { return (object) array( 'term_id' => 7, 'name' => 'Mobile', 'slug' => 'mobile' ); }
function wp_get_nav_menus( $args ) { return array( wp_get_nav_menu_object( 7 ) ); }
function wp_get_nav_menu_items( $id, $args ) {
	$items = array();
	foreach ( array( 12=>0, 13=>12, 14=>13, 15=>12, 16=>0 ) as $key=>$parent ) {
		$items[] = (object) array( 'ID'=>$key, 'menu_item_parent'=>$parent, 'title'=>'Item '.$key );
	}
	return $items;
}
function query( $type, $settings = array() ) { return Menus::run_query( array(), (object) array( 'object_type'=>$type, 'settings'=>$settings ) ); }
function check_value( $actual, $expected ) {
	if ( $actual !== $expected ) throw new Exception( json_encode( array( $actual, $expected ) ) );
}
$options = Menus::register_query_types( array() );
check_value( $options['queryTypes'], array(
	'tvkit_menu'=>'TinkerKit: Menu — Navigation Items',
	'tvkit_panels'=>'TinkerKit: Menu — Panels',
	'tvkit_headings'=>'TinkerKit: Menu — Heading Groups',
	'tvkit_items'=>'TinkerKit: Menu — Nested Items',
	'tvkit_siblings'=>'TinkerKit: Menu — Sibling Items',
) );
$tags=Menus::register_dynamic_tags(array());
$categories=array_column($tags,'group','name');
check_value(count($categories),count($tags));
check_value($categories['{bmh_thumbnail}'],'TinkerKit: Menu Item');
check_value($categories['{bmh_heading}'],'TinkerKit: Menu Group');
check_value($categories['{bmh_hierarchy_key}'],'TinkerKit: Menu Panel');
$controls = Menus::query_controls( array( 'hasLoop'=>array(), 'query'=>array( 'group'=>'loop' ), 'last'=>array() ) );
check_value( $controls['tvkitMenuId']['options'], array( 7=>'Mobile' ) );
check_value( $controls['tvkitMenuId']['required'][1][2], array( 'tvkit_menu', 'tvkit_panels' ) );
check_value( $controls['tvkitDisplay']['required'][1][2], 'tvkit_items' );
check_value( $controls['tvkitDepth']['group'], 'loop' );
check_value( Menus::query_controls( array() ), array() );
$source = array( 'tvkitMenuId'=>'7' );
check_value( query( 'tvkit_menu' ), array() );
check_value( query( 'tvkit_items' ), array() );
check_value( array_column( query( 'tvkit_menu', $source ), 'id' ), array(12,16) );
check_value( array_column( query( 'tvkit_menu', $source + array('tvkitInclude'=>'all') ), 'id' ), array(12,13,14,15,16) );
check_value( array_column( query( 'tvkit_menu', $source + array('tvkitInclude'=>'mega') ), 'id' ), array(12) );
check_value( array_column( query( 'tvkit_panels', $source ), 'id' ), array(0,12,13) );
check_value( array_column( query( 'tvkit_panels', $source + array('tvkitDepth'=>'1') ), 'id' ), array(0,12) );
check_value( array_column( query( 'tvkit_panels', $source + array('tvkitRoot'=>'no','tvkitMegaOnly'=>true) ), 'id' ), array(12) );
check_value( array_column( query('tvkit_root_7'), 'id' ), array(12,16) );
check_value( array_column( query('tvkit_branch_7_12'), 'id' ), array(13,15) );
$levels = query('tv_bmh_hierarchies_7');
check_value( array_column( $levels, 'key' ), array('root','submenu-12','submenu-13') );
$bricks_loop_query = array( (object) array('is_looping'=>true,'loop_object'=>$levels[1]) );
$rows = query('tv_bmh_current_hierarchy_items');
check_value( query('tvkit_items'), $rows );
check_value( query('tvkit_headings')[0]->heading, 'Windows' );
check_value( query( 'tvkit_mega_headings' )[0]->heading, 'Windows' );
check_value( array_column( $rows,'id' ), array(13,15) );
$oldHeading=$rows[1]->heading;
$rows[1]->heading='Doors';
$groups=query('tvkit_headings');
check_value(array_column($groups,'heading'),array('Windows','Doors'));
foreach($groups as $index=>$group){
	$bricks_loop_query[]=(object)array('is_looping'=>true,'loop_object'=>$group);
	check_value(array_column(query('tvkit_items'),'id'),array($index===0?13:15));
	check_value(Menus::render_tag('{bmh_heading}',null),$group->heading);
	array_pop($bricks_loop_query);
}
$rows[1]->heading=$oldHeading;
$bricks_loop_query[] = (object) array('is_looping'=>true,'loop_object'=>$rows[0]);
check_value( Menus::render_content('{bmh_hierarchy_key}/{bmh_id}/{bmh_has_children}',null), 'submenu-12/13/1' );
check_value( array_column( query('tvkit_siblings'),'id' ), array(15) );
check_value(query('tvkit_items'),query('tvkit_children'));
$bricks_loop_query[] = (object) array('is_looping'=>true,'loop_object'=>query('tvkit_children')[0]);
check_value( Menus::render_content('{bmh_id}/{bmh_depth}/{bmh_has_children}',null), '14/2/0' );
array_pop( $bricks_loop_query );
check_value( Menus::render_tag('{bmh_id}',null), 13 );
echo "Nested menu checks passed.\n";
$parents = query( 'tvkit_mega_7' );
check_value( array_column( $parents, 'id' ), array( 12 ) );
$bricks_loop_query = array( (object) array( 'is_looping'=>true, 'loop_object'=>$parents[0] ) );
$groups = query( 'tvkit_mega_headings' );
check_value( count( $groups ), 1 );
$bricks_loop_query[] = (object) array( 'is_looping'=>true, 'loop_object'=>$groups[0] );
check_value( Menus::render_content( '{bmh_heading}/{bmh_thumbnail_count}/{bmh_link_count}/{bmh_feature_count}', null ), 'Windows/1/1/0' );
check_value( array_column( query('tvkit_items',array('tvkitDisplay'=>'thumbnail')), 'id' ), array(13) );
check_value( array_column( query('tvkit_items',array('tvkitDisplay'=>'link')), 'id' ), array(15) );
check_value( query('tvkit_items',array('tvkitDisplay'=>'feature')), array() );
check_value( array_column( query( 'tvkit_mega_all' ), 'id' ), array( 13, 15 ) );
check_value( array_column( query( 'tvkit_mega_link' ), 'id' ), array( 15 ) );
check_value( query( 'tvkit_mega_feature' ), array() );
$bricks_loop_query[] = (object) array( 'is_looping'=>true, 'loop_object'=>query( 'tvkit_mega_thumbnail' )[0] );
check_value( Menus::render_content( '{bmh_mega_id}/{bmh_display}/{bmh_id}', null ), '12/thumbnail/13' );
check_value( Menus::render_tag( '{bmh_thumbnail}', null, 'image' ), array( 42 ) );
echo "Mega menu checks passed.\n";
function sanitize_text_field( $s ) { return strip_tags( $s ); }
$slider = array('id'=>'products','name'=>'Products','selector'=>'.cards','published'=>true,
	'rules'=>array('desktop'=>array('enabled'=>false,'count'=>4,'edge'=>'contained'),
	'portrait'=>array('enabled'=>true,'count'=>1.2,'edge'=>'both','snap'=>true)));
$result = TinkerValley\Kit\clean_sliders( array($slider) );
check_value( $result[0]['rules']['portrait']['count'], 1.2 );
check_value( $result[0]['rules']['portrait']['jsSwipe'], false );
check_value( $result[0]['rules']['portrait']['loop'], false );
$slider['rules']['portrait']['loop'] = true;
$slider['rules']['portrait']['ticker'] = true;
$slider['rules']['portrait']['tickerSpeed'] = 65;
$slider['rules']['portrait']['scrubTicker'] = true;
$slider['rules']['portrait']['followScroll'] = true;
$slider['rules']['portrait']['scrubRatio'] = 11;
check_value(TinkerValley\Kit\clean_sliders(array($slider)),false);
$slider['rules']['portrait']['scrubRatio'] = 0.75;
$ticker = TinkerValley\Kit\clean_sliders(array($slider))[0]['rules']['portrait'];
check_value($ticker['scrubTicker'],true);
check_value($ticker['followScroll'],true);
check_value($ticker['scrubRatio'],0.75);
check_value(TinkerValley\Kit\clean_sliders(array($slider))[0]['rules']['portrait']['tickerSpeed'],65.0);
$slider['rules']['portrait']['inactive'] = true;
$slider['rules']['portrait']['inactiveFrom'] = "height: 160px\nopacity: 0.5";
$slider['rules']['portrait']['inactiveDuration'] = 0.37;
$slider['rules']['portrait']['jsSwipe'] = true;
$result = TinkerValley\Kit\clean_sliders( array($slider) );
check_value( $result[0]['rules']['portrait']['jsSwipe'], true );
check_value( $result[0]['rules']['portrait']['loop'], true );
check_value( $result[0]['rules']['portrait']['inactiveFrom'], "height: 160px\nopacity: 0.5" );
check_value( $result[0]['rules']['portrait']['inactiveDuration'], 0.37 );
check_value( $result[0]['rules']['desktop']['inactive'], false );
check_value( isset($result[0]['rules']['tablet']), false );
check_value( TinkerValley\Kit\clean_sliders( array($slider,$slider) ), false );
$slider['rules']['desktop']['count'] = 0;
check_value( TinkerValley\Kit\clean_sliders( array($slider) ), false );
echo "Slider settings checks passed.\n";
function sanitize_textarea_field( $s ) { return strip_tags( $s ); }
$header = array('selector'=>'#brx-header','published'=>true,'hide'=>true,'top'=>'','scrolled'=>'opacity: 0.8','ease'=>'expo.out','duration'=>0.35,'offset'=>40,'hideOffset'=>160);
check_value( TinkerValley\Kit\clean_header( $header )['duration'], 0.35 );
$header['offsets'] = array( 'tablet'=>array('offset'=>'','hideOffset'=>'0'), 'desktop'=>array('offset'=>60) );
check_value( TinkerValley\Kit\clean_header( $header )['offsets'], array('desktop'=>array('offset'=>60.0),'tablet'=>array('hideOffset'=>0.0)) );
$header['offsets']['desktop']['offset'] = -1;
check_value( TinkerValley\Kit\clean_header( $header ), false );
unset( $header['offsets'] );
$header['offset'] = -10;
check_value( TinkerValley\Kit\clean_header( $header ), false );
$point = array( 'x'=>0, 'y'=>100, 'zoom'=>1.5, 'title'=>'Handle', 'caption'=>'<b>Detail</b>' );
$rule = array( 'enabled'=>true, 'pan'=>true, 'duration'=>0.8, 'hold'=>4, 'points'=>array($point) );
$map = array( 'name'=>'Door', 'selector'=>'.door', 'published'=>true, 'rules'=>array('desktop'=>$rule) );
$result = TinkerValley\Kit\clean_hotspots( array($map) );
check_value( $result[0]['rules']['desktop']['points'][0]['caption'], 'Detail' );
check_value( isset($result[0]['rules']['portrait']), false );
check_value( $result[0]['rules']['desktop']['progress'], false );
check_value( $result[0]['rules']['desktop']['barPosition'], 'bottom' );
$map['rules']['desktop']['barPosition']='top';
check_value( $result[0]['rules']['desktop']['numbers'], true );
$map['rules']['desktop'] += array('innerSize'=>14,'outerSize'=>32,'outerColor'=>'#00ff00','pulse'=>true,'numbers'=>false);
$map['id']='system';
$map['rules']['desktop'] += array('progress'=>true,'color'=>'#fa6611','thickness'=>1);
$result = TinkerValley\Kit\clean_hotspots( array($map) );
check_value( $result[0]['id'], 'system' );
check_value( $result[0]['rules']['desktop']['thickness'], 1 );
check_value( $result[0]['rules']['desktop']['pulse'], true );
check_value( $result[0]['rules']['desktop']['barPosition'], 'top' );
check_value( $result[0]['rules']['desktop']['numbers'], false );
check_value( $result[0]['rules']['desktop']['outerColor'], '#00ff00' );
$map['rules']['desktop'] += array('activeStyle'=>true,'activeInnerColor'=>'#123abc','activeOuterSize'=>52,'activeOuterOpacity'=>0);
$active = TinkerValley\Kit\clean_hotspots( array($map) )[0]['rules']['desktop'];
check_value( $active['activeInnerColor'], '#123abc' );
check_value( $active['activeOuterSize'], 52 );
check_value( $active['activeOuterOpacity'], 0 );
check_value( isset($active['activeInnerSize']), false );
$map['rules']['desktop']['focusX']=75;
$map['rules']['desktop']['focusY']=0;
$map['rules']['desktop']['points'][0]['focusX']=22.5;
$focused=TinkerValley\Kit\clean_hotspots(array($map))[0]['rules']['desktop'];
check_value( $focused['focusX'], 75.0 );
check_value( $focused['focusY'], 0.0 );
check_value( $focused['points'][0]['focusX'], 22.5 );
$invalid=$map;
$invalid['rules']['desktop']['points'][0]['focusY']=101;
check_value( TinkerValley\Kit\clean_hotspots(array($invalid)), false );
$invalid=$map;
$invalid['rules']['desktop']['color']='not a color';
check_value( TinkerValley\Kit\clean_hotspots( array($invalid) ), false );
check_value( TinkerValley\Kit\clean_hotspots( array($map,$map) ), false );
$map['rules']['desktop']['points'][0]['x'] = 101;
check_value( TinkerValley\Kit\clean_hotspots( array($map) ), false );
echo "Hotspot checks passed.\n";
$effect = array('kind'=>'buttons','effect'=>'sweep','selector'=>'.cta','published'=>true,
	'opacity'=>1,'speed'=>1,'scale'=>1,'strength'=>1,'radius'=>180,'duration'=>.5,'fps'=>30,'quality'=>1);
check_value( TinkerValley\Kit\clean_effects(array($effect))[0]['selector'], '.cta' );
$effect['effect']='shader';
check_value( TinkerValley\Kit\clean_effects(array($effect)), false );
$effect['kind']='backgrounds';
$grid=array_merge($effect,array('effect'=>'drafting','hideOnLeave'=>true,'gridParams'=>array('u_spacing'=>42)));
$savedGrid=TinkerValley\Kit\clean_effects(array($grid))[0];
check_value($savedGrid['gridParams'],$grid['gridParams']);
check_value($savedGrid['hideOnLeave'],true);
foreach (array('dotField','topography','crosshair','vectors','edgeGlow') as $texture) {
	$key=$texture.'Params';
	$row=array_merge($grid,array('effect'=>$texture,'dotMode'=>'Trail',$key=>array('u_idle'=>0.23),'color'=>'var(--color-ink)'));
	$saved=TinkerValley\Kit\clean_effects(array($row))[0];
	foreach(array($key,'color','dotMode') as $field)check_value($saved[$field],$row[$field]);
}
$row['dotMode']='Invalid';
check_value(TinkerValley\Kit\clean_effects(array($row)),false);

$border=array_merge($grid,array('kind'=>'borders','effect'=>'profile','palette'=>array('var(--ink)','#ffffff'),
	'blur'=>22,'offsetX'=>0,'offsetY'=>-8,'period'=>4,'glowAngle'=>115,'breathe'=>true,'follow'=>true));
$savedBorder=TinkerValley\Kit\clean_effects(array($border))[0];
check_value($savedBorder['offsetY'],-8.0);
check_value($savedBorder['follow'],true);
check_value($savedBorder['palette'],$border['palette']);
$lines=array_merge($border,array('effect'=>'grid','lineColor'=>'var(--ink)','lineWidth'=>1.5,'subgrids'=>true,
	'lineStyle'=>'dashed','axes'=>'vertical','edges'=>'inner'));
$savedLines=TinkerValley\Kit\clean_effects(array($lines))[0];
foreach(array('lineColor','lineWidth','subgrids','lineStyle','axes','edges') as $key)check_value($savedLines[$key],$lines[$key]);
$lines['axes']='invalid';
check_value(TinkerValley\Kit\clean_effects(array($lines)),false);
$border['blur']=-10;
check_value(TinkerValley\Kit\clean_effects(array($border)),false);
$grid['trigger']='always';
$waves=array_merge($grid,array('effect'=>'grainWaves','palette'=>array_fill(0,32,'var(--ink)')));
check_value(TinkerValley\Kit\clean_effects(array($waves))[0]['palette'],$waves['palette']);
$positions=array_merge($waves,array('palette'=>array('red','blue','green'),'stopPositions'=>array(0,37.5,100)));
check_value(TinkerValley\Kit\clean_effects(array($positions))[0]['stopPositions'],array(0.0,37.5,100.0));
$positions['stopOpacity']=array(0,25.5,100);
check_value(TinkerValley\Kit\clean_effects(array($positions))[0]['stopOpacity'],array(0.0,25.5,100.0));
foreach(array(array(0,101,50),array(0,100),array(-1,20,80)) as $bad){
	check_value(TinkerValley\Kit\clean_effects(array(array_merge($positions,array('stopOpacity'=>$bad)))),false);
}
foreach(array(array(0,80,40),array(0,100),array(-1,20,101)) as $bad){
	$positions['stopPositions']=$bad;
	check_value(TinkerValley\Kit\clean_effects(array($positions)),false);
}
$waves['palette']=array('red');
check_value(TinkerValley\Kit\clean_effects(array($waves)),false);
$grid['gridParams']=array('u_ink'=>'var(--color-ink)','u_mark'=>'var(--accent, #ffffff)');
check_value(TinkerValley\Kit\clean_effects(array($grid))[0]['gridParams'],$grid['gridParams']);
foreach(array('waves','bloom','rays','beam','tiles','pulse','diamond','cubes') as $type){
	$grid['effect']=$type;
	check_value(TinkerValley\Kit\clean_effects(array($grid))[0]['effect'],$type);
}
$grid['gridParams']['u_mark']='var(--ink);color:red';
check_value(TinkerValley\Kit\clean_effects(array($grid)),false);
$effect['shader']="void main(){ gl_FragColor=vec4(1.); }";
check_value( TinkerValley\Kit\clean_effects(array($effect))[0]['shader'], $effect['shader'] );
$effect['params']=array('u_test'=>false,'u_color2'=>'#ffffff','u_bands'=>4.5);
check_value(TinkerValley\Kit\clean_effects(array($effect))[0]['params'],$effect['params']);
$effect['quality']=20;
check_value( TinkerValley\Kit\clean_effects(array($effect)), false );
echo "Effects settings checks passed.\n";
$arrow=array_merge($effect,array('kind'=>'buttons','effect'=>'arrowSlide','quality'=>1,'layout'=>'detached',
 'motion'=>'drop','shape'=>'circle','ease'=>'expo.out','gap'=>8,'badgePx'=>0,'iconPx'=>18,'strokePx'=>1,'angle'=>-45,'hoverAngle'=>0,
 'swap'=>true,'svg'=>'<svg><path d="M1 1"/></svg>','badgeColor'=>'red','iconColor'=>'white','badgeHover'=>'black','iconHover'=>'white','borderColor'=>'blue'));
check_value(TinkerValley\Kit\clean_effects(array($arrow))[0]['svg'],$arrow['svg']);
$arrow['layout']='invalid';
check_value(TinkerValley\Kit\clean_effects(array($arrow)),false);
