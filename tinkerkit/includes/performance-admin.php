<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;
if ( is_multisite() ) { echo '<p>These tools currently support single-site installations only.</p>'; return; }
$select = static function ( $name, $choices, $value, $label ) {
	echo '<select aria-label="' . esc_attr( $label ) . '" name="' . esc_attr( $name ) . '">';
	foreach ( $choices as $key=>$text ) echo '<option value="' . esc_attr( $key ) . '" ' . selected( $key, $value, false ) . '>' . esc_html( $text ) . '</option>';
	echo '</select>';
};
$check = static function ( $key, $label ) use ( $s ) {
	echo '<p><label><input type="checkbox" name="' . esc_attr( $key ) . '" value="1" ' . checked( $s[$key], true, false ) . '> ' . esc_html( $label ) . '</label></p>';
};
$open = static function () use ( $tab ) {
	echo '<form action="' . esc_url( admin_url( 'admin-post.php' ) ) . '" method="post"><input type="hidden" name="action" value="tvkit_performance"><input type="hidden" name="tab" value="' . esc_attr( $tab ) . '">';
	wp_nonce_field( 'tvkit_performance' );
};
$notes = array( 'save'=>'Settings saved.', 'batch'=>'Batch requested. See progress below.', 'preload'=>'Preload queued for WP-Cron.' );
if ( isset( $_GET['done'] ) && isset( $notes[$_GET['done']] ) ) echo '<div class="notice notice-success"><p>' . esc_html( $notes[$_GET['done']] ) . '</p></div>';
if ( 'cron' !== $tab ) :
	$cache = 'cache' === $tab;
	?>
	<section id="tk-monitor" data-tab="<?php echo esc_attr( $tab ); ?>" aria-label="Live activity">
		<header>
			<div><span class="tk-label">TinkerKit / Performance</span>
			<h2><?php echo $cache ? 'Page preload' : 'Image conversion'; ?> <small id="tk-state">Connecting</small></h2></div>
			<div class="tk-buttons">
				<?php if ( ! $cache ) : ?><button type="button" data-op="batch" disabled>Run one batch</button><?php endif; ?>
				<button type="button" data-op="start" disabled>Run Now</button>
			</div>
		</header>
		<div class="tk-metrics">
			<?php foreach ( array( 'inventory'=>$cache ? 'Cached on disk' : 'Library images', 'pending'=>$cache ? 'In queue' : 'Images left', 'success'=>$cache ? 'Cached this run' : 'Converted files', 'skipped'=>'Skipped', 'failed'=>'Failed' ) as $key=>$label ) : ?>
			<div><span><?php echo esc_html( $label ); ?></span><strong data-count="<?php echo esc_attr( $key ); ?>">—</strong></div>
			<?php endforeach; ?>
		</div>
		<div class="tk-line"><strong id="tk-progress"></strong><span id="tk-percent"></span></div>
		<progress max="100" value="0" aria-label="Run progress"></progress>
		<div class="tk-line"><span id="tk-current" role="status"></span><span id="tk-next"></span></div>
		<p id="tk-error" role="alert" hidden></p>
		<div class="tk-activity">
			<div class="tk-line"><h3>Recent activity</h3>
			<select aria-label="Filter recent activity"><option value="">All results</option><option value="failed">Failed</option><option value="skipped">Skipped</option><option value="<?php echo $cache ? 'cached' : 'converted'; ?>">Successful</option></select></div>
			<div class="tk-log"><table><thead><tr><th>Time</th><th>Result</th><th><?php echo $cache ? 'Path' : 'Output'; ?></th><th>Details</th></tr></thead><tbody></tbody></table></div>
			<p>Latest 100 results · <?php echo $cache ? 'Queue excludes the page being fetched. Run Now resumes the queue or starts a full preload.' : 'Progress tracks JPEG and PNG attachments. Results count each format and size. Keep this tab open for continuous manual conversion.'; ?></p>
		</div>
	</section>
	<div class="tk-config">
	<?php
