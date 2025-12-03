// Browser API compatibility (Firefox uses 'browser', Chrome uses 'chrome')
const browserAPI = typeof browser !== 'undefined' ? browser : chrome;

var settings = {};

initPopup();

const refreshableSettings = [
    "blurImages",
    "blurVideos",
    "blurVideos",
    "blurryStartMode",
    "blockedClasses",
    "detectionConfidence",
    "whitelist",
];

const allSettings = ["blurAmount", "gray", ...refreshableSettings];

var currentWebsite, refreshMessage, container;

const initCalls = () => {
    displaySettings(settings);
    addListeners();
};

function initPopup() {
    loadLocalSettings()
        .then(() => getCurrentWebsite())
        .then(() => {
            if (document.readyState === "complete" || "interactive") {
                initCalls();
            } else {
                document.addEventListener("DOMContentLoaded", initCalls);
            }
        });
}

function getCurrentWebsite() {
    return new Promise(function (resolve) {
        browserAPI.tabs?.query(
            { active: true, currentWindow: true },
            function (tabs) {
                if (!tabs || !tabs[0]) {
                    currentWebsite = null;
                    resolve();
                    return;
                }

                browserAPI.tabs.sendMessage(
                    tabs[0].id,
                    { type: "getCurrentWebsite" },
                    function (response) {
                        // Ignore chrome.runtime.lastError
                        if (browserAPI.runtime.lastError) {
                            currentWebsite = null;
                            resolve();
                            return;
                        }

                        console.log("🚀 ~ response:", response);
                        currentWebsite =
                            response?.currentWebsite?.split("www.")?.[1] ??
                            response?.currentWebsite ??
                            null;
                        resolve();
                    }
                );
            }
        );
    });
}

function loadLocalSettings() {
    return new Promise(function (resolve) {
        browserAPI.storage.sync.get(["safeblur-settings"], function (storage) {
            settings = storage["safeblur-settings"];
            resolve();
        });
    });
}

// Also disable class checkboxes
const classCheckboxes = document.querySelectorAll('input[name="blockedClass"]');
classCheckboxes.forEach(checkbox => {
    checkbox.disabled = !settings.status;
});

function toggleAllInputs() {
    if (container) {
        container.style.opacity = settings.status ? 1 : 0.5;
    }
    allSettings.forEach(function (setting) {
        const input = document.querySelector("input[name=" + setting + "]");
        if (input) {
            input.disabled = !settings.status;
        }
    });

    // Also disable class checkboxes
    const classCheckboxes = document.querySelectorAll('input[name="blockedClass"]');
    classCheckboxes.forEach(checkbox => {
        checkbox.disabled = !settings.status;
    });
}

function displaySettings(settings) {
    console.log("display settings", settings);
    document.querySelector("input[name=status]").checked = settings.status;
    document.querySelector("input[name=blurryStartMode]").checked =
        settings.blurryStartMode;
    document.querySelector("input[name=blurAmount]").value =
        settings.blurAmount;
    document.getElementById("blur-amount-value").innerHTML =
        `${settings.blurAmount}%`;
    document.querySelector("input[name=gray]").checked = settings.gray ?? true;
    // YOLOv8n confidence slider
    const confidence = settings.detectionConfidence || 0.25;
    document.querySelector("input[name=detectionConfidence]").value = Math.round(confidence * 100);
    document.querySelector("span[id=confidenceValue]").innerHTML = Math.round(confidence * 100) + "%";

    document.querySelector("input[name=blurImages]").checked =
        settings.blurImages;
    document.querySelector("input[name=blurVideos]").checked =
        settings.blurVideos;
    document.querySelector("input[name=blurVideos]").checked =
        settings.blurVideos;
    displayWhiteList();
    initializeClassCheckboxes();
    toggleAllInputs();
}

/* addListeners - (1) Listen for changes to popup modal inputs (2) route to appropriate function  */
function addListeners() {
    document
        .querySelector("input[name=status]")
        .addEventListener("change", updateStatus);
    document
        .querySelector("input[name=blurryStartMode]")
        .addEventListener("change", updateCheckbox("blurryStartMode"));
    document
        .querySelector("input[name=blurImages]")
        .addEventListener("change", updateCheckbox("blurImages"));
    document
        .querySelector("input[name=blurVideos]")
        .addEventListener("change", updateCheckbox("blurVideos"));
    document
        .querySelector("input[name=blurAmount]")
        .addEventListener("change", updateBlurAmount);
    document
        .querySelector("input[name=gray]")
        .addEventListener("change", updateCheckbox("gray"));
    document
        .querySelector("input[name=detectionConfidence]")
        .addEventListener("change", updateConfidence);
    document
        .querySelector("input[name=detectionConfidence]")
        .addEventListener("input", function () {
            document.querySelector("span[id=confidenceValue]").innerHTML = this.value + "%";
        });
    document
        .getElementById("whitelist")
        .addEventListener("change", updateWhitelist);

    // Class search listener
    const classSearch = document.getElementById("classSearch");
    if (classSearch) {
        classSearch.addEventListener("input", handleClassSearch);
    }

    refreshMessage = document.querySelector("#refresh-message");
    container = document.querySelector("#container");
}

