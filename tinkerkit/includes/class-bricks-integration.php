<?php
namespace TinkerValley\Kit;

defined( 'ABSPATH' ) || exit;

final class TV_BMH_Bricks_Integration {
	const CURRENT_HIERARCHY_ITEMS = 'tv_bmh_current_hierarchy_items';

	public static function init() {
		add_filter( 'bricks/setup/control_options', array( __CLASS__, 'register_query_types' ) );
		foreach ( array( 'section', 'container', 'block', 'div', 'slider-nested', 'accordion-nested', 'tabs-nested' ) as $element ) {
			add_filter( "bricks/elements/{$element}/controls", array( __CLASS__, 'query_controls' ), 40 );
		}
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

		foreach ( array(
			'tvkit_menu' => 'Navigation Items',
			'tvkit_panels' => 'Panels',
			'tvkit_headings' => 'Heading Groups',
			'tvkit_items' => 'Nested Items',
			'tvkit_siblings' => 'Sibling Items',
		) as $type => $label ) {
			$options['queryTypes'][ $type ] = 'TinkerKit: Menu — ' . $label;
		}
		return $options;
	}

	public static function query_controls( $controls ) {
		if ( ! isset( $controls['hasLoop'], $controls['query'] ) ) return $controls;
		$menus = array();
		foreach ( TV_BMH_Menu_Repository::menus() as $menu ) {
			$menus[ absint( $menu->term_id ) ] = esc_html( $menu->name );
		}
		$fields = array(
			'tvkitMenuId' => array(
				'label' => 'WordPress menu', 'type' => 'select', 'options' => $menus,
				'placeholder' => 'Choose a menu', 'searchable' => true,
			),
			'tvkitInclude' => array(
				'label' => 'Include', 'type' => 'select', 'default' => 'top',
				'options' => array( 'top' => 'Top level only', 'all' => 'All items', 'mega' => 'Only items with mega menu enabled' ),
				'description' => 'The mega menu filter returns top-level items only. Use Heading Groups inside an item to group its children.',
			),
			'tvkitRoot' => array(
				'label' => 'Include root panel', 'type' => 'select', 'default' => 'yes',
				'options' => array( 'yes' => 'Yes', 'no' => 'No' ),
			),
			'tvkitDepth' => array(
				'label' => 'Maximum depth', 'type' => 'number', 'min' => 1, 'step' => 1,
				'placeholder' => 'All levels', 'description' => '1 includes the first dropdown level. The root is level 0.',
			),
			'tvkitMegaOnly' => array(
				'label' => 'Mega menus only', 'type' => 'checkbox',
				'description' => 'Only panels owned by enabled mega menu parents. Root is controlled separately.',
			),
			'tvkitDisplay' => array(
				'label' => 'Display type', 'type' => 'select', 'default' => 'all',
				'description' => 'Nested Items uses the nearest panel, heading group or menu item. Inside an item it lists direct children.',
				'options' => array( 'all' => 'All', 'thumbnail' => 'Thumbnail', 'link' => 'Link', 'feature' => 'Feature' ),
			),
		);
		$types = array(
			'tvkitMenuId' => array( 'tvkit_menu', 'tvkit_panels' ),
			'tvkitInclude' => 'tvkit_menu', 'tvkitDisplay' => 'tvkit_items',
		);
		foreach ( $fields as $key => $field ) {
			$fields[ $key ] += array(
				'tab' => $controls['query']['tab'] ?? 'content', 'rerender' => true,
				'required' => array(
					array( 'hasLoop', '!=', false ),
					array( 'query.objectType', '=', $types[ $key ] ?? 'tvkit_panels' ),
				),
			);
			if ( isset( $controls['query']['group'] ) ) $fields[ $key ]['group'] = $controls['query']['group'];
		}
		$offset = array_search( 'query', array_keys( $controls ), true ) + 1;
		return array_slice( $controls, 0, $offset, true ) + $fields + array_slice( $controls, $offset, null, true );
	}

	private static function menu_query( $type, $settings ) {
		$id = absint( $settings['tvkitMenuId'] ?? 0 );
		if ( ! $id ) return array();
		$items = TV_BMH_Menu_Repository::items( $id );
		$include = $settings['tvkitInclude'] ?? 'top';
		if ( 'tvkit_menu' === $type ) {
			if ( 'all' === $include ) return $items;
			return array_values( array_filter( $items, static function ( $item ) use ( $include ) {
				return ! $item->parent_id && ( 'mega' !== $include || $item->has_mega_menu );
			} ) );
		}

		$root = 'no' !== ( $settings['tvkitRoot'] ?? 'yes' );
		$depth = absint( $settings['tvkitDepth'] ?? 0 );
		$mega = ! empty( $settings['tvkitMegaOnly'] );
		$owners = array_column( $items, 'has_mega_menu', 'id' );
		return array_values( array_filter( TV_BMH_Menu_Repository::hierarchies( $id ), static function ( $panel ) use ( $root, $depth, $mega, $owners ) {
			if ( $panel->is_root ) return $root;
			if ( $depth && $panel->depth > $depth ) return false;
			return ! $mega || ! empty( $owners[ $panel->id ] );
		} ) );
	}

