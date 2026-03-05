(function registerEmcdProvider(global) {
  const DEPOSITS_URL =
    "https://endpoint.emcd.io/deposit-staking/deposit/active";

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

  function normalizeDeposit(deposit) {
    const coin = (deposit.setting?.coin || "").toUpperCase();
    const balance = global.LuriiNumber.toNumber(deposit.balance);
    const percent = global.LuriiNumber.toNumber(deposit.setting?.percent);

    return {
      asset: coin,
      quantity: balance,
      usdValue: 0,
      quotedAprPercent: percent,
      yesterdayProfitQuantity: 0,
      raw: deposit
    };
  }

  function summarize(positions) {
    const totalQuantity = positions.reduce((acc, p) => acc + p.quantity, 0);
    const totalUsdValue = positions.reduce((acc, p) => acc + p.usdValue, 0);

    const weightedAprPercent =
      totalQuantity > 0
        ? positions.reduce((acc, p) => acc + p.quotedAprPercent * p.quantity, 0) /
          totalQuantity
        : 0;

    return {
      positionCount: positions.length,
      totalQuantity,
      totalUsdValue,
      weightedAprPercent,
      totalYesterdayProfit: 0,
      realizedDailyRate: 0,
      realizedApyPercent: 0
    };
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

    const depositsPayload = await fetchJson(DEPOSITS_URL, accessToken);
    const deposits = depositsPayload?.deposits;
    if (!Array.isArray(deposits)) {
      throw new Error("Unexpected response: deposits is not an array.");
    }

    const positions = deposits
      .filter((d) => d.status === "open" && global.LuriiNumber.toNumber(d.balance) > 0)
      .map(normalizeDeposit);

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
