import { HttpError, handler, json, readBody, requireAdmin } from "../../_lib/community.js";

export const onRequestGet = handler(async (context, DB) => {
  await requireAdmin(context);
  const { results } = await DB.prepare(
    "SELECT id, page, nickname, body, status, created_at AS createdAt FROM comments ORDER BY status = 'pending' DESC, id DESC LIMIT 200"
  ).all();
  return json({ comments: results });
});

export const onRequestPost = handler(async (context, DB) => {
  await requireAdmin(context);
  const { id, action } = await readBody(context.request);
  const sql = {
    approve: "UPDATE comments SET status = 'approved' WHERE id = ?",
    hide: "UPDATE comments SET status = 'hidden' WHERE id = ?",
    delete: "DELETE FROM comments WHERE id = ?"
  }[action];
  if (!sql) throw new HttpError(400, "잘못된 요청이에요.");
  const res = await DB.prepare(sql).bind(Number(id) || 0).run();
  if (!res.meta.changes) throw new HttpError(404, "댓글을 찾지 못했어요.");
  return json({ ok: true });
});
