import { app } from "../../scripts/app.js";

// =================================================================================
// Feature 1: Image Viewer Path Overlay
// =================================================================================
const imageViewerPath = {
    LIGHTBOX_SELECTOR: '[data-mask][role="dialog"]',

    observer: null,
    navigationObserver: null,
    enabled: false,

    setup() {
        if (this.enabled) return;
        this.enabled = true;
        console.log("[Luciano's Suite - Viewer Path] Setting up...");
        this.attachLightboxHook();
    },

    cleanup() {
        if (!this.enabled) return;
        this.enabled = false;
        console.log("[Luciano's Suite - Viewer Path] Cleaning up...");

        if (this.observer) this.observer.disconnect();
        if (this.navigationObserver) this.navigationObserver.disconnect();
        this.observer = null;
        this.navigationObserver = null;

        const overlay = document.querySelector('#luciano-viewer-path');
        if (overlay) overlay.remove();

        const masks = document.querySelectorAll(this.LIGHTBOX_SELECTOR + "[data-luciano-initialized]");
        masks.forEach(mask => mask.removeAttribute('data-luciano-initialized'));
    },

    attachLightboxHook() {
        if (this.observer) return;

        const observer = new MutationObserver((mutationsList) => {
            if (!this.enabled) return;
            for (const mutation of mutationsList) {
                if (mutation.type === 'childList') {
                    mutation.addedNodes.forEach(node => {
                        if (!(node instanceof HTMLElement)) return;
                        const lightboxElement = node.matches(this.LIGHTBOX_SELECTOR)
                                            ? node
                                            : node.querySelector(this.LIGHTBOX_SELECTOR);

                        if (lightboxElement) {
                            setTimeout(() => this.handleLightboxInjection(lightboxElement), 100);
                        }
                    });
                }
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
        this.observer = observer;
    },

    computeRelativePath(filename, subfolder) {
        let relativePath = "output/";
        if (subfolder) {
            const decodedSubfolder = decodeURIComponent(subfolder);
            const normalizedSubfolder = decodedSubfolder.replaceAll('\\', '/');
            relativePath += normalizedSubfolder + "/";
        }
        return relativePath + filename;
    },

    extractImageData(imageElement) {
        if (!imageElement) return null;

        const srcUrl = imageElement.getAttribute("src");
        if (!srcUrl) return null;

        const query = srcUrl.split('?')[1];
        if (!query) return null;

        const urlParams = new URLSearchParams(query);
        const filename = urlParams.get('filename');
        const subfolder = urlParams.get('subfolder');

        const width = imageElement.naturalWidth;
        const height = imageElement.naturalHeight;

        if (!filename || !width || !height) return null;

        return { filename, subfolder, width, height };
    },

    extractImageDataFromLightbox(lightboxElement) {
        const imageElement = lightboxElement.querySelector('img');
        return this.extractImageData(imageElement);
    },

    updatePathDisplay(lightboxElement) {
        if (!this.enabled) return;
        const imageData = this.extractImageDataFromLightbox(lightboxElement);
        const pathOverlay = lightboxElement.querySelector('#luciano-viewer-path');

        if (imageData && pathOverlay) {
            const relativePath = this.computeRelativePath(imageData.filename, imageData.subfolder);
            pathOverlay.textContent = `${relativePath} (${imageData.width}x${imageData.height})`;
        }
    },

    observeNavigation(lightboxElement) {
        if (!this.enabled) return;
        const config = { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] };
        const callback = (mutationsList) => {
            if (!this.enabled) return;
            let needsUpdate = mutationsList.some(m =>
                m.type === 'attributes' ||
                Array.from(m.addedNodes).some(n => n.tagName === 'IMG')
            );
            if (needsUpdate) {
                setTimeout(() => this.updatePathDisplay(lightboxElement), 100);
            }
        };

        if (this.navigationObserver) this.navigationObserver.disconnect();
        this.navigationObserver = new MutationObserver(callback.bind(this));
        this.navigationObserver.observe(lightboxElement, config);
    },

    handleLightboxInjection(lightboxElement) {
        if (!this.enabled) return;
        if (lightboxElement.hasAttribute('data-luciano-initialized')) {
            this.updatePathDisplay(lightboxElement);
            return;
        }
        lightboxElement.setAttribute('data-luciano-initialized', 'true');

        const imageData = this.extractImageDataFromLightbox(lightboxElement);
        if (!imageData) return;

        const relativePath = this.computeRelativePath(imageData.filename, imageData.subfolder);
        const fullPathText = `${relativePath} (${imageData.width} x ${imageData.height})`;

        const pathOverlay = document.createElement("div");
        pathOverlay.id = "luciano-viewer-path";
        pathOverlay.textContent = fullPathText;

        pathOverlay.style = `
            position: absolute; bottom: 10px; left: 50%; transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.75); color: #00ff99; padding: 6px 12px; border-radius: 4px;
            font-family: monospace; font-size: 14px; z-index: 1000; user-select: all; max-width: 90%;
            overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
        `;
        lightboxElement.appendChild(pathOverlay);

        this.observeNavigation(lightboxElement);
    }
};

// =================================================================================
// Feature 2: Context Menu Path Tooltip
// =================================================================================
const contextMenuPath = {
    ITEM_SELECTOR: "[data-job-id]",
    lastClickedPath: null,
    observer: null,
    rightClickHandler: null,
    enabled: false,

    setup() {
        if (this.enabled) return;
        this.enabled = true;
        console.log("[Luciano's Suite - Context Menu Path] Setting up...");
        setTimeout(() => {
            this.attachRightClickHook();
            this.observeContextMenu();
        }, 500);
    },

    cleanup(){
        if (!this.enabled) return;
        this.enabled = false;
        console.log("[Luciano's Suite - Context Menu Path] Cleaning up...");

        if (this.observer) this.observer.disconnect();
        if (this.rightClickHandler) document.removeEventListener("contextmenu", this.rightClickHandler, true);
        this.observer = null;
        this.rightClickHandler = null;

        this.manageTooltip(null, null, false);
        const customMenuItem = document.querySelector("#luciano-show-path-item");
        if (customMenuItem) customMenuItem.remove();
    },

    manageTooltip(e, text, isShow) {
        let tooltip = document.getElementById("luciano-path-tooltip");
        if (!isShow) {
            if (tooltip) tooltip.remove();
            return;
        }
        if (tooltip) tooltip.remove();
        tooltip = document.createElement("div");
        tooltip.id = "luciano-path-tooltip";
        document.body.appendChild(tooltip);
        tooltip.textContent = text;
        tooltip.style = `
            position: fixed; top: ${e.clientY + 5}px; left: ${e.clientX + 10}px;
            background: #444; color: #fff; padding: 4px 8px; border-radius: 4px;
            box-shadow: 0 2px 5px rgba(0,0,0,0.4); z-index: 10002;
            font-family: monospace; font-size: 12px; pointer-events: none;
        `;
    },

    _handleRightClick(e) {
        if (!this.enabled) return;
        this.lastClickedPath = null;
        const item = e.target.closest(this.ITEM_SELECTOR);
        if (item) {
            this.lastClickedPath = this.extractPathFromJobItem(item);
        }
    },

    attachRightClickHook() {
        if (!this.rightClickHandler) this.rightClickHandler = this._handleRightClick.bind(this);
        document.addEventListener("contextmenu", this.rightClickHandler, true);
    },

    extractPathFromJobItem(jobItem) {
        const imgElement = jobItem.querySelector("img");
        if (!imgElement) return null;
        const srcUrl = imgElement.getAttribute("src");
        if (!srcUrl) return null;
        const query = srcUrl.split('?')[1];
        if (!query) return null;
        const urlParams = new URLSearchParams(query);
        const filename = urlParams.get('filename');
        const subfolder = urlParams.get('subfolder');
        if (!filename) return null;
        return imageViewerPath.computeRelativePath(filename, subfolder);
    },

    injectShowPathItem(menu, path) {
        const newItem = document.createElement("div");
        newItem.id = "luciano-show-path-item";
        newItem.setAttribute("data-reka-collection-item", "");
        newItem.setAttribute("role", "menuitem");
        newItem.setAttribute("tabindex", "-1");
        newItem.setAttribute("aria-label", "Show Path");
        newItem.className = "flex min-h-8 cursor-default items-center gap-2 rounded-md px-3 py-1.5 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-accent";
        newItem.innerHTML = `<i class="icon-[lucide--folder-open] size-4 shrink-0"></i><span class="min-w-0 flex-1"><span class="block truncate">Show Path</span></span>`;
        newItem.onmouseenter = (e) => {
            const pathText = `Path: ${path}`;
            const rect = e.currentTarget.getBoundingClientRect();
            this.manageTooltip({ clientX: rect.right, clientY: rect.top }, pathText, true);
        };
        newItem.onmouseleave = (e) => this.manageTooltip(e, null, false);
        menu.insertBefore(newItem, menu.firstChild);
    },

    resolvePathForMenu(menu) {
        const labelledBy = menu.getAttribute('aria-labelledby');
        if (labelledBy) {
            const trigger = document.getElementById(labelledBy);
            if (trigger) {
                const jobItem = trigger.closest('[data-job-id]');
                if (jobItem) {
                    const path = this.extractPathFromJobItem(jobItem);
                    if (path) return path;
                }
            }
        }
        return this.lastClickedPath;
    },

    observeContextMenu() {
        const targetNode = document.body;
        const config = { childList: true };
        const callback = (mutationsList) => {
            if (!this.enabled) return;
            for (const mutation of mutationsList) {
                for (const node of mutation.addedNodes) {
                    if (!(node instanceof HTMLElement)) continue;

                    const menu = node.matches('[role="menu"][data-reka-menu-content]')
                        ? node
                        : node.querySelector('[role="menu"][data-reka-menu-content]');
                    if (menu && !menu.hasAttribute('data-luciano-processed')) {
                        const path = this.resolvePathForMenu(menu);
                        if (path) {
                            menu.setAttribute('data-luciano-processed', 'true');
                            this.injectShowPathItem(menu, path);
                        }
                    }
                }
                for (const node of mutation.removedNodes) {
                    if (!(node instanceof HTMLElement)) continue;
                    const menu = node.matches('[role="menu"][data-reka-menu-content]')
                        ? node
                        : node.querySelector('[role="menu"][data-reka-menu-content]');
                    if (menu) {
                        this.lastClickedPath = null;
                        this.manageTooltip(null, null, false);
                    }
                }
            }
        };
        this.observer = new MutationObserver(callback.bind(this));
        this.observer.observe(targetNode, config);
    }
};

// =================================================================================
// Main Controller and Settings
// =================================================================================
const pathDisplayController = {
    setup() {
        contextMenuPath.setup();
        imageViewerPath.setup();
    },
    cleanup() {
        contextMenuPath.cleanup();
        imageViewerPath.cleanup();
    }
};

app.registerExtension({
    name: "LucianoTools.PathDisplay",
    settings: [
        {
            id: "Luciano.PathDisplay.Enabled",
            name: "Luciano's Suite: Enable Path Display",
            tooltip: "Adds a 'Show Path' tooltip to the context menu and an overlay on the full-screen image viewer.",
            type: "boolean",
            defaultValue: true,
            category: ["LucianoTools", "Path Display", "PathDisplay"],
            onChange: (isEnabled) => {
                if (isEnabled) {
                    pathDisplayController.setup();
                } else {
                    pathDisplayController.cleanup();
                }
            },
        },
    ],
    setup() {
        const isEnabled = app.extensionManager.setting.get("Luciano.PathDisplay.Enabled");
        if (isEnabled) {
            pathDisplayController.setup();
        }
    },
});
