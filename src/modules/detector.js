// detector.js - YOLOv8n implementation
// This module exports detector functions and variables for YOLO object detection

// Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

const yoloUrl = browserAPI.runtime.getURL("src/assets/models/yolov8n/model.json");
const cocoClassesUrl = browserAPI.runtime.getURL("src/assets/models/coco_classes.json");

const YOLO_CONFIG = {
    modelUrl: yoloUrl,
    inputSize: 640,           // YOLOv8n expects 640x640
    confidenceThreshold: 0.25,
    iouThreshold: 0.45,
    maxDetections: 100,
    cacheSensitivity: 0.9,
    skipTime: 4000,
    skipFrames: 99,
};

class Detector {
    constructor() {
        this._tf = null;
        this._yoloModel = null;
        this._cocoClasses = [];
        this.yoloCache = {
            detections: [],
            timestamp: 0,
            skippedFrames: 0,
            lastInputTensor: null,
        };
    }

    get tf() {
        return this._tf;
    }

    get yoloModel() {
        return this._yoloModel;
    }

    // Initialize TensorFlow.js via Human library (handles CSP properly)
    initTensorFlow = async () => {
        if (typeof Human !== 'undefined' && Human.Human) {
            // Use minimal Human config just to get TensorFlow.js
            const humanInstance = new Human.Human({
                backend: 'webgl',
                modelBasePath: 'https://cdn.jsdelivr.net/npm/@vladmandic/human/models/',
                face: { enabled: false },
                body: { enabled: false },
                hand: { enabled: false },
                object: { enabled: false },
                gesture: { enabled: false }
            });
            await humanInstance.load();
            this._tf = humanInstance.tf;
            this._tf.enableProdMode();
            console.log("HB==TensorFlow.js initialized via Human library");
        } else {
            throw new Error("Human library not available");
        }
    };

    // Load COCO class names
    loadCocoClasses = async () => {
        try {
            const response = await fetch(cocoClassesUrl);
            this._cocoClasses = await response.json();
            console.log("HB==COCO classes loaded:", this._cocoClasses.length);
        } catch (error) {
            console.error("HB==Failed to load COCO classes:", error);
            // Fallback to hardcoded classes if fetch fails
            this._cocoClasses = [
                "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck",
                "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench",
                "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra",
                "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
                "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove",
                "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup",
                "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange",
                "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
                "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse",
                "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink",
                "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier",
                "toothbrush"
            ];
        }
    };

    // Initialize YOLOv8n model
    initYoloModel = async () => {
        if (!this._tf) await this.initTensorFlow();

        try {
            // Load from IndexedDB if cached
            const indexedDBModel = typeof indexedDB !== "undefined" &&
                (await this._tf.io.listModels());

            if (indexedDBModel?.["indexeddb://yolo-model"]) {
                this._yoloModel = await this._tf.loadGraphModel("indexeddb://yolo-model");
                console.log("HB==YOLOv8n loaded from IndexedDB");
            } else {
                this._yoloModel = await this._tf.loadGraphModel(yoloUrl);
                // Try to save to IndexedDB for next time
                try {
                    await this._yoloModel.save("indexeddb://yolo-model");
                    console.log("HB==YOLOv8n loaded from URL and cached");
                } catch (e) {
                    console.log("HB==YOLOv8n loaded from URL (caching failed)");
                }
            }

            // Load COCO classes
            await this.loadCocoClasses();

            // Warmup the model
            const tensor = this._tf.zeros([1, 640, 640, 3]);
            await this._yoloModel.predict(tensor);
            this._tf.dispose(tensor);
            console.log("HB==YOLOv8n model warmed up");
        } catch (error) {
            console.error("HB==Failed to load YOLOv8n model:", error);
            throw error;
        }
    };

    // Simple resize to 640x640 (no letterbox padding to avoid WebGL issues)
    simpleResize = (tensor, targetSize = 640) => {
        const resized = this._tf.image.resizeBilinear(tensor, [targetSize, targetSize]);
        return resized;
    };

