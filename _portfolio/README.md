# Paper Lee’s portfolio

The generated `index.html` is the default portfolio at `/`. Open `/classic/` directly for the original Jekyll homepage. Neither version has a switcher. Both use the existing case studies, privacy pages, archives and public CV. Classic tag filters clear to `/classic/`. Branding on shared case studies links to `/`.

## Run locally

Use Node.js 22 or newer. From this directory, start the preview.

```sh
npm run preview
```

Open [the local portfolio](http://127.0.0.1:4173/). The preview serves the checked-in home page, its assets, and the CV. The project links open the existing public case studies. The rest of the Jekyll site uses its usual build.

## Refresh the shared phone preview

Run `npm run preview:publish` from this directory to build and update the same here.now URL. Ordinary local builds stay local. Only the generated homepage and portfolio assets are uploaded. The CV and case studies link to the live site.

Keep the ignored `.herenow/state.json` private. It stores the site name, version and initial claim credentials. Anonymous updates do not extend the 24-hour lifetime. Claim the preview once before expiry and set `HERENOW_API_KEY` in the publishing environment for updates after claiming. The command stops if the saved state is missing or the remote version has changed.

## Check the complete GitHub Pages site

After building the portfolio, run the following from the repository root with Ruby and Bundler installed. The Pages test uses the files in `_site` and intercepts all browser requests.

```sh
bundle install
bundle exec jekyll build --safe
npm --prefix _portfolio run test:pages
bundle exec jekyll serve --safe
```

Open [the new portfolio](http://127.0.0.1:4000/) and [the classic portfolio](http://127.0.0.1:4000/classic/). Keep the checked-in generated assets and `index.html` with the source. GitHub Pages builds Jekyll from `master`. No Pages setting, domain change or extra workflow is needed. A merge to the publishing branch deploys the site.

The old homepage lives in `classic/index.md` and uses `_layouts/home.html`. Keep new tag pages in `_tags` because the custom generator does not run in safe mode. The AR Quick Look file referenced by the classic homepage is stored as a regular binary so Pages serves the model.

Both page types load `assets/portfolio/analytics.js`. It uses the original GA4 property on `https://paperworkstud.io` only. Previews and browsers with Do Not Track or Global Privacy Control enabled skip the Google tag. A document load uses GA4's default pageview. Scrolling, tabs and WebXR room changes do not send additional pageviews.

## Edit and check

Run these commands from this directory in a second terminal with the preview running. Tests use an installed copy of Google Chrome.

```sh
npm ci
npm run build
npm test
```

- Edit `content.json` for copy, contact links, project IDs, and media references.
- Edit `build.mjs` for page structure and `../assets/portfolio/site.css` for presentation.
- Edit `src/app.ts` for input, playback, visibility and scroll behavior. The Three.js chapters live in `src/sculpture.ts`, `src/lounge.ts`, `src/headset.ts` and `src/phones.ts`.
- The build type-checks the source, outputs `../index.html`, bundles the browser code, and copies fonts and licenses. Check in those outputs with the source. Run `npm run posters` after rebuilding a changed hero to refresh its static WebP frames.

The hero advances every nine seconds. It suspends its clock when the controls have keyboard focus or pointer hover, and suspends rendering when hidden. Reduced motion starts with a static composition. Mobile devices use a native scroll-snap rail for the phone screens. Selecting an app starts its muted, inline reel. The reel pauses when the user chooses another or moves away.

## Assets and attribution

The Weekend TV image and wordmark come from the local Hub web checkout and mobile projects. The controller artwork is a stylized version of the microphone buzzer in the Hub demo controller. The room, furniture and plant are built from Three.js meshes. The `createLounge` factory supplies both the scrolling page and the WebXR gallery. In portrait the shelf moves above the TV, and on short landscape screens the entire assembly fits in one viewport.

The hand, sleeve and phone in `assets/portfolio/models/controller.glb` are a posed, shaded export from Paper Lee’s original Volley Blender file. To regenerate the model, use the command in `tools/export-controller.py` with the original file. The script writes only the GLB. The blank phone case receives a separate display in `src/controllers.ts` so mirroring the grip keeps both screens readable. [Artwork notes](artwork.md) describe the older illustrations retained for fallback.

The headset is built from layered Three.js geometry with a neutral shell and a nose notch. It tilts during the pullback and settles facing forward. Its driving and dental screens come from the VR Driving Tour and Medical Training In VR case studies. The selected case study fills the frame at entry. A scroll-driven camera pullback maps the still into the visor and reveals the gray lab around it. The lab in `src/lab.ts` and visor share one renderer with independent camera passes. Each tab has a rendered fallback for browsers without WebGL. Reduced motion shows the final lab composition from the start.

Gallery AR, Woca, and Fascroll use 11-second silent motion edits of the original case study screens. One canvas aligns three modeled phones with native HTML play buttons. Three.js video textures update when the browser decodes a new frame. If the WebGL context is lost, the same HTML videos remain usable. The archived case studies link to the original demos. The controllers and phone screens are portfolio presentations, with no remote game service or microphone access.

## Immersive view

On a WebXR browser such as Meta Quest Browser, open the site from a secure HTTPS origin. **Enter Immersive View** appears next to the header contact links once the browser reports immersive VR support. The browser requires a direct click to start the session.

Desktop browsers without immersive VR support show a headset note beside the hero. Dismissing the note hides it for that tab’s session. When a device connection changes, the page checks support again. The note and entry button stay hidden until the check finishes. Dismissing the note never disables entry on a supported device.

The gallery opens facing four framed posters. The left wall holds the portrait and introduction with four small contact plates below the text. Walk either way around the loop through Entry, Principles, TV × Mobile, Virtual reality and Mobile apps. Illuminating a contact reveals its handle. Selecting it ends the session and focuses its link on the website.

Facing the exhibits, look for a gold floor plan printed directly on the right wall beside the next doorway. In TV × Mobile and Mobile apps, the map sits at the end of the wall, just before the corner. Each plan is oriented to the visitor facing it. A red marker tracks position and heading. Fine lines connect five miniature posters to their destinations. Aim the right-hand lamp at a poster or the title beneath it and pull the right trigger to jump to its exhibit. The A-frame leads to Entry. The current room’s poster returns you to the room’s arrival point.

The gold door titles, map lines, wall trim and plinths reflect the lamp. The shader in `src/gold.ts` uses the first surface hit by the beam to limit the reflection. Reduced motion keeps the highlight under the beam and stops the animated sweep.

Turn the left palm up toward your eyes to see the wrist guide. Point the right lamp at **Exit VR** on the guide and press the right trigger to return to the previous page position. Use the left stick to walk relative to the headset and the right stick to turn 30° at a time. To travel toward a point, aim a controller, hold A or X, pull your hand toward you and release. The edges of the scene stretch during travel.

Each principle has a moving sculpture and a quote on its own plinth. The Virtual reality room has two arcade cabinets. The Yulon Motor station has a sedan interior with two front seats facing the display, doors built into the cabinet sides, a shared dashboard and a center console. The steering wheel, broad brake pedal and narrow accelerator sit on the left, in front of the driver. The Diing station has a reclined dental chair, exam light and instrument tray. Each cabinet wraps the original game still around a curved display with a continuous lower edge. The driving display uses the windshield portion of the still so the modeled dashboard appears only once. The exhibits use the placements in `src/floor-plan.ts` for their walking boundaries.

`src/vr-seats.ts` builds the sedan interior and dental chair and batches their parts by material. `src/vr-arcade.ts` builds the cabinets, outer door panels, signs and curved visors. Both modules use `doorTop` and `sedanCowl` to align the cabinet trim with the curved doors and the base of the windshield.

Both visors share a slim rim and tight corner radius. The driving rim is graphite and the dental rim is ivory. The screen mesh returned as `display` uses upright UVs across the full arc. The crop for the current 4:3 stills lives on the image texture, so a future video texture can have its own crop. The cabinets have no playback controls yet. The scrolling page still uses its separate pullback in `src/headset.ts`.

Three phones form a wide arc in Mobile apps. Select a screen or its caption to play and pause a reel. The gallery and the scrolling page share the phone models in `src/phones.ts`.

The WebXR bundle embeds the original `flashlight.glb` so an open tab always uses matching geometry and code. The `torch` mesh contains the rigid flashlight followed by a closed glove. The `palm` mesh supplies the open pose. Keep the vertex order and the two matching hand topologies when editing this asset. The handle, lens, beam and selection ray use the [WebXR pointing direction](https://www.w3.org/TR/webxr/#dom-xrinputsource-targetrayspace) and the controller's grip position and roll. The lens sits 158 mm ahead of the grip.

The gallery samples active input sources each frame, including controllers already connected at session start. The left hand and wrist guide follow the [controller grip pose](https://www.w3.org/TR/webxr/#dom-xrinputsource-gripspace) directly. The right glove learns the angle between grip and pointer when both are first tracked. Its wrist sits below the grip with its gold ring behind the tail of the flashlight.

`src/glove.ts` models each hand as one mesh with articulated fingers. `src/touch.ts` reads the current gamepad on each frame. Squeeze curls the middle, ring and little fingers. Trigger contact and pressure bend the index. On Touch controllers the thumb responds to the thumbrest, A/X, B/Y, and stick contact, deflection and click. The poses are estimates. Browsers without capacitive touch data still support presses and stick movement. Check both hands in the headset with each control alone and together, then release the controls and reconnect the controllers.

The Quest 3 emulator places the grip axis roughly 45° above the pointer when the pointer is level. A neutral controller should illuminate the front wall at grip height. Check that rolling the right wrist keeps the beam on target, that only the left wrist reveals the guide and that a trigger press over the guide never activates a poster behind it.

`src/immersive.ts` manages the session and controller targeting. `src/floor-plan.ts` defines the walls, openings, sightlines and collision bounds shared by the rooms and maps. `src/gallery.ts`, `src/artist-walls.ts` and `src/poster.ts` build the space and artwork. `src/immersive-scenes.ts` builds the exhibits from `content.json`. The movement in `src/locomotion.ts`, distortion in `src/travel-effect.ts` and flashlight and grip in `src/lamp.ts` adapt Tempest's controls and artwork. The portrait is a painted interpretation of the original portfolio photographs. The tests used the Immersive Web Emulation Runtime with a Quest 3 profile. Physical headset performance and comfort still need verification.

## Head tracking

On supported browsers, the homepage introduces head tracking on load. Select **Turn on head tracking**, approve the camera prompt if it appears and look straight ahead for a moment. Lean left, right, up, down or closer. The four Three.js scenes respond while the text and controls stay in place. Close the introduction with **×** or Escape. The **Head tracking** button in the header (a camera icon on smaller screens) reopens it.

**Remember my choice** saves the decision in this browser. Turning tracking on saves automatic start after the detector loads. Closing the dialog with the box checked skips the introduction and leaves the camera off on future visits. Uncheck the box before either action to be asked again. If automatic startup fails, the dialog shows how to retry.

**Stop camera** and Escape stop tracking and turn off a saved automatic start. Hiding the page, entering VR or spending 30 seconds out of view stops the current session only. Starting again sets a new center. Reduced motion replaces the tilting landscape and header bounce with a still icon and a brief highlight.

Camera input requires a secure context and WebGL 2. The loopback preview works on the development computer. For iPhone Safari, open the site over trusted HTTPS on the phone. Plain HTTP over a LAN IP cannot request the camera.

The site loads MediaPipe Tasks Vision and its WebAssembly runtime from local assets only after the browser grants camera access. The checked-in [BlazeFace short-range model](https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite) uses the eyes to estimate relative position. No microphone, saved frames or server inference are involved.

With the preview running, test real inference in Chrome with a simulated camera. The portrait is a test fixture only and stays in the ignored snapshots directory.

```sh
mkdir -p .snapshots
curl -L https://storage.googleapis.com/mediapipe-assets/portrait.jpg -o .snapshots/portrait.jpg
node test-tracking.mjs
```
