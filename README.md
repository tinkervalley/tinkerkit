# TinkerKit · Tinker Valley

[Try the interactive demos](https://tinkervalley.github.io/tinkerkit/) · [Download the WordPress ZIP](https://github.com/tinkervalley/tinkerkit/releases/latest/download/tinkerkit.zip)

A standalone WordPress plugin for Bricks. One toolbar icon opens GSAP Visual, Menu Builder, Sticky Header, Sliders and Image Hotspots.

## SEO

Open **SEO → Appearance** in WordPress. Metadata and indexing are opt-in. TinkerKit pauses these features when it detects Yoast, Rank Math, All in One SEO, SEOPress or The SEO Framework. Disable other duplicate tag sources before enabling. WordPress handles singular canonicals and document titles.

- **Homepage** shares fields with the static front page in **Bulk editor**. A latest-posts homepage has its own fields. Supply the complete title or leave it blank for the WordPress default. Empty descriptions omit the tag. Previews are estimates.
- **Bulk editor** starts with Pages. Choose a post type, search and edit up to 20 rows together. Manual social images take priority over the fallback strategy.
- **Overview** links missing or repeated descriptions and default titles to filtered rows. **Indexing** controls noindex and core sitemap inclusion. Excluding Pages includes the homepage and posts index. Noindex does not secure content or immediately remove existing search results.
- **Analytics** operates independently. Use GA4, Google Tag Manager or Plausible's hosted script URL or legacy domain. Tracking is disabled for signed-in visitors, previews and sites discouraging indexing. Set up consent before enabling. The tvkit_allow_analytics filter controls script output at render time, not per visitor on disk-cached pages.

TinkerKit queues affected pages after metadata changes and site-wide preloads after global changes if caching is enabled. Existing pages may remain cached until the worker succeeds. Clear external caches separately.

## Install on staging

1. Download **tinkerkit.zip** from [Releases](https://github.com/tinkervalley/tinkerkit/releases), not GitHub's source archive. Back up your site and use Export All in your existing animation plugin.
2. Deactivate GSAP Visual, GSAP Animator and Bricks Menu Helper. Do not uninstall them. TinkerKit pauses while any of these are active and does not modify their stored timelines.
3. Install and activate TinkerKit. Open Edit with Bricks as an administrator with unfiltered_html permission. Click the timeline icon in the top toolbar.
4. Choose GSAP Visual → Import JSON. Single timelines and Export All bundles import as drafts into a separate site-wide library. Set individual timelines to publish, then Save. Saving the library is separate from Bricks Save. Only import trusted files.
5. Use the Live switch to test published timelines and the current enabled draft. Manual playback, scrubbing and closing the editor disable Live. WordPress Plugins → Check for updates enables a fresh check; native automatic updates are optional.

## Backgrounds and Buttons

### Nestable Tabs

**Generate exit timeline** is optional. Use the same wrapper selector as your entrance. Publish the separate **Tab exit** draft in GSAP Visual. With the `tabExit` trigger, `trigger | &` targets the outgoing panel and `children | .plan-card` targets its cards.

Set **Start entrance** to Immediately, At exit progress (default 50%) or When exit completes. A 0.4s exit at 50% starts the entrance after 0.2s. The title highlight moves immediately. **Animate panel height changes** eases between different heights and restores natural sizing. Leave the exit in Draft to keep instant switching.

**Slide active title background** moves the Bricks active fill between titles and resizes it to fit. Give the active title a background colour and radius in Bricks. The option defaults on for new generated timelines. For an existing timeline, open its tabChange trigger in GSAP Visual, enable the option, and adjust Slide duration and Slide ease. Use Live to test by switching tabs.

Design a native Bricks Tabs (Nestable) element. Open **TinkerKit → Nestable Tabs**, target the wrapper (default `.brxe-tabs-nested`), and optionally enter a card selector such as `.plan-card`. Use **Generate timeline** to open a draft in the **Tabs** folder. Choose Publish and Save in GSAP Visual. Generating again for the same selector opens your existing timeline without replacing your edits.

Bricks still switches panels. The **tabChange** event animates the incoming panel only, not the initial page load. Use `trigger | &` for the panel and `children | .plan-card` for cards inside it. Preview animates the current panel; in Live, switch tabs to test. Use a shared wrapper class for several independent groups or a specific class for one group.

### Borders

Choose **Borders → + Border → Grid lines**. Target the grid or section itself. Inner lines separate adjacent children, outer lines follow the container, and both combines them. Choose vertical for column rules or horizontal for row rules. Set line width, style, opacity, colour (including CSS variables), and screen range. Enable **Include nested CSS subgrids** for dividers inside children that use `subgrid`. The decorative layer does not add spacing or change track sizes.

Choose **Borders → + Border → Background image glow** and pick a Bricks container with one transparent background image (a same-site PNG or WebP works well). Use **Box glow** instead for the container outline. Opaque images cast a rectangular shadow. Keep overflow visible on the container and its parents to let the shadow extend outside.

For a soft product glow, try 22px blur, Y offset −8px, opacity 1 and a four-second breath. Set the gradient stops to site colours such as `var(--color-accent)`. Turn off Breathe for a steady light. Follow pointer and Only show on hover work independently. Preview in canvas, then enable Publish on Save.

### Transparent textures

Choose **Motion → Interaction → Always visible** to keep the texture on without pointer input. Drafting grid covers the whole section in this mode. Ambient instead moves the interaction point automatically.

In **Backgrounds → + Background**, target your existing Bricks section. Keep its fill, photo or gradient in Bricks. The following WebGL presets draw only the texture. Use live CSS variables like `var(--color-ink)` for Primary and `var(--color-accent)` for Accent. For a subtle monochrome effect, use the same variable for both and set resting opacity to 0.08 and active opacity to 0.35.

- **Dot grid family**: choose Field for size and colour, Magnetic or Displace for pull or push, Breathe for soft waves, Ripple for rings, Trail for a fading path, Connect for grid links or Orbit for rotating dots. The original Dot grid remains available.
- **Topography**: slowly moving contour lines. Use Speed 0 for a stationary map.
- **Crosshair grid** rotates plus signs into crosses. **Vector field** turns fine strokes toward the interaction point.
- **Edge glow**: use the gradient editor for a moving rim and inward haze. Each stop accepts a CSS variable and separate opacity. Adjust glow width, rim thickness, haze and pulse. The centre stays clear.

Choose **Ambient** for automatic movement, **Pointer** to respond to the cursor, or **Pointer → Hide when pointer leaves** for a hover-only layer. Click and Scroll can also drive the interaction point. Preview in the canvas before saving.

Each gradient stop has a separate **Opacity** slider and percentage field. A stop at 25% using `var(--color-ink)` stays at 25% as the site changes theme. If the colour already has transparency, the two alpha values multiply. The overall layer opacity still applies. Existing stops default to 100%.

Drag the handles on the gradient bar or enter a percentage to one decimal place. Arrow keys move a focused handle by 1%, Shift + arrow by 10%. Stops stay between their neighbours; matching percentages make a hard edge. Use the row arrows to exchange colours and **Even spacing** to reset positions. Once positioned, new stops go into the widest gap. Positions follow the effect’s colour range: Grain Waves runs bottom to top at zero rotation, Silk Waves mirrors the ramp, and positioned Colour Bloom uses radial ramps.

**Gradient colours** on Mesh gradient, Silk waves, Colour bloom, Aurora and Grain waves lets you add, move or remove stops (minimum two). Each accepts a CSS colour or a variable like `var(--color-ink, #101313)`. The palette follows theme changes and stays with the background when switching presets. Existing backgrounds keep their original rendering until you edit the palette.

**Grain waves** uses WebGL. The first colour is at the bottom and the last at the top at angle zero. Adjust grain, wave height, frequency, softness, vertical offset and angle. Choose Ambient for hands-free motion or Pointer for a local ripple. Set strength to zero to disable pointer influence.

Grid colour, crosshair colour and custom GLSL colour controls accept six-digit hex values or live CSS variables such as `var(--color-ink)` and `var(--color-accent, #167CA0)`. They resolve on the background element, including during GSAP theme changes.

Try **Silk waves** or **Colour bloom** for three-colour gradients, **Prism rays** or **Stage light** for transparent lighting, and **Tile trail**, **Pulse tiles**, **Diamond tiles** or **Rising cubes** for interactive grids. Use Ambient for automatic movement. Tile size, gap and fade time control the grid and trail. Very dense grids are coarsened on large canvases to bound drawing work.

Choose **Backgrounds → Drafting grid** for a transparent grid with a soft cursor reveal. Adjust spacing, radius, softness, thickness, major line interval, colours and registration marks directly in the panel. The grid requires WebGL. No GLSL or extra CSS is needed.

Under **Motion → Interaction → Pointer**, enable **Hide when pointer leaves** on any background. The effect starts hidden, follows the pointer and fades out on exit. The interaction selector, when supplied, defines the active area. This is on by default for Drafting grid only. With reduced motion enabled, pointer-only reveals remain hidden.

Keep your existing Bricks layout. Add a class such as `product-cta` to a Bricks button. Choose **Buttons → + Button style**, enter `.product-cta`, select a tile and turn on **Preview in canvas**. Set **Publish on Save** and save. Target the link or button itself, not its wrapper. The first matching published button rule wins. Use Move earlier/later to set priority. The gallery groups 49 presets by arrows, masks and ripples, type, fills and motion. Hover a tile to preview it. Icon nudge moves an existing SVG or icon. Other arrow presets supply a decorative SVG and hide the original icon while active. Choose before/after and size. For text masks and type effects, set an optional alternate hover label; the original label remains the accessible name. Use a simple text label rather than rich content. Edge ripple supports four directions. Generated nodes are removed when preview stops or the screen range no longer matches. Base colours stay in Bricks unless you enable the override. Colours accept CSS variables like `var(--primary)`.

**Arrow layouts:** Style the native Bricks label, padding, background, border and radius first. Pick an arrow preset (except Icon nudge), then choose inline, inset, attached, detached, overlap or reveal. External layouts copy the computed base styling onto a label inside the same clickable link. Keep native hover rules simple: external layouts do not mirror Bricks background hover changes. Enable Switch sides for hover and keyboard focus. Set a container size of zero to size automatically. Paste a simple monochrome SVG with a viewBox, paths or basic shapes. Scripts, styles, gradients and referenced symbols are not imported. Motion, angles, easing and timing can be adjusted separately. Choosing another arrow preset resets layout and motion defaults.

Under **Backgrounds**, target a container such as `.home-hero`. Each rule adds a non-interactive layer behind the content. Target the same selector with additional rules to stack layers; later rules paint above earlier ones. Try Mesh gradient followed by Film grain at 0.25 opacity. Choose a screen range per rule; duplicate rules to tune mobile performance. Layers create an isolated stacking context and make statically positioned targets relative. Avoid targeting the image itself or using structural child selectors that count decorative layers.

Fluted glass can sample a simple Bricks CSS background URL, an image matching a selector or a custom URL. Images are centre-cropped to cover. Use the interaction selector to track a different element, or leave blank for the target. Respect reduced motion and test foreground contrast. Use trusted GLSL only; custom shaders require WebGL. If unavailable, the original background remains. The editor tile shows the starter shader, not your custom code.

GSAP Visual can animate numeric CSS properties on the host: `--tk-speed`, `--tk-opacity`, `--tk-scale`, `--tk-strength`. Set initial numeric values in Bricks first. Overrides apply to all matching layers on that host. Effects pause offscreen and in hidden tabs.

### Custom shader controls

Choose **Backgrounds → Custom GLSL → AI instructions**. Copy the prompt, append your idea, then paste the returned shader into the fragment field. Preview it before publishing. Up to 16 comments like these generate live controls:

```glsl
// @tk slider u_bands 1 20 0.5 8 | Wave frequency
// @tk color u_highlight #f5dd94 | Highlight
// @tk toggle u_glow true | Show highlights
```

Use the names directly in the shader as a float, RGB vec3 or bool. TinkerKit declares the uniforms. Slider numbers are minimum, maximum, step and default. **Reset custom controls** restores the defaults in your comments.

## TinkerKit Forms

Search **TK Form** in the native Bricks elements panel. The starter form includes Name, Email, Message and Submit. Edit the parent to set the notification recipient (defaults to the site admin), message and optional **TK Submissions** storage. Entries are private, restricted to administrators and kept until manually removed. Check delivery on staging before relying on email.

### Query-loop choice cards

1. Add **TK Choice Group** inside the form. Set the field name to `product`, enter a label, choose radio or checkbox and optionally require a selection.
2. Select its **TK Choice** child. Enable **Use query loop** on that element and choose your product posts. Use `{post_id}` as Value and `{post_title}` as Accessible label. For terms use the corresponding term tags. Each value must be unique within its group.
3. Replace the sample text inside TK Choice with a dynamic heading, image and description. The whole card labels a native input; avoid nesting links or buttons in it. Style `%root%.is-selected`, `.is-disabled` and `.is-invalid`. Enable **Show native input** for a visible checkbox or radio.
4. Test the published page. If the Bricks version does not expose or repeat custom-element loops, use a native Div with a query loop between TK Choice Group and TK Choice. Disable the choice's own loop. Render all options on the initial page; AJAX pagination for choices is not supported.

**TK Field** supports text, email, telephone, number, date, URL, textarea and select. Use unique field names starting with a letter, without spaces. Conditional fields and groups accept a source field name and one exact value (not the label). Use an unconditional source. For multiple steps put fields inside sibling **TK Step** elements and add **TK Button** elements set to Next, Previous and Submit. Radio groups can advance automatically. **TK Message** provides custom success, error or sending feedback.

TinkerKit validates submitted fields server-side against the rendered choices. Form definitions are cached for seven days; keep page caches shorter and purge them if transients are cleared. Test validation, keyboard navigation, mail delivery and storage on your actual site. Basic spam controls are a honeypot and an IP throttle, not a full anti-spam service.

## Site-wide SMTP

In **Settings → TinkerKit → Site-wide SMTP**, enter the provider hostname, port, encryption, login and authorized From address. STARTTLS normally uses port 587; implicit TLS normally uses 465. Disable any other SMTP plugin first. Save with sending disabled, send a test to yourself, verify receipt, then enable site-wide sending and save again.

This applies to WordPress mail, including password resets and form notifications. Plugins that bypass WordPress mail can use a different delivery method. TinkerKit encrypts the saved password with a key based on WordPress salts. Re-enter it after changing the hostname, port, encryption, username or salts.

The optional history records the last 10 attempts while enabled and tests even when site-wide sending is disabled. It includes recipients, subjects, timestamps and status, not bodies or attachments. Subjects may contain personal information. Use **Clear mail history** to remove saved rows. Accepted does not confirm inbox delivery.

## WordPress admin bar

Go to **Settings → TinkerKit** and select the roles that should not see the admin bar on the front end. Save Changes. Any selected role hides the bar for a multi-role user. No roles are selected by default. This does not change dashboard access or override users who already hide the bar.

## Live CSS variables in GSAP Visual

Use `backgroundColor: var(--hover-bg)` and `color: var(--hover-text)` in a **To** step. Define those variables in Bricks on each button. Standard CSS properties with variable references follow the current theme during playback and while held. Reversing to the beginning releases the effect so the original CSS applies. No refresh action is needed.

GSAP controls timing; the browser resolves CSS keyframes for To, From and FromTo. Explicit FromTo starting values still apply at zero. GSAP transform aliases use their normal handling. Steps that animate custom properties themselves (such as swapping `--ink` and `--paper`) still capture their source values together at initialization to avoid circular references.

## Workspace and folders

The toolbar button hides and reopens the same screen during a Bricks session. Closing resets live playback but keeps unsaved changes. Save before leaving or reloading the page.

In GSAP Visual, choose **+ Folder**, enter a name, then press Enter. Drag a timeline onto a folder or back to Unfiled. Click a folder to collapse it. Right-click a timeline or folder to rename it; Enter or clicking away accepts the name, Escape cancels. Removing a folder keeps its timelines. Save persists the library and Export All includes folders.

Use the duplicate and trash icons beside an animation name in the bottom timeline to edit just that row. To delete a whole timeline, go back to its timeline settings and choose **Delete timeline**.

## Sticky Header

Choose **Generate scroll timeline** to create a draft in **GSAP Visual → Sticky Header**. Use **Open scroll timeline** to return to it without overwriting changes. The header selector and both offsets stay in Sticky Header.

Under **Viewport offsets**, set Scroll and Hide independently for desktop (992px+), tablet (768–991px), mobile landscape (478–767px) and mobile portrait (up to 477px). Blank fields inherit the defaults; zero is valid. In GSAP Visual, duplicate a step and set each copy’s **Screen** to a different range. The frontend and Live canvas switch offsets and animation steps automatically when the viewport crosses a breakpoint. No timeline regeneration is needed.

For example, add a To animation with scope **Children**, selector `.site-logo`, position `0`, and `scale: 0.8` to shrink just the logo alongside the header. Use **Trigger** with `&` for the header itself. Test by scrolling the Bricks canvas in Live mode. The timeline plays beyond the style offset and reverses on return.

With **Hide on scroll down** enabled, choose **Generate hide/reveal timeline**. Its default To animation moves the header up by its own height (`yPercent: -100`). Duration applies both ways; Ease controls hiding and Reverse ease controls revealing. Edit or replace the animation in GSAP Visual. Avoid animating the same property on the same target in both timelines.

Publish Sticky Header and each timeline you want to use. Existing beta headers keep their previous hide behavior until the first hide/reveal timeline is published. After that, unpublishing that timeline stops the animation.

Pick the outer header (usually `#brx-header`). If Bricks already controls its positioning, turn off sticky positioning in TinkerKit. Preview by scrolling the canvas, then enable the controller and save for the frontend.

The scrolled style stays in effect beyond the first offset (default 40px), even when scrolling stops. Optionally hide on downward scroll past a second offset (default 150px). Scroll up to reveal the header. Keyboard focus inside the header or an open TinkerKit menu keeps it visible.

## Sliders

With **Seamless loop** enabled, choose scroll behaviour separately per viewport:

- **Reverse on opposite scroll** (under Continuous autoplay): scrolling down uses the configured direction; scrolling up reverses it. Autoplay keeps the last direction when you stop.
- **Scrub with page scroll**: a multiplier of 0.5 moves the visible slider 50px per 100px of vertical scrolling. Leave autoplay off for movement only while scrolling, or enable it to add scrub distance to continuous motion. **Reverse direction** flips both effects.

For a marquee, enable **Seamless loop → Continuous autoplay · ticker** at the desired viewport with at least two cards. Set speed in pixels per second (default 40), reverse direction or pause on hover. Autoplay skips snapping and respects reduced motion. Add a Bricks button outside the track with `data-slider-pause="products"` (replace products with the slider ID) to toggle playback. Style its paused state with `[aria-pressed="true"]`.

**Generate GSAP timeline** turns the current viewport’s inactive settings into a draft in GSAP Visual → Sliders. Select the Inactive → active step: its From properties describe the inactive state, and its target is the individual card (trigger | &). Add a second From animation with scope Children and selector .title to reveal a heading inside each active card. The timeline plays when a card becomes active and reverses when it stops being active. In Live mode, set the Bricks canvas to the matching viewport. Inheriting viewports use the parent rule’s timeline.

Save to keep the draft. Publish both the slider and timeline with Animate inactive cards enabled to use your edits on the site. Until the timeline is published, the slider uses its own fields. Open GSAP timeline reopens the same draft without overwriting edits. To use only the slider fields again, return the timeline to Draft.

**Animate inactive cards** is optional per viewport. Enter one GSAP From property per line, for example `height: 180px` and `opacity: 0.6`. The card at the nearest slider stop returns to its normal Bricks styling. The others animate to these values. For a 1.5-card layout, set the active height in Bricks, check that min-height allows shrinking, and use center alignment for even space above and below. Use `scaleY: 0.85` to shrink visually without reflow. Avoid width, spacing or horizontal offsets that move snap positions.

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

## Menu Builder

For menu 7, use `data-menu-open="tk-7-submenu-{bmh_id}"` on parent buttons and `data-menu-open="tk-7-root"` on the mobile hamburger outside the panels. If the desktop links are separate, hide the root on desktop only. Place `data-menu-back="true"` inside the submenu panel, outside its items loop. Show Back below 992px when `{bmh_hierarchy_is_root} = 0`. The opener must be inside the previous panel for TinkerKit to remember it. Back uses the Mobile → Back draft, not a second click on the opener. Use `data-menu-close="true"` to close all levels.

For a grouped submenu use **Panels → Heading Groups → Nested Items**. Inside Products, a Windows heading group lists only its Windows items, independently of Doors. For plain submenus omit Heading Groups. Inside an individual item, Nested Items replaces the old Menu Children picker option. Saved Menu Children queries still run. The dynamic data picker groups tags under Menu Item, Menu Panel and Menu Group; existing tag names are unchanged.

Use one shared navigation or hand-build panels with matching unique keys. Bricks owns layout, positioning, responsive visibility and styling. Design panels in their open state, without display:none or hidden. Keep panels as siblings and layer mobile panels over one another, with deeper levels above their parents.

1. Save the menu in Appearance → Menus and reload Bricks. In TinkerKit → Menu Builder select it for copyable bindings. For menu 7, add a mobile-only hamburger button with **data-menu-open="tk-7-root"**.
2. Loop **TinkerKit: Menu — Panels** on a container. Below Query, select **WordPress menu**. Leave Include root panel set to Yes for shared navigation. Set it to No and Maximum depth to 1 for first-level dropdowns only. Mega menus only restricts non-root panels to enabled parents. Set **data-menu-panel="tk-7-{bmh_hierarchy_key}"** and **data-menu-root="{bmh_hierarchy_is_root}"**. The root is regular navigation on desktop and an animated drawer on mobile. Use the root condition to design different inner layouts.
3. Inside, loop **TinkerKit: Menu — Nested Items**. If {bmh_has_children} = 1, render a native button with **data-menu-open="tk-7-submenu-{bmh_id}"**. Otherwise render {bmh_title} linking to {bmh_url}. There is no fixed depth limit.
4. For grouped content, replace the direct item loop with **TinkerKit: Menu — Heading Groups**. In WordPress set Heading, Display as, Badge and optional thumbnail per child. Headings group case-insensitively in first-seen order. Blank headings share one group. Use {bmh_heading} and {bmh_heading_slug}. Inside each group use three **TinkerKit: Menu — Nested Items** loops with Display type set to Thumbnail, Link and Feature with wrapper conditions {bmh_thumbnail_count}, {bmh_link_count}, {bmh_feature_count} > 0. Or use **Display type → All** with {bmh_display}. Use {bmh_thumbnail}, {bmh_description} and {bmh_badge}. The image falls back to the linked post’s featured image.
5. For standalone dropdowns without a hierarchy loop, enable individual top-level items in Appearance → Menus. Use **TinkerKit: Menu — Navigation Items** on both loops with the same WordPress menu. Choose Include → Top level only for buttons and Only items with mega menu enabled for panels. Match both keys using {bmh_id}. Use **TinkerKit: Menu — Nested Items** or **TinkerKit: Menu — Sibling Items** inside an item loop for relative navigation.
6. Add **data-menu-back** to return one level, **data-menu-close** to close all, **data-menu-item** for stagger, and optionally one shared **data-menu-backdrop** outside the panels. Click again, click outside or press Escape to dismiss. Arrow Down focuses the open panel. Style [data-active="true"] and body[data-menu-active].
7. Check the canvas, preview individual panels, and generate either or both sets. In GSAP Visual edit the drafts, publish each desired role and Save. Desktop (992px+) uses Open, Close, Switch and optional Backdrop. Mobile (below 992px) uses Open main menu, Close, Open submenu, Back and optional Backdrop. Open activates each set. The sets apply site-wide. At widths without a published set, control visibility in Bricks. Test the saved header and keyboard navigation on staging.

## Development

Plugin source lives in tinkerkit/. Run php tests/menus.php for fixture tests and node tests/visual-workspace.cjs with Playwright and Chromium installed for simulated builder and frontend checks. These are not a live Bricks integration test. Tag matching versions vX.Y.Z to publish an installable ZIP. See tinkerkit/THIRD-PARTY-NOTICES.md for bundled GSAP terms.
