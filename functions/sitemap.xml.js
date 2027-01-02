// 검색 엔진용 사이트맵. 기록과 프로젝트는 data/*.json 에서 읽어 새 글이 자동으로 들어갑니다.
const PAGES = ["/", "/invest", "/projects", "/journal", "/weekly", "/play", "/life", "/metals", "/tools"];

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

async function readJson(env, origin, path) {
  try {
    const res = await env.ASSETS.fetch(new URL(path, origin));
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

export async function onRequestGet({ request, env }) {
  const origin = new URL(request.url).origin;
  const [projects, journal] = await Promise.all([
    readJson(env, origin, "/data/projects.json"),
    readJson(env, origin, "/data/journal.json")
  ]);

  const urls = PAGES.map((loc) => ({ loc }));
  for (const p of Array.isArray(projects) ? projects : []) {
    if (p.slug) urls.push({ loc: `/project?slug=${encodeURIComponent(p.slug)}`, lastmod: p.updated });
  }
  for (const e of journal?.entries || []) {
    if (e.id) urls.push({ loc: e.href ? `/${e.href.replace(/\.html$/, "")}` : `/journal-detail?id=${encodeURIComponent(e.id)}`, lastmod: e.date });
  }

  const body = urls.map(({ loc, lastmod }) => {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(lastmod || "") ? `<lastmod>${lastmod}</lastmod>` : "";
    return `  <url><loc>${xml(origin + loc)}</loc>${date}</url>`;
  }).join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" } }
  );
}
