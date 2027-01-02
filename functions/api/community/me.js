import { clearVisitorCookie, currentVisitor, handler, json, readBody } from "../../_lib/community.js";

// 이 브라우저로 남긴 투표, 댓글, 대결 기록을 모두 지운다.
export const onRequestDelete = handler(async (context, DB) => {
  await readBody(context.request);
  const visitor = await currentVisitor(context);
  if (visitor) {
    await DB.batch(["votes", "comments", "entries"].map((t) => DB.prepare(`DELETE FROM ${t} WHERE visitor = ?`).bind(visitor)));
  }
  return json({ ok: true }, { headers: { "Set-Cookie": clearVisitorCookie } });
});
