function fmtYmd(d) {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const code = (url.searchParams.get("code") || "").trim();
  const range = (url.searchParams.get("range") || "3m").trim();
  if (!/^\d{6}$/.test(code)) {
    return Response.json({ error: "invalid code" }, { status: 400 });
  }

  const days = range === "1m" ? 32 : range === "1y" ? 370 : 95;
  const end = new Date();
  const start = new Date(end.getTime() - days * 86400000);
  const apiUrl = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${fmtYmd(start)}&endTime=${fmtYmd(end)}&timeframe=day`;

  try {
    const res = await fetch(apiUrl, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)" },
      cf: { cacheTtl: 120, cacheEverything: true }
    });
    if (!res.ok) throw new Error("upstream " + res.status);
    const raw = await res.text();
    const rows = [];
    const re = /\["(\d{8})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/g;
    let m;
    while ((m = re.exec(raw)) !== null) {
      const ds = m[1];
      rows.push({
        date: `${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`,
        close: Math.round(Number(m[5])),
        high: Math.round(Number(m[3])),
        low: Math.round(Number(m[4]))
      });
    }
    return new Response(JSON.stringify({ code, range, points: rows }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=120"
      }
    });
  } catch {
    return Response.json({ code, range, points: [] }, { status: 200 });
  }
}
