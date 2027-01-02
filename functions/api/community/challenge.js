import { CODE, HttpError, cleanNickname, currentVisitor, ensureVisitor, fetchQuote, getQuotes, handler, json, limit, readBody, siteData } from "../../_lib/community.js";

const DAY = 86400000;
const RANKING_DAYS = 30;
const RESTART_DAYS = 7;
const QUOTE_MAX_AGE = 5 * 60000;

// AI 가상투자 계좌의 누적 성과를 지수(시작 = 1)로 바꾼다. 방문자 시작 시점과 지금의 비율이 AI의 같은 기간 수익률이다.
async function aiState(context) {
  const paper = await siteData(context, "ai-paper.json");
  const pct = Number(paper.state?.simTotalDeltaPct);
  if (!Number.isFinite(pct)) throw new HttpError(502, "AI 수익률을 불러오지 못했어요.");
  return { index: 1 + pct / 100, updatedAt: paper.updatedAt || null };
}

const round = (n) => Math.round(n * 100) / 100;

function score(entry, quotes, ai, visitor) {
  const picks = JSON.parse(entry.picks).map((p) => {
    const price = quotes.get(p.code)?.price ?? p.price;
    return { name: p.name, code: p.code, pct: (price / p.price - 1) * 100 };
  });
  const pct = picks.reduce((sum, p) => sum + p.pct, 0) / picks.length;
  const aiPct = (ai.index / entry.ai_index - 1) * 100;
  return {
    nickname: entry.nickname,
    startedAt: entry.started_at,
    picks: picks.map((p) => ({ ...p, pct: round(p.pct) })),
    pct: round(pct),
    aiPct: round(aiPct),
    diff: round(pct - aiPct),
    mine: entry.visitor === visitor
  };
}

export const onRequestGet = handler(async (context, DB) => {
  const code = new URL(context.request.url).searchParams.get("code");
  if (code !== null) {
    const quote = CODE.test(code) ? await fetchQuote(code) : null;
    if (!quote) throw new HttpError(404, "종목을 찾지 못했어요. 종목코드 6자리를 확인해 주세요.");
    return json(quote);
  }

  const now = Date.now();
  const visitor = await currentVisitor(context);
  const [recent, own] = await DB.batch([
    DB.prepare("SELECT * FROM entries WHERE started_at > ? ORDER BY started_at DESC LIMIT 200").bind(now - RANKING_DAYS * DAY),
    DB.prepare("SELECT * FROM entries WHERE visitor = ?").bind(visitor || "")
  ]);
  const rows = [...recent.results, ...own.results];
  const codes = [...new Set(rows.flatMap((r) => JSON.parse(r.picks).map((p) => p.code)))];
  const [ai, quotes] = await Promise.all([aiState(context), codes.length ? getQuotes(DB, codes, QUOTE_MAX_AGE) : new Map()]);
  const ranking = recent.results.map((e) => score(e, quotes, ai, visitor)).sort((a, b) => b.diff - a.diff);
  const me = own.results[0] ? score(own.results[0], quotes, ai, visitor) : null;
  if (me) {
    me.rank = ranking.findIndex((e) => e.mine) + 1 || null;
    me.restartAt = me.startedAt + RESTART_DAYS * DAY;
  }
  return json({
    aiUpdatedAt: ai.updatedAt,
    total: ranking.length,
    beating: ranking.filter((e) => e.diff > 0).length,
    ranking: ranking.slice(0, 20),
    me
  });
});

export const onRequestPost = handler(async (context, DB) => {
  const body = await readBody(context.request);
  const nickname = cleanNickname(body.nickname);
  const codes = [...new Set(Array.isArray(body.codes) ? body.codes : [])];
  if (codes.length < 1 || codes.length > 3 || !codes.every((c) => typeof c === "string" && CODE.test(c))) {
    throw new HttpError(400, "종목을 1~3개 골라 주세요.");
  }
  await limit(context, DB, "challenge", 20);
  const { visitor, headers } = await ensureVisitor(context);
  const now = Date.now();
  const previous = await DB.prepare("SELECT started_at FROM entries WHERE visitor = ?").bind(visitor).first();
  if (previous && now - previous.started_at < RESTART_DAYS * DAY) {
    throw new HttpError(409, `시작하고 ${RESTART_DAYS}일이 지나야 종목을 다시 고를 수 있어요.`);
  }
  const taken = await DB.prepare("SELECT 1 FROM entries WHERE nickname = ? AND visitor <> ?").bind(nickname, visitor).first();
  if (taken) throw new HttpError(409, "이미 쓰고 있는 별명이에요.");

  const [ai, quotes] = await Promise.all([aiState(context), getQuotes(DB, codes, 60000)]);
  const picks = codes.map((code) => {
    const q = quotes.get(code);
    if (!q || now - q.updated_at > QUOTE_MAX_AGE) throw new HttpError(502, "지금 시세를 확인하지 못했어요. 조금 뒤 다시 시도해 주세요.");
    return { code, name: q.name, price: q.price };
  });
  try {
    await DB.prepare("INSERT INTO entries (visitor, nickname, picks, ai_index, started_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (visitor) DO UPDATE SET nickname = excluded.nickname, picks = excluded.picks, ai_index = excluded.ai_index, started_at = excluded.started_at")
      .bind(visitor, nickname, JSON.stringify(picks), ai.index, now).run();
  } catch (e) {
    if (/UNIQUE/.test(String(e))) throw new HttpError(409, "이미 쓰고 있는 별명이에요.");
    throw e;
  }
  return json({ ok: true }, { headers });
});
