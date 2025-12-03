import {
    containsBlockedClass,
    getDetectedClasses,
    Detector,
} from "./modules/detector.js";
import Queue from "./modules/queues.js";
import Settings from "./modules/settings.js";

// Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

var settings;
var queue;
var detector = new Detector();

const loadModels = async () => {
    try {
        await detector.initTensorFlow();
        await detector.initYoloModel();
        console.log("HB==YOLOv8n model loaded");
    } catch (e) {
        console.log("Error loading YOLO model", e);
        browserAPI.runtime.sendMessage({ type: "reloadExtension" });
    }
};

const handleImageDetection = (request, sender, sendResponse) => {
    queue.add(
        request.image,
        (result) => {
            sendResponse(result);
        },
        (error) => {
            error.type = "error";
            sendResponse(error);
        }
    );
};

let activeFrame = false;
let frameImage = new Image();

const handleVideoDetection = async (request, sender, sendResponse) => {
    const { frame } = request;
    const { data, timestamp } = frame;
    if (activeFrame) {
        sendResponse({ result: "skipped" });
        return;
    }
    activeFrame = true;
    frameImage.onload = () => {
        runDetection(frameImage, true)
            .then((result) => {
                activeFrame = false;
                sendResponse({ type: "detectionResult", result, timestamp });
            })
            .catch((e) => {
                console.log("HB== error in detectImage", e);
                activeFrame = false;
                sendResponse({ result: "error" });
            });
    };
    frameImage.onerror = (e) => {
        console.log("HB== image error", e);
        activeFrame = false;
        sendResponse({ result: "error" });
    };
    frameImage.src = data;
};

const startListening = () => {
    settings.listenForChanges();
    browserAPI.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.type === "imageDetection") {
            handleImageDetection(request, sender, sendResponse);
        }
        if (request.type === "videoDetection") {
            handleVideoDetection(request, sender, sendResponse);
        }
        return true;
    });
};

const runDetection = async (img, isVideo = false) => {
    if (!settings?.shouldDetect() || !img) return false;

    const blockedClasses = settings.getBlockedClasses();
    if (!blockedClasses?.length) return false;

    // Create tensor from image
    const tensor = detector.tf.browser.fromPixels(img);

    // Get confidence threshold from settings
    const confidenceThreshold = settings.getConfidenceThreshold();

    // Run YOLO detection with custom confidence
    const detections = await detector.yoloDetect(tensor, {
        ...detector.yoloCache,
        confidenceThreshold: confidenceThreshold
    });

    // Cleanup tensor
    detector.tf.dispose(tensor);

    // Check if any detected class is in blocked list
    if (containsBlockedClass(detections, blockedClasses)) {
        // Return the first detected blocked class name
        const blockedDetected = getDetectedClasses(detections, blockedClasses);
        return blockedDetected[0] || "detected";
    }

    return false;
};

const init = async () => {
    let _settings = await new Promise((resolve) => {
        browserAPI.runtime.sendMessage({ type: "getSettings" }, (settings) => {
            resolve(settings);
        });
    });
    settings = await Settings.init(_settings["hb-settings"]);
    console.log("Settings loaded", settings);
    try {
        await loadModels();
        console.log("Models loaded", detector.tf, detector.yoloModel);
    } catch (error) {
        console.log("Error loading models", error);
        browserAPI.runtime.sendMessage({ type: "reloadExtension" });
        return;
    }

    queue = new Queue(runDetection);
    startListening();
};

init();
