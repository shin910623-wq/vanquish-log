// 추천일 다음 거래일부터의 일별 고가·저가·종가. 목표 도달/손절 판정에 쓴다.
const UA = { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)" };
const CF = { cacheTtl: 600, cacheEverything: true };

async function krBars(code, since) {
  const end = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
  const res = await fetch(`https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${since.replaceAll("-", "")}&endTime=${end.replaceAll("-", "")}&timeframe=day`, { headers: UA, cf: CF });
  if (!res.ok) throw new Error("naver " + res.status);
  const raw = await res.text();
  const bars = [...raw.matchAll(/\["(\d{4})(\d{2})(\d{2})",\s*([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)/g)]
    .map((m) => ({ date: `${m[1]}-${m[2]}-${m[3]}`, high: Number(m[5]), low: Number(m[6]), close: Number(m[7]) }));
  if (!bars.length) throw new Error("no bars");
  return bars;
}

async function usBars(ticker, since) {
  const p1 = Math.floor(new Date(since + "T00:00:00Z").getTime() / 1000);
  const sym = encodeURIComponent(ticker.replace(".", "-"));
  const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&period1=${p1}&period2=${Math.floor(Date.now() / 1000)}`, { headers: UA, cf: CF });
  if (!res.ok) throw new Error("yahoo " + res.status);
  const r = (await res.json())?.chart?.result?.[0];
  const q = r?.indicators?.quote?.[0] || {};
  const bars = (r?.timestamp || []).map((t, i) => ({
    date: new Date((t - 5 * 3600) * 1000).toISOString().slice(0, 10),
    high: Number(q.high?.[i]), low: Number(q.low?.[i]), close: Number(q.close?.[i])
  }));
  if (!bars.length) throw new Error("no bars");
  return bars;
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const date = url.searchParams.get("date") || "";
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date)) return Response.json({ error: "invalid date" }, { status: 400 });
  const list = (key, re) => (url.searchParams.get(key) || "").split(",").map((s) => s.trim().toUpperCase()).filter((s) => re.test(s)).slice(0, 20);
  const jobs = [
    ...list("kr", /^\d{6}$/).map((t) => [t, krBars]),
    ...list("us", /^[A-Z][A-Z.\-]{0,6}$/).map((t) => [t, usBars])
  ];
  const bars = {};
  await Promise.all(jobs.map(async ([t, load]) => {
    try {
      // 추천일 봉까지 받아 조회 성공 여부를 확인하고, 판정은 다음 거래일부터 한다.
      bars[t] = (await load(t, date)).filter((b) => b.date > date && b.high > 0 && b.low > 0);
    } catch {
      // 확인하지 못한 종목은 빼고 돌려준다
    }
  }));
  return Response.json({ date, bars }, { headers: { "Cache-Control": "public, max-age=600" } });
}