endif;
$open();
if ( 'cron' === $tab ) :
	$file = ABSPATH . 'wp-cron.php';
	$pos = strpos( $file, '/httpdocs/' );
	$script = false === $pos ? $file : substr( $file, $pos+1 );
	?>
	<div class="tk-heading"><span>WP-Cron / Automation</span><h2>Scheduled tasks</h2></div>
	<p>Configure your host first. Run the task once and confirm it succeeds before disabling visitor-triggered cron. Cached visits bypass WordPress entirely.</p>
	<h3>Plesk → Scheduled Tasks → Run a PHP script</h3>
	<p>Script path <input readonly onclick="this.select()" class="large-text code" value="<?php echo esc_attr( $script ); ?>"></p>
	<p>PHP version: <?php echo esc_html( PHP_VERSION ); ?> · Arguments: leave blank · Run: Cron style <code>*/5 * * * *</code></p>
	<h3>Alternatively: full crontab entry</h3>
	<input readonly onclick="this.select()" class="large-text code" value="<?php echo esc_attr( "*/5 * * * * php '" . str_replace( "'", "'\\''", $file ) . "'" ); ?>">
	<p>Use your host’s PHP CLI path instead of php if required. Verify paths against your subscription root.</p>
	<?php $check( 'cron', 'Disable visitor-triggered WP-Cron (keep scheduled tasks available to the host)' ); ?>
	<p>Effective visitor cron: <strong><?php echo defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON ? 'Disabled' : 'Enabled'; ?></strong>. An existing DISABLE_WP_CRON constant takes precedence.</p>
