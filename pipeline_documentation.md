# HaramBlur Extension Pipeline Documentation

This document provides a detailed analysis of the HaramBlur extension's detection and blurring pipeline. It is intended to serve as a guide for rebuilding the extension to focus on user-selected COCO classes instead of the current "haram" content filtering.

## 1. Architecture Overview

The extension uses a standard Manifest V3 architecture with the following components:
- **Content Script**: Runs on web pages, detects images/videos, and applies visual blurring.
- **Background Service Worker**: Manages settings and coordinates the offscreen document.
- **Offscreen Document**: Handles heavy machine learning inference to avoid blocking the main browser thread.
- **Popup**: User interface for settings.

## 2. Manifest & Permissions (`manifest.json`)

- **Permissions**:
  - `storage`: For saving user settings.
  - `offscreen`: Crucial for running the ML models in a separate environment that has access to DOM APIs (needed for TensorFlow.js/Canvas operations) which Service Workers lack.
  - `contextMenus`: For "Enable/Disable for this video" right-click options.
- **Structure**:
  - `background.service_worker`: Points to `src/background.js`.
  - `content_scripts`: Injects `dist/content.js` into all URLs (`<all_urls>`).
  - `web_accessible_resources`: Exposes assets (like models or icons) to the web page context.

## 3. Detection & Blurring Pipeline

### A. Content Discovery (`src/content.js` & `src/modules/observers.js`)
1.  **Initialization**: `src/content.js` initializes settings and attaches the `MutationObserver`.
2.  **Observation**: `src/modules/observers.js` watches the DOM for new nodes (`childList`) and attribute changes (`src`).
3.  **Filtering**: It filters for `IMG` and `VIDEO` tags.
    -   Checks if the element is visible and large enough (`isImageTooSmall`).
    -   Checks if the element has already been processed (`dataset.HBstatus`).
4.  **Action**:
    -   **Images**: Calls `processImage` in `src/modules/processing2.js`.
    -   **Videos**: Calls `processVideo` in `src/modules/processing2.js`.
    -   **Blurry Start**: Immediately applies a temporary blur class (`.hb-blur-temp`) to prevent content flash before detection (`src/modules/style.js`).

### B. Data Preparation & Messaging (`src/modules/processing2.js`)
1.  **Image Processing**:
    -   Sends a message `imageDetection` to the runtime.
    -   Payload: Image `src`, `width`, `height`.
2.  **Video Processing**:
    -   Loads the video.
    -   Extracts frames at a rate of ~25fps (throttled).
    -   Draws the current frame to an offscreen canvas.
    -   Converts the canvas to a blob/object URL.
    -   Sends a message `videoDetection` to the runtime.
    -   Payload: Frame data (blob URL), timestamp.

### C. Inference (`src/offscreen.js` & `src/modules/detector.js`)
1.  **Offscreen Setup**: `src/background.js` creates `src/offscreen.html`.
2.  **Message Handling**: `src/offscreen.js` listens for `imageDetection` and `videoDetection`.
3.  **Queueing**: Uses `src/modules/queues.js` to process requests sequentially, preventing browser freeze.
4.  **Model Execution** (`src/modules/detector.js`):
    -   **Models**: Currently uses `Human` library (Face/Gender) and `NSFWJS` (Porn/Hentai/etc.).
    -   **Logic**:
        -   `nsfwModelClassify`: Runs the NSFW model.
        -   `humanModelClassify`: Runs the Face/Gender model.
        -   **Thresholds**: Compares probability scores against defined thresholds in `getNsfwClasses`.
5.  **Result**: Returns `"nsfw"`, `"face"`, or `false` to the content script.

### D. Applying the Blur (`src/modules/processing2.js` & `src/modules/style.js`)
1.  **Response Handling**: The content script receives the result.
2.  **Visual Update**:
    -   **Positive (Block)**: Adds `.hb-blur` class to the element.
    -   **Negative (Safe)**: Removes `.hb-blur` class.
3.  **Styling**: `src/modules/style.js` injects a `<style>` tag defining `.hb-blur` with `filter: blur(20px) grayscale(100%)`.

## 4. File Analysis for Refactoring

To rebuild this as a generic COCO-class blocker, you will need to replace the detection logic while keeping the pipeline intact.

| File Path | Status | Action Required for COCO Version |
| :--- | :--- | :--- |
| `manifest.json` | **Core** | Update name, description, and icons. |
| `src/background.js` | **Core** | Minimal changes. Keep offscreen creation logic. |
| `src/content.js` | **Core** | Keep. Initializes the pipeline. |
| `src/offscreen.html` | **Core** | Keep. Host for the offscreen script. |
| `src/offscreen.js` | **Core** | **Modify**. Update `loadModels` and `runDetection` to use the new COCO model instead of Human/NSFWJS. |
| `src/popup.html` | **Core** | **Modify**. Redesign UI to allow selecting COCO classes (e.g., "Person", "Car", "Dog") instead of "Strictness" or "Gender". |
| `src/popup.js` | **Core** | **Modify**. Update logic to save selected COCO classes to settings. |
| `src/constants.js` | **Core** | **Modify**. Update constants to reflect new status types or settings keys. |
| `src/modules/detector.js` | **Core** | **REWRITE**. This is the most critical file. Remove `Human` and `NSFWJS` code. Implement TensorFlow.js or ONNX Runtime with a COCO-SSD or YOLO model. |
| `src/modules/processing2.js` | **Core** | Keep. The logic for extracting frames and handling DOM updates is reusable. |
| `src/modules/observers.js` | **Core** | Keep. The DOM observation logic is generic. |
| `src/modules/queues.js` | **Core** | Keep. Essential for performance. |
| `src/modules/settings.js` | **Core** | **Modify**. Update to handle the new schema of settings (list of blocked classes). |
| `src/modules/style.js` | **Core** | Keep. The blurring CSS mechanism is reusable. |
| `src/modules/helpers.js` | **Core** | Keep. Utility functions are likely reusable. |
| `src/translations.js` | Optional | Delete or update if you want multi-language support. |
| `src/assets/*` | Deletable | Delete old icons and models. Add new icons and the COCO model files. |
| `tfjs/*` | Deletable | Depends on your new model implementation. Likely replace with new TFJS or ONNX files. |
| `vite.config.js` | Build | Keep if using Vite, otherwise optional. |

## 5. Implementation Guide for COCO Version

1.  **Model Replacement**:
    -   Download a COCO-SSD model (TensorFlow.js format) or YOLOv8 (ONNX format).
    -   Place it in `src/assets/models/`.
    -   Rewrite `src/modules/detector.js` to load this model.
    -   Update `runDetection` in `src/offscreen.js` to call the new model and check if detected objects match the user's blocked list.

2.  **Settings Update**:
    -   Change `defaultSettings` in `src/background.js` to include a `blockedClasses` array (e.g., `['person', 'cat']`).
    -   Update `src/popup.html` to show a checklist of all 80 COCO classes.

3.  **Logic Update**:
    -   In `src/offscreen.js`, instead of returning "nsfw" or "face", return the detected class name if it matches the blocklist.
    -   In `src/modules/processing2.js`, handle the response. If a blocked class is returned, apply the blur.
