chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "LURII_POST_WEBHOOK") {
    return;
  }

  (async () => {
    const webhookUrl = String(message.webhookUrl || "").trim();
    if (!webhookUrl) {
      throw new Error("webhookUrl is required.");
    }

    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(message.body ?? {})
    });

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Webhook HTTP ${response.status}: ${text.slice(0, 300)}`);
    }

    sendResponse({
      ok: true,
      status: response.status,
      responsePreview: text.slice(0, 300)
    });
  })().catch((error) => {
    sendResponse({
      ok: false,
      error: error?.message || String(error)
    });
  });

  return true;
});
