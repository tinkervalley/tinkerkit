<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

abstract class TK_Base extends \Bricks\Element {
	public $category = 'tinkerkitforms';
	public $icon = 'ti-layout';
	public function get_label() {
		return 'TK ' . ( 'tk-group' === $this->name ? 'Choice Group' : ucfirst( substr( $this->name, 3 ) ) );
	}
	protected function tk_control( $key, $label, $type = 'text', $extra = array() ) {
		$this->controls[$key] = array_merge( compact( 'label', 'type' ), $extra );
	}
	protected function tk_select_control( $key, $label, $options ) {
		$this->tk_control( $key, $label, 'select', array( 'options'=>array_combine( $options, array_map( 'ucfirst', $options ) ), 'default'=>$options[0], 'clearable'=>false ) );
	}
	protected function tk_value( $key, $fallback = '' ) {
		$value = (string) ( $this->settings[$key] ?? $fallback );
		return trim( wp_strip_all_tags( strpos( $value, '{' ) === false ? $value : $this->render_dynamic_data( $value ) ) );
	}
	protected function tk_common_controls() {
		$this->tk_control( 'fieldName', 'Field name (unique, no spaces)' );
		$this->tk_control( 'label', 'Label' );
		$this->tk_control( 'required', 'Required', 'checkbox' );
		$this->tk_control( 'when', 'Show only when field (name)' );
		$this->tk_control( 'equals', 'Equals value', 'text', array( 'required'=>array( 'when', '!=', '' ) ) );
	}
	protected function tk_register_field( $type, $extra = array() ) {
		$name = $this->tk_value( 'fieldName' ) ?: 'field_' . $this->id;
		$when = $this->tk_value( 'when' );
		$equals = $this->tk_value( 'equals' );
		$label = $this->tk_value( 'label' );
		$required = ! empty( $this->settings['required'] );
		Forms::field( $name, compact( 'type','label','required','when','equals' ) + $extra );
		$this->set_attribute( '_root', 'data-tkf-field', $name );
		if ( $when ) {
			$this->set_attribute( '_root', 'data-when', $when );
			$this->set_attribute( '_root', 'data-equals', $equals );
		}
		return $name;
	}
	protected function tk_children_html() {
		return \Bricks\Frontend::render_children( $this );
	}
	protected function tk_error_html() {
		return '<span data-tkf-error role="alert"></span>';
	}
}

class TK_Form extends TK_Base {
	public $name = 'tk-form';
	public $nestable = true;
	public function set_controls() {
		$this->tk_control( 'formName', 'Form name / email subject', 'text', array( 'default'=>'Contact request' ) );
		$this->tk_control( 'recipient', 'Notification email (default: site admin)', 'text', array( 'hasDynamicData'=>false ) );
		$this->tk_control( 'store', 'Save entries in TK Submissions', 'checkbox' );
		$this->tk_control( 'noEmail', 'Disable notifications (requires storage)', 'checkbox' );
		$this->tk_control( 'success', 'Success message' );
	}
	public function get_nestable_children() {
		return array(
			array( 'name'=>'tk-field', 'label'=>'Name', 'settings'=>array( 'fieldName'=>'full_name','label'=>'Name','required'=>true ) ),
			array( 'name'=>'tk-field', 'label'=>'Email', 'settings'=>array( 'fieldName'=>'email','label'=>'Email','kind'=>'email','required'=>true ) ),
			array( 'name'=>'tk-field', 'label'=>'Message', 'settings'=>array( 'fieldName'=>'message','label'=>'Message','kind'=>'textarea' ) ),
			array( 'name'=>'tk-button' ),
		);
	}
	public function render() {
		$store = ! empty( $this->settings['store'] );
		$email = trim( $this->settings['recipient'] ?? '' );
		Forms::begin( array(
			'title'=>sanitize_text_field( $this->settings['formName'] ?? '' ) ?: 'Contact request',
			'store'=>$store, 'notify'=>! $store || empty( $this->settings['noEmail'] ),
			'recipient'=>is_email( $email ) ? $email : '',
			'success'=>$this->tk_value( 'success' ) ?: 'Thanks! Your message was received.',
		) );
		$html = $this->tk_children_html();
		$key = Forms::finish();
		$this->set_attribute( '_root', 'data-tkf-form', '1' );
		echo '<form ' . $this->render_attributes( '_root' ) . ' method="post" action="' . esc_url( admin_url( 'admin-ajax.php' ) ) . '">';
		echo '<input type="hidden" name="action" value="tvkit_submit"><input type="hidden" name="token" value="' . esc_attr( $key ) . '">';
		echo '<input type="text" hidden tabindex="-1" autocomplete="off" name="website_check">';
		echo $html;
		if ( ! $key && current_user_can( 'manage_options' ) ) echo '<p>Check for missing fields, duplicate names or empty/duplicate choice values.</p>';
		echo '<div role="status" tabindex="-1" data-tkf-status></div></form>';
	}
}

