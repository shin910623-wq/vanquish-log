import { readData, renderDetail } from "./_lib/detail-page.js";

export async function onRequestGet(context) {
  const response = await context.next();
  try {
    const url = new URL(context.request.url);
    const slug = url.searchParams.get("slug") || "";
    const list = await readData(context, "/data/projects.json");
    if (!Array.isArray(list)) return response;
    const item = list.find((p) => p.slug === slug);
    const page = item && {
      title: `${item.name} — 신창민 × AI 미래 준비`,
      description: item.summary,
      path: `/project?slug=${encodeURIComponent(item.slug)}`,
      heading: item.name,
      paragraphs: [item.summary, item.goal, item.detail, item.recent, item.next, item.result, item.lesson]
    };
    return renderDetail(response, page, "#project-detail", url.origin);
  } catch {
    return response;
  }
}
