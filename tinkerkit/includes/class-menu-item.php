<?php
namespace TinkerValley\Kit;
defined( 'ABSPATH' ) || exit;

final class TV_BMH_Menu_Item {
	public $id, $parent_id, $has_children, $menu_id, $menu_name, $menu_slug;
	public $title, $url, $target, $rel, $description, $attribute_title, $classes;
	public $menu_order, $object_id, $object_type, $item_type, $type_label;
	public $depth = 0;
	public $has_mega_menu, $heading, $display, $badge, $image, $mega_id;

	public function __construct( $item, $menu, $parents, $by_id ) {
		$this->id = absint( $item->ID );
		$this->parent_id = absint( $item->menu_item_parent );
		$mega = Mega_Menu::settings( $this->id );
		$this->has_mega_menu = ! $this->parent_id && $mega['enabled'];
		$this->mega_id = $this->parent_id ?: $this->id;
		$this->heading = $mega['heading'];
		$this->display = $mega['display'];
		$this->badge = $mega['badge'];
		$this->image = $mega['image'];
		$this->has_children = isset( $parents[ $this->id ] );
		$this->menu_id = absint( $menu->term_id );
		$this->menu_name = $menu->name;
		$this->menu_slug = $menu->slug;
		$this->title = wp_strip_all_tags( $item->title );
		$this->url = esc_url_raw( $item->url ?? '' );
		$this->target = $item->target ?? '';
		$this->rel = $item->xfn ?? '';
		$this->description = wp_strip_all_tags( $item->description ?? '' );
		$this->attribute_title = $item->attr_title ?? '';
		$this->classes = implode( ' ', array_filter( array_map( 'sanitize_html_class', (array) ( $item->classes ?? array() ) ) ) );
		$this->menu_order = absint( $item->menu_order ?? 0 );
		$this->object_id = absint( $item->object_id ?? 0 );
		$this->object_type = $item->object ?? '';
		$this->item_type = $item->type ?? '';
		$this->type_label = $item->type_label ?? '';
		$seen = array( $this->id => true );
		$id = $this->parent_id;
		while ( $id && isset( $by_id[ $id ] ) && ! isset( $seen[ $id ] ) ) {
			$seen[ $id ] = true;
			++$this->depth;
			$id = absint( $by_id[ $id ]->menu_item_parent );
		}
	}
}