class TK_Field extends TK_Base {
	public $name = 'tk-field';
	public $icon = 'ti-pencil';
	public function set_controls() {
		$this->tk_select_control( 'kind', 'Input type', array( 'text','email','tel','number','date','url','textarea','select' ) );
		$this->tk_common_controls();
		$this->tk_control( 'placeholder', 'Placeholder' );
		$this->tk_control( 'initial', 'Default value' );
		$this->tk_control( 'autocomplete', 'Autocomplete' );
		$this->tk_control( 'options', 'Options: value | label per line', 'textarea', array( 'required'=>array( 'kind','=','select' ) ) );
		foreach ( array( 'Label'=>'[data-tkf-label]', 'Input'=>'.tk-input', 'Focus'=>'.tk-input:focus', 'Error'=>'[data-tkf-error]' ) as $key=>$selector ) {
			$this->tk_control( 'style'.$key, $key . ' typography', 'typography', array( 'css'=>array( array( 'property'=>'typography','selector'=>$selector ) ) ) );
		}
	}
	public function render() {
		$type = $this->settings['kind'] ?? 'text';
		if ( ! in_array( $type, array( 'text','email','tel','number','date','url','textarea','select' ), true ) ) $type = 'text';
		$options = array();
		if ( 'select' === $type ) foreach ( explode( "\n", $this->tk_value( 'options' ) ) as $row ) {
			$pair = array_map( 'trim', explode( '|', $row, 2 ) );
			if ( '' !== $pair[0] ) $options[$pair[0]] = $pair[1] ?? $pair[0];
		}
		$name = $this->tk_register_field( $type, compact( 'options' ) );
		$label = $this->tk_value( 'label' ) ?: $name;
		$value = $this->tk_value( 'initial' );
		$placeholder = $this->tk_value( 'placeholder' );
		$attrs = ' class="tk-input" name="fields[' . esc_attr( $name ) . ']" placeholder="' . esc_attr( $placeholder ) . '"';
		if ( ! empty( $this->settings['required'] ) ) $attrs .= ' required';
		if ( $this->tk_value( 'autocomplete' ) ) $attrs .= ' autocomplete="' . esc_attr( $this->tk_value( 'autocomplete' ) ) . '"';
		echo '<label ' . $this->render_attributes( '_root' ) . '><span data-tkf-label>' . esc_html( $label ) . '</span>';
		if ( 'textarea' === $type ) echo '<textarea' . $attrs . '>' . esc_textarea( $value ) . '</textarea>';
		elseif ( 'select' === $type ) {
			echo '<select' . $attrs . '><option value="">' . esc_html( $placeholder ) . '</option>';
			foreach ( $options as $v=>$text ) echo '<option value="' . esc_attr( $v ) . '"' . selected( $value, $v, false ) . '>' . esc_html( $text ) . '</option>';
			echo '</select>';
		} else echo '<input type="' . $type . '"' . $attrs . ' value="' . esc_attr( $value ) . '">';
		echo $this->tk_error_html() . '</label>';
	}
}

class TK_Group extends TK_Base {
	public $name = 'tk-group';
	public $nestable = true;
	public function set_controls() {
		$this->tk_select_control( 'kind','Choice type',array( 'radio','checkbox' ) );
		$this->tk_common_controls();
		foreach ( array( 'min'=>'Minimum','max'=>'Maximum' ) as $key=>$label ) {
			$this->tk_control( $key, $label.' selections', 'number', array( 'min'=>0, 'required'=>array( 'kind','=','checkbox' ) ) );
		}
		$this->tk_control( 'autoNext','Advance on selection','checkbox',array( 'required'=>array( 'kind','=','radio' ) ) );
	}
	public function get_nestable_children() {
		return array( array( 'name'=>'tk-choice' ) );
	}
	public function render() {
		$type = 'checkbox' === ( $this->settings['kind'] ?? '' ) ? 'checkbox' : 'radio';
		$min = 'checkbox' === $type ? absint( $this->settings['min'] ?? 0 ) : 0;
		$max = 'checkbox' === $type ? absint( $this->settings['max'] ?? 0 ) : 0;
		$name = $this->tk_register_field( $type, compact( 'min','max' ) );
		$previous = Forms::group();
		Forms::group( $name );
		$this->set_attribute( '_root', 'data-tkf-group', $type );
		$this->set_attribute( '_root', 'data-min', (string) max( $min, (int) ! empty( $this->settings['required'] ) ) );
		if ( $max ) $this->set_attribute( '_root','data-max',(string) $max );
		if ( ! empty( $this->settings['autoNext'] ) && 'radio' === $type ) $this->set_attribute( '_root','data-auto-next','1' );
		echo '<fieldset ' . $this->render_attributes( '_root' ) . '><legend>' . esc_html( $this->tk_value( 'label' ) ?: $name ) . '</legend>';
		echo $this->tk_children_html() . $this->tk_error_html() . '</fieldset>';
		Forms::group( $previous );
	}
}

