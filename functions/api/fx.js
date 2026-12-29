export async function onRequestGet() {
  try {
    const res = await fetch("https://m.stock.naver.com/front-api/marketIndex/productDetail?category=exchange&reutersCode=FX_USDKRW", {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)",
        "Accept": "application/json"
      },
      cf: { cacheTtl: 60, cacheEverything: true }
    });
    if (!res.ok) throw new Error("upstream " + res.status);
    const data = await res.json();
    const r = data?.result || {};
    const price = parseFloat(String(r.closePrice || "0").replace(/,/g, ""));
    const ratio = parseFloat(String(r.fluctuationsRatio || "0").replace(/,/g, ""));
    if (!Number.isFinite(price) || price <= 0) throw new Error("invalid rate");
    return new Response(
      JSON.stringify({
        pair: "USD/KRW",
        rate: price,
        dayChangePct: Number.isFinite(ratio) ? ratio : 0,
        asOf: new Date().toISOString()
      }),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=60"
        }
      }
    );
  } catch {
    return Response.json({ pair: "USD/KRW", rate: null, dayChangePct: null }, { status: 200 });
  }
}
