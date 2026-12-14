<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

/**
 * One menu hierarchy: the root level or a submenu owned by a menu item.
 */
final class TV_BMH_Menu_Hierarchy {
	public $id = 0;
	public $key = '';
	public $parent_id = 0;
	public $is_root = false;
	public $depth = 0;
	public $title = '';
	public $url = '';
	public $item_count = 0;
	public $menu_id = 0;
	public $menu_name = '';
	public $menu_slug = '';

	public function __construct( $menu, $owner_item = null, $item_count = 0 ) {
		$this->menu_id    = absint( $menu->term_id );
		$this->menu_name  = (string) $menu->name;
		$this->menu_slug  = (string) $menu->slug;
		$this->item_count = absint( $item_count );

		if ( $owner_item instanceof TV_BMH_Menu_Item ) {
			$this->id        = $owner_item->id;
			$this->key       = 'submenu-' . $owner_item->id;
			$this->parent_id = $owner_item->parent_id;
			$this->depth     = $owner_item->depth + 1;
			$this->title     = $owner_item->title;
			$this->url       = $owner_item->url;
			return;
		}

		$this->key     = 'root';
		$this->is_root = true;
		$this->title   = (string) $menu->name;
	}

	public function loop_object_id() {
		return $this->is_root ? $this->menu_id : $this->id;
	}
}