    // Preprocess image for YOLOv8n
    preprocessImage = (source) => {
        return this._tf.tidy(() => {
            let img = source;
            // If input is not a tensor, convert it
            if (!(img instanceof this._tf.Tensor)) {
                img = this._tf.browser.fromPixels(source);
            }

            // Padding image to square => [n, m] to [n, n], n > m
            const [h, w] = img.shape.slice(0, 2); // get source width and height
            const maxSize = Math.max(w, h); // get max size

            // Use functional API for pad as instance method might be missing
            const imgPadded = this._tf.pad(img, [
                [0, maxSize - h], // padding y [bottom only]
                [0, maxSize - w], // padding x [right only]
                [0, 0],
            ]);

            // Use functional API for resizeBilinear, div, and expandDims
            const resized = this._tf.image.resizeBilinear(imgPadded, [640, 640]);
            const normalized = this._tf.div(resized, 255.0);
            const input = this._tf.expandDims(normalized, 0);

            // Dispose intermediate tensors that are not returned
            // Note: tf.tidy handles this automatically, but explicit is fine too if outside tidy
            // Since we are in tidy, we just return the final result
            return input;
        });
    };

    // Calculate Intersection over Union
    calculateIoU = (box1, box2) => {
        const [x1_1, y1_1, x2_1, y2_1] = box1;
        const [x1_2, y1_2, x2_2, y2_2] = box2;

        const xA = Math.max(x1_1, x1_2);
        const yA = Math.max(y1_1, y1_2);
        const xB = Math.min(x2_1, x2_2);
        const yB = Math.min(y2_1, y2_2);

        const intersectionArea = Math.max(0, xB - xA) * Math.max(0, yB - yA);
        const box1Area = (x2_1 - x1_1) * (y2_1 - y1_1);
        const box2Area = (x2_2 - x1_2) * (y2_2 - y1_2);
        const unionArea = box1Area + box2Area - intersectionArea;

        return intersectionArea / unionArea;
    };

    // Non-Maximum Suppression (NMS)
    nms = (boxes, scores, iouThreshold) => {
        // boxes: Array of [x1, y1, x2, y2]
        // scores: Array of confidence scores
        // Returns: indices of boxes to keep

        const selected = [];
        const indices = Array.from({ length: scores.length }, (_, i) => i)
            .sort((a, b) => scores[b] - scores[a]); // Sort by score descending

        while (indices.length > 0) {
            const current = indices.shift();
            selected.push(current);

            const currentBox = boxes[current];

            // Remove boxes with high IoU with current box
            const remaining = [];
            for (const idx of indices) {
                const box = boxes[idx];
                const iou = this.calculateIoU(currentBox, box);
                if (iou < iouThreshold) {
                    remaining.push(idx);
                }
            }
            indices.length = 0;
            indices.push(...remaining);
        }

        return selected;
    };

    // Post-process YOLOv8n output
    postprocessYolo = async (output, confidenceThreshold = 0.25, iouThreshold = 0.45) => {
        // YOLOv8n output shape: [1, 84, 8400]
        // 84 = 4 (bbox) + 80 (classes)
        // 8400 = number of predictions

        const [batch, features, numPredictions] = output.shape;

        // Transpose to [8400, 84]
        // Transpose to [8400, 84]
        // Use functional API: tf.squeeze(tensor, axis) and tf.transpose(tensor, perm)
        const squeezed = this._tf.squeeze(output, [0]);
        const transposed = this._tf.transpose(squeezed, [1, 0]);
        const data = await transposed.array();
        this._tf.dispose(transposed);

        const detections = [];
        const boxes = [];
        const scores = [];
        const classIds = [];

        for (let i = 0; i < data.length; i++) {
            const prediction = data[i];

            // Extract bbox (center_x, center_y, width, height)
            const cx = prediction[0];
            const cy = prediction[1];
            const w = prediction[2];
            const h = prediction[3];

            // Extract class scores
            const classScores = prediction.slice(4);
            const maxScore = Math.max(...classScores);
            const classId = classScores.indexOf(maxScore);

            // Filter by confidence threshold
            if (maxScore >= confidenceThreshold) {
                // Convert to [x1, y1, x2, y2] format
                const x1 = cx - w / 2;
                const y1 = cy - h / 2;
                const x2 = cx + w / 2;
                const y2 = cy + h / 2;

                boxes.push([x1, y1, x2, y2]);
                scores.push(maxScore);
                classIds.push(classId);
            }
        }

        // Apply NMS if we have detections
        if (boxes.length > 0) {
            const keepIndices = this.nms(boxes, scores, iouThreshold);

            // Build final detections
            for (const idx of keepIndices) {
                detections.push({
                    className: this._cocoClasses[classIds[idx]] || `class_${classIds[idx]}`,
                    classId: classIds[idx],
                    confidence: scores[idx],
                    bbox: boxes[idx],
                });
            }
        }

        return detections;
    };

