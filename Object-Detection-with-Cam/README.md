# Object Detection with Cam

This folder restores the project from the original JavaScript and CSS source files saved in the April 24, 2026 conversation.

## What is recovered
- `script.js`: original project JavaScript, with the old embedded API credential removed for security.
- `style.css`: original stylesheet recovered from the saved source.
- `index.html`: recreated HTML scaffold matching the element IDs expected by the recovered JavaScript. The original HTML file was not present in the recovered files.

## Features in the recovered implementation
- Webcam stream via browser camera permission
- MediaPipe Tasks Vision `HandLandmarker` (up to 2 hands)
- Hand landmark drawing on a canvas
- Waits for 15 frames with a hand detected before analysis
- Captures the webcam frame and sends it as JPEG Base64 to Gemini `gemini-2.5-flash`
- Requests a JSON object name and 2-3 sentence description
- 15-second cooldown between Gemini calls
- Settings modal for the Gemini API key

## Run
1. Open this folder in VS Code.
2. Start a local web server (camera access generally requires `localhost` or HTTPS). For example, install/use the VS Code Live Server extension and choose **Open with Live Server** on `index.html`.
3. Allow camera access in the browser.
4. Click **Settings**, paste a newly generated Gemini API key, and save it.
5. Show an object in your hand and hold steady.

## Security note
The recovered JavaScript contained a hard-coded Gemini API key. It has deliberately been removed from this restored copy. Treat the old key as exposed and revoke/delete it in Google AI Studio / Google Cloud, then create a new key. Do not commit API keys to GitHub. This original browser-only approach stores the key in localStorage and exposes it to the browser; for a public deployment, move Gemini calls to a backend server and keep the key in an environment variable.

## Important recovery note
The JavaScript and CSS are recovered original files. The HTML scaffold is reconstructed because the original HTML file was not found in the saved project files. The project should be tested with a fresh API key before being described as fully working.
