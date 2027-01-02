// 새 글을 RSS로 내보낸다. 새 기록과 추천주식이 올라오면 자동으로 반영된다.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PAGE = /^[\w-]+\.html$/; // 전용 화면이 있는 기록은 그 화면으로 보낸다.
const pubDate = (d) => new Date(`${d}T09:00:00+09:00`).toUTCString();

export async function onRequestGet({ request, env }) {
  const origin = new URL(request.url).origin;
  const load = async (path) => (await env.ASSETS.fetch(new URL(path, request.url))).json();
  const [journal, picks] = await Promise.all([load("/data/journal.json"), load("/data/daily-picks/index.json")]);
  const items = [
    ...(journal.entries || []).map((e) => ({
      date: e.date, title: e.title, text: e.summary, link: `${origin}/${PAGE.test(e.href || "") ? e.href : `journal-detail.html?id=${encodeURIComponent(e.id)}`}`
    })),
    ...(picks.dates || []).map((d) => ({
      date: d, title: `${d} AI 추천주식`, text: "AI 참고 리서치예요. 투자 권유가 아니에요.", link: `${origin}/invest.html?d=${d}#picks`
    }))
  ].filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.date)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>Vanquish Log</title><link>${origin}/</link><description>신창민 × AI 기록과 투자 실험</description><language>ko</language>
${items.map((i) => `<item><title>${esc(i.title)}</title><link>${esc(i.link)}</link><guid>${esc(i.link)}</guid><pubDate>${pubDate(i.date)}</pubDate><description>${esc(i.text)}</description></item>`).join("\n")}
</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=600" } });
}
