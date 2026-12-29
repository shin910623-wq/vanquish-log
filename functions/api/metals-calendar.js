const METALS = [
  { code: "411060", w: 0.6 },
  { code: "144600", w: 0.25 },
  { code: "160580", w: 0.15 }
];

function fmtYmd(d) {
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
}

async function fetchSeries(code, startStr, endStr) {
  const url = `https://api.finance.naver.com/siseJson.naver?symbol=${code}&requestType=1&startTime=${startStr}&endTime=${endStr}&timeframe=day`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)" },
    cf: { cacheTtl: 180, cacheEverything: true }
  });
  if (!res.ok) return {};
  const raw = await res.text();
  const map = {};
  const re = /\["(\d{8})",\s*[\d.]+,\s*[\d.]+,\s*[\d.]+,\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const ds = m[1];
    map[`${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`] = Number(m[2]);
  }
  return map;
}

export async function onRequestGet() {
  try {
    const end = new Date();
    const start = new Date(end.getTime() - 45 * 86400000);
    const startStr = fmtYmd(start);
    const endStr = fmtYmd(end);

    const seriesList = await Promise.all(METALS.map((m) => fetchSeries(m.code, startStr, endStr)));
    const dateSet = new Set();
    seriesList.forEach((s) => Object.keys(s).forEach((d) => dateSet.add(d)));
    const dates = [...dateSet].sort();

    const days = [];
    for (let i = 1; i < dates.length; i++) {
      const prevD = dates[i - 1];
      const curD = dates[i];
      let wSum = 0;
      let pctSum = 0;
      METALS.forEach((m, idx) => {
        const p0 = seriesList[idx][prevD];
        const p1 = seriesList[idx][curD];
        if (p0 > 0 && p1 > 0) {
          pctSum += m.w * ((p1 - p0) / p0) * 100;
          wSum += m.w;
        }
      });
      if (wSum > 0.9) {
        days.push({ date: curD, dayPct: Math.round((pctSum / wSum) * 100) / 100 });
      }
    }

    return new Response(JSON.stringify({ updatedAt: new Date().toISOString(), days }), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=180"
      }
    });
  } catch {
    return Response.json({ days: [] }, { status: 200 });
  }
}
