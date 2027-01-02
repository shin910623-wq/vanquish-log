import { HttpError, cleanNickname, currentVisitor, ensureVisitor, handler, json, limit, readBody, siteData } from "../../_lib/community.js";

// 광고와 리딩방 유도 글을 막는다. 나머지는 관리자가 승인해야 공개된다.
const SPAM = /https?:|www\.|[a-z0-9-]+\.(?:com|net|org|kr|me|io|ly|gg|xyz|shop|link|site|top)\b|t\.me|오픈\s*(?:채팅|톡)|리딩\s*방|텔레그램|카톡|01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/i;

async function checkPage(context, page) {
  if (page === "play") return page;
  const id = /^journal:([\w-]{1,80})$/.exec(page || "")?.[1];
  if (id) {
    const journal = await siteData(context, "journal.json");
    if ((journal.entries || []).some((e) => e.id === id)) return page;
  }
  throw new HttpError(404, "댓글을 쓸 수 없는 글이에요.");
}

export const onRequestGet = handler(async (context, DB) => {
  const page = new URL(context.request.url).searchParams.get("page") || "";
  const visitor = (await currentVisitor(context)) || "";
  const { results } = await DB.prepare(
    `SELECT id, nickname, body, status, created_at, visitor = ?1 AS mine FROM comments
     WHERE page = ?2 AND (status = 'approved' OR (status = 'pending' AND visitor = ?1)) ORDER BY id DESC LIMIT 100`
  ).bind(visitor, page).all();
  return json({
    comments: results.map((c) => ({
      id: c.id, nickname: c.nickname, body: c.body, createdAt: c.created_at, mine: !!c.mine, pending: c.status === "pending"
    }))
  });
});

export const onRequestPost = handler(async (context, DB) => {
  const input = await readBody(context.request);
  if (input.website) return json({ ok: true }); // 사람에게는 보이지 않는 칸을 채운 자동 프로그램
  const nickname = cleanNickname(input.nickname);
  const body = String(input.body ?? "").normalize("NFC").replace(/[^\P{C}\n]/gu, "").replace(/\n{3,}/g, "\n\n").trim();
  if (body.length < 2 || body.length > 500) throw new HttpError(400, "댓글은 2~500자로 적어 주세요.");
  if (SPAM.test(body.normalize("NFKC"))) throw new HttpError(400, "링크, 연락처, 채팅방 안내는 올릴 수 없어요.");
  const page = await checkPage(context, input.page);
  await limit(context, DB, "comment", 20);
  const { visitor, headers } = await ensureVisitor(context);
  const waiting = await DB.prepare("SELECT COUNT(*) AS n FROM comments WHERE visitor = ? AND status = 'pending'").bind(visitor).first("n");
  if (waiting >= 5) throw new HttpError(429, "확인을 기다리는 댓글이 많아요. 공개된 뒤에 다시 적어 주세요.");
  await DB.prepare("INSERT INTO comments (page, visitor, nickname, body, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(page, visitor, nickname, body, Date.now()).run();
  return json({ ok: true }, { headers });
});

export const onRequestDelete = handler(async (context, DB) => {
  const { id } = await readBody(context.request);
  const visitor = await currentVisitor(context);
  const res = await DB.prepare("DELETE FROM comments WHERE id = ? AND visitor = ?").bind(Number(id) || 0, visitor || "").run();
  if (!res.meta.changes) throw new HttpError(404, "지울 댓글을 찾지 못했어요.");
  return json({ ok: true });
});
