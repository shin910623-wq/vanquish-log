export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const rawCodes = (url.searchParams.get("codes") || "").trim();
  const codes = rawCodes
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^\d{6}$/.test(s))
    .slice(0, 30);

  const usTickers = (url.searchParams.get("us") || "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^[A-Z][A-Z.\-]{0,6}$/.test(s))
    .slice(0, 15);

  if (!codes.length && !usTickers.length) {
    return Response.json({ error: "codes query required" }, { status: 400 });
  }

  const results = {};
  const usJob = Promise.all(
    usTickers.map(async (ticker) => {
      try {
        const sym = encodeURIComponent(ticker.replace(".", "-"));
        const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=5d`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)",
            "Accept": "application/json"
          },
          cf: { cacheTtl: 60, cacheEverything: true }
        });
        if (!res.ok) return;
        const meta = (await res.json())?.chart?.result?.[0]?.meta;
        const price = Number(meta?.regularMarketPrice);
        if (!Number.isFinite(price) || price <= 0) return;
        results[ticker] = { price };
      } catch {
        // Ignore single ticker error
      }
    })
  );
  await Promise.all(
    codes.map(async (code) => {
      try {
        const res = await fetch(`https://m.stock.naver.com/api/stock/${code}/basic`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)",
            "Accept": "application/json"
          },
          cf: { cacheTtl: 30, cacheEverything: true }
        });
        if (!res.ok) return;
        const data = await res.json();
        const price = parseInt(String(data.closePrice || "0").replace(/,/g, ""), 10);
        if (!Number.isFinite(price) || price <= 0) return;
        results[code] = {
          price,
          dayChangePct: Number(data.fluctuationsRatio || 0),
          marketStatus: data.marketStatus || "",
          localTradedAt: data.localTradedAt || ""
        };
      } catch {
        // Ignore single ticker error
      }
    })
  );
  await usJob;

  return new Response(
    JSON.stringify({ fetchedAt: new Date().toISOString(), quotes: results }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=30"
      }
    }
  );
}
