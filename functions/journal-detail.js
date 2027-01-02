import { readData, renderDetail } from "./_lib/detail-page.js";

export async function onRequestGet(context) {
  const response = await context.next();
  try {
    const url = new URL(context.request.url);
    const id = url.searchParams.get("id") || "";
    const journal = await readData(context, "/data/journal.json");
    if (!Array.isArray(journal?.entries)) return response;
    const entry = journal.entries.find((e) => e.id === id);
    const page = entry && {
      title: `${entry.title} — Vanquish Log`,
      description: entry.summary,
      path: `/journal-detail?id=${encodeURIComponent(entry.id)}`,
      heading: entry.title,
      paragraphs: [`${entry.date} · ${entry.category}`, entry.summary, entry.why, entry.blocked, entry.fixed, entry.outcome].filter(Boolean)
    };
    return renderDetail(response, page, "#detail", url.origin);
  } catch {
    return response;
  }
}
