<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

trait Performance_Images {
	public static function image_paths( $id ) {
		$source = get_attached_file( $id, true );
		$base = wp_get_upload_dir()['basedir'] . '/';
		if ( ! $source || 0 !== strpos( $source, $base ) ) return array();
		$meta = wp_get_attachment_metadata( $id );
		$files = array( $source );
		foreach ( $meta['sizes'] ?? array() as $size ) $files[] = dirname( $source ) . '/' . basename( $size['file'] );
		if ( ! empty( $meta['original_image'] ) ) $files[] = dirname( $source ) . '/' . basename( $meta['original_image'] );
		$out = array();
		foreach ( $files as $file ) {
			$rel = substr( $file, strlen( $base ) );
			if ( preg_match( '~^(?:[\w-]+/)*[\w.-]+\.(?:jpe?g|png)$~iD', $rel ) ) $out[$file] = $file;
		}
		return $out;
	}

	private const OUTPUTS = '_tvkit_generated_images';

	// Only delete a recorded output if it still contains the bytes we wrote.
	private static function owned( $file, $digest ) {
		return is_string( $digest ) && is_file( $file ) && ! is_link( $file )
			&& hash_file( 'sha256', $file ) === $digest;
	}

	public static function remove_images( $id ) {
		$files = get_post_meta( $id, self::OUTPUTS, true );
		if ( ! is_array( $files ) || ! $files ) return;
		$root = realpath( wp_get_upload_dir()['basedir'] );
		if ( ! $root ) return;
		foreach ( $files as $rel=>$digest ) {
			if ( ! preg_match( '~^(?:[\w-]+/)*[\w.-]+\.(?:jpe?g|png)\.(?:avif|webp)$~iD', $rel ) ) continue;
			$path = $root . '/' . $rel;
			if ( realpath( $path ) === $path && self::owned( $path, $digest ) ) @unlink( $path );
		}
	}

	private static function convert( $id, $file, $dest, $type, &$reason ) {
		$reason = 'Source file missing';
		if ( ! is_file( $file ) ) return 'skipped';
		$base = wp_get_upload_dir()['basedir'] . '/';
		$rel = substr( $dest, strlen( $base ) );
		$files = get_post_meta( $id, self::OUTPUTS, true );
		if ( ! is_array( $files ) ) $files = array();
		$replace = false;
		if ( file_exists( $dest ) || is_link( $dest ) ) {
			$reason = 'Existing untracked output preserved';
			if ( ! isset( $files[$rel] ) || is_link( $dest ) ) return 'skipped';
			$reason = 'Already up to date';
			if ( filesize( $dest ) && filemtime( $dest ) >= filemtime( $file ) ) return 'skipped';
			$reason = 'Output changed externally; preserved';
			if ( ! self::owned( $dest, $files[$rel] ) ) return 'skipped';
			$replace = true;
		}
		$dimensions = @getimagesize( $file );
		if ( $dimensions ) {
			$limit = wp_convert_hr_to_bytes( ini_get( 'memory_limit' ) );
			$estimate = $dimensions[0] * $dimensions[1] * 8 + 16 * MB_IN_BYTES;
			if ( $limit > 0 && $estimate > $limit - memory_get_usage( true ) ) {
				$reason = "Large image ({$dimensions[0]} × {$dimensions[1]}) exceeds estimated memory budget. Original retained.";
				return 'skipped';
			}
		}
		$mime = 'image/' . $type;
		$reason = 'WordPress has no encoder for ' . strtoupper( $type );
		if ( ! wp_image_editor_supports( array( 'mime_type'=>$mime ) ) ) return 'failed';
		$reason = 'Cannot create output directory';
		if ( ! wp_mkdir_p( dirname( $dest ) ) ) return 'failed';
		$tmp = dirname( $dest ) . '/tk-' . wp_generate_uuid4() . '.' . $type;
		try {
			$editor = wp_get_image_editor( $file, array( 'output_mime_type'=>$mime ) );
			if ( is_wp_error( $editor ) ) { $reason = $editor->get_error_message(); return 'failed'; }
			$editor->set_quality( 82 );
			$result = $editor->save( $tmp, $mime );
			if ( is_wp_error( $result ) ) { $reason = $result->get_error_message(); return 'failed'; }
			$reason = 'Encoder returned an empty or invalid image';
			if ( $result['path'] !== $tmp || ! is_file( $tmp ) || ! filesize( $tmp )
				|| wp_get_image_mime( $tmp ) !== $mime ) return 'failed';
			$reason = 'Could not write output file';
			$digest = hash_file( 'sha256', $tmp );
			if ( ! $digest ) return 'failed';
			clearstatcache( true, $dest );
			if ( $replace ? ! self::owned( $dest, $files[$rel] ) : ( file_exists( $dest ) || is_link( $dest ) ) ) {
				$reason = 'Output changed during conversion; preserved';
				return 'skipped';
			}
			if ( ! rename( $tmp, $dest ) ) return 'failed';
			$files[$rel] = $digest;
			update_post_meta( $id, self::OUTPUTS, $files );
			$reason = size_format( filesize( $file ) ) . ' → ' . size_format( filesize( $dest ) );
			return 'converted';
		} catch ( \Throwable $e ) {
			$reason = $e->getMessage();
			return 'failed';
		} finally { if ( is_file( $tmp ) ) unlink( $tmp ); }
	}

