// 유튜브 채널 '하루를 여는 30분' 최신 영상
const CHANNEL = "UCNh5R1YTYWN45EiqZ0FscwQ";
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

export async function onRequestGet() {
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`, { cf: { cacheTtl: 1800, cacheEverything: true } });
    if (!res.ok) throw new Error("rss " + res.status);
    const xml = await res.text();
    const items = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
      id: e.match(/<yt:videoId>([\w-]{11})</)?.[1],
      title: unescape(e.match(/<title>([^<]*)</)?.[1] || ""),
      date: e.match(/<published>(\d{4}-\d{2}-\d{2})/)?.[1] || ""
    })).filter((v) => v.id);
    return Response.json({ items }, { headers: { "Cache-Control": "public, max-age=1800" } });
  } catch {
    return Response.json({ items: [] });
  }
}
