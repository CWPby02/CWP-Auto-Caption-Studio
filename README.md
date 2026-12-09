# CWP Auto Caption Studio — Phase 1

A responsive, local-first web app foundation.

## Run
1. Extract the ZIP.
2. Open `index.html` in a modern browser.
3. For best PWA/module compatibility, run through a local static server (for example VS Code Live Server).

## Included
- Responsive dashboard and mobile navigation
- Dark / Light / System theme preference
- Local project metadata using `localStorage`
- Local video selection and in-browser preview
- Recent projects, search and delete
- Template gallery preview
- PWA manifest starter

## Important limitations
- Phase 1 does not transcribe speech or generate captions.
- Phase 1 does not render/export captioned videos.
- The video itself is not persisted. The browser stores only project metadata; after refresh, reselect the source video to preview it again.
- The app does not upload videos to a server.
- Google Fonts is loaded from the web when online; system fonts are used as fallback.

## Next
Phase 2: video metadata, playback controls and timeline foundation.
