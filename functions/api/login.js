import { takeAttempt, clearAttempts } from "../_lib/login-limit.js";

async function sha256Equal(a, b) {
  const enc = new TextEncoder();
  const ha = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(a)));
  const hb = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(b)));
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

async function sign(payload, secret) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.ADMIN_ID || !env.ADMIN_PASSWORD || !env.SESSION_SECRET) {
    return Response.json({ error: "서버 환경변수 설정이 필요합니다." }, { status: 500 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const waitSeconds = await takeAttempt(request);
  if (waitSeconds > 0) {
    return Response.json(
      { error: `로그인 시도가 너무 많습니다. ${Math.ceil(waitSeconds / 60)}분 뒤에 다시 시도해 주세요.` },
      { status: 429, headers: { "Retry-After": String(waitSeconds) } }
    );
  }

  const idOk = await sha256Equal(String(body.id || ""), String(env.ADMIN_ID));
  const pwOk = await sha256Equal(String(body.password || ""), String(env.ADMIN_PASSWORD));
  if (!idOk || !pwOk) {
    return Response.json({ error: "아이디 또는 비밀번호가 맞지 않습니다." }, { status: 401 });
  }

  await clearAttempts(request);

  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = btoa(JSON.stringify({ sub: "admin", exp }));
  const sig = await sign(payload, env.SESSION_SECRET);
  const token = `${payload}.${sig}`;

  return Response.json(
    { ok: true },
    {
      headers: {
        "Set-Cookie": `vq_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${60 * 60 * 24 * 7}`
      }
    }
  );
}
