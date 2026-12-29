export async function onRequestGet(context) {
  const raw = context.env.PRIVATE_PORTFOLIO_JSON;
  if (!raw) {
    return Response.json({ error: "PRIVATE_PORTFOLIO_JSON not configured" }, { status: 500 });
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid portfolio JSON" }, { status: 500 });
  }

  const holdings = Array.isArray(data.holdings) ? data.holdings : [];
  const liveQuotes = {};

  await Promise.all(
    holdings.map(async (h) => {
      try {
        const res = await fetch(`https://m.stock.naver.com/api/stock/${h.code}/basic`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)",
            "Accept": "application/json"
          },
          cf: { cacheTtl: 30, cacheEverything: true }
        });
        if (!res.ok) return;
        const q = await res.json();
        const price = parseInt(String(q.closePrice || "0").replace(/,/g, ""), 10);
        if (!Number.isFinite(price) || price <= 0) return;
        liveQuotes[h.code] = {
          price,
          dayChangePct: Number(q.fluctuationsRatio || 0),
          marketStatus: q.marketStatus || "",
          localTradedAt: q.localTradedAt || ""
        };
      } catch {
        // Fallback to snapshot price for this ticker
      }
    })
  );

  let totalBuy = 0;
  let totalEval = 0;
  let lgEval = 0;
  let liveCount = 0;
  let marketStatus = "";

  const computed = holdings.map((h) => {
    const q = liveQuotes[h.code];
    const price = q ? q.price : Number(h.price || 0);
    if (q) {
      liveCount += 1;
      if (q.marketStatus) marketStatus = q.marketStatus;
    }
    const buy = Number(h.qty) * Number(h.avgPrice);
    const ev = Number(h.qty) * price;
    const ret = buy > 0 ? Math.round(((ev - buy) / buy) * 10000) / 100 : 0;
    totalBuy += buy;
    totalEval += ev;
    if (h.group === "LG 계열") lgEval += ev;
    return {
      code: h.code,
      name: h.name,
      group: h.group,
      ev,
      returnPct: ret,
      dayChangePct: q ? q.dayChangePct : null
    };
  });

  const publicHoldings = computed
    .map((h) => ({
      code: h.code,
      name: h.name,
      group: h.group,
      weightPct: totalEval > 0 ? Math.round((h.ev / totalEval) * 10000) / 100 : 0,
      returnPct: h.returnPct,
      dayChangePct: h.dayChangePct
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const totalReturnPct = totalBuy > 0 ? Math.round(((totalEval - totalBuy) / totalBuy) * 10000) / 100 : 0;
  const lgWeightPct = totalEval > 0 ? Math.round((lgEval / totalEval) * 1000) / 10 : 0;
  const etcWeightPct = Math.round((100 - lgWeightPct) * 10) / 10;

  return new Response(
    JSON.stringify({
      asOf: new Date().toISOString(),
      marketStatus: marketStatus || "SNAPSHOT",
      liveCount,
      summary: {
        holdingCount: publicHoldings.length,
        lgWeightPct,
        etcWeightPct,
        totalReturnPct
      },
      holdings: publicHoldings
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=30"
      }
    }
  );
}
