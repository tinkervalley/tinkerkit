<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;
$select = static function ( $key, $labels, $value, $label ) {
	echo '<select name="'.esc_attr( $key ).'" aria-label="'.esc_attr( $label ).'">';
	foreach ( $labels as $slug=>$name ) echo '<option value="'.esc_attr( $slug ).'" '.selected( $slug, $value, false ).'>'.esc_html( $name ).'</option>';
	echo '</select>';
};
$media = static function ( $name, $id, $fallback = '' ) {
	$url = $id ? wp_get_attachment_image_url( $id, 'medium' ) : '';
	?>
	<div class="tk-media" data-fallback="<?php echo esc_url( $fallback ); ?>">
		<input type="hidden" name="<?php echo esc_attr( $name ); ?>" value="<?php echo (int) $id; ?>">
		<img alt="" loading="lazy" <?php if ( $url || $fallback ) echo 'src="'.esc_url( $url ?: $fallback ).'"'; else echo 'hidden'; ?>>
		<button type="button" class="button tk-pick"><?php echo $url ? 'Replace' : 'Choose image'; ?></button>
		<button type="button" class="button-link tk-reset" <?php if ( ! $id ) echo 'hidden'; ?>>Remove</button>
		<small <?php if ( $id || ! $fallback ) echo 'hidden'; ?>>Fallback</small>
	</div>
	<?php
};
$row = static function ( $id ) use ( $media, $s ) {
	$fields = SEO::fields( $id );
	$prefix = "rows[$id]";
	$front = $id === SEO::front_id();
	$name = $front ? get_bloginfo( 'name' ) : get_the_title( $id );
	$title = $front ? $name : $name . ' ' . $s['separator'] . ' ' . get_bloginfo( 'name' );
	if ( $front && get_bloginfo( 'description' ) ) $title .= ' ' . $s['separator'] . ' ' . get_bloginfo( 'description' );
	?>
	<div class="tk-row">
		<input type="hidden" name="<?php echo esc_attr( $prefix ); ?>[original]" value="<?php echo esc_attr( self::stamp( $fields ) ); ?>">
		<div><strong><?php echo esc_html( $front ? 'Homepage' : ( $name ?: 'Untitled' ) ); ?></strong>
			<p><?php echo $id ? esc_html( '#'.$id.' · '.get_post_status( $id ) ) : 'Latest posts'; ?></p>
			<details><summary>Search &amp; social previews</summary><div class="tk-preview">
				<small><?php echo esc_html( $id ? get_permalink( $id ) : home_url( '/' ) ); ?></small>
				<b></b><span></span>
			</div><div class="tk-preview tk-card"><img alt="" loading="lazy" hidden><small><?php echo esc_html( wp_parse_url( home_url(), PHP_URL_HOST ) ); ?></small><b></b><span></span></div></details>
		</div>
		<div class="tk-copy">
			<label>SEO title <small></small><input type="text" name="<?php echo esc_attr( $prefix ); ?>[title]" value="<?php echo esc_attr( $fields['title'] ); ?>" placeholder="<?php echo esc_attr( $title ); ?>"></label>
			<label>Meta description <small></small><textarea rows="3" name="<?php echo esc_attr( $prefix ); ?>[description]"><?php echo esc_textarea( $fields['description'] ); ?></textarea></label>
		</div>
		<div><strong>Social image</strong><?php $media( $prefix.'[image]', $fields['image'], SEO::image_url( $id, 0 ) ); ?></div>
	</div>
	<?php
};
?>
<div class="wrap tk-admin tk-seo">
	<div class="tk-brand"><h1>TinkerKit SEO</h1><span>Tinker Valley &nbsp; / &nbsp; v<?php echo esc_html( VERSION ); ?></span></div>
	<hr class="wp-header-end">
	<nav class="tk-nav"><?php foreach ( self::TABS as $key=>$label ) : ?>
		<a href="<?php echo esc_url( self::url( $key ) ); ?>" <?php if ( $key === $tab ) echo 'aria-current="page"'; ?>><?php echo esc_html( $label ); ?></a>
	<?php endforeach; ?></nav>
	<?php if ( isset( $_GET['saved'] ) ) echo '<div class="notice notice-success"><p>SEO settings saved.</p></div>'; ?>
	<div class="tk-config">
		<div class="tk-heading"><span>Search &amp; sharing</span><h2><?php echo esc_html( self::TABS[$tab] ); ?></h2></div>
		<?php if ( SEO::conflict() ) : ?>
			<p class="tk-alert">Another SEO plugin is active. TinkerKit metadata and indexing controls are paused to avoid conflicts.</p>
		<?php elseif ( ! $s['enabled'] ) : ?>
			<p class="tk-alert">Metadata and indexing changes are off. <a href="<?php echo esc_url( self::url( 'appearance' ) ); ?>">Enable in Appearance</a> when ready.</p>
		<?php endif; ?>
		<?php if ( ! get_option( 'blog_public' ) ) : ?><p class="tk-alert">WordPress discourages indexing. Analytics and social tags are off.</p><?php endif; ?>
		<?php if ( 'overview' === $tab ) :
			$report = self::report( $s );
			$totals = array( 'total'=>'Public pages & posts', 'description'=>'Missing descriptions', 'duplicates'=>'Repeated descriptions', 'title'=>'Using default titles' );
			?>
			<div class="tk-stats"><?php foreach ( $totals as $key=>$label ) : ?>
				<div><strong><?php echo (int) array_sum( array_column( $report, $key ) ); ?></strong><?php echo esc_html( $label ); ?></div>
			<?php endforeach; ?></div>
			<h3>Review by post type</h3>
			<p>Select a count to edit those items. Default titles may be fine. Password-protected content and excluded types are omitted.</p>
			<div class="tk-table"><table class="widefat striped"><thead><tr><th>Post type</th><th>Total</th><th>Missing description</th><th>Repeated description</th><th>Default title</th></tr></thead><tbody>
			<?php foreach ( $report as $item ) : ?>
				<tr><th><?php echo esc_html( get_post_type_object( $item->post_type )->labels->name ); ?></th>
				<?php foreach ( array( 'total'=>'','description'=>'description','duplicates'=>'duplicate','title'=>'title' ) as $key=>$gap ) : ?>
					<td><?php if ( $item->$key ) : ?><a href="<?php echo esc_url( self::url( 'bulk', array( 'type'=>$item->post_type, 'gap'=>$gap ) ) ); ?>"><?php echo (int) $item->$key; ?> →</a><?php else : ?>0<?php endif; ?></td>
				<?php endforeach; ?></tr>
			<?php endforeach; ?>
			</tbody></table></div>
			<p><a class="button button-primary" href="<?php echo esc_url( self::url( 'bulk' ) ); ?>">Edit pages</a> <a class="button" href="<?php echo esc_url( self::url( 'home' ) ); ?>">Review homepage</a></p>
		<?php else : ?>
			<?php if ( 'bulk' === $tab ) :
				$query = self::bulk( $filters, $s ); ?>
				<form method="get" class="tk-filters">
					<input type="hidden" name="page" value="tk-seo"><input type="hidden" name="tab" value="bulk">
					<?php $select( 'type', self::types(), $filters['type'], 'Post type' );
					$select( 'gap', array( ''=>'All items' ) + self::GAPS, $filters['gap'], 'Filter by issue' ); ?>
					<input type="search" aria-label="Search posts" placeholder="Search posts…" name="q" value="<?php echo esc_attr( $filters['q'] ); ?>">
					<button class="button">Filter</button>
				</form>
			<?php endif; ?>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>" id="tk-seo-edit">
				<input type="hidden" name="action" value="tk_seo"><input type="hidden" name="tab" value="<?php echo esc_attr( $tab ); ?>">
				<?php wp_nonce_field( 'tk_seo_' . $tab );
				if ( 'bulk' === $tab || 'home' === $tab ) : ?>
					<p>Enter the complete search title, or leave it empty for the WordPress default. Social previews use the same title and description.</p>
					<?php if ( 'home' === $tab ) $row( SEO::front_id() );
					else {
						foreach ( $filters as $key=>$value ) echo '<input type="hidden" name="'.esc_attr( $key ).'" value="'.esc_attr( $value ).'">';
						if ( ! $query->posts ) echo '<p>No matching posts.</p>';
						foreach ( $query->posts as $post ) if ( current_user_can( 'edit_post', $post->ID ) ) $row( $post->ID );
						echo wp_kses_post( paginate_links( array( 'base'=>self::url( 'bulk', array( 'pg'=>'%#%' ) + $filters ), 'format'=>'', 'current'=>$filters['pg'], 'total'=>$query->max_num_pages ) ) );
					} ?>
				<?php elseif ( 'appearance' === $tab ) : ?>
					<p><label><input type="checkbox" name="enabled" <?php checked( $s['enabled'] ); ?>> Enable TinkerKit SEO metadata and indexing rules</label></p>
					<p><label>Title separator <input type="text" name="separator" maxlength="8" size="5" value="<?php echo esc_attr( $s['separator'] ); ?>"></label> Used in automatic titles.</p>
					<h3>Social sharing</h3>
					<p><label><input type="checkbox" name="social" <?php checked( $s['social'] ); ?>> Open Graph and X cards</label></p>
					<p>Manual images always win. Without an override, use
					<?php $select( 'fallback', array( 'featured'=>'Featured image, then site default','default'=>'Site default only','none'=>'No image' ), $s['fallback'], 'Fallback image' ); ?></p>
					<strong>Default social image</strong>
					<?php $media( 'image', $s['image'] ); ?>
				<?php elseif ( 'indexing' === $tab ) : ?>
					<p>Check a type to request <strong>noindex</strong> on its items and post type archive, remove it from the WordPress posts sitemap, and exclude it from Overview. This does not restrict access or hide links.</p>
					<div class="tk-types"><?php foreach ( self::types( true ) as $type=>$label ) : ?>
						<label><input type="checkbox" name="noindex[]" value="<?php echo esc_attr( $type ); ?>" <?php checked( in_array( $type, $s['noindex'], true ) ); ?>> <?php echo esc_html( $label ); ?></label>
					<?php endforeach; ?></div>
					<p>Excluding Pages also affects the homepage and posts index.</p>
				<?php elseif ( allowed() ) : ?>
					<p>Independent of SEO output. Leave blank to disable. Tracking runs for logged-out visitors on public sites. Configure consent before enabling. Avoid adding the same measurement ID through Tag Manager and Analytics.</p>
					<?php foreach ( array( 'google'=>array( 'Google Analytics 4','G-XXXXXXXXXX' ), 'gtm'=>array( 'Google Tag Manager','GTM-XXXXXXX' ), 'plausible'=>array( 'Plausible script URL or legacy domain','https://plausible.io/js/pa-XXXXX.js' ) ) as $key=>$pair ) : ?>
						<p><label><?php echo esc_html( $pair[0] ); ?><br><input type="text" class="regular-text" name="<?php echo esc_attr( $key ); ?>" value="<?php echo esc_attr( $s[$key] ); ?>" placeholder="<?php echo esc_attr( $pair[1] ); ?>"></label></p>
					<?php endforeach; ?>
				<?php else : ?><p>Tracking settings require the unfiltered HTML permission.</p><?php endif; ?>
				<?php if ( 'analytics' !== $tab || allowed() ) : ?><div class="tk-save"><button class="button button-primary">Save changes</button><span role="status"></span></div><?php endif; ?>
			</form>
		<?php endif; ?>
	</div>
</div>
