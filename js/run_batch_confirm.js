import { app } from "../../scripts/app.js";

const batchConfirm = {
  isInitialized: false,
  originalQueuePrompt: null,

  async setup() {
    if (this.isInitialized) return;
    // Wait until the original app.queuePrompt is available
    await this.waitForQueuePrompt();

    // Store the original function before we patch it
    this.originalQueuePrompt = app.queuePrompt;

    // Apply the patch
    app.queuePrompt = this.patchedQueuePrompt.bind(this);

    this.isInitialized = true;
  },

  cleanup() {
    if (!this.isInitialized) return;

    // Restore the original function
    if (this.originalQueuePrompt) {
      app.queuePrompt = this.originalQueuePrompt;
    }

    this.isInitialized = false;
    this.originalQueuePrompt = null;
  },

  waitForQueuePrompt() {
    return new Promise((resolve) => {
      const check = setInterval(() => {
        if (typeof app.queuePrompt === "function" && !app.queuePrompt.isPatchedByLuciano) {
          clearInterval(check);
          resolve();
        }
      }, 250);
    });
  },

  async patchedQueuePrompt(...args) {
    try {
      const batchCount = (args && args.length > 1 && typeof args[1] === "number") ? args[1] : 1;

      if (batchCount > 1) {
        const confirmed = await this.showConfirmationDialog(batchCount);
        if (!confirmed) {
          return; // Stop the run
        }
      }

      // If confirmed or batch size is 1, call the original function
      return await this.originalQueuePrompt.apply(app, args);
    } catch (err) {
      // In case of error, still try to fall back to the original function
      return await this.originalQueuePrompt.apply(app, args);
    }
  },

  showConfirmationDialog(batchSize) {
    return app.extensionManager.dialog.confirm({
      title: "Confirm Batch Run",
      message: `You are about to run a batch of ${batchSize} images. Continue?`,
      type: "default"
    });
  }
};

// Add a flag to the patched function to prevent re-patching
batchConfirm.patchedQueuePrompt.isPatchedByLuciano = true;

app.registerExtension({
  name: "LucianoTools.BatchConfirm",
  settings: [
    {
      id: "Luciano.BatchConfirm.Enabled",
      name: "Enable Batch Confirmation",
      tooltip: "Shows a confirmation dialog before running a batch with more than 1 image.",
      type: "boolean",
      defaultValue: true,
      category: ["LucianoTools", "Confirm Batch Run", "BatchConfirm"],
      onChange: (isEnabled) => {
        if (isEnabled) {
          batchConfirm.setup();
        } else {
          batchConfirm.cleanup();
        }
      },
    },
  ],
  setup() {
    const isEnabled = app.extensionManager.setting.get("Luciano.BatchConfirm.Enabled");
    if (isEnabled) {
      batchConfirm.setup();
    }
  },
});