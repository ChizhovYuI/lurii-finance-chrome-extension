(function registerEmcdProvider(global) {
  const DEPOSITS_URL =
    "https://endpoint.emcd.io/deposit-staking/deposit/active";
  const RATES_URL = "https://rate.emcd.io/statsv2?emcd=1";

  /**
   * Read the JWT access token from the auth__access_token cookie.
   */
  function findAccessToken() {
    const match = document.cookie.match(/(?:^|;\s*)auth__access_token=([^;]+)/);
    return match ? match[1] : null;
  }

  /**
   * Decode JWT payload to extract email and username without verification.
   */
  function decodeJwtPayload(token) {
    try {
      return JSON.parse(atob(token.split(".")[1]));
    } catch {
      return null;
    }
  }

  async function fetchJson(url, accessToken) {
    const headers = { Accept: "application/json, text/plain, */*" };
    if (accessToken) {
      headers["x-access-token"] = accessToken;
    }

    // Route through background worker to bypass CORS restrictions.
    const response = await chrome.runtime.sendMessage({
      type: "LURII_FETCH",
      url,
      headers
    });

    if (!response?.ok) {
      throw new Error(response?.error || `Failed to fetch ${url}`);
    }

    return response.data;
  }

  const STABLECOIN_USD = { usdt: 1, usdc: 1 };

  /**
   * Fetch USD rates from EMCD's own price API.
   * Returns a map: lowercase coin -> usd_rate number.
   */
  async function fetchRates() {
    const rates = { ...STABLECOIN_USD };
    const payload = await fetchJson(RATES_URL, null);
    const data = payload?.data;
    if (data && typeof data === "object") {
      for (const [coin, info] of Object.entries(data)) {
        if (info?.usd_rate) {
          rates[coin.toLowerCase()] = Number(info.usd_rate);
        }
      }
    }
    return rates;
  }

  function normalizeDeposit(deposit, rates) {
    const coin = (deposit.setting?.coin || "").toUpperCase();
    const balance = global.LuriiNumber.toNumber(deposit.balance);
    const percent = global.LuriiNumber.toNumber(deposit.setting?.percent);
    const usdRate = rates[coin.toLowerCase()] || 0;

    return {
      asset: coin,
      quantity: balance,
      usdValue: balance * usdRate,
      quotedAprPercent: percent,
      yesterdayProfitQuantity: 0,
      raw: deposit
    };
  }

  function summarize(positions) {
    return { positionCount: positions.length };
  }

  async function syncEmcdCoinhold() {
    const accessToken = findAccessToken();
    if (!accessToken) {
      throw new Error(
        "EMCD access token not found. Make sure you are logged in to emcd.io."
      );
    }

    const jwtPayload = decodeJwtPayload(accessToken);
    const email = String(jwtPayload?.email || "").trim();
    if (!email) {
      throw new Error("Cannot extract email from EMCD session token.");
    }

    const [depositsPayload, rates] = await Promise.all([
      fetchJson(DEPOSITS_URL, accessToken),
      fetchRates()
    ]);

    const deposits = depositsPayload?.deposits;
    if (!Array.isArray(deposits)) {
      throw new Error("Unexpected response: deposits is not an array.");
    }

    const positions = deposits
      .filter((d) => d.status === "open" && global.LuriiNumber.toNumber(d.balance) > 0)
      .map((d) => normalizeDeposit(d, rates));

    return {
      provider: "emcd",
      kind: "coinhold_deposits",
      capturedAt: new Date().toISOString(),
      endpoint: DEPOSITS_URL,
      account: {
        digitalId: email,
        username: String(jwtPayload?.username || ""),
        email
      },
      summary: summarize(positions),
      positions,
      raw: depositsPayload,
      userInfoRaw: null
    };
  }

  global.LuriiProviders = global.LuriiProviders || {};
  global.LuriiProviders.emcd = {
    label: "EMCD",
    sync: syncEmcdCoinhold
  };
})(window);
