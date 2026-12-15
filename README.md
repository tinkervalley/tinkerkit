# TinkerKit · Tinker Valley

A standalone WordPress plugin for Bricks. One toolbar icon opens GSAP Visual, Menu Builder, Sliders and Image Hotspots.

## Install on staging

1. Download **tinkerkit.zip** from [Releases](https://github.com/tinkervalley/tinkerkit/releases), not GitHub's source archive. Back up your site and use Export All in your existing animation plugin.
2. Deactivate GSAP Visual, GSAP Animator and Bricks Menu Helper. Do not uninstall them. TinkerKit pauses while any of these are active and does not modify their stored timelines.
3. Install and activate TinkerKit. Open Edit with Bricks as an administrator with unfiltered_html permission. Click the timeline icon in the top toolbar.
4. Choose GSAP Visual → Import JSON. Single timelines and Export All bundles import as drafts into a separate site-wide library. Set individual timelines to publish, then Save. Saving the library is separate from Bricks Save. Only import trusted files.
5. Use the Live switch to test published timelines and the current enabled draft. Manual playback, scrubbing and closing the editor disable Live. WordPress Plugins → Check for updates enables a fresh check; native automatic updates are optional.

## Workspace and folders

The toolbar button hides and reopens the same screen during a Bricks session. Closing resets live playback but keeps unsaved changes. Save before leaving or reloading the page.

In GSAP Visual, choose **+ Folder**, enter a name, then press Enter. Drag a timeline onto a folder or back to Unfiled. Click a folder to collapse it. Right-click a timeline or folder to rename it; Enter or clicking away accepts the name, Escape cancels. Removing a folder keeps its timelines. Save persists the library and Export All includes folders.

## Sliders

1. Choose Sliders → + Slider. Type a unique container selector or pick the parent of your cards. All direct visible children are slides. Keep navigation outside that container. Set the gap and alignment in Bricks; stretch with automatic card heights for equal heights.
2. Desktop (992px+) keeps the native layout by default. Tablet (768–991), landscape (478–767) and portrait (≤477) start at 2.5, 1.5 and 1.2 cards. Inherit copies the nearest larger viewport's behavior until overridden. Preview applies the chosen settings at the current canvas width; use Bricks responsive controls to change that width.
3. Card counts include gaps: 1.2 shows one full card, one gap and 20% of the next inside the original content area. Choose existing widths instead for variable-size cards. Use gap rather than card margins. Contained clips at the container; left, right and both extend the scrollable area through those gutters, so more of the adjacent card can be visible. Use a full-width block within the gutter and avoid clipping on ancestors.
4. Touch swipes use native CSS scroll snap by default, including on existing sliders. To limit each swipe to one card, enable **Touch swipe** and **Snap one card**, then open **Advanced settings → Use JavaScript for touch snapping**. This applies to all touch devices at that breakpoint and any smaller ones inheriting it. Leave it off for native iOS gestures. Free scroll always uses native touch scrolling. Mouse drag is independent.
5. For ID products, put data-slider-prev="products" and data-slider-next="products" on external buttons. Optional dots use an empty data-slider-dots="products" element. Use a distinct selector and ID per controlled slider. Arrow keys, Home and End work when the rail is focused.
6. Check Publish on Save and Save. The slider profile is site-wide; the selector scopes where it runs. Disabled breakpoints restore the original Bricks layout. Style the active card via [data-slide-active], disabled controls via [aria-disabled="true"], and progress via --tk-slider-progress (0–1) on the track.

**Seamless loop** is off by default for each viewport. When cards overflow, the first card follows the last and vice versa. Use a fractional count such as 1.2 to preview the next card. Temporary copies at both ends are excluded from pagination and keyboard focus. TinkerKit prepares nearby images ahead of scrolling and mirrors ID styles from readable stylesheets without duplicating IDs. Prefer shared classes for styles served from another domain. Home, End and dots target the original cards.

## Image Hotspots

1. Give a Bricks container a height and a single non-repeating background image. Use Cover and set the position in Bricks. Use scroll attachment, not fixed, gradients over the image, or a pseudo-element. The container can still have ordinary child content.
2. Open Image Hotspots → + Hotspot map. Pick the container or type a unique selector and refresh the image. A class targets every matching container. Click the full image in the panel to add pins, including areas cropped out in the canvas. Coordinates are percentages of the source image.
3. Select a pin to set its title, caption, order and zoom. Zoom is relative to the original background size. At 1× a cropped image can still pan. The tour stops at image edges instead of centering a pin over empty space. Use Preview to test, and Overview to restore the initial crop.
4. For another image on mobile, set the responsive background in Bricks first. Match the canvas width and TinkerKit viewport, refresh, and uncheck inheritance to edit an independent copy. Returning to inheritance discards the override. Leave pan on and provide navigation for pins outside the crop.
5. Start on entry moves to the first pin. Autoplay starts on entry and runs once. Manual navigation pauses the tour. Reduced motion disables automatic starts and animated movement. Turn on Publish on Save and use TinkerKit Save.

Use **Hotspot appearance** per breakpoint for the two circle colors and diameters, outer opacity, optional numbers and GSAP pulse. The pulse stops offscreen and respects reduced motion. The 44px minimum touch target is independent of the drawn diameter. Use `--tk-caption-bg` for the caption and `.tk-hs-pin[aria-pressed="true"]` for the selected pin.

Enable **Customize active hotspot** under Hotspot appearance to override inner and outer colors, diameters and outer opacity for the selected point. Unset fields follow the normal style. Returning to overview clears the active style.

### Custom controls and text

With pan and zoom enabled, **Tour → Default focus** sets the landing position for all pins in that viewport. Focus X is measured from the left and Focus Y from the top. For a left-side panel try 75 / 50; for bottom captions try 50 / 30. Existing maps default to 50 / 50. Enable **Override viewport focus** on an individual pin for a different landing position. Image X/Y still identify the original feature. The camera stops at image edges to avoid exposing empty space; increase zoom to allow more travel.

Inside the hotspot container, add both `data-hotspot-active="system"` and `data-hotspot-active-pin="1"` to a div or button. Replace `system` with your map ID and use the pin’s position in the current viewport’s tour, starting at 1. Click, tap, Enter or Space selects that pin and pauses playback. All matching controls receive `.active` and `aria-pressed="true"` while selected, including during autoplay. Overview clears the selection. Style with `[data-hotspot-active="system"].active`.

Swipes and previous/next controls include overview in both directions: previous from the first pin or next from the last pin returns to the original image, text and play button. From overview, previous opens the last pin and next opens the first. Playback stops at overview after the last caption. Pins sit above the background but behind container content.

On navigation, the heading and caption fade up and out in 200 ms. New lines immediately rise and fade in over 380 ms with a short stagger, without waiting for the pan. Autoplay starts counting down when both animations finish. Overview restores your original Bricks content. Reduced motion or zero move duration skips the effect.

Use **Custom controls & text → Map ID** to connect Bricks elements. For a container selected with `#system` the suggested map ID is `system`. Save the map after confirming its ID. Use a unique container selector for each independently controlled tour.

- No navigation buttons are generated. In Bricks, enter the attribute name and map ID separately on your own buttons. Use `data-hotspot-prev="system"`, `data-hotspot-next="system"` and `data-hotspot-overview="system"` for navigation.
- With a standalone Play button, Previous and Next rise into view with the first caption and fade out on return to overview. Without Play they remain available in overview.
- Use `data-hotspot-play="system"` for an overview-only start button. It fades up and out with the original text and returns on overview. Use `data-hotspot-toggle="system"` for a persistent play/pause control or `data-hotspot-pause="system"` to pause. Give autoplay tours a pause control. Style the playing state with `[data-hotspot-toggle][aria-pressed="true"]`. Play works even with autoplay disabled.
- Inside the container, give a heading the CSS ID `system-title` and a span the CSS ID `system-caption`. No leading #. Use dedicated text elements. TinkerKit sets their plain text after the camera arrives, retains your styling, and restores the original content on overview. Missing fields still use the built-in caption.
- Check **Show progress bar** to display playback progress. Choose Top or Bottom (default), color and height (1–12 px) per viewport. Manual navigation pauses the tour and clears the timer. Play starts at the first pin from overview or restarts the current pin’s countdown. Reduced motion suppresses the animated bar.

## Build a click mega menu

1. In Appearance → Menus, enable Mega Menu on each participating top-level item. Set each direct child’s heading and display (Link by default, Thumbnail or Feature). Heading names are trimmed and grouped case-insensitively in first-seen order. Blank headings share an unnamed group. Set an optional badge and image, or use the linked post’s featured image. Enable Description in Screen Options for supporting text. Save, then reload Bricks.
2. In the header, loop **Top level: [menu]**. Render a native button with `data-mega-open="{bmh_id}"` for **{bmh_has_mega_menu} = 1**, otherwise a normal link. Place your panels outside this loop. Style them in their **open** state. No hidden attribute or display:none is needed.
3. Loop **TinkerKit: Mega Menus: [menu]** on a container with `data-mega-panel="{bmh_id}"`. Inside, loop **TinkerKit: Mega Menu Headings**. Use {bmh_heading} for the label (hide the label only if empty), {bmh_heading_slug} for styling.
4. Inside that group use three sibling loops: **Mega Menu Thumbnails**, **Mega Menu Links**, **Mega Menu Features**. Condition their wrappers on {bmh_thumbnail_count}, {bmh_link_count}, {bmh_feature_count} > 0 respectively. Or loop **Mega Menu All Items** in WordPress order and test {bmh_display} against thumbnail, link or feature. Use {bmh_title}, {bmh_url}, {bmh_thumbnail}, {bmh_description}, {bmh_badge}, {bmh_mega_id}. Mark staggered items with data-mega-item.
5. Optionally add a button with data-mega-close and one shared data-mega-backdrop behind the panels. Manual markup works too: pair data-mega-open and data-mega-panel using any matching unique key. Use one panel per key across the page.
6. In TinkerKit → Mega Menu, check the canvas, preview a panel, then generate once for the whole site. In GSAP Visual → Mega Menu edit and publish all generated drafts and Save. Open enables automatic hiding. Switch animates the incoming panel while Close dismisses the previous one. Backdrop reverses on dismissal. Keep the same screen condition on all roles. Position panels yourself in Bricks; overlay them in the same area for a crossfade. Click a second time, click outside or press Escape to dismiss. Arrow Down moves from an expanded button into the panel. Live preview uses published timelines; test your saved header on staging.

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