function displayWhiteList(skipSet = false) {
    const whiteListContainer = document.getElementById("whitelist-container");
    const whiteList = document.getElementById("whitelist");
    const websiteName = document.getElementById("website-name");
    const whiteListStatusText = document.getElementById("whitelist-status-text");
    if (!currentWebsite) {
        whiteListContainer.classList.add("hidden");
        return;
    } else {
        whiteListContainer.classList.remove("hidden");
    }
    if (!skipSet) {
        websiteName.innerHTML = currentWebsite;
        whiteList.checked = !settings.whitelist.includes(currentWebsite);
    }
    if (whiteList.checked) {
        whiteListStatusText.innerHTML = "On";
        whiteListStatusText.style.color = "var(--berkeley-blue)";
    } else {
        whiteListStatusText.innerHTML = "Off";
        whiteListStatusText.style.color = "#d32f2f";
    }
}

function updateStatus() {
    settings.status = document.querySelector("input[name=status]").checked;
    browserAPI.storage.sync.set({ "safeblur-settings": settings });
    toggleAllInputs();
    sendUpdatedSettings("status");
    showRefreshMessage("status");
}

function updateBlurAmount() {
    settings.blurAmount = document.querySelector(
        "input[name=blurAmount]"
    ).value;
    document.querySelector("span[id=blur-amount-value]").innerHTML =
        settings.blurAmount + "%";
    browserAPI.storage.sync.set({ "safeblur-settings": settings });
    sendUpdatedSettings("blurAmount");
    showRefreshMessage("blurAmount");
}

function updateCheckbox(key) {
    return function () {
        settings[key] = document.querySelector(
            "input[name=" + key + "]"
        ).checked;
        browserAPI.storage.sync.set({ "safeblur-settings": settings });
        sendUpdatedSettings(key);
        showRefreshMessage(key);
    };
}



function updateWhitelist(e) {
    if (e.target.checked) {
        settings.whitelist = settings.whitelist.filter(
            (item) => item !== currentWebsite
        );
    } else {
        settings.whitelist.push(currentWebsite);
    }
    browserAPI.storage.sync.set({ "safeblur-settings": settings });
    sendUpdatedSettings("whitelist");
    showRefreshMessage("whitelist");
    displayWhiteList(true);
}

/* sendUpdatedSettings - Send updated settings object to tab.js to modify active tab blur CSS */
function sendUpdatedSettings(key) {
    const message = {
        type: "updateSettings",
        newSetting: {
            key: key,
            value: settings[key],
        },
    };

    browserAPI.runtime.sendMessage(message);
    browserAPI.tabs.query({ currentWindow: true, active: true }, function (tabs) {
        var activeTab = tabs[0];
        browserAPI.tabs.sendMessage(activeTab.id, message);
    });
}

function showRefreshMessage(key) {
    if (refreshableSettings.includes(key)) {
        refreshMessage.classList.add("visible");
    }
}

// YOLO v8n - COCO Class Selector Functions

const COCO_CATEGORIES = {
    people: {
        label: "👤 People",
        classes: ["person"]
    },
    vehicles: {
        label: "🚗 Vehicles",
        classes: ["bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck", "boat"]
    },
    traffic: {
        label: "🚦 Traffic & Signs",
        classes: ["traffic light", "fire hydrant", "stop sign", "parking meter"]
    },
    animals: {
        label: "🐾 Animals",
        classes: ["bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe"]
    },
    accessories: {
        label: "🎒 Accessories",
        classes: ["backpack", "umbrella", "handbag", "tie", "suitcase"]
    },
    sports: {
        label: "⚽ Sports",
        classes: ["frisbee", "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket"]
    },
    kitchen: {
        label: "🍴 Kitchen",
        classes: ["bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl"]
    },
    food: {
        label: "🍕 Food",
        classes: ["banana", "apple", "sandwich", "orange", "broccoli", "carrot", "hot dog", "pizza", "donut", "cake"]
    },
    furniture: {
        label: "🪑 Furniture",
        classes: ["bench", "chair", "couch", "potted plant", "bed", "dining table", "toilet"]
    },
    electronics: {
        label: "💻 Electronics",
        classes: ["tv", "laptop", "mouse", "remote", "keyboard", "cell phone"]
    },
    appliances: {
        label: "🔌 Appliances",
        classes: ["microwave", "oven", "toaster", "sink", "refrigerator"]
    },
    other: {
        label: "📦 Other Objects",
        classes: ["book", "clock", "vase", "scissors", "teddy bear", "hair drier", "toothbrush"]
    }
};

