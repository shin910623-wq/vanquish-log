// 코스피 일별 시가·종가 (AI 가상투자 비교용). Yahoo 실패 시 네이버로 대체.
const UA = { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)" };

async function fromYahoo(since) {
  const p1 = Math.floor(new Date(since + "T00:00:00+09:00").getTime() / 1000);
  const p2 = Math.floor(Date.now() / 1000);
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/%5EKS11?interval=1d&period1=${p1}&period2=${p2}`, {
    headers: UA, cf: { cacheTtl: 600, cacheEverything: true }
  });
  if (!res.ok) throw new Error("yahoo " + res.status);
  const r = (await res.json())?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0] || {};
  return (r?.timestamp || []).map((t, i) => ({
    date: new Date((t + 9 * 3600) * 1000).toISOString().slice(0, 10),
    open: Number(q.open?.[i]),
    close: Number(q.close?.[i])
  }));
}

async function fromNaver(since) {
  const end = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const res = await fetch(`https://api.finance.naver.com/siseJson.naver?symbol=KOSPI&requestType=1&startTime=${since.replaceAll("-", "")}&endTime=${end.replaceAll("-", "")}&timeframe=day`, {
    headers: UA, cf: { cacheTtl: 600, cacheEverything: true }
  });
  if (!res.ok) throw new Error("naver " + res.status);
  const raw = await res.text();
  return [...raw.matchAll(/\["(\d{4})(\d{2})(\d{2})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/g)]
    .map((m) => ({ date: `${m[1]}-${m[2]}-${m[3]}`, open: Number(m[4]), close: Number(m[7]) }));
}

export async function onRequestGet(context) {
  const since = new URL(context.request.url).searchParams.get("since") || "";
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(since)) return Response.json({ error: "invalid since" }, { status: 400 });
  const ok = (rows) => rows.filter((r) => r.date >= since && r.open > 0 && r.close > 0);
  for (const load of [fromYahoo, fromNaver]) {
    try {
      const points = ok(await load(since));
      if (points.length) {
        return Response.json({ symbol: "KOSPI", points }, { headers: { "Cache-Control": "public, max-age=600" } });
      }
    } catch {
      // 다음 출처로
    }
  }
  return Response.json({ symbol: "KOSPI", points: [] });
}