	public static function run_query( $results, $query ) {
		$query_type = isset( $query->object_type ) ? $query->object_type : '';
		if ( ! is_string( $query_type ) ) return $results;
		$settings = $query->settings ?? array();
		if ( 'tvkit_menu' === $query_type || 'tvkit_panels' === $query_type ) {
			return self::menu_query( $query_type, $settings );
		}
		if ( 'tvkit_headings' === $query_type || 'tvkit_items' === $query_type ) {
			$parent = self::current( array( Mega_Group::class, TV_BMH_Menu_Hierarchy::class, TV_BMH_Menu_Item::class ) );
			if ( $parent instanceof Mega_Group ) {
				$items = $parent->items;
			} elseif ( $parent instanceof TV_BMH_Menu_Hierarchy ) {
				$items = TV_BMH_Menu_Repository::hierarchy_items( $parent );
			} elseif ( $parent instanceof TV_BMH_Menu_Item ) {
				$items = self::children( $parent->menu_id, $parent->id );
			} else {
				return array();
			}
			if ( 'tvkit_headings' === $query_type ) return Mega_Menu::groups( $items );
			$display = $settings['tvkitDisplay'] ?? 'all';
			if ( ! in_array( $display, Mega_Menu::TYPES, true ) ) return $items;
			return array_values( array_filter( $items, static function ( $item ) use ( $display ) {
				return $item->display === $display;
			} ) );
		}
		// Previously saved IDs still resolve without adding them to the picker.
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
	private static function current( $classes ) {
		global $bricks_loop_query;
		foreach ( array_reverse( (array) $bricks_loop_query ) as $query ) {
			if ( empty( $query->is_looping ) ) continue;
			foreach ( (array) $classes as $class ) {
				if ( ( $query->loop_object ?? null ) instanceof $class ) return $query->loop_object;
			}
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
				'group' => esc_html__( 'TinkerKit: Menu Item', 'tinkerkit' ),
			);
		}

		$tags[] = array( 'name' => '{bmh_thumbnail}', 'label' => 'Thumbnail', 'group' => esc_html__( 'TinkerKit: Menu Item', 'tinkerkit' ) );

		foreach ( self::hierarchy_tag_definitions() as $name => $definition ) {
			$tags[] = array(
				'name'  => '{' . $name . '}',
				'label' => $definition['label'],
				'group' => esc_html__( 'TinkerKit: Menu Panel', 'tinkerkit' ),
			);
		}

		foreach ( array( 'heading', 'heading_slug', 'thumbnail_count', 'link_count', 'feature_count' ) as $key ) {
			$tags[] = array( 'name' => '{bmh_' . $key . '}', 'label' => ucfirst( str_replace( '_', ' ', $key ) ), 'group' => esc_html__( 'TinkerKit: Menu Group', 'tinkerkit' ) );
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
			'bmh_hierarchy_id'         => array( 'label' => esc_html__( 'Panel ID', 'tinkerkit' ), 'property' => 'id' ),
			'bmh_hierarchy_key'        => array( 'label' => esc_html__( 'Panel key', 'tinkerkit' ), 'property' => 'key' ),
			'bmh_hierarchy_parent_id'  => array( 'label' => esc_html__( 'Parent panel ID', 'tinkerkit' ), 'property' => 'parent_id' ),
			'bmh_hierarchy_is_root'    => array( 'label' => esc_html__( 'Is root panel (1/0)', 'tinkerkit' ), 'property' => 'is_root' ),
			'bmh_hierarchy_depth'      => array( 'label' => esc_html__( 'Panel depth', 'tinkerkit' ), 'property' => 'depth' ),
			'bmh_hierarchy_title'      => array( 'label' => esc_html__( 'Panel title', 'tinkerkit' ), 'property' => 'title' ),
			'bmh_hierarchy_url'        => array( 'label' => esc_html__( 'Panel owner URL', 'tinkerkit' ), 'property' => 'url' ),
			'bmh_hierarchy_item_count' => array( 'label' => esc_html__( 'Direct item count', 'tinkerkit' ), 'property' => 'item_count' ),
			'bmh_hierarchy_menu_id'    => array( 'label' => esc_html__( 'Panel menu ID', 'tinkerkit' ), 'property' => 'menu_id' ),
			'bmh_hierarchy_menu_name'  => array( 'label' => esc_html__( 'Panel menu name', 'tinkerkit' ), 'property' => 'menu_name' ),
			'bmh_hierarchy_menu_slug'  => array( 'label' => esc_html__( 'Panel menu slug', 'tinkerkit' ), 'property' => 'menu_slug' ),
		);
	}
}