    // Frame caching logic (similar to nsfwModelSkip)
    shouldSkipFrame = async (input, config) => {
        if (
            config.cacheSensitivity === 0 ||
            !input?.shape ||
            input?.shape.length !== 4
        ) {
            return false;
        }

        if (!this.yoloCache.lastInputTensor) {
            this.yoloCache.lastInputTensor = this._tf.clone(input);
            return false;
        }

        if (
            this.yoloCache.lastInputTensor.shape[1] !== input.shape[1] ||
            this.yoloCache.lastInputTensor.shape[2] !== input.shape[2]
        ) {
            // Input resolution changed
            this._tf.dispose(this.yoloCache.lastInputTensor);
            this.yoloCache.lastInputTensor = this._tf.clone(input);
            return false;
        }

        const diff = this._tf.sub(input, this.yoloCache.lastInputTensor);
        const squared = this._tf.mul(diff, diff);
        const sum = this._tf.sum(squared);
        const diffSum = await sum.data();

        const diffRelative =
            diffSum[0] /
            (input.shape[1] || 1) /
            (input.shape[2] || 1) /
            255 /
            3;

        this._tf.dispose([this.yoloCache.lastInputTensor, diff, squared, sum]);
        this.yoloCache.lastInputTensor = this._tf.clone(input);

        return diffRelative <= (config.cacheSensitivity || 0);
    };

