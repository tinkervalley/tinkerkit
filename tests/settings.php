<?php
use TinkerValley\Kit\Settings;
define( 'ABSPATH', __DIR__ );
require __DIR__ . '/../tinkerkit/includes/settings.php';

function wp_roles() {
	return new class {
		public function get_names() {
			return array( 'editor' => 'Editor', 'member' => 'Custom Member' );
		}
	};
}
function is_admin() { return $GLOBALS['dashboard']; }
function is_user_logged_in() { return ! empty( $GLOBALS['logged_in'] ); }
function wp_get_current_user() { return (object) array( 'roles' => $GLOBALS['roles'] ); }
function get_option( $key, $default ) { return $GLOBALS['options'][ $key ] ?? $default; }
function expect( $result, $expected ) {
	if ( $result !== $expected ) throw new Exception( 'Unexpected result: ' . json_encode( $result ) );
}
$dashboard = false;
$logged_in = true;
$roles = array( 'editor', 'member' );
expect( Settings::toolbar( true ), true );
$options[ Settings::OPTION ] = Settings::sanitize_roles( array( '', 'unknown', 'member', 'member', array() ) );
expect( $options[ Settings::OPTION ], array( 'member' ) );
expect( Settings::toolbar( true ), false );
$dashboard = true;
expect( Settings::toolbar( true ), true );
$dashboard = false;
$logged_in = false;
expect( Settings::toolbar( true ), true );
$logged_in = true;
$roles = array( 'editor' );
expect( Settings::toolbar( true ), true );
expect( Settings::toolbar( false ), false );
expect( Settings::sanitize_roles( array( '' ) ), array() );
echo "Admin bar checks passed.\n";
