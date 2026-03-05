(function initMexcHeaderSync(global) {
  const EXTENSION_VERSION = "0.4.0";
  const BUTTON_ID = "lurii-finance-sync-menu-item";
  const BUTTON_HOST_ID = "lurii-finance-sync-header-host";
  const STYLE_ID = "lurii-finance-sync-style";
  const SITE_SOURCE_MAP = [
    {
      hostSuffix: "mexc.com",
      provider: "mexc",
      providerLabel: "MEXC",
      sourceType: "mexc_earn"
    }
  ];
  const SNAPSHOT_WEBHOOK_URL_TEMPLATE =
    "http://127.0.0.1:19274/api/v1/ext/snapshot?source_type={sourceType}&uid={uid}";

  function setButtonLabel(button, text) {
    const label = button.querySelector(".lurii-finance-sync-label");
    if (label) {
      label.textContent = text;
    } else {
      button.textContent = text;
    }
  }

  function setButtonState(button, { text, disabled = false, error = false }) {
    setButtonLabel(button, text);
    button.setAttribute("aria-disabled", disabled ? "true" : "false");
    button.classList.toggle("lurii-finance-sync-disabled", Boolean(disabled));
    button.classList.toggle("lurii-finance-sync-error", Boolean(error));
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

  function resolveCurrentSiteConfig() {
    return resolveSiteConfigFromUrl(global.location?.href || "");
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
    const response = await chrome.runtime.sendMessage({
      type: "LURII_POST_WEBHOOK",
      webhookUrl,
      body
    });
    if (!response?.ok) {
      throw new Error(response?.error || "Failed to post snapshot.");
    }
  }

  async function syncFromHeader(button) {
    if (button.classList.contains("lurii-finance-sync-disabled")) {
      return;
    }
    setButtonState(button, { text: "Syncing...", disabled: true, error: false });

    try {
      const siteConfig = resolveCurrentSiteConfig();
      if (!siteConfig) {
        throw new Error("Unsupported site for sync.");
      }

      const provider = global.LuriiProviders?.[siteConfig.provider];
      if (!provider || typeof provider.sync !== "function") {
        throw new Error(`${siteConfig.providerLabel} provider is not initialized yet.`);
      }

      const providerData = await provider.sync();
      const uid = String(providerData?.account?.digitalId || "").trim();
      if (!uid) {
        throw new Error("Cannot detect MEXC UID (digitalId).");
      }

      const webhookUrl = resolveWebhookUrl(
        SNAPSHOT_WEBHOOK_URL_TEMPLATE,
        uid,
        siteConfig.sourceType
      );
      const body = buildUniversalSnapshotBody(providerData, uid, siteConfig.sourceType);
      await postSnapshot(webhookUrl, body);

      const timeText = new Date().toLocaleTimeString();
      setButtonState(button, { text: `Synced ${timeText}`, disabled: false, error: false });
      button.title = `Last sync ${siteConfig.sourceType} UID ${uid} at ${timeText}`;
    } catch (error) {
      setButtonState(button, {
        text: "Sync Failed",
        disabled: false,
        error: true
      });
      button.title = error?.message || String(error);
    }
  }

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${BUTTON_HOST_ID} {
        display: flex;
        align-items: center;
        flex: 0 0 auto;
        padding-right: 16px;
      }
      #${BUTTON_ID} {
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 32px;
        padding: 0 16px;
        background: rgb(20, 99, 255);
        border: 1px solid transparent;
        border-radius: 999px;
        color: rgb(255, 255, 255);
        cursor: pointer;
        display: inline-flex !important;
        font-family: MEXCSans, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Helvetica, sans-serif, "system-ui";
        font-size: 14px;
        font-weight: 400;
        line-height: 22px;
      }
      #${BUTTON_ID}.lurii-finance-sync-disabled {
        opacity: 0.65;
        pointer-events: none;
      }
      #${BUTTON_ID}.lurii-finance-sync-error {
        background: var(--error-6-seed, #ff4761);
      }
      #${BUTTON_ID} .lurii-finance-sync-icon {
        width: 20px;
        height: 20px;
      }
    `;
    document.documentElement.append(style);
  }

  function findHeaderLogoContainer() {
    return (
      document.querySelector("#globalNav a[href='https://www.mexc.com/']") ||
      document.querySelector("#remote-header-content-id a[href='https://www.mexc.com/']") ||
      document.querySelector("a[href='https://www.mexc.com/']")
    );
  }

  function mountButtonInHeader(button) {
    const logoAnchor = findHeaderLogoContainer();
    if (!logoAnchor || !logoAnchor.parentElement) {
      return false;
    }
    const host = document.createElement("div");
    host.id = BUTTON_HOST_ID;
    host.append(button);
    logoAnchor.parentElement.insertBefore(host, logoAnchor.nextSibling);
    return true;
  }

  function createButton() {
    const button = document.createElement("button");
    button.id = BUTTON_ID;
    button.type = "button";
    button.title = "Sync MEXC Earn snapshot to Lurii Finance";
    button.setAttribute("aria-disabled", "false");

    const icon = document.createElement("img");
    icon.className = "lurii-finance-sync-icon";
    icon.src = chrome.runtime.getURL("assets/lurii-finance-icon-32.png");
    icon.alt = "Lurii";

    const label = document.createElement("span");
    label.className = "lurii-finance-sync-label";
    label.textContent = "Sync Lurii Finance";

    button.append(icon, label);
    button.addEventListener("click", () => {
      syncFromHeader(button).catch(() => {
        // handled inside syncFromHeader
      });
    });
    return button;
  }

  function mountButton() {
    const existingButton = document.getElementById(BUTTON_ID);
    const existingHost = document.getElementById(BUTTON_HOST_ID);
    if (existingButton || existingHost) {
      return;
    }

    const button = createButton();
    if (!mountButtonInHeader(button)) {
      return;
    }
  }

  function init() {
    const siteConfig = resolveCurrentSiteConfig();
    if (!siteConfig) {
      return;
    }

    ensureStyle();
    mountButton();

    const observer = new MutationObserver(() => {
      if (!document.getElementById(BUTTON_ID)) {
        mountButton();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window);
