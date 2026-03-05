chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "LURII_POST_WEBHOOK") {
    handlePostWebhook(message).then(sendResponse).catch(sendErrorResponse(sendResponse));
    return true;
  }

  if (message?.type === "LURII_FETCH") {
    handleFetch(message).then(sendResponse).catch(sendErrorResponse(sendResponse));
    return true;
  }
});

function sendErrorResponse(sendResponse) {
  return (error) => {
    sendResponse({ ok: false, error: error?.message || String(error) });
  };
}

async function handlePostWebhook(message) {
  const webhookUrl = String(message.webhookUrl || "").trim();
  if (!webhookUrl) {
    throw new Error("webhookUrl is required.");
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message.body ?? {})
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Webhook HTTP ${response.status}: ${text.slice(0, 300)}`);
  }

  return { ok: true, status: response.status, responsePreview: text.slice(0, 300) };
}

async function handleFetch(message) {
  const url = String(message.url || "").trim();
  if (!url) {
    throw new Error("url is required.");
  }

  const response = await fetch(url, {
    method: message.method || "GET",
    headers: message.headers || {}
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 300)}`);
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (${response.status}): ${text.slice(0, 200)}`);
  }

  return { ok: true, data };
}
