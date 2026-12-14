# TinkerKit · Tinker Valley

A standalone WordPress plugin for Bricks. One toolbar icon opens GSAP Visual and Menu Builder. First staging release: 0.1.0.

## Install on staging

1. Download **tinkerkit.zip** from [Releases](https://github.com/tinkervalley/tinkerkit/releases), not GitHub's source archive. Back up your site and use Export All in your existing animation plugin.
2. Deactivate GSAP Visual, GSAP Animator and Bricks Menu Helper. Do not uninstall them. TinkerKit pauses while any of these are active and does not modify their stored timelines.
3. Install and activate TinkerKit. Open Edit with Bricks as an administrator with unfiltered_html permission. Click the timeline icon in the top toolbar.
4. Choose GSAP Visual → Import JSON. Single timelines and Export All bundles import as drafts into a separate site-wide library. Set individual timelines to publish, then Save. Saving the library is separate from Bricks Save. Only import trusted files.
5. Use the Live switch to test published timelines and the current enabled draft. Manual playback, scrubbing and closing the editor disable Live. WordPress Plugins → Check for updates enables a fresh check; native automatic updates are optional.

## Workspace and folders

The toolbar button hides and reopens the same screen during a Bricks session. Closing resets live playback but keeps unsaved changes. Save before leaving or reloading the page.

In GSAP Visual, choose **+ Folder**, enter a name, then press Enter. Drag a timeline onto a folder or back to Unfiled. Click a folder to collapse it. Double-click a timeline or folder to rename it; Enter or clicking away accepts the name, Escape cancels. Removing a folder keeps its timelines. Save persists the library and Export All includes folders.

## Build a mobile menu

Keep the menu data in Appearance → Menus. Open Menu Builder, choose a WordPress menu and transition, and copy the values shown in the setup guide into Bricks. TinkerKit does not write Bricks element settings. Design the panels and set responsive visibility yourself.

- Add a root button. Use an outer **Menu hierarchies** loop for the panels, then **Menu: Current hierarchy items** inside for the direct children. Each parent with children gets a separate panel. No hard-coded nesting depth.
- The root key for menu 7 is tk-7-root. The dynamic panel key is tk-7-{bmh_hierarchy_key}. For parent items, use a button with data-menu-open set to tk-7-submenu-{bmh_id}. For leaf items, use a link with {bmh_url}. Test {bmh_has_children} against 1 or 0 in Bricks conditions.
- Set data-menu-close on each panel's button to the same key as data-menu. Add the optional backdrop once. Use one instance of each menu per page. Set the closed CSS shown in the guide before enabling playback.
- Check canvas verifies the rendered connections. Reload after changing WordPress menu data. Generate animations creates separate main and submenu drafts. Publish both and save. Do not also publish an old generic [data-menu-open] animation for the same buttons.
- Existing helper tags and loop IDs are retained. Additional queries include Top level, Children of current item, specific parent branches, and Siblings of current item.
- This is a guided builder, not a fully managed dialog. Implement appropriate focus management, keyboard dismissal and scroll behavior for your design. Verify accessibility, layering and mobile behavior on staging.

## Development

Plugin source lives in tinkerkit/. Run php tests/menus.php for fixture tests and node tests/visual-workspace.cjs with Playwright and Chromium installed for simulated builder and frontend checks. These are not a live Bricks integration test. Tag matching versions vX.Y.Z to publish an installable ZIP. See tinkerkit/THIRD-PARTY-NOTICES.md for bundled GSAP terms.
