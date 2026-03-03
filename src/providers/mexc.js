(function registerMexcProvider(global) {
  const EARN_ENDPOINT_URL =
    "https://www.mexc.com/api/financialactivity/financial/member/positions_by_product";
  const USER_INFO_ENDPOINT_URL = "https://www.mexc.com/ucenter/api/user_info";

  function normalizePosition(row) {
    return {
      financialNo: String(row.financialNo ?? ""),
      financialType: String(row.financialType ?? ""),
      asset: String(row.pledgeCurrency ?? row.profitCurrency ?? "").toUpperCase(),
      quantity: global.LuriiNumber.toNumber(row.positionQuantity),
      usdValue: global.LuriiNumber.toNumber(row.positionUsdtQuantity),
      quotedAprPercent: global.LuriiNumber.toNumber(row.showApr),
      yesterdayProfitQuantity: global.LuriiNumber.toNumber(row.yesterdayProfitQuantity),
      raw: row
    };
  }

  function summarize(positions) {
    const totalQuantity = positions.reduce((acc, p) => acc + p.quantity, 0);
    const totalUsdValue = positions.reduce((acc, p) => acc + p.usdValue, 0);
    const totalYesterdayProfit = positions.reduce(
      (acc, p) => acc + p.yesterdayProfitQuantity,
      0
    );

    const weightedAprPercent =
      totalQuantity > 0
        ? positions.reduce((acc, p) => acc + p.quotedAprPercent * p.quantity, 0) /
          totalQuantity
        : 0;

    const realizedDailyRate =
      totalQuantity > 0 ? totalYesterdayProfit / totalQuantity : 0;

    const realizedApyPercent =
      realizedDailyRate > -1 ? (Math.pow(1 + realizedDailyRate, 365) - 1) * 100 : 0;

    return {
      positionCount: positions.length,
      totalQuantity,
      totalUsdValue,
      weightedAprPercent,
      totalYesterdayProfit,
      realizedDailyRate,
      realizedApyPercent
    };
  }

  async function fetchJson(url, method = "GET") {
    const response = await fetch(url, {
      method,
      credentials: "include",
      headers: {
        Accept: "*/*",
        Language: navigator.language || "en-US",
        Origin: "https://www.mexc.com",
        Referer: "https://www.mexc.com/earn"
      }
    });

    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`Non-JSON response (${response.status}): ${text.slice(0, 200)}`);
    }

    if (!response.ok) {
      throw new Error(`${url} HTTP ${response.status}: ${text.slice(0, 200)}`);
    }

    return payload;
  }

  async function syncMexcEarn() {
    const payload = await fetchJson(EARN_ENDPOINT_URL, "GET");
    if (payload.code !== 0) {
      throw new Error(`MEXC error code=${payload.code} msg=${payload.msg ?? "unknown"}`);
    }

    if (!Array.isArray(payload.data)) {
      throw new Error("Unexpected response: payload.data is not an array.");
    }

    const positions = payload.data.map(normalizePosition);
    const userInfoPayload = await fetchJson(USER_INFO_ENDPOINT_URL, "POST");
    const digitalId = String(userInfoPayload?.data?.digitalId ?? "").trim();
    if (!digitalId) {
      throw new Error("MEXC user_info response does not include data.digitalId.");
    }

    return {
      provider: "mexc",
      kind: "earn_positions",
      capturedAt: new Date().toISOString(),
      endpoint: EARN_ENDPOINT_URL,
      account: {
        digitalId,
        memberId: String(userInfoPayload?.data?.memberId ?? ""),
        nickname: String(userInfoPayload?.data?.nickname ?? "")
      },
      summary: summarize(positions),
      positions,
      raw: payload,
      userInfoRaw: userInfoPayload
    };
  }

  global.LuriiProviders = global.LuriiProviders || {};
  global.LuriiProviders.mexc = {
    label: "MEXC",
    sync: syncMexcEarn
  };
})(window);
