import { emitEvent } from "./helpers.js";
import { DEFAULT_SETTINGS } from "../constants.js";

class Settings {
    /*
     * @private
     */
    constructor(settings = DEFAULT_SETTINGS) {
        this._settings = settings;
    }

    // YOLOv8n methods
    getBlockedClasses() {
        if (!this._settings.status) return [];
        return this._settings.blockedClasses || [];
    }

    getConfidenceThreshold() {
        if (!this._settings.status) return 0.25;
        return this._settings.detectionConfidence || 0.25;
    }

    shouldDetectImages() {
        if (!this._settings.status) return false;
        return this._settings.blurImages;
    }

    shouldDetectVideos() {
        if (!this._settings.status) return false;
        return this._settings.blurVideos;
    }

    // alias
    shouldBlurImages() {
        return this.shouldDetectImages();
    }

    // alias
    shouldBlurVideos() {
        return this.shouldDetectVideos();
    }



    shouldDetect() {
        if (!this._settings.status) return false;
        return this.shouldDetectImages() || this.shouldDetectVideos();
    }

    isBlurryStartMode() {
        if (!this.shouldDetect()) return false;
        return this._settings.blurryStartMode;
    }

    getBlurAmount() {
        if (!this.shouldDetect()) return 0;
        return this._settings.blurAmount;
    }


    isGray() {
        if (!this.shouldDetect()) return false;
        return this._settings.gray;
    }

    getWhitelist() {
        return this._settings.whitelist;
    }

    getSettings() {
        return this._settings;
    }

    setSettings(settings) {
        this._settings = settings;
    }

    toggleOnOffStatus() {
        if (
            !this._settings.whitelist?.includes(
                window.location.hostname?.split("www.")?.[1] ??
                window.location.hostname
            )
        ) {
            emitEvent("toggleOnOffStatus", this);
        }
    }

    listenForChanges() {
        // Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
        const browserAPI = typeof browser !== 'undefined' ? browser : chrome;
        browserAPI.runtime.onMessage.addListener(
            (request, sender, sendResponse) => {
                if (request.type === "updateSettings") {
                    this.updateSettings(request.newSetting);
                }
                // return true; // Removed to prevent "message channel closed" error
            }
        );
    }
    // this acts as an async constructor
    static async init(_loadedSettings = null) {
        // Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
        const browserAPI = typeof browser !== 'undefined' ? browser : chrome;
        const loadedSettings =
            _loadedSettings ??
            (await new Promise((resolve) => {
                browserAPI.runtime.sendMessage(
                    { type: "getSettings" },
                    (settings) => {
                        resolve(settings);
                    }
                );
            }));
        const settings = new Settings(loadedSettings);
        settings.listenForChanges();
        emitEvent("settingsLoaded", settings);
        return settings;
    }

    updateSettings(newSetting) {
        const { key, value } = newSetting;

        this._settings[key] = value;
        switch (key) {
            case "status":
                this.toggleOnOffStatus();
                break;
            case "blurAmount":
            case "blurImages":
            case "blurVideos":
                emitEvent("changeBlurAmount", this); // Re-use this event to trigger setStyle
                break;
            case "gray":
                emitEvent("changeGray", this);
                break;
        }
    }
}

export default Settings;