class TK_Choice extends TK_Base {
	public $name = 'tk-choice';
	public $nestable = true;
	public $icon = 'ti-check-box';
	public function set_controls() {
		if ( is_callable( array( $this, 'get_loop_builder_controls' ) ) ) {
			$this->controls = array_merge( $this->controls, $this->get_loop_builder_controls() );
		}
		$this->controls += array(
			'hasLoop'=>array( 'type'=>'checkbox', 'label'=>'Use query loop' ),
			'query'=>array( 'type'=>'query', 'label'=>'Query', 'required'=>array( 'hasLoop','!=','' ) ),
		);
		$this->tk_control( 'optionValue','Value (e.g. {post_id})' );
		$this->tk_control( 'optionLabel','Accessible label (e.g. {post_title})' );
		$this->tk_control( 'checked','Selected by default','checkbox' );
		$this->tk_control( 'disabled','Disabled','checkbox' );
		$this->tk_control( 'visibleInput','Show native input','checkbox' );
		foreach ( array( 'Selected'=>'.is-selected','Disabled'=>'.is-disabled','Focus'=>':focus-within','Invalid'=>'.is-invalid' ) as $state=>$selector ) {
			$this->tk_control( 'background'.$state, $state.' background', 'color', array( 'css'=>array( array( 'property'=>'background-color','selector'=>'&'.$selector ) ) ) );
		}
	}
	public function get_nestable_children() {
		return array( array( 'name'=>'text-basic','settings'=>array( 'text'=>'Option' ) ) );
	}
	public function render() {
		static $rendering = array();
		if ( ! empty( $this->settings['hasLoop'] ) && empty( $rendering[$this->id] ) ) {
			$element = $this->element;
			$query = new \Bricks\Query( $element );
			unset( $element['settings']['hasLoop'] );
			$rendering[$this->id] = true;
			try {
				echo $query->render( 'Bricks\Frontend::render_element', array( 'element'=>$element ) );
			} finally {
				unset( $rendering[$this->id] );
			}
			return;
		}
		$name = Forms::group();
		$value = $this->tk_value( 'optionValue' );
		if ( '' === $value && empty( $this->settings['optionValue'] ) ) $value = $this->id;
		$label = $this->tk_value( 'optionLabel' );
		$disabled = ! empty( $this->settings['disabled'] );
		$checked = ! empty( $this->settings['checked'] );
		$multi = Forms::choice( $value, $label ?: $value, $disabled );
		$this->set_attribute( '_root', 'data-tkf-choice', '1' );
		if ( $checked ) $this->set_attribute( '_root', 'class', 'is-selected' );
		if ( $disabled ) $this->set_attribute( '_root', 'class', 'is-disabled' );
		echo '<label ' . $this->render_attributes( '_root' ) . '>';
		echo '<input type="' . ( $multi ? 'checkbox' : 'radio' ) . '" name="fields[' . esc_attr( $name ) . ']' . ( $multi ? '[]' : '' ) . '" value="' . esc_attr( $value ) . '"';
		if ( $label ) echo ' aria-label="' . esc_attr( $label ) . '"';
		if ( $disabled ) echo ' disabled';
		if ( $checked ) echo ' checked';
		if ( empty( $this->settings['visibleInput'] ) ) echo ' class="tk-sr-only"';
		echo '>' . $this->tk_children_html() . '</label>';
	}
}

class TK_Step extends TK_Base {
	public $name = 'tk-step';
	public $nestable = true;
	public function render() {
		$this->set_attribute( '_root', 'data-tkf-step', '1' );
		echo '<div ' . $this->render_attributes( '_root' ) . ' tabindex="-1">' . $this->tk_children_html() . '</div>';
	}
}

class TK_Button extends TK_Base {
	public $name = 'tk-button';
	public function set_controls() {
		$this->tk_select_control( 'kind','Action',array( 'submit','next','previous','reset' ) );
		$this->tk_control( 'text','Text' );
	}
	public function render() {
		$kind = $this->tk_value( 'kind','submit' );
		$this->set_attribute( '_root','data-tkf-action',$kind );
		$type = in_array( $kind, array( 'submit','reset' ), true ) ? $kind : 'button';
		echo '<button ' . $this->render_attributes( '_root' ) . ' type="' . $type . '">' . esc_html( $this->tk_value( 'text' ) ?: ucfirst( $kind ) ) . '</button>';
	}
}

class TK_Message extends TK_Base {
	public $name = 'tk-message';
	public function set_controls() {
		$this->tk_select_control( 'kind','Show on',array( 'success','error','submitting' ) );
		$this->tk_control( 'text','Message' );
	}
	public function render() {
		$kind = $this->tk_value( 'kind','success' );
		$this->set_attribute( '_root','data-tkf-message',$kind );
		echo '<div ' . $this->render_attributes( '_root' ) . ' role="status">' . esc_html( $this->tk_value( 'text' ) ?: ucfirst( $kind ) ) . '</div>';
	}
}
