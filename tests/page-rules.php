<?php
require __DIR__ . '/visual-updater.php';
function get_option( $key, $default = null ) { return $GLOBALS['lib']; }
function is_page() { return 'page' === $GLOBALS['kind']; }
function is_home() { return 'blog' === $GLOBALS['kind']; }
function get_queried_object_id() { return $GLOBALS['page']; }
function wp_send_json_error( $message, $status ) { throw new InvalidArgumentException( $message ); }
function expect_pages( $expected ) {
	$found = array_column( TinkerValley\Kit\live_configs(), 'id' );
	if ( $found !== $expected ) throw new Exception( json_encode( $found ) );
}
$lib = array( 'folderPages'=>array( 'Home'=>array( 'mode'=>'include','ids'=>array( 10 ) ) ), 'items'=>array() );
foreach ( array( 'legacy'=>null, 'inherit'=>'inherit','global'=>'all','only'=>'include','except'=>'exclude','empty'=>'include' ) as $id=>$mode ) {
	$config = array( 'enabled'=>true, 'trigger'=>array( 'type'=>'load' ) );
	if ( $mode ) $config['pages'] = TinkerValley\Kit\clean_page_rule( array( 'mode'=>$mode,'ids'=>'empty' === $id ? array() : array( 22 ) ), true );
	$lib['items'][] = array( 'config'=>$config,'status'=>'publish','title'=>$id,'id'=>$id,'folder'=>'Home' );
}
$page = 10;
$kind = 'page';
expect_pages( array( 'legacy','inherit','global','except' ) );
$kind = 'archive';
expect_pages( array( 'global','except' ) );
$page = 22;
$kind = 'blog';
expect_pages( array( 'global','only' ) );
$lib['folderPages']['Home']['mode'] = 'exclude';
expect_pages( array( 'legacy','inherit','global','only' ) );
unset( $lib['folderPages'] );
expect_pages( array( 'legacy','inherit','global','only' ) );
try {
	TinkerValley\Kit\clean_page_rule( array( 'mode'=>'include','ids'=>array( -1 ) ) );
	throw new Exception( 'Invalid ID accepted' );
} catch ( InvalidArgumentException $expected ) {}
echo "Page rule checks passed.\n";
