# PokéBinder — first working prototype

PokéBinder is an Android-friendly installable web app prototype for tracking one represented Pokémon per National Pokédex number.

## Included in this first version
- Scan one card using the phone camera; OCR attempts to read the Pokémon name.
- Check whether that Pokémon is already marked as represented.
- Scan a 3×3 placeholder page; OCR extracts recognizable Pokémon names, then lets you review and save detected slots.
- Collection and missing lists, search, progress, and JSON backup export.
- Local storage; no account or server required.

## Run it
The app must be served from HTTPS (or localhost) for camera/PWA features. Easiest options:
1. Put the contents of this folder in a GitHub repository and enable GitHub Pages, or deploy the folder to Netlify.
2. Open the resulting HTTPS URL in Chrome on Android.
3. Chrome menu → **Install app** or **Add to Home screen**.

## Important prototype limitations
- OCR of a full 3×3 page is a first-pass whole-image read, not true per-pocket image segmentation. It may miss names, confuse text, or fail on glare/angled photos. Always review detected names and Pokédex numbers before saving.
- Card OCR recognizes Pokémon names where possible, not the exact card printing, set, rarity, or artwork.
- Species list loads from PokéAPI on first use and is cached. An internet connection is required for initial setup and OCR library loading.
- Data is stored in this browser on this phone. Export a backup before clearing browser data or changing phones.
- This version uses local browser storage, so it does not sync between family devices.

## Next engineering step
Replace whole-page OCR with guided 9-cell cropping/rectification and confidence-scored extraction of the printed `#` field. Add a manual correction flow and optional camera retake for each pocket. For card identification, add image matching against a current maintained Pokémon card catalog, rather than relying only on OCR.


## Version 0.2 scanner update
- Individual-card scanning now OCRs several enlarged crops from the top title band, where the Pokémon name is normally printed, plus a full-image fallback.
- Image preprocessing applies grayscale/contrast enhancement to selected crops.
- Name matching ignores card suffixes such as `ex`, `V`, and `VMAX` by matching the underlying species name.
- When OCR is uncertain, the app shows the recognized text and manual search instead of silently guessing.

### Updating an existing GitHub Pages deployment
Upload and commit the updated `app.js` and `sw.js` files to the repository root, replacing the old files. Keep the existing `index.html`, `styles.css`, and `manifest.webmanifest`. The service-worker cache version was bumped so clients can receive the new scanner code. On Android Chrome, close the installed app completely and reopen it; if the old version persists, open the site in Chrome, refresh, then relaunch the installed app.


## Version 0.3 scanner fix
The card scanner no longer assumes the card fills the whole photo. It scans overlapping horizontal bands down the full image, plus a whole-image fallback. The service worker cache version is bumped and old caches are deleted on activation so updated app files are not trapped behind stale cache entries. Upload `app.js` and `sw.js` to the repository root, then refresh the app.

## Version 0.4 guided camera
- Adds a live rear-camera preview with a green card placement border and three horizontal alignment/checkpoint guides.
- Captures the camera frame from the live preview and runs multiple overlapping OCR bands, including several dedicated name-area checkpoints.
- Keeps the existing photo upload fallback.
- Uses a portrait camera stream and bumps the service-worker cache to v4.
- Also includes a general OCR helper for the binder-page scanner.
Upload `index.html`, `styles.css`, `app.js`, and `sw.js` to the repository root, replacing the existing files. Commit to `main`.

## Version 0.5 refined guided scanner
- Red "too high" limit is just above the green card outline.
- Green outline indicates the target card placement; yellow name checkpoints begin near the top and continue downward to tolerate low placement.
- Live camera overlay proportions match a portrait 9:16 preview with a portrait trading-card guide.
- OCR uses the guide geometry to search overlapping strips from the name area downward, then upper-frame and full-frame fallbacks.
- Cache version bumped to v5.
Upload `index.html`, `styles.css`, `app.js`, and `sw.js` into the repository root, replacing prior versions. Commit to `main`.
