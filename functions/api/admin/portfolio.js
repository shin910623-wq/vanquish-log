async function hmacSign(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function getCookie(req, name) {
  const cookie = req.headers.get("Cookie") || "";
  const m = cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? decodeURIComponent(m[1]) : "";
}

async function verifySession(req, secret) {
  const token = getCookie(req, "vq_session");
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sigHex] = token.split(".");
  const expected = await hmacSign(secret, payloadB64);
  if (sigHex !== expected) return null;
  try {
    const payload = JSON.parse(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/")));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function onRequestGet(context) {
  const { SESSION_SECRET, PRIVATE_PORTFOLIO_JSON } = context.env;
  if (!SESSION_SECRET || !PRIVATE_PORTFOLIO_JSON) {
    return Response.json({ error: "서버 환경변수 설정이 필요합니다." }, { status: 500 });
  }
  const session = await verifySession(context.request, SESSION_SECRET);
  if (!session) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  const data = JSON.parse(PRIVATE_PORTFOLIO_JSON);
  const url = new URL(context.request.url);
  if (url.searchParams.get("live") !== "0" && Array.isArray(data.holdings)) {
    const liveQuotes = {};
    await Promise.all(
      data.holdings.map(async (h) => {
        try {
          const res = await fetch(`https://m.stock.naver.com/api/stock/${h.code}/basic`, {
            headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)", "Accept": "application/json" },
            cf: { cacheTtl: 30, cacheEverything: true }
          });
          if (!res.ok) return;
          const q = await res.json();
          const price = parseInt(String(q.closePrice || "0").replace(/,/g, ""), 10);
          if (Number.isFinite(price) && price > 0) {
            liveQuotes[h.code] = { price, marketStatus: q.marketStatus || "" };
          }
        } catch {}
      })
    );

    const oldTotalEval = Number(data.summary?.totalEval || 0);
    let totalBuy = 0, totalEval = 0, lgEval = 0, liveCount = 0, marketStatus = "";

    data.holdings = data.holdings.map((h) => {
      const q = liveQuotes[h.code];
      const price = q ? q.price : Number(h.price || 0);
      if (q) { liveCount += 1; if (q.marketStatus) marketStatus = q.marketStatus; }
      const buy = Math.round(Number(h.qty) * Number(h.avgPrice));
      const ev = Math.round(Number(h.qty) * price);
      const pnl = ev - buy;
      const returnPct = buy > 0 ? Math.round((pnl / buy) * 10000) / 100 : 0;
      totalBuy += buy; totalEval += ev;
      if (h.group === "LG 계열") lgEval += ev;
      return { ...h, price, buyAmount: buy, evalAmount: ev, pnl, returnPct };
    });

    data.holdings.forEach((h) => {
      h.weightPct = totalEval > 0 ? Math.round((h.evalAmount / totalEval) * 10000) / 100 : 0;
    });
    data.holdings.sort((a, b) => b.weightPct - a.weightPct);

    const delta = totalEval - oldTotalEval;
    data.summary = {
      ...data.summary,
      totalAssetEstimate: Number(data.summary?.totalAssetEstimate || totalEval) + delta,
      totalBuy,
      totalEval,
      totalPnl: totalEval - totalBuy,
      totalReturnPct: totalBuy > 0 ? Math.round(((totalEval - totalBuy) / totalBuy) * 10000) / 100 : 0,
      lgWeightPct: totalEval > 0 ? Math.round((lgEval / totalEval) * 1000) / 10 : 0
    };
    data.live = { updatedAt: new Date().toISOString(), liveCount, marketStatus };
  }

  return new Response(JSON.stringify(data), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
