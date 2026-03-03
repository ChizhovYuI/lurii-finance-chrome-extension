(function initBridge(global) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "LURII_SYNC_PROVIDER") {
      return;
    }

    const providerName = String(message.provider || "").toLowerCase();
    const provider = global.LuriiProviders?.[providerName];

    if (!provider || typeof provider.sync !== "function") {
      sendResponse({
        ok: false,
        error: `Provider ${providerName || "<empty>"} is not available on this page.`
      });
      return;
    }

    provider
      .sync()
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true;
  });
})(window);
