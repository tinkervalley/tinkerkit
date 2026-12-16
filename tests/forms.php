<?php
namespace Bricks {
	class Element {
		public $controls = array(), $settings = array(), $element = array(), $id = 'choice';
		public function set_attribute( ...$args ) {}
		public function render_attributes( $key ) { return ''; }
		public function get_loop_builder_controls() { return array('hasLoop'=>array(),'query'=>array()); }
		public function render_dynamic_data( $s ) { return strtr( $s, $GLOBALS['loop'] ); }
	}
	class Query {
		public function __construct( $element ) {}
		public function render( $callback, $args ) {
			ob_start();
			foreach ( array('20'=>'Windows','21'=>'Doors') as $id=>$title ) {
				$GLOBALS['loop'] = array('{post_id}'=>(string) $id,'{post_title}'=>$title);
				call_user_func( $callback, $args['element'] );
			}
			return ob_get_clean();
		}
	}
	class Frontend {
		public static function render_element( $element ) {
			if ( isset( $element['settings']['hasLoop'] ) ) throw new \Exception('Recursion');
			$item = new \TinkerValley\Kit\TK_Choice();
			$item->settings = $element['settings'];
			$item->render();
		}
		public static function render_children( $el ) { return $GLOBALS['loop']['{post_title}']; }
	}
}
namespace {
	use TinkerValley\Kit\Forms;
	require __DIR__.'/visual-updater.php';
	require __DIR__.'/../tinkerkit/includes/form-elements.php';
	define( 'DAY_IN_SECONDS', 86400 );
	function wp_salt(){return 'test';}
	function wp_json_encode($data){return json_encode($data);}
	function wp_strip_all_tags($s){return strip_tags($s);}
	function sanitize_textarea_field($s){return strip_tags($s);}
	function esc_attr($s){return htmlspecialchars($s);}
	function get_transient($k){return strpos($k,"tkf_")===0 ? ($GLOBALS["schema"]??false) : false;}
	function set_transient($k,$schema,$ttl){if(strpos($k,"tkf_")===0)$GLOBALS['schema']=$schema;}
	function is_email($s){return filter_var($s,FILTER_VALIDATE_EMAIL);}
	function check($value){if(!$value)throw new Exception('Form assertion failed');}
	Forms::begin(array());
	Forms::field('product',array('label'=>'product','type'=>'radio','required'=>true));
	Forms::group('product');
	$item=new TinkerValley\Kit\TK_Choice();
	$item->set_controls();
	check(isset($item->controls['query']));
	$item->settings=array('hasLoop'=>true,'optionValue'=>'{post_id}','optionLabel'=>'{post_title}');
	$item->element=array('settings'=>$item->settings);
	ob_start();$item->render();$html=ob_get_clean();
	check(substr_count($html,'name="fields[product]"')===2);
	check(strpos($html,'value="20" aria-label="Windows"')!==false);
	check(strpos($html,'value="21" aria-label="Doors"')!==false);
	Forms::group('');
	Forms::field('email',array('type'=>'email','required'=>true,'when'=>'product','equals'=>'21'));
	check(strlen(Forms::finish())===64);
	$fields=$GLOBALS['schema']['fields'];
	list($values,$errors)=Forms::validate($fields,array('product'=>'20','email'=>'bad'));
	check(!$errors&&!isset($values['email']));
	foreach(array('fake',array('20'),'', '22') as $bad)check(isset(Forms::validate($fields,array('product'=>$bad))[1]['product']));
	check(isset(Forms::validate($fields,array('product'=>'21'))[1]['email']));
	check(!Forms::validate($fields,array('product'=>'21','email'=>'test@example.org'))[1]);
	function wp_unslash($v){return $v;}
	function wp_send_json_success($data){throw new RuntimeException($data,200);}
	function wp_send_json_error($data,$status){throw new RuntimeException('invalid',$status);}
	function wp_mail($to,$subject,$body){$GLOBALS['mail']=compact('to','subject','body');return true;}
	$schema['settings']=array('title'=>'Request','store'=>false,'notify'=>true,'recipient'=>'admin@example.org','success'=>'Received');
	$_POST=array('token'=>str_repeat('a',64),'fields'=>array('product'=>'20','unexpected'=>'ignore'),'recipient'=>'ignore@example.org');
	try { Forms::submit(); } catch(RuntimeException $e){check($e->getCode()===200);}
	check($mail['to']==='admin@example.org' && $mail['body']==='product: Windows (20)');
	echo "Form loop and validation checks passed.\n";
}
