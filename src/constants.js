export const DEFAULT_SETTINGS = {
    status: true,
    blurryStartMode: false,
    blurAmount: 20,
    blurImages: true,
    blurVideos: true,

    gray: true,
    // YOLOv8n settings
    blockedClasses: ["person"], // Array of COCO class names to blur
    detectionConfidence: 0.25, // YOLO confidence threshold (0.1 - 0.9)
};

export const STATUSES = {
    // the numbers are there to make it easier to sort
    ERROR: "-1ERROR",
    OBSERVED: "0OBSERVED",
    QUEUED: "1QUEUED",
    LOADING: "2LOADING",
    LOADED: "3LOADED",
    PROCESSING: "4PROCESSING",
    PROCESSED: "5PROCESSED",
    DISABLED: "9DISABLED",
};
