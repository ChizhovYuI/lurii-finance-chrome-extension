const EXTENSION_VERSION = "0.3.0";

const SITE_SOURCE_MAP = [
  {
    hostSuffix: "mexc.com",
    provider: "mexc",
    providerLabel: "MEXC",
    sourceType: "mexc_earn"
  }
];

const CONTENT_FILES_BY_PROVIDER = {
  mexc: [
    "src/shared/number.js",
    "src/providers/mexc.js",
    "src/content/bridge.js"
  ]
};

const $ = (id) => document.getElementById(id);

const ui = {
  providerLabel: $("providerLabel"),
  sourceType: $("sourceType"),
  uid: $("uid"),
  syncBtn: $("syncBtn"),
  status: $("status"),
  positionCount: $("positionCount"),
  totalQty: $("totalQty"),
  totalUsd: $("totalUsd"),
  quotedApr: $("quotedApr"),
  yesterdayProfit: $("yesterdayProfit"),
  realizedApy: $("realizedApy")
};

function fmt(n, digits = 6) {
  const num = Number(n ?? 0);
  if (!Number.isFinite(num)) {
    return "-";
  }
  return num.toLocaleString(undefined, { maximumFractionDigits: digits });
}

function setStatus(text, isError = false) {
  ui.status.textContent = text;
  ui.status.style.color = isError ? "#ff9b9b" : "#c2cef2";
}

async function getSettings() {
  return chrome.storage.sync.get({
    webhookUrl: "http://127.0.0.1:19274/api/v1/ext/snapshot?source_type={sourceType}&uid={uid}"
  });
}

function resolveSiteConfigFromUrl(urlString) {
  if (!urlString) {
    return null;
  }
  let hostname = "";
  try {
    hostname = new URL(urlString).hostname.toLowerCase();
  } catch {
    return null;
  }

  return (
    SITE_SOURCE_MAP.find(
      (entry) => hostname === entry.hostSuffix || hostname.endsWith(`.${entry.hostSuffix}`)
    ) || null
  );
}

function supportedSitesLabel() {
  return SITE_SOURCE_MAP.map((entry) => entry.hostSuffix).join(", ");
}

function isMissingReceiverError(error) {
  const msg = String(error?.message || error || "");
  return msg.includes("Receiving end does not exist");
}

async function sendProviderMessage(tabId, provider) {
  try {
    return await chrome.tabs.sendMessage(tabId, {
      type: "LURII_SYNC_PROVIDER",
      provider
    });
  } catch (error) {
    if (!isMissingReceiverError(error)) {
      throw error;
    }

    const files = CONTENT_FILES_BY_PROVIDER[provider];
    if (!files || files.length === 0) {
      throw new Error(`No content script bundle defined for provider ${provider}.`);
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files
    });

    return chrome.tabs.sendMessage(tabId, {
      type: "LURII_SYNC_PROVIDER",
      provider
    });
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  const tab = tabs[0];
  if (!tab || !tab.id || !tab.url) {
    throw new Error("No active tab.");
  }
  return tab;
}

function validateTabForProvider(tab, provider) {
  if (provider === "mexc" && !tab.url.startsWith("https://www.mexc.com/")) {
    throw new Error("Open a logged-in https://www.mexc.com tab first.");
  }
}

function resolveWebhookUrl(rawWebhookUrl, uid, sourceType) {
  const sourceTypeEncoded = encodeURIComponent(sourceType);
  const uidEncoded = encodeURIComponent(uid);
  const replaced = rawWebhookUrl
    .replaceAll("{sourceType}", sourceTypeEncoded)
    .replaceAll("{source_type}", sourceTypeEncoded)
    .replaceAll("{uid}", uidEncoded)
    .replaceAll("{digitalId}", uidEncoded);

  let url;
  try {
    url = new URL(replaced);
  } catch {
    throw new Error("Invalid webhookUrl. Use absolute URL including protocol.");
  }

  if (!url.searchParams.get("source_type")) {
    url.searchParams.set("source_type", sourceType);
  }
  if (!url.searchParams.get("uid")) {
    url.searchParams.set("uid", uid);
  }
  return url.toString();
}