function initializeClassCheckboxes() {
    const container = document.getElementById('classCheckboxContainer');
    if (!container) return;

    // Clear existing content
    container.innerHTML = '';

    // Create checkboxes organized by category
    for (const [categoryKey, categoryData] of Object.entries(COCO_CATEGORIES)) {
        const categoryDiv = document.createElement('div');
        categoryDiv.className = 'class-category';
        categoryDiv.style.marginBottom = '12px';

        const categoryHeader = document.createElement('h4');
        categoryHeader.textContent = categoryData.label;
        categoryHeader.style.cssText = 'margin: 0 0 6px 0; font-size: 13px; color: #333; font-weight: 600;';
        categoryDiv.appendChild(categoryHeader);

        const gridContainer = document.createElement('div');
        gridContainer.className = 'class-grid';
        gridContainer.style.cssText = 'display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px;';

        categoryData.classes.forEach(className => {
            const label = document.createElement('label');
            label.className = 'form-checkbox-label';
            label.style.cssText = 'margin: 0; font-size: 12px; display: flex; align-items: center; cursor: pointer;';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.className = 'form-checkbox';
            checkbox.value = className;
            checkbox.name = 'blockedClass';
            checkbox.dataset.category = categoryKey;

            // Check if this class is in blocked list
            const blockedClasses = settings.blockedClasses || [];
            checkbox.checked = blockedClasses.includes(className);

            const span = document.createElement('span');
            span.textContent = className.charAt(0).toUpperCase() + className.slice(1);
            span.style.cssText = 'margin-left: 6px;';

            label.appendChild(checkbox);
            label.appendChild(span);
            gridContainer.appendChild(label);

            // Add event listener
            checkbox.addEventListener('change', handleClassCheckboxChange);
        });

        categoryDiv.appendChild(gridContainer);
        container.appendChild(categoryDiv);
    }

    updateSelectedCount();
}

function handleClassCheckboxChange() {
    updateBlockedClasses();
    updateSelectedCount();
}

function updateBlockedClasses() {
    const checkboxes = document.querySelectorAll('input[name="blockedClass"]:checked');
    const selected = Array.from(checkboxes).map(cb => cb.value);

    settings.blockedClasses = selected;
    browserAPI.storage.sync.set({ 'safeblur-settings': settings });
    sendUpdatedSettings('blockedClasses');
    showRefreshMessage('blockedClasses');
}

function updateSelectedCount() {
    const checkboxes = document.querySelectorAll('input[name="blockedClass"]:checked');
    const countSpan = document.getElementById('selectedCount');
    if (countSpan) {
        countSpan.textContent = checkboxes.length;
    }
}

function handleClassSearch(e) {
    const searchTerm = e.target.value.toLowerCase();
    const labels = document.querySelectorAll('label.form-checkbox-label');

    labels.forEach(label => {
        const text = label.textContent.toLowerCase();
        const matches = text.includes(searchTerm);
        label.style.display = matches ? 'flex' : 'none';
    });

    // Hide/show categories based on whether they have visible items
    const categories = document.querySelectorAll('.class-category');
    categories.forEach(category => {
        const visibleLabels = Array.from(category.querySelectorAll('label.form-checkbox-label'))
            .filter(label => label.style.display !== 'none');
        category.style.display = visibleLabels.length > 0 ? 'block' : 'none';
    });
}

function updateConfidence() {
    const value = parseInt(document.querySelector("input[name=detectionConfidence]").value);
    settings.detectionConfidence = value / 100; // Convert to 0-1 range
    document.querySelector("span[id=confidenceValue]").innerHTML = value + "%";

    browserAPI.storage.sync.set({ "safeblur-settings": settings });
    sendUpdatedSettings("detectionConfidence");
    showRefreshMessage("detectionConfidence");
}
