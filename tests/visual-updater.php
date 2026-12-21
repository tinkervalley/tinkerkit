<?php
define( 'ABSPATH', __DIR__ );
define( 'MINUTE_IN_SECONDS', 60 );
function add_action( ...$args ) {}
function register_deactivation_hook( ...$args ) {}
function add_filter( ...$args ) {}
function plugin_basename( $file ) { return basename( dirname( $file ) ) . '/' . basename( $file ); }
function get_site_transient( $key ) { return $GLOBALS['cached'] ?? false; }
function set_site_transient( $key, $data, $seconds ) { $GLOBALS['cached'] = $data; }
function wp_remote_get( $url, $args ) { return $GLOBALS['fixtures']; }
function is_wp_error( $response ) { return false; }
function wp_remote_retrieve_response_code( $response ) { return 200; }
function wp_remote_retrieve_body( $response ) { return json_encode( $response ); }
require __DIR__ . '/../tinkerkit/tinkerkit.php';

function test_release( $tag, $name = 'tinkerkit.zip' ) {
	return array( 'tag_name' => $tag, 'assets' => array( array( 'name' => $name, 'state' => 'uploaded' ) ) );
}
$fixtures = array(
	test_release( 'gsap-v9.9.9' ),
	test_release( 'v8.0.0', 'wrong.zip' ),
	test_release( 'v7.0.0' ) + array( 'draft' => true ),
	test_release( 'v6.0.0' ) + array( 'prerelease' => true ),
	test_release( 'v5.0.0-beta' ),
	test_release( 'v0.1.10' ),
	test_release( 'v0.1.9' ),
);
$update = TinkerValley\Kit\visual_update( false, array(), 'tinkerkit/tinkerkit.php' );
if ( '0.1.10' !== $update['version'] || 'https://github.com/tinkervalley/tinkerkit/releases/download/v0.1.10/tinkerkit.zip' !== $update['package'] ) throw new Exception( 'Incorrect update' );
if ( 'unchanged' !== TinkerValley\Kit\visual_update( 'unchanged', array(), 'other/plugin.php' ) ) throw new Exception( 'Other plugin affected' );
if ( TinkerValley\Kit\select_release( array_slice( $fixtures, 0, 5 ) ) ) throw new Exception( 'Invalid release accepted' );
echo "Update checks passed.\n";
