export async function onRequestGet() {
  const nowIso = new Date().toISOString();
  const ua = "Mozilla/5.0 (compatible; VanquishLog/1.0)";

  async function safeJson(url, timeoutMs = 5500) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": ua, "Accept": "application/json" },
        signal: ctrl.signal,
        cf: { cacheTtl: 60, cacheEverything: true }
      });
      if (!r.ok) throw new Error("http " + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchYahoo(sym, label, unit = "") {
    try {
      const enc = encodeURIComponent(sym);
      const data = await safeJson(`https://query1.finance.yahoo.com/v8/finance/chart/${enc}?interval=1d&range=5d`);
      const meta = data?.chart?.result?.[0]?.meta;
      const price = Number(meta?.regularMarketPrice);
      const prev = Number(meta?.chartPreviousClose ?? meta?.previousClose);
      if (!Number.isFinite(price)) throw new Error("no price");
      const chgPct = Number.isFinite(prev) && prev > 0 ? ((price - prev) / prev) * 100 : null;
      const ts = meta?.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : nowIso;
      return { symbol: sym, label, unit, price, chgPct, asOf: ts, ok: true };
    } catch {
      return { symbol: sym, label, unit, price: null, chgPct: null, asOf: nowIso, ok: false };
    }
  }

  const [upbitR, coinbaseR, krakenR, fxR, fngR, yahooList] = await Promise.all([
    safeJson("https://api.upbit.com/v1/ticker?markets=KRW-BTC").catch(() => null),
    safeJson("https://api.coinbase.com/v2/prices/BTC-USD/spot").catch(() => null),
    safeJson("https://api.kraken.com/0/public/Ticker?pair=XBTUSD").catch(() => null),
    safeJson("https://open.er-api.com/v6/latest/USD").catch(() => null),
    safeJson("https://api.alternative.me/fng/?limit=1").catch(() => null),
    Promise.all([
      fetchYahoo("^GSPC", "S&P 500"),
      fetchYahoo("^IXIC", "나스닥"),
      fetchYahoo("^DJI", "다우존스"),
      fetchYahoo("^VIX", "VIX 공포지수"),
      fetchYahoo("DX-Y.NYB", "달러 인덱스"),
      fetchYahoo("^TNX", "미국채 10년", "%"),
      fetchYahoo("GC=F", "금 (선물)", "USD"),
      fetchYahoo("SI=F", "은 (선물)", "USD"),
      fetchYahoo("CL=F", "WTI 원유", "USD")
    ])
  ]);

  // Upbit KRW-BTC
  const uItem = Array.isArray(upbitR) ? upbitR[0] : null;
  const btcKrw = uItem && Number.isFinite(Number(uItem.trade_price)) ? Number(uItem.trade_price) : null;
  const btcKrwAsOf = uItem?.trade_timestamp ? new Date(uItem.trade_timestamp).toISOString() : null;

  // Global BTC-USD (Coinbase primary, Kraken fallback)
  let btcUsd = null;
  let globalExchange = null;
  if (coinbaseR?.data?.amount && Number.isFinite(Number(coinbaseR.data.amount))) {
    btcUsd = Number(coinbaseR.data.amount);
    globalExchange = "Coinbase (BTC-USD)";
  } else if (krakenR?.result?.XXBTZUSD?.c?.[0]) {
    btcUsd = Number(krakenR.result.XXBTZUSD.c[0]);
    globalExchange = "Kraken (XBTUSD)";
  }

  // USD/KRW
  const usdKrw = fxR?.rates?.KRW && Number.isFinite(Number(fxR.rates.KRW)) ? Number(fxR.rates.KRW) : null;
  const fxAsOf = fxR?.time_last_update_unix ? new Date(fxR.time_last_update_unix * 1000).toISOString() : null;

  // Kimchi Premium: ((KRW_BTC / (USD_BTC * USDKRW)) - 1) * 100
  let kimchiPct = null;
  let globalKrw = null;
  if (btcKrw && btcUsd && usdKrw) {
    globalKrw = btcUsd * usdKrw;
    kimchiPct = ((btcKrw / globalKrw) - 1) * 100;
  }

  // Crypto Fear & Greed
  const fngRow = fngR?.data?.[0];
  const fng = fngRow
    ? {
        value: Number(fngRow.value),
        label: String(fngRow.value_classification || ""),
        asOf: fngRow.timestamp ? new Date(Number(fngRow.timestamp) * 1000).toISOString() : nowIso,
        ok: true
      }
    : { value: null, label: "", asOf: nowIso, ok: false };

  return new Response(
    JSON.stringify({
      asOf: nowIso,
      kimchi: {
        ok: kimchiPct !== null,
        pct: kimchiPct,
        formula: "((업비트 KRW-BTC ÷ (해외 BTC-USD × USD/KRW)) − 1) × 100",
        domesticExchange: "Upbit (KRW-BTC)",
        globalExchange: globalExchange || "조회 실패",
        btcKrw,
        btcUsd,
        usdKrw,
        globalKrw,
        btcKrwAsOf,
        fxAsOf,
        alertRangePct: 3.0
      },
      fng,
      indices: yahooList
    }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60"
      }
    }
  );
}
