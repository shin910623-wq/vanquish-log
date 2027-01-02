// 방문자 참여 기능(투표·댓글·AI 대결)이 함께 쓰는 서버 코드.
// D1 데이터베이스가 Pages 프로젝트에 "DB"라는 이름으로 연결돼 있어야 동작한다.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS votes (
    topic TEXT NOT NULL, visitor TEXT NOT NULL, choice TEXT NOT NULL, created_at INTEGER NOT NULL,
    PRIMARY KEY (topic, visitor))`,
  `CREATE INDEX IF NOT EXISTS votes_visitor ON votes (visitor)`,
  `CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT, page TEXT NOT NULL, visitor TEXT NOT NULL,
    nickname TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS comments_page ON comments (page, status, id)`,
  `CREATE INDEX IF NOT EXISTS comments_visitor ON comments (visitor)`,
  `CREATE INDEX IF NOT EXISTS comments_status ON comments (status, id)`,
  `CREATE TABLE IF NOT EXISTS entries (
    visitor TEXT PRIMARY KEY, nickname TEXT NOT NULL UNIQUE, picks TEXT NOT NULL,
    ai_index REAL NOT NULL, started_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS entries_started ON entries (started_at)`,
  `CREATE TABLE IF NOT EXISTS quotes (code TEXT PRIMARY KEY, name TEXT NOT NULL, price REAL NOT NULL, updated_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, day TEXT NOT NULL, n INTEGER NOT NULL)`
];

let schemaReady = false;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function json(data, init = {}) {
  return Response.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init.headers || {}) }
  });
}

// 공통 오류 처리와 데이터베이스 준비를 맡는다.
export function handler(fn) {
  return async (context) => {
    try {
      const { DB, SESSION_SECRET } = context.env;
      if (!DB || !SESSION_SECRET) throw new HttpError(503, "아직 준비 중인 기능이에요.");
      if (!schemaReady) {
        await DB.batch(SCHEMA.map((sql) => DB.prepare(sql)));
        schemaReady = true;
      }
      return await fn(context, DB);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, { status: e.status });
      console.error(e);
      return json({ error: "잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요." }, { status: 500 });
    }
  };
}

export async function readBody(request) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "허용되지 않은 요청이에요.");
  if (!(request.headers.get("Content-Type") || "").startsWith("application/json")) {
    throw new HttpError(415, "잘못된 요청이에요.");
  }
  const text = await request.text();
  if (text.length > 8000) throw new HttpError(413, "내용이 너무 길어요.");
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new HttpError(400, "잘못된 요청이에요.");
  }
  if (!body || typeof body !== "object") throw new HttpError(400, "잘못된 요청이에요.");
  return body;
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hmac(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

function getCookie(request, name) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : "";
}

// 방문자 구분용 임의 쿠키. 데이터베이스에는 되돌릴 수 없는 해시만 남긴다.
export async function currentVisitor({ request, env }) {
  const id = getCookie(request, "vq_visitor");
  return /^[0-9a-f-]{36}$/.test(id) ? hmac(env.SESSION_SECRET, "visitor:" + id) : null;
}

export async function ensureVisitor(context) {
  const known = await currentVisitor(context);
  if (known) return { visitor: known, headers: {} };
  const id = crypto.randomUUID();
  return {
    visitor: await hmac(context.env.SESSION_SECRET, "visitor:" + id),
    headers: { "Set-Cookie": `vq_visitor=${id}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000` }
  };
}

export const clearVisitorCookie = "vq_visitor=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";

// 같은 접속 주소의 하루 횟수 제한. 주소는 저장하지 않고 날짜가 섞인 해시만 하루 동안 둔다.
export async function limit({ request, env }, DB, action, max) {
  const day = new Date().toISOString().slice(0, 10);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = await hmac(env.SESSION_SECRET, `limit:${action}:${day}:${ip}`);
  const [, res] = await DB.batch([
    DB.prepare("DELETE FROM limits WHERE day < ?").bind(day),
    DB.prepare("INSERT INTO limits (key, day, n) VALUES (?, ?, 1) ON CONFLICT (key) DO UPDATE SET n = n + 1 RETURNING n").bind(key, day)
  ]);
  if (res.results[0].n > max) throw new HttpError(429, "오늘은 여기까지예요. 내일 다시 참여해 주세요.");
}

// /api/login 이 발급한 관리자 쿠키를 확인한다.
export async function requireAdmin({ request, env }) {
  const [payload, sig] = decodeURIComponent(getCookie(request, "vq_session")).split(".");
  if (payload && sig && sig === (await hmac(env.SESSION_SECRET, payload))) {
    try {
      const data = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
      if (data.sub === "admin" && data.exp > Date.now()) return;
    } catch {
      // 아래에서 로그인 필요로 처리
    }
  }
  throw new HttpError(401, "관리자 로그인이 필요해요.");
}

export async function siteData({ request, env }, path) {
  const res = await env.ASSETS.fetch(new URL("/data/" + path, request.url));
  if (!res.ok) throw new HttpError(502, "기록을 불러오지 못했어요.");
  return res.json();
}

const RESERVED = /신창민|관리자|운영자|vanquish|admin|^ai$/i;

export function cleanNickname(value) {
  const name = String(value ?? "").normalize("NFKC").replace(/[\p{C}\s]+/gu, " ").trim();
  if (name.length < 2 || name.length > 12) throw new HttpError(400, "별명은 2~12자로 적어 주세요.");
  if (!/^[\p{L}\p{N} _-]+$/u.test(name)) throw new HttpError(400, "별명에는 글자와 숫자만 쓸 수 있어요.");
  if (RESERVED.test(name.replace(/[ _-]/g, ""))) throw new HttpError(400, "쓸 수 없는 별명이에요.");
  return name;
}

export const CODE = /^\d[0-9A-Z]{5}$/;

export async function fetchQuote(code, cacheTtl = 30) {
  try {
    const res = await fetch(`https://m.stock.naver.com/api/stock/${code}/basic`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)", "Accept": "application/json" },
      cf: { cacheTtl, cacheEverything: true }
    });
    if (!res.ok) return null;
    const q = await res.json();
    const price = parseInt(String(q.closePrice || "0").replace(/,/g, ""), 10);
    if (!(price > 0)) return null;
    return { code, name: String(q.stockName || code).slice(0, 40), price };
  } catch {
    return null;
  }
}

const MAX_REFRESH = 25; // 무료 요금제의 요청당 외부 호출 한도(50회) 안에 머문다.

// 시세를 가져온다. maxAge(밀리초)보다 오래된 것만 다시 조회해 저장한다.
export async function getQuotes(DB, codes, maxAge) {
  const now = Date.now();
  const { results } = await DB.prepare(
    "SELECT code, name, price, updated_at FROM quotes WHERE code IN (SELECT value FROM json_each(?))"
  ).bind(JSON.stringify(codes)).all();
  const quotes = new Map(results.map((q) => [q.code, q]));
  const age = (code) => now - (quotes.get(code)?.updated_at ?? 0);
  const stale = codes.filter((c) => age(c) > maxAge).sort((a, b) => age(b) - age(a)).slice(0, MAX_REFRESH);
  const fresh = (await Promise.all(stale.map((c) => fetchQuote(c)))).filter(Boolean);
  if (fresh.length) {
    await DB.batch(fresh.map((q) => DB.prepare(
      "INSERT OR REPLACE INTO quotes (code, name, price, updated_at) VALUES (?, ?, ?, ?)"
    ).bind(q.code, q.name, q.price, now)));
    fresh.forEach((q) => quotes.set(q.code, { ...q, updated_at: now }));
  }
  return quotes;
}
