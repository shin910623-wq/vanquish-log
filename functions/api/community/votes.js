import { HttpError, currentVisitor, ensureVisitor, handler, json, limit, readBody, siteData } from "../../_lib/community.js";

async function latestPicks(context) {
  const index = await siteData(context, "daily-picks/index.json");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(index.latest || "")) return { date: null, items: [] };
  const data = await siteData(context, `daily-picks/${index.latest}.json`);
  return {
    date: index.latest,
    items: (data.items || []).map(({ ticker, name, market, theme }) => ({ ticker, name, market, theme }))
  };
}

const topicOf = (date, ticker) => `pick:${date}:${ticker}`;

export const onRequestGet = handler(async (context, DB) => {
  const { date, items } = await latestPicks(context);
  const prefix = topicOf(date, "");
  const visitor = await currentVisitor(context);
  const [counts, mine] = await DB.batch([
    DB.prepare("SELECT topic, choice, COUNT(*) AS n FROM votes WHERE topic >= ? AND topic < ? GROUP BY topic, choice").bind(prefix, prefix + "~"),
    DB.prepare("SELECT topic, choice FROM votes WHERE visitor = ? AND topic >= ? AND topic < ?").bind(visitor || "", prefix, prefix + "~")
  ]);
  const byTopic = {};
  counts.results.forEach((r) => { (byTopic[r.topic] ||= {})[r.choice] = r.n; });
  const myChoice = Object.fromEntries(mine.results.map((r) => [r.topic, r.choice]));
  return json({
    date,
    items: items.map((it) => {
      const topic = topicOf(date, it.ticker);
      return { ...it, up: byTopic[topic]?.up || 0, down: byTopic[topic]?.down || 0, mine: myChoice[topic] || null };
    })
  });
});

export const onRequestPost = handler(async (context, DB) => {
  const body = await readBody(context.request);
  if (body.choice !== "up" && body.choice !== "down") throw new HttpError(400, "잘못된 요청이에요.");
  const { date, items } = await latestPicks(context);
  if (body.date !== date) throw new HttpError(409, "새 종목이 올라왔어요. 화면을 새로고침해 주세요.");
  if (!items.some((it) => it.ticker === body.ticker)) throw new HttpError(400, "투표할 수 없는 종목이에요.");
  await limit(context, DB, "vote", 200);
  const { visitor, headers } = await ensureVisitor(context);
  const topic = topicOf(date, body.ticker);
  const [, counts] = await DB.batch([
    DB.prepare("INSERT INTO votes (topic, visitor, choice, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (topic, visitor) DO UPDATE SET choice = excluded.choice")
      .bind(topic, visitor, body.choice, Date.now()),
    DB.prepare("SELECT choice, COUNT(*) AS n FROM votes WHERE topic = ? GROUP BY choice").bind(topic)
  ]);
  const n = Object.fromEntries(counts.results.map((r) => [r.choice, r.n]));
  return json({ up: n.up || 0, down: n.down || 0, mine: body.choice }, { headers });
});