    // Main detection method
    yoloDetect = async (tensor, config = YOLO_CONFIG) => {
        if (!this._yoloModel) {
            console.log("HB==Initializing YOLO model...");
            await this.initYoloModel();
        }
        if (!tensor) {
            console.log("HB==No tensor provided");
            return [];
        }

        try {
            console.log("HB==Input tensor shape:", tensor.shape);

            // Check if we should skip this frame (for videos)
            const skipAllowed = await this.shouldSkipFrame(tensor, config);
            const skipFrame = this.yoloCache.skippedFrames < (config.skipFrames || 0);
            const skipTime =
                (config.skipTime || 0) >
                (performance?.now?.() || Date.now()) - this.yoloCache.timestamp;

            // Run detection or return cached results
            if (
                !skipAllowed ||
                !skipTime ||
                !skipFrame ||
                this.yoloCache.detections.length === 0
            ) {
                console.log("HB==Running detection...");

                // Preprocess
                const preprocessed = this.preprocessImage(tensor);
                console.log("HB==Preprocessed shape:", preprocessed.shape);

                // Run inference
                console.log("HB==Running model inference...");
                console.log("HB==Model type:", this._yoloModel.constructor.name);
                console.log("HB==Preprocessed isDisposed:", preprocessed.isDisposed);
                console.log("HB==Preprocessed shape:", preprocessed.shape);

                console.log("HB==Current backend:", this._tf.getBackend());

                // Log model metadata
                console.log("HB==Model inputs:", this._yoloModel.inputs ? this._yoloModel.inputs.map(i => `${i.name} (${i.shape})`) : "undefined");
                console.log("HB==Model outputs:", this._yoloModel.outputs ? this._yoloModel.outputs.map(o => `${o.name} (${o.shape})`) : "undefined");

                // Check preprocessed tensor
                console.log("HB==Preprocessed tensor:", preprocessed);
                console.log("HB==Preprocessed shape:", preprocessed.shape);
                console.log("HB==Preprocessed dtype:", preprocessed.dtype);
                // try {
                //     const data = preprocessed.dataSync();
                //     console.log("HB==Preprocessed first 5 values:", data.slice(0, 5));
                // } catch (e) {
                //     console.error("HB==Could not get dataSync:", e);
                // }

                let rawOutput;
                try {
                    // Use execute() as primary method since model is static
                    console.log("HB==Running execute()...");
                    // Note: execute returns Tensor or Tensor[] or NamedTensorMap
                    rawOutput = this._yoloModel.execute({ x: preprocessed }, 'Identity:0');
                } catch (e) {
                    console.error("HB==execute failed:", e);
                    // Fallback to executeAsync
                    try {
                        console.log("HB==execute failed, trying executeAsync...");
                        rawOutput = await this._yoloModel.executeAsync({ x: preprocessed }, 'Identity:0');
                    } catch (e2) {
                        console.error("HB==executeAsync also failed:", e2);
                        // Fallback to predict
                        try {
                            console.log("HB==executeAsync failed, trying predict...");
                            rawOutput = this._yoloModel.predict(preprocessed);
                        } catch (e3) {
                            console.error("HB==predict also failed:", e3);
                            throw e3;
                        }
                    }
                }

                console.log("HB==Raw output type:", typeof rawOutput);

                if (rawOutput instanceof Promise || (rawOutput && typeof rawOutput.then === 'function')) {
                    console.log("HB==Output is a Promise, awaiting...");
                    try {
                        rawOutput = await rawOutput;
                    } catch (e) {
                        console.error("HB==Promise rejection:", e);
                        throw e;
                    }
                }

                if (!rawOutput) {
                    console.error("HB==Raw output is null or undefined after execution/await");
                } else {
                    console.log("HB==Raw output value:", rawOutput);
                    if (rawOutput.shape) {
                        console.log("HB==Raw output shape:", rawOutput.shape);
                    } else if (typeof rawOutput === 'object') {
                        console.log("HB==Raw output keys:", Object.keys(rawOutput));
                    }
                }

                let output = rawOutput;

                // Handle different output formats (Tensor, Array, Object)
                if (output instanceof this._tf.Tensor) {
                    console.log("HB==Output is a Tensor");
                    // output is already a tensor, do nothing
                } else if (Array.isArray(output)) {
                    console.log("HB==Output is an array, taking first element");
                    output = output[0];
                } else if (output && typeof output === 'object') {
                    // Check if it's a Tensor map (object with values)
                    console.log("HB==Output is an object (Map), finding first tensor");
                    // If we requested specific output, it might be a tensor directly or a map
                    if (output['Identity:0']) {
                        console.log("HB==Found 'Identity:0' in output object");
                        output = output['Identity:0'];
                    } else {
                        const values = Object.values(output);
                        if (values.length > 0) {
                            console.log("HB==Taking first value from output object");
                            output = values[0];
                        }
                    }
                }

                // Post-process
                if (output && output.shape) {
                    console.log("HB==Post-processing...");
                    try {
                        this.yoloCache.detections = await this.postprocessYolo(
                            output,
                            config.confidenceThreshold,
                            config.iouThreshold
                        );
                        console.log("HB==Detections:", this.yoloCache.detections.length);
                    } catch (e) {
                        console.error("HB==Post-processing failed:", e);
                    }
                } else {
                    console.error("HB==Invalid model output:", output);
                }

                this.yoloCache.timestamp = performance?.now?.() || Date.now();
                this.yoloCache.skippedFrames = 0;

                // Dispose separately to handle mixed types (Tensor vs NamedTensorMap)
                this._tf.dispose(preprocessed);
                if (rawOutput) {
                    this._tf.dispose(rawOutput);
                }
            } else {
                this.yoloCache.skippedFrames++;
                console.log("HB==Frame skipped, using cache");
            }

            return this.yoloCache.detections;
        } catch (error) {
            console.error("HB==YOLO Detection Error", error);
            console.error("HB==Error stack:", error.stack);
            return [];
        }
    };
}

// Predicate function to check if detected objects match blocked classes
const containsBlockedClass = (detections, blockedClasses) => {
    if (!detections?.length || !blockedClasses?.length) return false;
    return detections.some(det => blockedClasses.includes(det.className));
};

// Helper to get detected class names that are blocked
const getDetectedClasses = (detections, blockedClasses) => {
    if (!detections?.length || !blockedClasses?.length) return [];
    return detections
        .filter(det => blockedClasses.includes(det.className))
        .map(det => det.className);
};

export { Detector, containsBlockedClass, getDetectedClasses, YOLO_CONFIG };
