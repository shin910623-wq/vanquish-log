async function verify(cookieHeader, secret) {
  const match = (cookieHeader || "").match(/(?:^|;\s*)vq_session=([^;]+)/);
  if (!match) return false;
  const parts = match[1].split(".");
  if (parts.length !== 2) return false;
  const [payload, sigHex] = parts;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const expectedBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const expectedHex = [...new Uint8Array(expectedBuf)].map((b) => b.toString(16).padStart(2, "0")).join("");

  if (expectedHex.length !== sigHex.length) return false;
  let diff = 0;
  for (let i = 0; i < expectedHex.length; i++) diff |= expectedHex.charCodeAt(i) ^ sigHex.charCodeAt(i);
  if (diff !== 0) return false;

  try {
    const data = JSON.parse(atob(payload));
    return data.sub === "admin" && Number(data.exp) > Date.now();
  } catch {
    return false;
  }
}

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.SESSION_SECRET || !env.PRIVATE_PORTFOLIO_JSON) {
    return Response.json({ error: "서버 환경변수 설정이 필요합니다." }, { status: 500 });
  }

  const ok = await verify(request.headers.get("Cookie"), env.SESSION_SECRET);
  if (!ok) {
    return Response.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  return new Response(env.PRIVATE_PORTFOLIO_JSON, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
