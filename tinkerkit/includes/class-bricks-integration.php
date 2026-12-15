<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class TV_BMH_Bricks_Integration {
	const CURRENT_HIERARCHY_ITEMS = 'tv_bmh_current_hierarchy_items';

	public static function init() {
		add_filter( 'bricks/setup/control_options', array( __CLASS__, 'register_query_types' ) );
		add_filter( 'bricks/query/run', array( __CLASS__, 'run_query' ), 10, 2 );
		add_filter( 'bricks/query/run_fake', array( __CLASS__, 'run_query' ), 10, 2 );
		add_filter( 'bricks/query/loop_object_id', array( __CLASS__, 'loop_object_id' ), 10, 3 );
		add_filter( 'bricks/dynamic_tags_list', array( __CLASS__, 'register_dynamic_tags' ) );
		add_filter( 'bricks/dynamic_data/render_tag', array( __CLASS__, 'render_tag' ), 20, 3 );
		add_filter( 'bricks/dynamic_data/render_content', array( __CLASS__, 'render_content' ), 20, 3 );
		add_filter( 'bricks/frontend/render_data', array( __CLASS__, 'render_content' ), 20, 2 );
	}

	public static function register_query_types( $options ) {
		if ( ! isset( $options['queryTypes'] ) || ! is_array( $options['queryTypes'] ) ) {
			$options['queryTypes'] = array();
		}

		foreach ( TV_BMH_Menu_Repository::menus() as $menu ) {
			$id = absint( $menu->term_id );
			$options['queryTypes'][ 'tvkit_mega_' . $id ] = 'TinkerKit: Mega Menus: ' . esc_html( $menu->name );
			$options['queryTypes'][ 'tvkit_root_' . $id ] = 'Top level: ' . esc_html( $menu->name );
			foreach ( TV_BMH_Menu_Repository::items( $id ) as $item ) {
				if ( $item->has_children ) {
					$options['queryTypes'][ 'tvkit_branch_' . $id . '_' . $item->id ] = sprintf( 'Children: %s / %s (#%d)', esc_html( $menu->name ), esc_html( $item->title ), $item->id );
				}
			}
			$options['queryTypes'][ TV_BMH_Menu_Repository::query_type( $menu->term_id ) ] = sprintf(
				/* translators: %s: WordPress menu name. */
				esc_html__( 'Menu items: %s', 'tinkerkit' ),
				esc_html( $menu->name )
			);
			$options['queryTypes'][ TV_BMH_Menu_Repository::hierarchy_query_type( $menu->term_id ) ] = sprintf(
				/* translators: %s: WordPress menu name. */
				esc_html__( 'Menu hierarchies: %s', 'tinkerkit' ),
				esc_html( $menu->name )
			);
		}
		$options['queryTypes'][ self::CURRENT_HIERARCHY_ITEMS ] = esc_html__( 'Menu: Current hierarchy items', 'tinkerkit' );

		$options['queryTypes']['tvkit_children'] = 'Menu: Children of current item';
		foreach ( array( 'headings' => 'Headings', 'thumbnail' => 'Thumbnails', 'link' => 'Links', 'feature' => 'Features', 'all' => 'All Items' ) as $key => $label ) {
			$options['queryTypes'][ 'tvkit_mega_' . $key ] = 'TinkerKit: Mega Menu ' . $label;
		}
		$options['queryTypes']['tvkit_siblings'] = 'Menu: Siblings of current item';
		return $options;
	}

	public static function run_query( $results, $query ) {
		$query_type = isset( $query->object_type ) ? $query->object_type : '';
		if ( ! is_string( $query_type ) ) return $results;
		if ( preg_match( '/^tvkit_mega_(\d+)$/D', $query_type, $m ) ) {
			return array_values( array_filter( self::children( $m[1], 0 ), static function ( $item ) {
				return $item->has_mega_menu;
			} ) );
		}
		if ( 'tvkit_mega_headings' === $query_type ) {
			$hierarchy = self::current( TV_BMH_Menu_Hierarchy::class );
			if ( $hierarchy ) return Mega_Menu::groups( TV_BMH_Menu_Repository::hierarchy_items( $hierarchy ) );
			$item = self::current( TV_BMH_Menu_Item::class );
			return $item && $item->has_mega_menu ? Mega_Menu::groups( self::children( $item->menu_id, $item->id ) ) : array();
		}
		if ( preg_match( '/^tvkit_mega_(thumbnail|link|feature|all)$/D', $query_type, $m ) ) {
			$group = self::current( Mega_Group::class );
			if ( ! $group ) return array();
			return array_values( array_filter( $group->items, static function ( $item ) use ( $m ) {
				return 'all' === $m[1] || $item->display === $m[1];
			} ) );
		}
		if ( preg_match( '/^tvkit_root_(\d+)$/D', $query_type, $m ) ) return self::children( $m[1], 0 );
		if ( preg_match( '/^tvkit_branch_(\d+)_(\d+)$/D', $query_type, $m ) ) return self::children( $m[1], (int) $m[2] );
		if ( 'tvkit_children' === $query_type || 'tvkit_siblings' === $query_type ) {
			$item = self::current( TV_BMH_Menu_Item::class );
			if ( ! $item ) return array();
			return self::children( $item->menu_id, 'tvkit_children' === $query_type ? $item->id : $item->parent_id, $item->id );
		}
		$menu_id    = TV_BMH_Menu_Repository::menu_id_from_query_type( $query_type );
		if ( $menu_id ) {
			return TV_BMH_Menu_Repository::items( $menu_id );
		}

		$menu_id = TV_BMH_Menu_Repository::menu_id_from_hierarchy_query_type( $query_type );
		if ( $menu_id ) {
			return TV_BMH_Menu_Repository::hierarchies( $menu_id );
		}

		return self::CURRENT_HIERARCHY_ITEMS === $query_type
			? TV_BMH_Menu_Repository::hierarchy_items( self::current( TV_BMH_Menu_Hierarchy::class ) )
			: $results;
	}

	private static function children( $menu, $parent, $exclude = 0 ) {
		return array_values( array_filter( TV_BMH_Menu_Repository::items( $menu ), static function ( $item ) use ( $parent, $exclude ) {
			return $item->parent_id === $parent && $item->id !== $exclude;
		} ) );
	}

	// Resolve the nearest active object, not the last item of a completed child loop.
	private static function current( $class ) {
		global $bricks_loop_query;
		foreach ( array_reverse( (array) $bricks_loop_query ) as $query ) {
			if ( ! empty( $query->is_looping ) && ( $query->loop_object ?? null ) instanceof $class ) return $query->loop_object;
		}
		return null;
	}

	public static function loop_object_id( $object_id, $object, $query_id ) {
		if ( $object instanceof TV_BMH_Menu_Item || $object instanceof Mega_Group ) {
			return $object->id;
		}

		return $object instanceof TV_BMH_Menu_Hierarchy ? $object->loop_object_id() : $object_id;
	}

	public static function register_dynamic_tags( $tags ) {
		foreach ( self::tag_definitions() as $name => $definition ) {
			$tags[] = array(
				'name'  => '{' . $name . '}',
				'label' => $definition['label'],
				'group' => esc_html__( 'TinkerKit: Menu item', 'tinkerkit' ),
			);
		}

		foreach ( self::hierarchy_tag_definitions() as $name => $definition ) {
			$tags[] = array(
				'name'  => '{' . $name . '}',
				'label' => $definition['label'],
				'group' => esc_html__( 'TinkerKit: Hierarchy', 'tinkerkit' ),
			);
		}

		foreach ( array( 'heading', 'heading_slug', 'thumbnail_count', 'link_count', 'feature_count', 'thumbnail' ) as $key ) {
			$tags[] = array( 'name' => '{bmh_' . $key . '}', 'label' => ucfirst( str_replace( '_', ' ', $key ) ), 'group' => 'TinkerKit: Mega menu' );
		}
		return $tags;
	}

	public static function render_tag( $tag, $post, $context = 'text' ) {
		if ( ! is_string( $tag ) ) {
			return $tag;
		}

		$name  = trim( $tag, '{}' );
		$value = self::tag_value( $name );
		if ( 'bmh_thumbnail' === $name && 'image' === $context && null !== $value ) {
			return $value ? array( $value ) : array();
		}

		return null === $value ? $tag : $value;
	}

	public static function render_content( $content, $post, $context = 'text' ) {
		if ( ! is_string( $content ) || false === strpos( $content, '{bmh_' ) ) {
			return $content;
		}

		return preg_replace_callback(
			'/\{(bmh_[a-z_]+)\}/',
			static function( $matches ) {
				$value = self::tag_value( $matches[1] );
				if ( 'bmh_thumbnail' === $matches[1] && $value ) return esc_url( wp_get_attachment_image_url( $value, 'full' ) );
				return null === $value ? $matches[0] : (string) $value;
			},
			$content
		);
	}

	private static function tag_value( $name ) {
		if ( in_array( $name, array( 'bmh_heading', 'bmh_heading_slug', 'bmh_thumbnail_count', 'bmh_link_count', 'bmh_feature_count' ), true ) ) {
			$group = self::current( Mega_Group::class );
			if ( $group ) return $group->{substr( $name, 4 )};
			$item = self::current( TV_BMH_Menu_Item::class );
			return $item && 'bmh_heading' === $name ? $item->heading : null;
		}
		if ( 'bmh_thumbnail' === $name ) {
			$item = self::current( TV_BMH_Menu_Item::class );
			if ( ! $item ) return null;
			if ( $item->image && wp_attachment_is_image( $item->image ) ) return $item->image;
			return 'post_type' === $item->item_type && $item->object_id ? get_post_thumbnail_id( $item->object_id ) ?: '' : '';
		}
		$definitions = self::tag_definitions();
		if ( isset( $definitions[ $name ] ) && self::current( TV_BMH_Menu_Item::class ) instanceof TV_BMH_Menu_Item ) {
			$property = $definitions[ $name ]['property'];
			$value    = self::current( TV_BMH_Menu_Item::class )->{$property};
			return is_bool( $value ) ? ( $value ? '1' : '0' ) : $value;
		}

		$definitions = self::hierarchy_tag_definitions();
		if ( isset( $definitions[ $name ] ) && self::current( TV_BMH_Menu_Hierarchy::class ) instanceof TV_BMH_Menu_Hierarchy ) {
			$property = $definitions[ $name ]['property'];
			$value    = self::current( TV_BMH_Menu_Hierarchy::class )->{$property};
			return is_bool( $value ) ? ( $value ? '1' : '0' ) : $value;
		}

		return null;
	}

	private static function tag_definitions() {
		return array(
			'bmh_has_mega_menu' => array( 'label' => 'Has mega menu (1/0)', 'property' => 'has_mega_menu' ),
			'bmh_mega_id' => array( 'label' => 'Mega menu ID', 'property' => 'mega_id' ),
			'bmh_display' => array( 'label' => 'Display type', 'property' => 'display' ),
			'bmh_badge' => array( 'label' => 'Badge', 'property' => 'badge' ),
			'bmh_id'                  => array( 'label' => esc_html__( 'Item ID', 'tinkerkit' ), 'property' => 'id' ),
			'bmh_parent_id'           => array( 'label' => esc_html__( 'Parent item ID', 'tinkerkit' ), 'property' => 'parent_id' ),
			'bmh_has_children'        => array( 'label' => esc_html__( 'Has children (1/0)', 'tinkerkit' ), 'property' => 'has_children' ),
			'bmh_depth'               => array( 'label' => esc_html__( 'Item depth', 'tinkerkit' ), 'property' => 'depth' ),
			'bmh_title'               => array( 'label' => esc_html__( 'Title', 'tinkerkit' ), 'property' => 'title' ),
			'bmh_url'                 => array( 'label' => esc_html__( 'URL', 'tinkerkit' ), 'property' => 'url' ),
			'bmh_target'              => array( 'label' => esc_html__( 'Link target', 'tinkerkit' ), 'property' => 'target' ),
			'bmh_rel'                 => array( 'label' => esc_html__( 'Link relationship', 'tinkerkit' ), 'property' => 'rel' ),
			'bmh_description'         => array( 'label' => esc_html__( 'Description', 'tinkerkit' ), 'property' => 'description' ),
			'bmh_attribute_title'     => array( 'label' => esc_html__( 'Title attribute', 'tinkerkit' ), 'property' => 'attribute_title' ),
			'bmh_classes'             => array( 'label' => esc_html__( 'CSS classes', 'tinkerkit' ), 'property' => 'classes' ),
			'bmh_menu_order'          => array( 'label' => esc_html__( 'Menu order', 'tinkerkit' ), 'property' => 'menu_order' ),
			'bmh_object_id'           => array( 'label' => esc_html__( 'Linked object ID', 'tinkerkit' ), 'property' => 'object_id' ),
			'bmh_object_type'         => array( 'label' => esc_html__( 'Linked object type', 'tinkerkit' ), 'property' => 'object_type' ),
			'bmh_item_type'           => array( 'label' => esc_html__( 'Menu item type', 'tinkerkit' ), 'property' => 'item_type' ),
			'bmh_type_label'          => array( 'label' => esc_html__( 'Menu item type label', 'tinkerkit' ), 'property' => 'type_label' ),
			'bmh_menu_id'             => array( 'label' => esc_html__( 'Menu ID', 'tinkerkit' ), 'property' => 'menu_id' ),
			'bmh_menu_name'           => array( 'label' => esc_html__( 'Menu name', 'tinkerkit' ), 'property' => 'menu_name' ),
			'bmh_menu_slug'           => array( 'label' => esc_html__( 'Menu slug', 'tinkerkit' ), 'property' => 'menu_slug' ),
		);
	}

	private static function hierarchy_tag_definitions() {
		return array(
			'bmh_hierarchy_id'         => array( 'label' => esc_html__( 'Hierarchy ID', 'tinkerkit' ), 'property' => 'id' ),
			'bmh_hierarchy_key'        => array( 'label' => esc_html__( 'Hierarchy key', 'tinkerkit' ), 'property' => 'key' ),
			'bmh_hierarchy_parent_id'  => array( 'label' => esc_html__( 'Parent hierarchy ID', 'tinkerkit' ), 'property' => 'parent_id' ),
			'bmh_hierarchy_is_root'    => array( 'label' => esc_html__( 'Is root hierarchy (1/0)', 'tinkerkit' ), 'property' => 'is_root' ),
			'bmh_hierarchy_depth'      => array( 'label' => esc_html__( 'Hierarchy depth', 'tinkerkit' ), 'property' => 'depth' ),
			'bmh_hierarchy_title'      => array( 'label' => esc_html__( 'Hierarchy title', 'tinkerkit' ), 'property' => 'title' ),
			'bmh_hierarchy_url'        => array( 'label' => esc_html__( 'Hierarchy owner URL', 'tinkerkit' ), 'property' => 'url' ),
			'bmh_hierarchy_item_count' => array( 'label' => esc_html__( 'Direct item count', 'tinkerkit' ), 'property' => 'item_count' ),
			'bmh_hierarchy_menu_id'    => array( 'label' => esc_html__( 'Hierarchy menu ID', 'tinkerkit' ), 'property' => 'menu_id' ),
			'bmh_hierarchy_menu_name'  => array( 'label' => esc_html__( 'Hierarchy menu name', 'tinkerkit' ), 'property' => 'menu_name' ),
			'bmh_hierarchy_menu_slug'  => array( 'label' => esc_html__( 'Hierarchy menu slug', 'tinkerkit' ), 'property' => 'menu_slug' ),
		);
	}
}
