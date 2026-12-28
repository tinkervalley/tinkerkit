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
	<p><code>wp-content/tinkerkit/cache/</code> · Saving or unpublishing a public post removes that URL's file only. The next visit is rendered by PHP and stored, so the visit after that is served from disk. Home and archives stay cached until a rule includes them. Saving a menu, switching the theme, or saving the GSAP library clears every cached page.</p>
	<p>Preload runs from the rules below, Refresh all, Run Now and the toolbar. A failed preload leaves the current file in place. Daily and weekly times use <?php echo esc_html( wp_timezone_string() ); ?> and need the host WP-Cron task. Each page is stored as HTML and gzip; browsers that accept gzip receive the compressed file.</p>
	<p>For public, identical HTML only. Exclude member areas, nonce-based forms, location-dependent content and custom checkout routes. Avoid other full-page caches. Authorization bypasses the cache. Logged-in HTML is not stored.</p>
	<?php $check( 'analytics', 'Serve existing public cache hits to visitors with only Google Analytics cookies (_ga, _ga_*, _gid)' ); ?>
	<p>Only cookie-free requests can populate the cache. Login, cart, consent, session and unknown cookies bypass it. Private, no-store, no-cache, Set-Cookie and Vary: Cookie responses are never stored.</p>
	<label>Excluded path prefixes (one per line, e.g. /members/)<br><textarea name="exclude" rows="3" class="regular-text"><?php echo esc_textarea( $s['exclude'] ); ?></textarea></label>
	<label>Ignored query parameters (one per line, e.g. utm_source)<br><textarea name="params" rows="3" class="regular-text"><?php echo esc_textarea( $s['params'] ?? '' ); ?></textarea></label>
	<p>Any other query parameter bypasses the cache. Listed parameters use the same file as the page without a query string.</p>
	<?php $detected = self::detect_origin_ip(); ?>
	<p><label>Origin IP <input name="origin" class="regular-text code" value="<?php echo esc_attr( $s['origin'] ?? '' ); ?>" placeholder="<?php echo esc_attr( $detected ?: 'auto' ); ?>"></label><br>
	Preload requests <?php echo esc_html( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ); ?> and connects to this address instead of Cloudflare. Certificate checks are skipped for that connection. Leave blank to use the detected server address<?php echo $detected ? ', currently ' . esc_html( $detected ) : ''; ?>.</p>
	<p><label>Refresh all every <input type="number" class="small-text" name="refresh" min="0" value="<?php echo (int) $s['refresh']; ?>"> minutes</label> · 0 = off. Minimum 5 minutes. This preloads the whole site. A rejected response keeps the existing file.</p>
	<?php $check( 'hover', 'Prefetch public internal links on hover, even without disk caching' ); ?>
	<h2>Asset optimization</h2>
	<?php
	$check( 'bundle_js', 'Combine TinkerKit frontend JavaScript and GSAP into separate bundles' );
	$check( 'bundle_css', 'Combine TinkerKit frontend stylesheets' );
	?>
	<p>Uses prebuilt files outside the builder. A bundle may include unused modules. Original files are used if bundles are missing or incompatible.</p>
	<?php $check( 'gzip', 'Enable Apache gzip for static text files (including HTML, CSS, JavaScript and SVG)' ); ?>
	<p>Requires mod_filter and mod_deflate. Cached HTML already has its own gzip support. This does not force a CDN to replace Brotli or Zstandard.</p>
	<?php $check( 'browser_cache', 'Set Expires and Cache-Control max-age for static assets' ); ?>
	<p>Requires mod_expires. Leave a category at 0 to skip it. Durations are capped at one year. HTML is excluded. Clearing the page cache does not clear visitors’ browsers. Change the asset URL when replacing long-lived files.</p>
	<details><summary>Browser cache durations</summary>
	<table class="widefat striped"><thead><tr><th>Asset</th><th>Duration</th><th>Unit</th></tr></thead><tbody>
	<?php foreach ( self::lifetimes( $s['expires'] ) as $name=>$row ) : ?>
	<tr><th scope="row"><?php echo esc_html( $name ); ?></th>
	<td><input type="number" min="0" max="999999" required class="small-text" aria-label="<?php echo esc_attr( "$name duration" ); ?>" name="expires[<?php echo esc_attr( $name ); ?>][value]" value="<?php echo (int) $row['value']; ?>"></td>
	<td><?php $select( "expires[$name][unit]", array( 'minutes'=>'Minutes','hours'=>'Hours','days'=>'Days','months'=>'Months','years'=>'Years' ), $row['unit'], "$name unit" ); ?></td></tr>
	<?php endforeach; ?>
	</tbody></table></details>
	<h3>Additional preload rules</h3>
	<p>Publishing or updating a public post or page automatically queues a preload. The existing copy stays live until a successful refresh. Old URLs are cleared when content moves or stops being public.</p>
	<p>Select one or more source types. A change to any selected type refreshes the target. Non-public types can trigger a refresh without being cached themselves.</p>
	<?php
	$types = self::types();
	$sources = self::trigger_types();
	$pages = array( 0=>'Select page' );
	foreach ( get_pages() as $page ) $pages[$page->ID] = $page->post_title . ' (#' . $page->ID . ')';
	$rule = static function ( $i, $r ) use ( $select, $types, $sources, $pages ) {
		$n = "rules[$i]";
		echo '<tr><td>';
		$select( $n.'[event]', array( 'change'=>'Any change','add'=>'Published','update'=>'Updated','delete'=>'Deleted / unpublished','interval'=>'Interval','daily'=>'Daily','weekly'=>'Weekly' ), $r['event'] ?? 'change', 'Trigger' );
		$chosen = (array) ( $r['source'] ?? 'post' );
		echo '</td><td><details data-source><summary>Source post types</summary><div>';
		foreach ( $sources as $slug=>$label )
			echo '<label><input type="checkbox" name="'.esc_attr( $n.'[source][]' ).'" value="'.esc_attr( $slug ).'" '.checked( in_array( $slug, $chosen, true ), true, false ).'> '.esc_html( $label ).'</label>';
		echo '</div></details><label data-minutes><input class="small-text" type="number" min="5" name="'.$n.'[minutes]" value="'.(int) ( $r['minutes'] ?? 60 ).'"> min</label>';
		echo '<label data-clock><input type="time" name="'.$n.'[time]" value="'.esc_attr( $r['time'] ?? '02:00' ).'"></label> ';
		echo '<span data-day>';
		$select( $n.'[day]', array( 'Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday' ), $r['day'] ?? 1, 'Weekday' );
		echo '</span></td><td>';
		$select( $n.'[action]', array( 'type'=>'All in type + archive','archive'=>'Archive','page'=>'Specific page','all'=>'Entire site','missing'=>'Uncached pages' ), $r['action'] ?? 'type', 'Action' );
		echo '</td><td><span data-type>';
		$select( $n.'[type]', $types, $r['type'] ?? 'post', 'Target post type' );
		echo '</span><span data-page>';
		$select( $n.'[page]', $pages, $r['page'] ?? 0, 'Target page' );
		echo '</span></td><td><button type="button" class="button-link-delete">Remove</button></td></tr>';
	};
	?>
	<div style="overflow:auto"><table class="widefat striped"><thead><tr><th>Trigger</th><th>Source / schedule</th><th>Preload</th><th>Target</th><th></th></tr></thead>
	<tbody id="tk-rules"><?php foreach ( array_values( array_filter( $s['rules'], static function ( $r ) { return 'changed' !== $r['action']; } ) ) as $i=>$r ) $rule( $i, $r ); ?></tbody></table></div>
	<template id="tk-template"><?php $rule( 'NEW', array() ); ?></template>
	<p><button type="button" id="tk-add" class="button">+ Add rule</button></p>
	<script>
	(()=>{
		const body=document.getElementById('tk-rules');
		let index=body.rows.length;
		function sync(tr){
			const event=tr.querySelector('select[name$="[event]"]'),action=tr.querySelector('select[name$="[action]"]');
			const scheduled=['interval','daily','weekly'].includes(event.value);
			const source=tr.querySelector('[data-source]');
			source.hidden=scheduled;
			const labels=Array.from(source.querySelectorAll('input:checked'),el=>el.parentElement.textContent.trim());
			source.querySelector('summary').textContent=labels.join(', ')||'Select post types';
			tr.querySelector('[data-minutes]').hidden=event.value!=='interval';
			tr.querySelector('[data-clock]').hidden=!['daily','weekly'].includes(event.value);
			tr.querySelector('[data-day]').hidden=event.value!=='weekly';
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
	<p>Scans Media Library JPEG and PNG files including generated sizes. Originals are kept. AVIF and WebP files are saved beside them, for example <code>photo.jpg.avif</code>. Apache can rewrite the original URL to that file. Hosts that already serve the double extension do not need the rewrite.</p>
	<?php $check( 'embed', 'Write converted image URLs into cached HTML' ); ?>
	<p>The Apache rules stay in place. Cached pages also name the AVIF or WebP file for CSS backgrounds, image tags and preloads when that file exists. Browsers that do not understand <code>image-set()</code> keep the original URL. Turning this on or off clears the page cache.</p>
	<?php $check( 'upload', 'Queue JPEG and PNG conversion after WordPress saves upload metadata (WP-Cron)' ); ?>
	<p>Only new TinkerKit conversions are tracked for cleanup. Existing untracked files are preserved. No full uploads directory scan is needed.</p>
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
	<p>A finished scan removes converted files whose JPEG or PNG is no longer in the Media Library. Deleting an attachment leaves those files in place until the next finished scan.</p>
	<?php endif; ?>
<?php endif; ?>
<?php submit_button( 'Save settings' ); ?>
</form>
<?php
if ( 'cron' !== $tab ) echo '</div>';
