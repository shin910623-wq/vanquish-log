// 로그인 시도 제한: 같은 접속 주소에서 15분에 5번까지.
// 별도 저장소 설정 없이 동작하도록 Cloudflare 캐시와 메모리에 횟수를 적습니다.
// 캐시는 데이터센터별로 따로 저장되므로 완전한 차단이 아니라 무차별 대입을 크게 늦추는 장치입니다.
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const memory = new Map();

function clientAddress(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (!ip.includes(":")) return ip;
  // IPv6는 한 사람이 /64 대역 전체를 쓸 수 있어 앞 네 묶음만 봅니다.
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const fill = ip.includes("::") ? Array(Math.max(0, 8 - left.length - right.length)).fill("0") : [];
  return [...left, ...fill, ...right].slice(0, 4).map((p) => p.replace(/^0+(?=.)/, "")).join(":");
}

function cacheKey(request, address) {
  return new Request(new URL(`/__login-limit/${encodeURIComponent(address)}`, request.url).toString());
}

async function readCache(key) {
  try {
    const hit = await caches.default.match(key);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

/** 비밀번호를 확인하기 전에 호출합니다. 막혔으면 남은 초, 아니면 0을 돌려줍니다. */
export async function takeAttempt(request) {
  const address = clientAddress(request);
  const key = cacheKey(request, address);
  const cached = await readCache(key);

  // 여기서부터 memory.set 까지는 await 가 없어 동시에 들어온 요청도 차례로 셉니다.
  const now = Date.now();
  for (const [k, v] of memory) if (v.until <= now) memory.delete(k);
  const records = [memory.get(address), cached].filter((r) => r && r.until > now);
  const current = records.sort((a, b) => b.count - a.count)[0] || { count: 0, until: now + WINDOW_MS };
  if (current.count >= MAX_ATTEMPTS) return Math.ceil((current.until - now) / 1000);

  const next = { count: current.count + 1, until: current.until };
  memory.set(address, next);
  try {
    await caches.default.put(key, new Response(JSON.stringify(next), {
      headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${Math.ceil((next.until - now) / 1000)}` }
    }));
  } catch {}
  return 0;
}

/** 로그인에 성공하면 횟수를 지웁니다. */
export async function clearAttempts(request) {
  const address = clientAddress(request);
  memory.delete(address);
  try { await caches.default.delete(cacheKey(request, address)); } catch {}
}
