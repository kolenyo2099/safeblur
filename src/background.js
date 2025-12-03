// when installed or updated load settings

// Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

const defaultSettings = {
    status: true,
    blurryStartMode: false,
    blurAmount: 20,
    blurImages: true,
    blurVideos: true,

    gray: true,
    whitelist: [],
    // YOLOv8n settings
    blockedClasses: ["person"], // Array of COCO class names to blur
    detectionConfidence: 0.25, // YOLO confidence threshold (0.1 - 0.9)
};

browserAPI.runtime.onInstalled.addListener(function () {
    browserAPI.storage.sync.get(["safeblur-settings"], function (result) {
        if (
            result["safeblur-settings"] === undefined ||
            result["safeblur-settings"] === null
        ) {
            browserAPI.storage.sync.set({ "safeblur-settings": defaultSettings });
        } else {
            // if there are any new settings, add them to the settings object
            browserAPI.storage.sync.set({
                "safeblur-settings": { ...defaultSettings, ...result["safeblur-settings"] },
            });
        }
    });
});

const createOffscreenDoc = () => {
    browserAPI?.offscreen
        ?.createDocument({
            url: browserAPI.runtime.getURL("src/offscreen.html"),
            reasons: ["DOM_PARSER"],
            justification: "Process Images",
        })
        .then((document) => {
            console.log("offscreen document created");
        })
        .finally(() => { });
};

createOffscreenDoc();

browserAPI.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === "getSettings") {
        browserAPI.storage.sync.get(["safeblur-settings"], function (result) {
            sendResponse(result["safeblur-settings"]);

            const isVideoEnabled =
                result["safeblur-settings"].status &&
                result["safeblur-settings"].blurVideos;
            browserAPI.contextMenus.update("enable-detection", {
                enabled: isVideoEnabled,
                checked: isVideoEnabled,
                title: isVideoEnabled
                    ? "Enabled for this video"
                    : "Please enable video detection in settings",
            });
        });
        return true;
    } else if (request.type === "video-status") {
        browserAPI.contextMenus.update("enable-detection", {
            checked: request.status,
        });
        return true;
    } else if (request.type === "reloadExtension") {
        // kill the offscreen document
        browserAPI?.offscreen?.closeDocument();
        // recreate the offscreen document
        createOffscreenDoc();
    }
});

// context menu: "enable detection on this video"
browserAPI.contextMenus.create({
    id: "enable-detection",
    title: "Enable for this video",
    contexts: ["all"],
    type: "checkbox",
    enabled: true,
    checked: true,
});

browserAPI.contextMenus.onClicked.addListener((info, tab) => {
    console.log("HB== context menu clicked", info, tab);
    if (info.menuItemId === "enable-detection") {
        if (info.checked) {
            browserAPI.tabs.sendMessage(tab.id, {
                type: "enable-detection",
            });
        } else {
            browserAPI.tabs.sendMessage(tab.id, {
                type: "disable-detection",
            });
        }
    }

    return true;
});

// on install, onboarding
// on install, onboarding
browserAPI.runtime.onInstalled.addListener(function (details) {
    if (details?.reason === "install") {
        // Ensure no pages are opened on install
        browserAPI.runtime.setUninstallURL('');
    }
});
