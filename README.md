# CWP Auto Caption Studio

A mobile-first, local-first video caption workspace. Videos, projects and edited captions are kept in the user's browser; this project does not provide a server-side transcription API.

## Run
1. Open the hosted app over HTTPS, or serve the project with a local static server.
2. Upload a video and open its project.
3. Select the spoken language (or Auto detect) and choose **Generate captions**.
4. Edit the generated text and timings, then download an SRT subtitle file.

## Current features
- Responsive dashboard with Dark / Light / System theme.
- Project metadata in localStorage and video files in IndexedDB.
- Local video preview with playback, seek, volume, speed and fullscreen controls.
- Video file validation and large-file warning.
- Browser-side audio extraction using media capture and MediaRecorder.
- Whisper Tiny speech recognition through Transformers.js and ONNX Runtime Web.
- Optional WebGPU with WASM fallback.
- Timed caption segments, editable text/start/end values and SRT download.
- Caption segments saved with the local project.

## AI caption requirements and limitations
- First use requires an internet connection to download the Transformers.js runtime and Whisper model. The browser may cache model assets for later use.
- After model download, transcription is designed to run in the browser without a paid API key or uploading video/audio to an app server.
- Audio extraction currently uses the browser's media-element capture and MediaRecorder APIs. Browser support varies; a recent Chrome-based browser is recommended.
- The current mobile-first extraction limit is 10 minutes per video. Short clips are recommended on low-memory phones.
- WebGPU is optional; the app falls back to WASM when WebGPU initialization fails. Performance and memory use vary by device.
- Hindi, English and Bengali can be selected. Hinglish and Bhojpuri use automatic language handling; accuracy is not guaranteed.
- Generated timings are model estimates and should be reviewed. SRT is subtitle text only; burned-in video rendering/export is not implemented yet.

## Planned
- Rich caption styling and template library.
- Word-level karaoke highlighting and animation.
- Render/export video with captions.
- More device and browser testing, especially on lower-memory Android phones.

## Privacy
Video and caption processing is intended to remain in the browser. The AI model/runtime is fetched from the public CDN/model host on first use. Browser storage can be cleared by the user or evicted by the device.