<?php else : ?>
	<p>Disk serving requires Apache 2.4 with .htaccess overrides, mod_rewrite and standard WordPress paths. Back up .htaccess first. On Plesk, check that nginx passes these requests to Apache.</p>
	<p>Use a real five-minute host task under WP-Cron. Saving updates only the marked TinkerKit blocks. Disable the feature and save to remove its block.</p>
	<?php if ( 'cache' === $tab ) : ?>
	<h2>Page cache</h2>
	<?php $check( 'cache', 'Preload public pages and serve HTML from disk' ); ?>
	<p><code>wp-content/tinkerkit/cache/</code> · Saving rebuilds the cache from the homepage, published public posts, pages and their post-type archives. The changed post, home and archive refresh automatically. Trashing or unpublishing removes the old file.</p>
	<p>For public, identical HTML only. Exclude member areas, nonce-based forms, location-dependent content and custom checkout routes. Avoid other full-page caches. Requests with cookies, query strings or authorization bypass the cache.</p>
	<label>Excluded path prefixes (one per line, e.g. /members/)<br><textarea name="exclude" rows="3" class="regular-text"><?php echo esc_textarea( $s['exclude'] ); ?></textarea></label>
	<p><label>Refresh all every <input type="number" class="small-text" name="refresh" min="0" value="<?php echo (int) $s['refresh']; ?>"> minutes</label> · 0 = no expiration. Minimum 5 minutes. Existing HTML stays live during scheduled refresh.</p>
	<?php $check( 'hover', 'Prefetch public internal links on hover, even without disk caching' ); ?>
	<h3>Additional preload rules</h3>
	<p>Each row adds one action. Combine rows for multiple actions. The changed post is unavailable after deletion or on a timer.</p>
	<?php
	$types = self::types();
	$pages = array( 0=>'Select page' );
	foreach ( get_pages() as $page ) $pages[$page->ID] = $page->post_title . ' (#' . $page->ID . ')';
	$rule = static function ( $i, $r ) use ( $select, $types, $pages ) {
		$n = "rules[$i]";
		echo '<tr><td>';
		$select( $n.'[event]', array( 'change'=>'Any change','add'=>'Published','update'=>'Updated','delete'=>'Deleted / unpublished','interval'=>'Interval' ), $r['event'] ?? 'change', 'Trigger' );
		echo '</td><td><span data-source>';
		$select( $n.'[source]', $types, $r['source'] ?? 'post', 'Trigger post type' );
		echo '</span><label data-minutes><input class="small-text" type="number" min="5" name="'.$n.'[minutes]" value="'.(int) ( $r['minutes'] ?? 60 ).'"> min</label></td><td>';
		$select( $n.'[action]', array( 'changed'=>'Changed post','type'=>'All in type + archive','archive'=>'Archive','page'=>'Specific page','all'=>'Entire site' ), $r['action'] ?? 'type', 'Action' );
		echo '</td><td><span data-type>';
		$select( $n.'[type]', $types, $r['type'] ?? 'post', 'Target post type' );
		echo '</span><span data-page>';
		$select( $n.'[page]', $pages, $r['page'] ?? 0, 'Target page' );
		echo '</span></td><td><button type="button" class="button-link-delete">Remove</button></td></tr>';
	};
	?>
	<div style="overflow:auto"><table class="widefat striped"><thead><tr><th>Trigger</th><th>Source / interval</th><th>Preload</th><th>Target</th><th></th></tr></thead>
	<tbody id="tk-rules"><?php foreach ( $s['rules'] as $i=>$r ) $rule( $i, $r ); ?></tbody></table></div>
	<template id="tk-template"><?php $rule( 'NEW', array() ); ?></template>
	<p><button type="button" id="tk-add" class="button">+ Add rule</button></p>
	<script>
	(()=>{
		const body=document.getElementById('tk-rules');
		let index=body.rows.length;
		function sync(tr){
			const [event,,action]=tr.querySelectorAll('select');
			tr.querySelector('[data-source]').hidden=event.value==='interval';
			tr.querySelector('[data-minutes]').hidden=event.value!=='interval';
			tr.querySelector('[data-type]').hidden=!['type','archive'].includes(action.value);
			tr.querySelector('[data-page]').hidden=action.value!=='page';
		}
		Array.from(body.rows).forEach(sync);
		body.onchange=e=>sync(e.target.closest('tr'));
		body.onclick=e=>{if(e.target.matches('button'))e.target.closest('tr').remove()};
		document.getElementById('tk-add').onclick=()=>{
			const tr=document.getElementById('tk-template').content.firstElementChild.cloneNode(true);
			tr.querySelectorAll('[name]').forEach(el=>el.name=el.name.replace('[NEW]','['+index+']'));
			index++;body.append(tr);sync(tr);
		};
	})();
	</script>
	<?php else : ?>
	<h2>Image conversion</h2>
	<?php $check( 'images', 'Enable conversion and serve optimized images' ); ?>
	<p>Scans Media Library JPEG and PNG files including generated sizes. Originals are kept. Apache looks in <code>wp-content/tinkerkit/images/</code> for AVIF, then WebP, then falls back to the original.</p>
	<h3>Host capabilities</h3>
	<?php
	$gd = function_exists( 'gd_info' ) ? gd_info() : array();
	foreach ( array( 'avif'=>'AVIF', 'webp'=>'WebP' ) as $ext=>$label ) {
		$imagick = false;
		try { $imagick = class_exists( 'Imagick' ) && \Imagick::queryFormats( $label === 'WebP' ? 'WEBP' : 'AVIF' ); } catch ( \Throwable $e ) {}
		$check( $ext, $label . ' · Imagick: ' . ( $imagick ? 'yes' : 'no' ) . ' · GD: ' . ( ! empty( $gd[$label.' Support'] ) ? 'yes' : 'no' ) . ' · WordPress editor: ' . ( wp_image_editor_supports( array( 'mime_type'=>'image/'.$ext ) ) ? 'available' : 'unavailable' ) );
	}
	?>
	<p>Choose only supported formats. Availability does not guarantee enough memory for large images.</p>
	<p>Schedule <?php $select( 'frequency', array( 'manual'=>'Manual only', 'daily'=>'Daily', 'weekly'=>'Weekly' ), $s['frequency'], 'Frequency' ); ?>
	Weekly day <?php $select( 'day', array( 'Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday' ), $s['day'], 'Day' ); ?>
	<input type="time" name="time" required value="<?php echo esc_attr( $s['time'] ); ?>"> <?php echo esc_html( wp_timezone_string() ); ?></p>
	<p><label>Conversions per batch <input type="number" name="batch" min="1" max="50" value="<?php echo (int) $s['batch']; ?>"></label> · Scheduled scans continue automatically. Manual runs resume one batch at a time. Saving restarts the scan.</p>
	<?php endif; ?>
<?php endif; ?>
<?php submit_button( 'Save settings' ); ?>
</form>
<?php
if ( 'cron' !== $tab ) echo '</div>';