function buildUniversalSnapshotBody(providerData, uid, sourceType) {
  const assets = (providerData.positions || []).map((position) => ({
    symbol: position.asset,
    amount: position.quantity,
    usdValue: position.usdValue,
    quotedAprPercent: position.quotedAprPercent,
    yesterdayProfitAmount: position.yesterdayProfitQuantity
  }));

  return {
    schemaVersion: "lurii.extension.snapshot.v1",
    eventType: "snapshot.capture",
    capturedAt: providerData.capturedAt,
    producer: {
      app: "lurii-finance-chrome-extension",
      version: EXTENSION_VERSION,
      provider: providerData.provider
    },
    source: {
      type: sourceType,
      uid
    },
    snapshot: {
      summary: {
        positionCount: providerData.summary?.positionCount ?? 0,
        totalAmount: providerData.summary?.totalQuantity ?? 0,
        totalUsdValue: providerData.summary?.totalUsdValue ?? 0,
        quotedAprPercent: providerData.summary?.weightedAprPercent ?? 0,
        yesterdayProfitAmount: providerData.summary?.totalYesterdayProfit ?? 0,
        realizedApyPercent: providerData.summary?.realizedApyPercent ?? 0
      },
      assets
    },
    context: {
      endpoint: providerData.endpoint,
      pageUrl: "https://www.mexc.com/earn",
      account: providerData.account || null
    },
    providerPayload: {
      kind: providerData.kind,
      raw: providerData.raw,
      userInfoRaw: providerData.userInfoRaw || null
    }
  };
}

async function postSnapshot(webhookUrl, body) {
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Webhook HTTP ${response.status}: ${text.slice(0, 200)}`);
  }

  return text;
}

function render(data, uid) {
  ui.uid.textContent = uid || "-";
  ui.positionCount.textContent = fmt(data.summary.positionCount, 0);
  ui.totalQty.textContent = fmt(data.summary.totalQuantity, 8);
  ui.totalUsd.textContent = fmt(data.summary.totalUsdValue, 2);
  ui.quotedApr.textContent = `${fmt(data.summary.weightedAprPercent, 4)}%`;
  ui.yesterdayProfit.textContent = fmt(data.summary.totalYesterdayProfit, 8);
  ui.realizedApy.textContent = `${fmt(data.summary.realizedApyPercent, 4)}%`;
}

async function syncNow() {
  ui.syncBtn.disabled = true;

  try {
    const settings = await getSettings();
    if (!settings.webhookUrl) {
      throw new Error("Set webhookUrl in extension Options first.");
    }

    const tab = await getActiveTab();
    const siteConfig = resolveSiteConfigFromUrl(tab.url);
    if (!siteConfig) {
      throw new Error(`Unsupported active tab. Open one of: ${supportedSitesLabel()}.`);
    }

    ui.providerLabel.textContent = siteConfig.providerLabel;
    ui.sourceType.textContent = siteConfig.sourceType;
    setStatus(`Syncing ${siteConfig.providerLabel}...`);

    validateTabForProvider(tab, siteConfig.provider);

    const response = await sendProviderMessage(tab.id, siteConfig.provider);
    if (!response?.ok) {
      throw new Error(response?.error || "Sync failed with unknown response.");
    }

    const uid = String(response.data?.account?.digitalId || "").trim();
    if (!uid) {
      throw new Error("Cannot detect MEXC UID (digitalId).");
    }

    render(response.data, uid);

    const universalBody = buildUniversalSnapshotBody(response.data, uid, siteConfig.sourceType);
    const resolvedWebhookUrl = resolveWebhookUrl(settings.webhookUrl, uid, siteConfig.sourceType);
    await postSnapshot(resolvedWebhookUrl, universalBody);

    setStatus(
      `Synced at ${new Date().toLocaleTimeString()} (${siteConfig.sourceType}) and posted snapshot.`
    );
  } catch (error) {
    setStatus(error.message || String(error), true);
  } finally {
    ui.syncBtn.disabled = false;
  }
}

async function initPopup() {
  const tab = await getActiveTab();
  const siteConfig = resolveSiteConfigFromUrl(tab.url);
  if (!siteConfig) {
    ui.providerLabel.textContent = "-";
    ui.sourceType.textContent = "-";
    setStatus(`Active tab unsupported. Open: ${supportedSitesLabel()}.`, true);
    return;
  }
  ui.providerLabel.textContent = siteConfig.providerLabel;
  ui.sourceType.textContent = siteConfig.sourceType;
  setStatus(`Ready on ${siteConfig.hostSuffix}.`);
}

ui.syncBtn.addEventListener("click", syncNow);
initPopup().catch((error) => setStatus(error.message || String(error), true));
