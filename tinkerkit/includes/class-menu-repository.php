<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class TV_BMH_Menu_Repository {
	private static $item_cache = array();
	private static $hierarchy_cache = array();

	public static function menus() {
		$menus = wp_get_nav_menus( array( 'orderby' => 'name', 'order' => 'ASC' ) );

		return is_array( $menus ) ? $menus : array();
	}

	public static function query_type( $menu_id ) {
		return 'tv_bmh_menu_' . absint( $menu_id );
	}

	public static function hierarchy_query_type( $menu_id ) {
		return 'tv_bmh_hierarchies_' . absint( $menu_id );
	}

	public static function menu_id_from_query_type( $query_type ) {
		if ( ! is_string( $query_type ) || 0 !== strpos( $query_type, 'tv_bmh_menu_' ) ) {
			return 0;
		}

		return absint( substr( $query_type, strlen( 'tv_bmh_menu_' ) ) );
	}

	public static function menu_id_from_hierarchy_query_type( $query_type ) {
		if ( ! is_string( $query_type ) || 0 !== strpos( $query_type, 'tv_bmh_hierarchies_' ) ) {
			return 0;
		}

		return absint( substr( $query_type, strlen( 'tv_bmh_hierarchies_' ) ) );
	}

	public static function items( $menu_id ) {
		$menu_id = absint( $menu_id );
		if ( ! $menu_id ) {
			return array();
		}

		if ( isset( self::$item_cache[ $menu_id ] ) ) {
			return self::$item_cache[ $menu_id ];
		}

		$menu = wp_get_nav_menu_object( $menu_id );
		if ( ! $menu || is_wp_error( $menu ) ) {
			self::$item_cache[ $menu_id ] = array();
			return self::$item_cache[ $menu_id ];
		}

		$raw_items = wp_get_nav_menu_items(
			$menu_id,
			array(
				'order'      => 'ASC',
				'orderby'    => 'menu_order',
				'output'     => ARRAY_A,
				'output_key' => 'menu_order',
			)
		);

		if ( ! is_array( $raw_items ) ) {
			self::$item_cache[ $menu_id ] = array();
			return self::$item_cache[ $menu_id ];
		}

		$items_by_id      = array();
		$child_parent_ids = array();
		foreach ( $raw_items as $item ) {
			$items_by_id[ absint( $item->ID ) ] = $item;
			$parent_id = absint( $item->menu_item_parent );
			if ( $parent_id ) {
				$child_parent_ids[ $parent_id ] = true;
			}
		}

		$items = array();
		foreach ( $raw_items as $item ) {
			$items[] = new TV_BMH_Menu_Item( $item, $menu, $child_parent_ids, $items_by_id );
		}

		self::$item_cache[ $menu_id ] = $items;

		return self::$item_cache[ $menu_id ];
	}

	public static function hierarchies( $menu_id ) {
		$menu_id = absint( $menu_id );
		if ( isset( self::$hierarchy_cache[ $menu_id ] ) ) {
			return self::$hierarchy_cache[ $menu_id ];
		}

		$menu = wp_get_nav_menu_object( $menu_id );
		if ( ! $menu || is_wp_error( $menu ) ) {
			self::$hierarchy_cache[ $menu_id ] = array();
			return self::$hierarchy_cache[ $menu_id ];
		}

		$items       = self::items( $menu_id );
		$counts      = array();
		$counts[0]   = 0;
		foreach ( $items as $item ) {
			if ( ! isset( $counts[ $item->parent_id ] ) ) {
				$counts[ $item->parent_id ] = 0;
			}
			++$counts[ $item->parent_id ];
		}

		$hierarchies   = array();
		$hierarchies[] = new TV_BMH_Menu_Hierarchy( $menu, null, $counts[0] );
		foreach ( $items as $item ) {
			if ( $item->has_children ) {
				$hierarchies[] = new TV_BMH_Menu_Hierarchy(
					$menu,
					$item,
					isset( $counts[ $item->id ] ) ? $counts[ $item->id ] : 0
				);
			}
		}

		self::$hierarchy_cache[ $menu_id ] = $hierarchies;

		return self::$hierarchy_cache[ $menu_id ];
	}

	public static function hierarchy_items( $hierarchy ) {
		if ( ! ( $hierarchy instanceof TV_BMH_Menu_Hierarchy ) ) {
			return array();
		}

		return array_values(
			array_filter(
				self::items( $hierarchy->menu_id ),
				static function( $item ) use ( $hierarchy ) {
					return $item->parent_id === $hierarchy->id;
				}
			)
		);
	}
}
