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
