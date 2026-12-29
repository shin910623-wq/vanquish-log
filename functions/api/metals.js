const METALS = [
  { key: "gold", name: "금 (Gold)", etfName: "ACE KRX금현물", code: "411060", targetPct: 60 },
  { key: "silver", name: "은 (Silver)", etfName: "KODEX 은선물(H)", code: "144600", targetPct: 25 },
  { key: "copper", name: "구리 (Copper)", etfName: "TIGER 구리실물", code: "160580", targetPct: 15 }
];

export async function onRequestGet() {
  const items = await Promise.all(
    METALS.map(async (m) => {
      try {
        const res = await fetch(`https://m.stock.naver.com/api/stock/${m.code}/basic`, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)",
            "Accept": "application/json"
          },
          cf: { cacheTtl: 30, cacheEverything: true }
        });
        if (!res.ok) return { ...m, price: null, dayChangePct: null, marketStatus: "" };
        const q = await res.json();
        const price = parseInt(String(q.closePrice || "0").replace(/,/g, ""), 10);
        return {
          ...m,
          price: Number.isFinite(price) && price > 0 ? price : null,
          dayChangePct: Number(q.fluctuationsRatio || 0),
          marketStatus: q.marketStatus || ""
        };
      } catch {
        return { ...m, price: null, dayChangePct: null, marketStatus: "" };
      }
    })
  );

  return new Response(
    JSON.stringify({ asOf: new Date().toISOString(), items }),
    {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=30"
      }
    }
  );
}
