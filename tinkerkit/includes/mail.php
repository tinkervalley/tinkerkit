<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class Mail {
	const OPTION = 'tvkit_smtp';
	const LOG = 'tvkit_mail_log';
	private static $testing = false;

	public static function init() {
		add_action( 'admin_post_tvkit_mail', array( self::class, 'handle' ) );
		add_action( 'phpmailer_init', array( self::class, 'configure' ), 100 );
		add_action( 'wp_mail_succeeded', array( self::class, 'accepted' ) );
		add_action( 'wp_mail_failed', array( self::class, 'failed' ) );
	}

	private static function settings() {
		return get_option( self::OPTION, array() ) + array(
			'enabled'=>false, 'host'=>'', 'port'=>587, 'security'=>'tls', 'auth'=>true,
			'user'=>'', 'secret'=>'', 'from'=>'', 'name'=>'', 'log'=>true,
		);
	}

	private static function key() {
		return hash_hmac( 'sha256', 'tvkit-smtp:' . get_current_blog_id(), wp_salt( 'auth' ), true );
	}

	// Bind a saved credential to its SMTP destination and login.
	private static function binding( $s ) {
		return wp_json_encode( array( $s['host'], $s['port'], $s['security'], $s['user'] ) );
	}

	private static function encrypt( $password, $s ) {
		$iv = random_bytes( 12 );
		$cipher = openssl_encrypt( $password, 'aes-256-gcm', self::key(), OPENSSL_RAW_DATA, $iv, $tag, self::binding( $s ) );
		return false === $cipher ? '' : base64_encode( $iv . $tag . $cipher );
	}

	private static function password( $s ) {
		$raw = base64_decode( $s['secret'], true );
		if ( ! function_exists( 'openssl_decrypt' ) || strlen( $raw ) < 29 ) return false;
		return openssl_decrypt( substr( $raw, 28 ), 'aes-256-gcm', self::key(), OPENSSL_RAW_DATA,
			substr( $raw, 0, 12 ), substr( $raw, 12, 16 ), self::binding( $s ) );
	}

	public static function configure( $mailer ) {
		$s = self::settings();
		if ( ! $s['enabled'] && ! self::$testing ) return;
		$mailer->isSMTP();
		$mailer->Host = $s['host'];
		$mailer->Port = $s['port'];
		$mailer->SMTPSecure = $s['security'];
		$mailer->SMTPAuth = $s['auth'];
		$mailer->Username = $s['auth'] ? $s['user'] : '';
		$mailer->Password = $s['auth'] ? (string) self::password( $s ) : '';
		$mailer->SMTPDebug = 0;
		$mailer->Timeout = 15;
		$mailer->setFrom( $s['from'], $s['name'] ?: $mailer->FromName, false );
	}

	public static function accepted( $data ) {
		self::record( $data, 'Accepted' );
	}
	public static function failed( $error ) {
		// Raw errors may contain server replies or credentials.
		$message = $error->get_error_message();
		$status = 'Failed';
		if ( stripos( $message, 'authenticat' ) !== false ) $status = 'Failed: authentication';
		elseif ( stripos( $message, 'connect' ) !== false ) $status = 'Failed: connection';
		elseif ( stripos( $message, 'address' ) !== false ) $status = 'Failed: address';
		self::record( (array) $error->get_error_data(), $status );
	}
	private static function record( $data, $status ) {
		$s = self::settings();
		if ( ! $s['log'] || ( ! $s['enabled'] && ! self::$testing ) ) return;
		$log = get_option( self::LOG, array() );
		$to = array_filter( (array) ( $data['to'] ?? array() ), 'is_string' );
		$subject = sanitize_text_field( $data['subject'] ?? '' );
		// Do not retain likely one-time codes or reset links in subjects.
		if ( preg_match( '/\b\d{4,}\b|https?:\/\/|password|verification|one.time|login code|security code|otp/i', $subject ) ) $subject = '[Private subject]';
		array_unshift( $log, array(
			'time'=>time(), 'to'=>wp_html_excerpt( sanitize_text_field( implode( ', ', $to ) ), 200 ),
			'subject'=>wp_html_excerpt( $subject, 160 ), 'status'=>$status,
		) );
		update_option( self::LOG, array_slice( $log, 0, 10 ), false );
	}

	public static function save( $post ) {
		$old = self::settings();
		$s = array();
		foreach ( array( 'enabled','auth','log' ) as $field ) $s[$field] = ! empty( $post[$field] );
		foreach ( array( 'host','user','name','from','security','port','password' ) as $field ) {
			if ( ! is_string( $post[$field] ?? null ) ) return 'invalid';
		}
		$s['host'] = strtolower( trim( $post['host'] ) );
		$s['port'] = filter_var( $post['port'], FILTER_VALIDATE_INT, array( 'options'=>array( 'min_range'=>1,'max_range'=>65535 ) ) );
		$s['security'] = $post['security'];
		$s['user'] = trim( $post['user'] );
		$s['name'] = sanitize_text_field( $post['name'] );
		$s['from'] = trim( $post['from'] );
		if ( ! filter_var( $s['host'], FILTER_VALIDATE_DOMAIN, FILTER_FLAG_HOSTNAME ) || ! $s['port']
			|| ! in_array( $s['security'], array( 'tls','ssl' ), true ) || ! is_email( $s['from'] ) ) return 'invalid';
		$s['secret'] = '';
		if ( $s['auth'] ) {
			if ( ! function_exists( 'openssl_encrypt' ) ) return 'crypto';
			if ( '' === $s['user'] ) return 'invalid';
			$s['secret'] = '' === $post['password'] ? $old['secret'] : self::encrypt( $post['password'], $s );
			if ( false === self::password( $s ) ) return 'password';
		}
		update_option( self::OPTION, $s, false );
		return 'saved';
	}

	public static function test( $recipient ) {
		if ( ! is_string( $recipient ) || ! is_email( $recipient ) ) return 'recipient';
		$s = self::settings();
		if ( ! $s['host'] ) return 'missing';
		if ( $s['auth'] && false === self::password( $s ) ) return 'password';
		global $phpmailer;
		$previous = $phpmailer;
		$phpmailer = null;
		self::$testing = true;
		try {
			$sent = wp_mail( $recipient, 'TinkerKit SMTP test', 'This test email was sent using your saved TinkerKit SMTP settings.' );
		} finally {
			self::$testing = false;
			$phpmailer = $previous;
		}
		return $sent ? 'sent' : 'failed';
	}

	public static function handle() {
		if ( ! current_user_can( 'manage_options' ) ) wp_die( 'Administrator access required.' );
		check_admin_referer( 'tvkit_mail' );
		$post = wp_unslash( $_POST );
		switch ( $post['operation'] ?? '' ) {
			case 'save': $notice = self::save( $post ); break;
			case 'test': $notice = self::test( $post['recipient'] ?? '' ); break;
			case 'clear': delete_option( self::LOG ); $notice = 'cleared'; break;
			case 'disable':
				$s = self::settings();
				$s['enabled'] = false;
				update_option( self::OPTION, $s, false );
				$notice = 'disabled';
				break;
			default: wp_die( 'Unknown mail action.' );
		}
		wp_safe_redirect( admin_url( 'options-general.php?page=tinkerkit&mail_notice=' . $notice . '#tk-mail' ) );
		exit;
	}
	private static function start( $operation ) {
		echo '<form method="post" action="' . esc_url( admin_url( 'admin-post.php' ) ) . '">';
		wp_nonce_field( 'tvkit_mail' );
		echo '<input type="hidden" name="action" value="tvkit_mail"><input type="hidden" name="operation" value="' . esc_attr( $operation ) . '">';
	}

	public static function render() {
		$s = self::settings();
		$notices = array(
			'saved'=>'SMTP settings saved.', 'sent'=>'The mailer accepted the test. Check your inbox and spam folder.',
			'failed'=>'Test failed. Check the SMTP server, encryption, login and sender address.',
			'invalid'=>'Settings not saved. Check the hostname, port, encryption, sender and username.',
			'password'=>'Re-enter your SMTP password. It is required after changing server, login or WordPress salts.',
			'crypto'=>'Authenticated SMTP requires PHP OpenSSL.',
			'recipient'=>'Enter a valid test email address.', 'missing'=>'Save your SMTP settings before testing.',
			'disabled'=>'TinkerKit SMTP is disabled.', 'cleared'=>'Mail history cleared.',
		);
		$notice = isset( $_GET['mail_notice'] ) && is_string( $_GET['mail_notice'] ) ? sanitize_key( $_GET['mail_notice'] ) : '';
		?>
		<div class="tk-heading"><span>SMTP / Delivery</span><h2 id="tk-mail">Site-wide SMTP <small><?php echo $s['enabled'] ? 'Enabled' : 'Disabled'; ?></small></h2></div>
		<?php if ( isset( $notices[$notice] ) ) : ?>
			<div class="notice inline <?php echo in_array( $notice, array('saved','sent','disabled','cleared'), true ) ? 'notice-success' : 'notice-error'; ?>"><p><?php echo esc_html( $notices[$notice] ); ?></p></div>
		<?php endif; ?>
		<p>Applies to all WordPress wp_mail() messages, including password resets. Disable other SMTP plugins before testing or enabling.</p>
		<?php self::start( 'save' ); ?>
		<label><input type="checkbox" name="enabled" value="1" <?php checked( $s['enabled'] ); ?>> Send WordPress email through this SMTP server</label>
		<table class="form-table" role="presentation">
		<?php foreach ( array(
			'host'=>array('SMTP hostname','text','Example: smtp.example.com'),
			'port'=>array('Port','number','Usually 587 for STARTTLS or 465 for implicit TLS.'),
			'security'=>array('Encryption','select',''),
			'auth'=>array('Authentication','checkbox','Use a username and password. Turning this off removes the stored password.'),
			'user'=>array('Username','text',''),
			'password'=>array('Password','password', $s['secret'] ? 'Password saved. Leave blank to keep it.' : 'Use an app password if your provider requires one.'),
			'from'=>array('From email','email','Override sender address site-wide. Use an address authorized by your provider.'),
			'name'=>array('From name','text','Optional. Leave blank to keep each original sender name.'),
			'log'=>array('Recent mail','checkbox','Keep the last 10 mail attempts while enabled, including tests. Stores recipients and subjects, not bodies or attachments.'),
		) as $key=>$field ) : ?>
			<tr><th scope="row"><label for="tk-mail-<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $field[0] ); ?></label></th><td>
			<?php if ( 'select' === $field[1] ) : ?>
				<select id="tk-mail-security" name="security">
					<option value="tls" <?php selected( $s['security'], 'tls' ); ?>>STARTTLS</option>
					<option value="ssl" <?php selected( $s['security'], 'ssl' ); ?>>Implicit TLS (SSL)</option>
				</select>
			<?php elseif ( 'checkbox' === $field[1] ) : ?>
				<input type="checkbox" id="tk-mail-<?php echo esc_attr( $key ); ?>" name="<?php echo esc_attr( $key ); ?>" value="1" <?php checked( $s[$key] ); ?>>
			<?php else : ?>
				<input class="regular-text" id="tk-mail-<?php echo esc_attr( $key ); ?>" name="<?php echo esc_attr( $key ); ?>" type="<?php echo esc_attr( $field[1] ); ?>" value="<?php echo esc_attr( $s[$key] ?? '' ); ?>" <?php if ( 'password' === $key ) echo 'autocomplete="new-password"'; ?>>
			<?php endif; ?>
			<?php if ( $field[2] ) : ?><span class="description"><?php echo esc_html( $field[2] ); ?></span><?php endif; ?>
			</td></tr>
		<?php endforeach; ?>
		</table>
		<?php submit_button( 'Save SMTP settings' ); ?>
		</form>
		<?php if ( $s['enabled'] ) { self::start( 'disable' ); submit_button( 'Disable SMTP immediately', 'secondary' ); echo '</form>'; } ?>
		<h3>Test email</h3>
		<p>Save first. This uses the saved SMTP configuration even when site-wide sending is off.</p>
		<?php self::start( 'test' ); ?>
		<label>Send to <input type="email" class="regular-text" name="recipient" required value="<?php echo esc_attr( wp_get_current_user()->user_email ); ?>"></label>
		<?php submit_button( 'Send test email', 'secondary', 'submit', false ); ?>
		</form>
		<h3>Recent mail</h3>
		<p>Accepted means the mailer reported success, not confirmed inbox delivery.</p>
		<div class="tk-history"><table class="widefat striped"><thead><tr><th>Site time</th><th>To</th><th>Subject</th><th>Status</th></tr></thead><tbody>
		<?php $log = get_option( self::LOG, array() ); ?>
		<?php if ( ! $log ) echo '<tr><td colspan="4">No recent messages.</td></tr>'; ?>
		<?php foreach ( $log as $row ) : ?>
			<tr><td><?php echo esc_html( wp_date( 'Y-m-d H:i:s', $row['time'] ) ); ?></td><td><?php echo esc_html( $row['to'] ); ?></td><td><?php echo esc_html( $row['subject'] ); ?></td><td><?php echo esc_html( $row['status'] ); ?></td></tr>
		<?php endforeach; ?>
		</tbody></table></div>
		<?php if ( $log ) { self::start( 'clear' ); submit_button( 'Clear mail history', 'secondary' ); echo '</form>'; }
	}
}
