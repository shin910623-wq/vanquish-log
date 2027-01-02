// 상세 페이지는 브라우저에서 내용을 채우기 때문에, 카카오톡 미리보기나 검색 로봇은 빈 페이지를 봅니다.
// 서버에서 제목·설명·본문을 먼저 넣어 줍니다. 화면은 기존 스크립트가 그대로 다시 그립니다.
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function readData(context, path) {
  const res = await context.env.ASSETS.fetch(new URL(path, context.request.url));
  return res.ok ? res.json() : null;
}

/** page: { title, description, path, heading, paragraphs } 또는 null(없는 글) */
export function renderDetail(response, page, mainSelector, origin) {
  if (!(response.headers.get("Content-Type") || "").includes("text/html")) return response;
  const rewriter = new HTMLRewriter();
  if (!page) {
    return rewriter
      .on("head", { element: (el) => { el.append('<meta name="robots" content="noindex" />', { html: true }); } })
      .transform(response);
  }
  const url = origin + page.path;
  const setContent = (value) => ({ element: (el) => { el.setAttribute("content", value); } });
  return rewriter
    .on("title", { element: (el) => { el.setInnerContent(page.title); } })
    .on('meta[name="description"]', setContent(page.description))
    .on('meta[property="og:title"]', setContent(page.title))
    .on('meta[property="og:description"]', setContent(page.description))
    .on('meta[property="og:type"]', setContent("article"))
    .on("head", {
      element: (el) => {
        el.append(`<link rel="canonical" href="${esc(url)}" /><meta property="og:url" content="${esc(url)}" />`, { html: true });
      }
    })
    .on(mainSelector, {
      element: (el) => {
        const body = page.paragraphs.filter(Boolean).map((p) => `<p>${esc(p)}</p>`).join("");
        el.setInnerContent(`<h1>${esc(page.heading)}</h1>${body}`, { html: true });
      }
    })
    .transform(response);
}
