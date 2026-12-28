# Paper Lee’s portfolio

The home page is a static entry point in the existing Jekyll site. It lives at the root of the custom domain. The case studies, privacy pages, archives, and public CV remain in place.

## Run locally

Use Node.js 22 or newer. From this directory, start the preview.

```sh
npm run preview
```

Open [the local portfolio](http://127.0.0.1:4173/). The preview serves the checked-in home page, its assets, and the CV. The project links open the existing public case studies. The rest of the Jekyll site uses its usual build.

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

On a WebXR browser such as Meta Quest Browser, open the site from a secure HTTPS origin. **Enter Immersive View** appears next to the header contact links once the browser reports immersive VR support. The ordinary page works in other browsers. The browser requires a direct click to start the session.

The immersive gallery uses five stationary 3D sets. Point either controller at the chapter bar and select a chapter. You can change the sculpture, switch between the Driving and Dental views, or play a silent app reel inside a phone. The VR projects are presented as case study imagery. Exit VR returns to the page with the previous scroll position and focus. Selecting a contact in the immersive About scene exits and focuses the corresponding webpage link.

`src/immersive.ts` handles the Three.js session, reference space, controller rays and cleanup. `src/immersive-scenes.ts` builds the spatial exhibits from `content.json` and the existing media. The tests used the Immersive Web Emulation Runtime with a Quest 3 profile. Physical headset performance and comfort still need verification.
