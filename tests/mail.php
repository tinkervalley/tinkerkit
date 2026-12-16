<?php
use TinkerValley\Kit\Mail;
define( 'ABSPATH', __DIR__ );
require __DIR__ . '/../tinkerkit/includes/mail.php';
function get_option($key,$default){return $GLOBALS['options'][$key]??$default;}
function update_option($key,$value,$autoload){$GLOBALS['options'][$key]=$value;}
function wp_salt($scheme){return 'fixture';}
function get_current_blog_id(){return 1;}
function wp_json_encode($data){return json_encode($data);}
function sanitize_text_field($v){return trim(strip_tags($v));}
function is_email($v){return filter_var($v,FILTER_VALIDATE_EMAIL);}
function wp_html_excerpt($v,$n){return substr($v,0,$n);}
function verify_mail($value,$label){if(!$value)throw new Exception($label);}
class FakeMailer {
	public $Host, $Port, $SMTPDebug, $Timeout, $SMTPSecure, $Username, $Password, $SMTPAuth, $From, $FromName='WordPress', $smtp=false;
	public function isSMTP(){$this->smtp=true;}
	public function setFrom($from,$name,$auto){$this->From=$from;$this->FromName=$name;}
}
function wp_mail($to,$subject,$message){
	global $phpmailer;
	$phpmailer=new FakeMailer();
	Mail::configure($phpmailer);
	verify_mail($phpmailer->smtp && $phpmailer->Host==='smtp.example.com','Test must use saved SMTP');
	Mail::accepted(compact('to','subject','message'));
	return true;
}
$phpmailer=new FakeMailer();
$initial=$phpmailer;
$post=array('host'=>'smtp.example.com','port'=>'587','security'=>'tls','user'=>'test','password'=>'','from'=>'site@example.org','name'=>'Site','log'=>'1');
verify_mail(Mail::save($post)==='saved','Save disabled settings');
Mail::configure($phpmailer);
verify_mail(!$phpmailer->smtp,'Disabled mailer untouched');
verify_mail(Mail::test('bad')==='recipient','Reject invalid recipient');
verify_mail(Mail::test('test@example.org')==='sent','Send test');
verify_mail($phpmailer===$initial && !$phpmailer->smtp,'Restore mailer');
verify_mail(count($options[Mail::LOG])===1,'Log disabled test');
$post['enabled']='1';
verify_mail(Mail::save($post)==='saved','Enable SMTP');
Mail::configure($phpmailer);
verify_mail($phpmailer->smtp && $phpmailer->Port===587 && $phpmailer->From==='site@example.org','Apply SMTP');
verify_mail(Mail::save(array_merge($post,array('host'=>'bad;other'))) === 'invalid','Reject multiple hosts');
if(function_exists('openssl_encrypt')){
	$post['auth']='1';
	$post['password']='fixture-only!';
	verify_mail(Mail::save($post)==='saved','Encrypt password');
	verify_mail(strpos(serialize($options),'fixture-only!')===false,'No plaintext stored');
	$post['password']='';
	verify_mail(Mail::save($post)==='saved','Preserve password');
	verify_mail(Mail::save(array_merge($post,array('host'=>'other.example.com')))==='password','Bind credential to host');
	Mail::configure($phpmailer);
	verify_mail($phpmailer->Password==='fixture-only!' && $phpmailer->SMTPAuth,'Decrypt credential');
	echo "Encryption checks passed.\n";
} else echo "OpenSSL unavailable; skipped encryption checks.\n";
for($i=0;$i<12;$i++)Mail::accepted(array('to'=>array('to@example.com'),'subject'=>'Message '.$i,'message'=>'private body'));
Mail::accepted(array('subject'=>'Password reset 123456'));
Mail::failed(new class {
	function get_error_message(){return 'Authentication failed: private error';}
	function get_error_data(){return array('subject'=>'Contact','message'=>'private body');}
});
$log=$options[Mail::LOG];
verify_mail(count($log)===10 && $log[0]['status']==='Failed: authentication','Bounded failure log');
verify_mail($log[1]['subject']==='[Private subject]' && strpos(serialize($log),'private')===false,'Redaction');
echo "Mail checks passed.\n";
