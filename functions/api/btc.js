export async function onRequestGet() {
  try {
    const res = await fetch("https://api.upbit.com/v1/ticker?markets=KRW-BTC", {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)", "Accept": "application/json" },
      cf: { cacheTtl: 15, cacheEverything: true }
    });
    if (!res.ok) throw new Error("upstream " + res.status);
    const arr = await res.json();
    const d = arr && arr[0];
    if (!d) throw new Error("empty");
    return new Response(
      JSON.stringify({
        market: "KRW-BTC",
        price: Math.round(Number(d.trade_price || 0)),
        dayChangePct: Math.round(Number(d.signed_change_rate || 0) * 10000) / 100,
        highPrice: Math.round(Number(d.high_price || 0)),
        lowPrice: Math.round(Number(d.low_price || 0)),
        asOf: new Date().toISOString()
      }),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=15"
        }
      }
    );
  } catch {
    return Response.json({ market: "KRW-BTC", price: null, dayChangePct: null }, { status: 200 });
  }
}
