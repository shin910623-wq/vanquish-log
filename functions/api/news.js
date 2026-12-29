export async function onRequestGet() {
  try {
    const res = await fetch(
      "https://m.stock.naver.com/api/news/list?category=mainnews&page=1&pageSize=6",
      {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)", "Accept": "application/json" },
        cf: { cacheTtl: 300, cacheEverything: true }
      }
    );
    if (!res.ok) throw new Error("upstream " + res.status);
    const list = await res.json();
    const items = (list || []).map((n) => ({
      title: String(n.tit || "").trim(),
      press: String(n.ohnm || "").trim(),
      dt: String(n.dt || ""),
      url: n.oid && n.aid ? `https://n.news.naver.com/mnews/article/${n.oid}/${n.aid}` : ""
    })).filter((n) => n.title && n.url);
    return new Response(
      JSON.stringify({ asOf: new Date().toISOString(), items }),
      {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=300"
        }
      }
    );
  } catch {
    return Response.json({ asOf: new Date().toISOString(), items: [] }, { status: 200 });
  }
}