	public static function images( $automatic = true, $interactive = false ) {
		global $wpdb;
		$s = self::config();
		if ( ! $s['images'] ) return;
		$lock = self::dir() . '/images.lock';
		$fh = @fopen( $lock, 'c' );
		if ( ! $fh && ! $automatic ) throw new \RuntimeException( 'Cannot open images.lock. Check folder permissions.' );
		if ( ! $fh || ! flock( $fh, LOCK_EX | LOCK_NB ) ) return;
		try {
			wp_cache_delete( 'tvkit_image_state', 'options' );
			$state = get_option( 'tvkit_image_state', array() );
			if ( empty( $state['running'] ) ) $state = array( 'id'=>0, 'offset'=>0, 'converted'=>0, 'skipped'=>0, 'failed'=>0, 'log'=>array() );
			$start = microtime( true );
			$state['running'] = true;
			$left = $s['batch'];
			$encoded = false;
			// Only a terminated worker can leave a current task behind once we own the lock.
			$interrupted = $state['current'] ?? '';
			$ids = $wpdb->get_col( $wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts} WHERE ID > %d AND post_type='attachment' AND post_status='inherit' AND post_mime_type IN ('image/jpeg','image/png') ORDER BY ID LIMIT %d",
				$state['id'], $left+1 ) );
			foreach ( $ids as $id ) {
				$tasks = array();
				foreach ( self::image_paths( $id ) as $file=>$path ) {
					foreach ( array( 'avif','webp' ) as $ext ) if ( $s[$ext] ) $tasks[] = array( $file, "$path.$ext", $ext );
				}
				if ( ! $tasks ) self::record( $state, 'skipped', 'Attachment #' . $id, 'No supported local upload path' );
				for ( $i = $state['offset']; $i < count( $tasks ); $i++ ) {
					// Run Now streams results. Release PHP memory after each encoder call,
					// but let already-current files advance without one HTTP request apiece.
					if ( $left <= 0 || ( $interactive && $encoded ) || microtime( true ) - $start > ( $interactive ? 4 : 15 ) ) break 2;
					list( $file, $dest, $ext ) = $tasks[$i];
					$state['current'] = substr( $dest, strlen( wp_get_upload_dir()['basedir'] . '/' ) );
					if ( $interrupted === $state['current'] ) {
						self::record( $state, 'failed', $interrupted, 'Previous conversion interrupted. Original retained; continuing this scan.' );
						$state['offset'] = $i+1;
						$left--;
						$interrupted = '';
						continue;
					}
					update_option( 'tvkit_image_state', $state, false );
					$result = self::convert( $id, $file, $dest, $ext, $reason );
					$encoded = 'skipped' !== $result;
					self::record( $state, $result, $state['current'], $reason );
					$state['offset'] = $i+1;
					$left--;
				}
				$state['id'] = (int) $id;
				$state['offset'] = 0;
			}
			$state['running'] = $ids && ( $state['id'] < (int) end( $ids ) || count( $ids ) > $s['batch'] );
			$state['current'] = '';
			$state['time'] = current_time( 'mysql' );
			update_option( 'tvkit_image_state', $state, false );
			if ( $automatic && $state['running'] && ! wp_next_scheduled( 'tvkit_image_batch' ) )
				wp_schedule_single_event( time()+30, 'tvkit_image_batch' );
		} finally { fclose( $fh ); }
	}

	// WordPress updates attachment metadata repeatedly as it creates sizes. Wait
	// until the saved metadata can be read and coalesce notifications per upload.
	public static function queue_upload( $meta_id, $id, $key ) {
		if ( '_wp_attachment_metadata' !== $key || ! in_array( get_post_mime_type( $id ), array( 'image/jpeg', 'image/png' ), true ) ) return;
		$args = array( (int) $id, 0 );
		if ( ! wp_next_scheduled( 'tvkit_convert_upload', $args ) )
			wp_schedule_single_event( time()+30, 'tvkit_convert_upload', $args );
	}

	public static function convert_upload( $id, $offset = 0 ) {
		$s = self::config();
		if ( ! $s['images'] || empty( $s['upload'] ) ) return;
		$fh = @fopen( self::dir() . '/images.lock', 'c' );
		if ( ! $fh ) return;
		if ( ! flock( $fh, LOCK_EX | LOCK_NB ) ) {
			fclose( $fh );
			wp_schedule_single_event( time()+60, 'tvkit_convert_upload', array( $id, $offset ) );
			return;
		}
		try {
			$index = 0;
			$start = microtime( true );
			foreach ( self::image_paths( $id ) as $file=>$path ) {
				foreach ( array( 'avif', 'webp' ) as $ext ) {
					if ( empty( $s[$ext] ) ) continue;
					if ( $index < $offset ) { $index++; continue; }
					if ( $index - $offset >= $s['batch'] || microtime( true ) - $start > 10 ) {
						wp_schedule_single_event( time()+30, 'tvkit_convert_upload', array( $id, $index ) );
						return;
					}
					if ( 'failed' === self::convert( $id, $file, "$path.$ext", $ext, $reason ) ) error_log( 'TinkerKit: ' . $reason );
					$index++;
				}
			}
		} finally { fclose( $fh ); }
	}
	public static function schedule_images() {
		$s = self::config();
		if ( ! $s['images'] || 'manual' === $s['frequency'] || wp_next_scheduled( 'tvkit_image_start' ) ) return;
		$now = current_datetime();
		list( $h, $m ) = explode( ':', $s['time'] );
		$next = $now->setTime( (int) $h, (int) $m );
		if ( $next <= $now ) $next = $next->modify( '+1 day' );
		if ( 'weekly' === $s['frequency'] ) {
			while ( (int) $next->format( 'w' ) !== $s['day'] ) $next = $next->modify( '+1 day' );
		}
		wp_schedule_single_event( $next->getTimestamp(), 'tvkit_image_start' );
	}
}
