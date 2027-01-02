// 주간 리포트: "AI에게 50만 원 맡기기 N주차"
//   node scripts/weekly-report.mjs generate [--force]  시세를 받아 이번 주 리포트를 만들고 페이지까지 그린다
//   node scripts/weekly-report.mjs render              저장된 data/weekly/*.json 으로 페이지만 다시 그린다
// 숫자는 전부 여기서 계산하고, comment 는 기본 문구(by: "auto")로 채운 뒤 AI가 다듬으면 by: "ai" 로 바꾼다.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://vanquish-log.pages.dev";
const SERIES = "AI에게 50만 원 맡기기";
const FIRST_SATURDAY = "2027-01-02"; // 1주차가 끝난 토요일
const START_DATE = "2026-12-30";
const DAY = 86400000;
const p = (...s) => join(ROOT, ...s);
const readJson = (f) => JSON.parse(readFileSync(f, "utf8"));
const writeJson = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + "\n");

// ---------- 계산 (네트워크 없음, 테스트 대상) ----------
const r2 = (n) => Math.round(n * 100) / 100;
const nums = (s) => (String(s ?? "").replace(/,/g, "").match(/\d+(?:\.\d+)?/g) || []).map(Number);
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export function weekOf(kstDate) {
  const dow = new Date(kstDate + "T00:00:00Z").getUTCDay();
  const saturday = addDays(kstDate, -((dow + 1) % 7));
  return { week: Math.round((Date.parse(saturday) - Date.parse(FIRST_SATURDAY)) / (7 * DAY)) + 1, saturday, weekend: dow === 0 || dow === 6 };
}

export function holdings(paper) {
  const map = {};
  for (const s of paper.signals || []) {
    if (!String(s.fillStatus || "").includes("체결 완료")) continue;
    const btc = s.marketKey === "btc";
    const key = btc ? "BTC" : (String(s.asset).match(/\d{6}/) || [])[0];
    const price = Number(s.fillPriceKrw);
    if (!key || !(price > 0)) throw new Error("체결 기록을 해석할 수 없음: " + s.id);
    const raw = Number(s.amountKrw) / price;
    const qty = btc ? raw : Math.max(1, Math.round(raw));
    const h = (map[key] ||= { key, name: btc ? "비트코인" : String(s.asset).replace(/\s*\(.*$/, ""), qty: 0, costKrw: 0 });
    if (/매도|익절|손절|청산/.test(s.action)) {
      h.costKrw *= Math.max(0, 1 - qty / h.qty);
      h.qty -= qty;
    } else {
      h.qty += qty;
      h.costKrw += qty * price;
    }
  }
  return Object.values(map).filter((h) => h.qty * (h.costKrw || 1) > 1);
}

export function buildReport({ week, saturday, asOf, paper, picksByDate, quotes, market, prev }) {
  const to = asOf.slice(0, 10);
  const from = prev ? addDays(prev.to, 1) : START_DATE;

  const base = (paper.deposits || []).reduce((a, d) => a + Number(d.amountKrw) * (d.type === "출금" ? -1 : 1), 0);
  const held = holdings(paper).map((h) => {
    const price = quotes[h.key];
    if (!(price > 0)) throw new Error("보유 자산 시세 없음: " + h.name);
    const value = Math.round(h.qty * price);
    return { name: h.name, priceKrw: price, valueKrw: value, changePct: r2((h.qty * price / h.costKrw - 1) * 100) };
  });
  const cashKrw = Number(paper.state.cashKrw);
  const evalKrw = held.reduce((a, h) => a + h.valueKrw, 0) + cashKrw;
  const recorded = Number(paper.state.evalKrw);
  if (Math.abs(evalKrw / recorded - 1) > 0.15) throw new Error(`계산한 평가액 ${evalKrw}이 기록 ${recorded}과 너무 다름`);
  // 주중에 입금이 있으면 그만큼을 뺀 변동만 성적으로 본다.
  const prevEval = prev ? prev.paper.evalKrw + (base - prev.paper.baseKrw) : base;
  const inWeek = (ts) => String(ts).slice(0, 10) >= from && String(ts).slice(0, 10) <= to;
  const trades = (paper.signals || [])
    .filter((s) => inWeek(s.ts) && String(s.fillStatus || "").includes("체결 완료"))
    .map((s) => ({ date: s.ts.slice(0, 10), asset: s.marketKey === "btc" ? "비트코인" : String(s.asset).replace(/\s*\(.*$/, ""), action: String(s.action).replace(/\s*\(.*$/, ""), amountKrw: Number(s.amountKrw) }));

  const rows = [];
  const picksTotal = Object.values(picksByDate).reduce((a, l) => a + l.length, 0);
  for (const [date, items] of Object.entries(picksByDate)) {
    for (const it of items) {
      const cur = quotes[it.ticker], ref = Number(it.entryRefPrice);
      if (!(cur > 0) || !(ref > 0)) continue;
      const before = date < from && prev?.quotes?.[it.ticker] > 0 ? prev.quotes[it.ticker] : ref;
      const target = nums(it.targetRange)[0], stop = nums(it.stopRef)[0];
      rows.push({
        date, ticker: it.ticker, name: it.name, market: it.market, horizon: it.horizon,
        totalPct: r2((cur / ref - 1) * 100), weekPct: r2((cur / before - 1) * 100),
        status: target && cur >= target ? "목표 도달" : stop && cur <= stop ? "손절선 아래" : "진행 중"
      });
    }
  }
  if (picksTotal && rows.length < picksTotal * 0.8) throw new Error(`추천주 시세 부족: ${rows.length}/${picksTotal}`);
  const ranked = [...rows].sort((a, b) => b.totalPct - a.totalPct);
  const uniq = (list) => list.filter((x, i) => list.findIndex((y) => y.ticker === x.ticker) === i).slice(0, 3);
  const avg = (list, k) => (list.length ? r2(mean(list.map((x) => x[k]))) : null);

  const report = {
    week, title: `${SERIES} ${week}주차`, saturday, from, to, asOf,
    paper: {
      baseKrw: base, evalKrw, cashKrw,
      weekDeltaKrw: evalKrw - prevEval, weekPct: r2((evalKrw / prevEval - 1) * 100),
      totalDeltaKrw: evalKrw - base, totalPct: r2((evalKrw / base - 1) * 100),
      halted: !!paper.state.halted, holdings: held, trades
    },
    picks: {
      total: picksTotal, priced: rows.length, newCount: Object.entries(picksByDate).filter(([d]) => d >= from && d <= to).reduce((a, [, l]) => a + l.length, 0),
      avgPct: avg(rows, "totalPct"), weekAvgPct: avg(rows, "weekPct"),
      up: rows.filter((x) => x.totalPct > 0).length, down: rows.filter((x) => x.totalPct < 0).length,
      hitTarget: rows.filter((x) => x.status === "목표 도달").length, hitStop: rows.filter((x) => x.status === "손절선 아래").length,
      byHorizon: ["단기", "스윙", "장기"].map((h) => ({ horizon: h, count: rows.filter((x) => x.horizon === h).length, avgPct: avg(rows.filter((x) => x.horizon === h), "totalPct") })).filter((x) => x.count),
      best: uniq(ranked.filter((x) => x.totalPct > 0)), worst: uniq(ranked.filter((x) => x.totalPct < 0).reverse())
    },
    market, quotes
  };
  report.comment = autoComment(report);
  return report;
}

const won = (n) => Math.round(n).toLocaleString("ko-KR") + "원";
const swon = (n) => (n > 0 ? "+" : "") + won(n);
const pct = (n) => (n == null ? "집계 전" : (n > 0 ? "+" : "") + n.toFixed(2) + "%");
const md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
const cls = (n) => (n > 0 ? "up" : n < 0 ? "down" : "");

export function autoComment(r) {
  const a = r.paper, k = r.picks;
  const word = a.weekDeltaKrw > 0 ? "늘었어요" : a.weekDeltaKrw < 0 ? "줄었어요" : "그대로예요";
  const top = [...a.holdings].sort((x, y) => Math.abs(y.changePct) - Math.abs(x.changePct))[0];
  const did = a.trades.length ? `가상 계좌에서 ${[...new Set(a.trades.map((t) => t.asset))].join(", ")} 거래 ${a.trades.length}건을 했어요.` : "가상 계좌는 새 거래 없이 지켜봤어요.";
  const headline = a.weekDeltaKrw ? `이번 주 가상 계좌가 ${won(Math.abs(a.weekDeltaKrw))} ${word}` : "이번 주 가상 계좌는 그대로예요";
  const body = [`${did} 평가액은 ${won(a.evalKrw)}, 시작 금액 대비 ${pct(a.totalPct)}예요.`];
  if (top) body.push(`보유 자산 중 가장 크게 움직인 건 ${top.name}이고, 산 가격 대비 ${pct(top.changePct)}예요. 현금은 ${won(a.cashKrw)} 남아 있어요.`);
  if (k.priced) body.push(`지금까지의 추천주 ${k.priced}건은 평균 ${pct(k.avgPct)}예요. 오른 종목이 ${k.up}건, 내린 종목이 ${k.down}건, 그대로인 종목이 ${k.priced - k.up - k.down}건이에요.`);
  const learned = k.hitStop ? `추천주 ${k.hitStop}건이 손절선 아래로 내려갔어요.` : k.hitTarget ? `추천주 ${k.hitTarget}건이 목표 가격에 닿았어요.` : "아직 결과를 말하기엔 일러서 기록을 더 쌓아요.";
  return { by: "auto", headline, body, did, learned };
}

// ---------- 시세 ----------
async function get(url) {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; VanquishLog/1.0)", Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.json();
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * (i + 1)));
    }
  }
}
async function yahoo(symbol) {
  const r = (await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1mo`)).chart.result[0];
  const closes = r.timestamp
    .map((t, i) => ({ date: new Date((t + r.meta.gmtoffset) * 1000).toISOString().slice(0, 10), close: r.indicators.quote[0].close[i] }))
    .filter((x) => x.close > 0);
  return { price: r.meta.regularMarketPrice, closes };
}
async function krPrice(code) {
  try {
    const price = nums((await get(`https://m.stock.naver.com/api/stock/${code}/basic`)).closePrice)[0];
    if (price > 0) return price;
  } catch (e) { console.warn("네이버 시세 실패, 야후로 대체:", e.message); }
  for (const s of [".KS", ".KQ"]) { try { return Math.round((await yahoo(code + s)).price); } catch { /* 다음 시장 */ } }
  return null;
}
async function btc(baseDate) {
  try {
    const days = await get("https://api.upbit.com/v1/candles/days?market=KRW-BTC&count=14");
    return { price: days[0].trade_price, base: days.find((d) => d.candle_date_time_kst.slice(0, 10) <= baseDate)?.trade_price };
  } catch (e) {
    console.warn("업비트 시세 실패, 야후로 대체:", e.message);
    const y = await yahoo("BTC-KRW");
    return { price: Math.round(y.price), base: y.closes.filter((c) => c.date <= baseDate).at(-1)?.close };
  }
}

async function generate(force) {
  const asOf = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 19) + "+09:00";
  const { week, saturday, weekend } = weekOf(asOf.slice(0, 10));
  if (!weekend && !force) return console.log("주말에만 만듭니다. 지금 만들려면 --force");
  const file = p("data/weekly", `${week}.json`);
  if (existsSync(file) && !force) return console.log(`${week}주차 리포트가 이미 있어 건너뜁니다.`);

  const paper = readJson(p("data/ai-paper.json"));
  const picksByDate = {};
  for (const d of readJson(p("data/daily-picks/index.json")).dates) picksByDate[d] = readJson(p("data/daily-picks", `${d}.json`)).items || [];
  const prev = loadReports().filter((r) => r.week < week).at(-1);

  const quotes = {};
  const want = new Map();
  for (const h of holdings(paper)) if (h.key !== "BTC") want.set(h.key, "KR");
  for (const it of Object.values(picksByDate).flat()) want.set(it.ticker, it.market);
  const queue = [...want];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let job; (job = queue.shift()); ) {
      const [t, m] = job;
      try { const v = m === "US" ? (await yahoo(t.replace(".", "-"))).price : await krPrice(t); if (v > 0) quotes[t] = v; }
      catch (e) { console.warn("시세 실패", t, e.message); }
    }
  }));
  const baseDate = addDays(saturday, -8); // 지난주 금요일
  const coin = await btc(baseDate);
  quotes.BTC = coin.price;
  const market = [];
  for (const [name, sym] of [["코스피", "^KS11"], ["S&P 500", "^GSPC"]]) {
    try { const y = await yahoo(sym); market.push({ name, weekPct: r2((y.closes.at(-1).close / y.closes.filter((c) => c.date <= baseDate).at(-1).close - 1) * 100) }); }
    catch (e) { console.warn("지수 실패", name, e.message); }
  }
  if (coin.base) market.push({ name: "비트코인", weekPct: r2((coin.price / coin.base - 1) * 100) });

  const report = buildReport({ week, saturday, asOf, paper, picksByDate, quotes, market, prev });
  mkdirSync(p("data/weekly"), { recursive: true });
  writeJson(file, report);
  console.log(`${week}주차 리포트 생성: ${won(report.paper.evalKrw)} (${pct(report.paper.totalPct)})`);
  render();
}

// ---------- 페이지 ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const loadReports = () => (existsSync(p("data/weekly")) ? readdirSync(p("data/weekly")) : [])
  .filter((f) => /^\d+\.json$/.test(f)).map((f) => readJson(p("data/weekly", f))).sort((a, b) => a.week - b.week);

// 머리말·메뉴·바닥글은 journal.html 을 그대로 따라간다. 메뉴가 바뀌면 다음 실행 때 같이 바뀐다.
function page({ title, desc, path, main, noindex }) {
  const t = readFileSync(p("journal.html"), "utf8");
  const head = `  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}" />
  ${noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${SITE}/${path}" />`}
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="${SITE}/${path}" />
`;
  const out = t
    .replace(/[ \t]*<title>[\s\S]*?<\/title>\r?\n?/, "")
    .replace(/[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>\r?\n?/g, "")
    .replace(/[ \t]*<meta (?:name="(?:description|robots|twitter:title|twitter:description)"|property="og:(?:title|description|type|url)")[^>]*>\r?\n?/g, "")
    .replace(/[ \t]*<link rel="canonical"[^>]*>\r?\n?/g, "")
    .replace(/(<meta name="viewport"[^>]*>\r?\n)/, (m) => m + head)
    .replace(/<main[\s\S]*?<\/main>/, () => `<main class="wrap">\n${main}\n  </main>`);
  if (!out.includes(head) || !out.includes(main)) throw new Error("journal.html 틀이 바뀌어 주간 페이지를 만들 수 없음");
  return out;
}

const kpi = (label, value, sub, c = "") => `<div class="card"><div class="kpi-label">${esc(label)}</div><div class="kpi-value ${c}">${esc(value)}</div><div class="kpi-sub">${esc(sub)}</div></div>`;
const row = (name, sub, value, c) => `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">${esc(name)}</span><span class="clean-row-sub">${esc(sub)}</span></div><strong class="${c}" style="white-space:nowrap;font-variant-numeric:tabular-nums;">${esc(value)}</strong></div>`;
const section = (title, inner, note = "") => `    <div class="section-head"><h2>${esc(title)}</h2>${note ? `<span class="kpi-sub">${esc(note)}</span>` : ""}</div>\n    ${inner}`;
const list = (rows) => `<div class="clean-list">${rows.join("")}</div>`;
const DISCLAIMER = "실제 돈이 아닌 가상투자 기록이고, 투자 권유가 아니에요. 추천주 등락에는 환율·수수료·세금을 넣지 않았어요.";
const period = (r) => `${md(r.from)}~${md(r.to)}`;

// 음악을 끊지 않는 화면 이동(music-player.js)은 main 밖의 인라인 스크립트만 실행하므로 body 끝에 넣는다.
const COMMENTS = `<script>(function(){if(!document.querySelector('link[href^="community.css"]')){var l=document.createElement("link");l.rel="stylesheet";l.href="community.css?v=1";document.head.appendChild(l);}var s=document.createElement("script");s.src="comments.js?v=1";document.body.appendChild(s);})();</script>\n`;

function reportPage(r, all) {
  const a = r.paper, k = r.picks, c = r.comment;
  const prev = all.find((x) => x.week === r.week - 1), next = all.find((x) => x.week === r.week + 1);
  const pickRow = (x) => row(x.name, `${x.horizon} · ${md(x.date)} 추천 · ${x.status}`, pct(x.totalPct), cls(x.totalPct));
  const main = [
    `    <section class="hero">
      <div class="status-pill"><span class="status-dot"></span>${esc(period(r))}</div>
      <h1>${esc(r.title)}</h1>
      <p style="font-size:1.05rem;font-weight:700;color:var(--ink);">${esc(c.headline)}</p>
      <div class="meta-note">${esc(r.asOf.slice(0, 16).replace("T", " "))} 시세 기준 · 주식은 마지막 거래일 종가</div>
    </section>`,
    `    <section class="grid-2">
      ${kpi("가상 계좌 평가액", won(a.evalKrw), `시작 ${won(a.baseKrw)} 대비 ${swon(a.totalDeltaKrw)} (${pct(a.totalPct)})`)}
      ${kpi("이번 주 변동", swon(a.weekDeltaKrw), pct(a.weekPct), cls(a.weekDeltaKrw))}
      ${kpi("추천주 평균 등락", pct(k.avgPct), `추천 뒤 누적 · 시세 확인 ${k.priced}/${k.total}건`, cls(k.avgPct))}
      ${kpi("추천주 오름 / 내림", `${k.up} / ${k.down}`, `그대로 ${k.priced - k.up - k.down}건 · 목표 도달 ${k.hitTarget}건 · 손절선 아래 ${k.hitStop}건`)}
    </section>`,
    section(c.by === "ai" ? "AI의 한 주 정리" : "한 주 정리", `<div class="card">${c.body.map((t) => `<p style="margin:0 0 12px;line-height:1.75;">${esc(t)}</p>`).join("")}<p style="margin:0;line-height:1.75;color:var(--ink-dim);"><strong>이번 주에 남은 것</strong> ${esc(c.learned)}</p></div>`),
    section("AI가 들고 있는 것", list([...a.holdings.map((h) => row(h.name, `평가 ${won(h.valueKrw)} · 산 가격 대비`, pct(h.changePct), cls(h.changePct))), row("현금", "아직 투자하지 않은 돈", won(a.cashKrw), "")])),
    section("이번 주 거래", a.trades.length ? list(a.trades.map((t) => row(t.asset, `${md(t.date)} · ${t.action}`, won(t.amountKrw), ""))) : `<div class="card kpi-sub">이번 주에는 새 거래가 없었어요.</div>`),
    k.best.length ? section("많이 오른 추천주", list(k.best.map(pickRow)), "추천가 대비") : "",
    k.worst.length ? section("많이 내린 추천주", list(k.worst.map(pickRow)), "추천가 대비") : "",
    k.byHorizon.length ? section("투자 기간별 추천주 평균", list(k.byHorizon.map((h) => row(h.horizon, `${h.count}건`, pct(h.avgPct), cls(h.avgPct))))) : "",
    r.market.length ? section("이번 주 시장", list(r.market.map((m) => row(m.name, "지난주 금요일 대비", pct(m.weekPct), cls(m.weekPct))))) : "",
    `    <p class="meta-note" style="margin:22px 0 14px;">${DISCLAIMER}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:28px;">
      ${prev ? `<a class="btn" href="weekly-${prev.week}.html">← ${prev.week}주차</a>` : ""}${next ? `<a class="btn" href="weekly-${next.week}.html">${next.week}주차 →</a>` : ""}<a class="btn" href="weekly.html">전체 회차</a><a class="btn" href="invest.html#ai">실시간 가상투자</a>
    </div>
    <section class="detail-comments" data-comments="journal:weekly-${r.week}" style="padding:0;margin-bottom:28px;"></section>`
  ].filter(Boolean).join("\n\n");
  return page({ title: `${r.title}: ${c.headline} | Vanquish Log`, desc: `${period(r)} AI 가상투자 평가액 ${won(a.evalKrw)}(${pct(a.totalPct)}), 추천주 평균 ${pct(k.avgPct)}. 수익도 손실도 그대로 남기는 주간 기록.`, path: `weekly-${r.week}`, main }).replace("</body>", () => COMMENTS + "</body>");
}

function listPage(all) {
  const main = `    <section class="hero">
      <div class="status-pill"><span class="status-dot"></span>매주 토요일</div>
      <h1>${SERIES}</h1>
      <p>AI가 가상의 50만 원을 굴린 결과와 추천주 성적을 매주 정리해요. 수익도 손실도 빼지 않고 남깁니다.</p>
    </section>
    <section class="timeline" style="margin-bottom:18px;">
${[...all].reverse().map((r) => `      <a class="tl-item" href="weekly-${r.week}.html" style="display:block;text-decoration:none;color:inherit;">
        <div class="badges"><span class="badge plan">${r.week}주차</span><span class="badge">${esc(period(r))}</span></div>
        <h2 class="item-title">${esc(r.comment.headline)}</h2>
        <p class="item-desc">가상 계좌 ${won(r.paper.evalKrw)} (<span class="${cls(r.paper.totalPct)}">${pct(r.paper.totalPct)}</span>) · 추천주 평균 <span class="${cls(r.picks.avgPct)}">${pct(r.picks.avgPct)}</span></p>
      </a>`).join("\n") || `      <div class="card kpi-sub">첫 리포트를 준비하고 있어요.</div>`}
    </section>
    <p class="meta-note" style="margin-bottom:28px;">${DISCLAIMER}</p>`;
  return page({ title: `${SERIES} 주간 기록 | Vanquish Log`, desc: "AI가 가상의 50만 원을 굴린 결과와 추천주 성적을 매주 공개합니다.", path: "weekly", main });
}

// 네이버 블로그·유튜브에 올릴 글. 전체 내용은 사이트에서 보도록 요약만 담는다.
export function shareTexts(r) {
  const a = r.paper, k = r.picks, c = r.comment, url = `${SITE}/weekly-${r.week}`;
  const names = (l) => l.map((x) => `${x.name} ${pct(x.totalPct)}`).join(", ");
  const picks = [k.best.length && `많이 오른 종목: ${names(k.best)}`, k.worst.length && `많이 내린 종목: ${names(k.worst)}`].filter(Boolean);
  const note = "※ 실제 돈이 아닌 가상투자 기록이며 투자 권유가 아닙니다.";
  return [
    ["네이버 블로그 제목", `${r.title}, ${c.headline}`],
    ["네이버 블로그 본문", [`AI에게 가상의 50만 원을 맡기고 결과를 매주 공개하고 있어요. ${period(r)} 기록입니다.`, `■ 이번 주 결과\n평가액 ${won(a.evalKrw)}\n이번 주 ${swon(a.weekDeltaKrw)} (${pct(a.weekPct)})\n시작 대비 ${swon(a.totalDeltaKrw)} (${pct(a.totalPct)})`, `■ 한 주 정리\n${c.body[0]}\n${c.learned}`, `■ AI 추천주 성적\n${k.priced}건 평균 ${pct(k.avgPct)}, 오름 ${k.up}건 / 내림 ${k.down}건 / 그대로 ${k.priced - k.up - k.down}건${picks.length ? "\n" + picks.join("\n") : ""}`, `보유 내역과 전체 기록은 여기서 볼 수 있어요.\n${url}`, note, "#AI투자 #가상투자 #비트코인 #ETF #투자기록"].join("\n\n")],
    ["유튜브 제목", `${r.title} | 결과는 ${pct(a.totalPct)}`],
    ["유튜브 설명", `${period(r)} AI 가상투자 결과입니다.\n평가액 ${won(a.evalKrw)} (시작 대비 ${pct(a.totalPct)})\n추천주 ${k.priced}건 평균 ${pct(k.avgPct)}\n\n전체 기록: ${url}\n\n${note}\n\n#AI투자 #가상투자 #shorts`],
    ["쇼츠 대본 (40초 안팎)", [`AI에게 50만 원을 맡기면 어떻게 될까요? ${r.week}주차 결과입니다.`, `지금 평가액은 ${won(a.evalKrw)}. 시작할 때보다 ${won(Math.abs(a.totalDeltaKrw))} ${a.totalDeltaKrw < 0 ? "줄었습니다" : "늘었습니다"}.`, a.holdings.length ? `AI가 들고 있는 건 ${a.holdings.map((h) => `${h.name} ${pct(h.changePct)}`).join(", ")}. 나머지는 현금입니다.` : "지금은 전부 현금입니다.", `AI가 고른 추천주는 평균 ${pct(k.avgPct)}.${k.best[0] ? ` 가장 많이 오른 종목은 ${k.best[0].name}입니다.` : ""}${k.worst[0] ? ` 가장 많이 내린 종목은 ${k.worst[0].name}입니다.` : ""}`, "실제 돈이 아닌 가상투자이고, 투자 권유가 아닙니다.", "전체 기록은 설명란 링크에 있습니다. 다음 주에 또 공개할게요."].join("\n\n")]
  ];
}

function sharePage(r) {
  const main = `    <section class="hero">
      <div class="status-pill"><span class="status-dot"></span>${r.week}주차 · ${esc(period(r))}</div>
      <h1>블로그·유튜브에 올릴 글</h1>
      <p>복사해서 바로 붙여 넣으면 돼요. 매주 새 리포트가 나오면 내용이 바뀝니다.</p>
    </section>
${shareTexts(r).map(([label, text]) => `    <section class="card" style="margin-bottom:12px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;"><strong>${esc(label)}</strong><button class="btn" type="button" data-copy style="min-height:44px;">복사</button></div>
      <textarea readonly aria-label="${esc(label)}" rows="${label.includes("제목") ? 2 : 11}" style="width:100%;box-sizing:border-box;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--bg-elev);color:var(--ink);font:inherit;font-size:0.9rem;line-height:1.6;resize:vertical;">\n${esc(text)}</textarea>
    </section>`).join("\n")}`;
  const script = `<script>document.addEventListener("click",function(e){var b=e.target.closest("[data-copy]");if(!b)return;var t=b.closest("section").querySelector("textarea");function done(ok){b.textContent=ok?"복사했어요":"길게 눌러 복사해 주세요";setTimeout(function(){b.textContent="복사";},2000);}function old(){t.focus();t.select();try{done(document.execCommand("copy"));}catch(x){done(false);}}if(navigator.clipboard)navigator.clipboard.writeText(t.value).then(function(){done(true);},old);else old();});</script>\n`;
  return page({ title: "블로그·유튜브에 올릴 글 | Vanquish Log", desc: "이번 주 리포트 요약글", path: "weekly-share", main, noindex: true }).replace("</body>", () => script + "</body>");
}

export function render() {
  const all = loadReports();
  for (const r of all) writeFileSync(p(`weekly-${r.week}.html`), reportPage(r, all));
  writeFileSync(p("weekly.html"), listPage(all));
  // 기록 목록·홈 타임라인·알림이 함께 쓰는 journal.json 에도 회차마다 한 건씩 넣는다.
  const journal = readJson(p("data/journal.json"));
  const ours = all.map((r) => ({ id: `weekly-${r.week}`, date: r.to, category: "주간리포트", title: r.title, summary: `${r.comment.headline}. ${r.comment.body[0]}`, outcome: r.comment.learned, href: `weekly-${r.week}.html` }));
  journal.entries = [...ours, ...journal.entries.filter((e) => !/^weekly-\d+$/.test(e.id))].sort((a, b) => b.date.localeCompare(a.date));
  if (ours.length && ours.at(-1).date > journal.updatedAt) journal.updatedAt = ours.at(-1).date;
  writeJson(p("data/journal.json"), journal);
  const last = all.at(-1);
  if (last) {
    writeFileSync(p("weekly-share.html"), sharePage(last));
    // 홈 화면의 "이번 주" 카드
    if (existsSync(p("data/weekly.json"))) writeJson(p("data/weekly.json"), { from: last.from, to: last.to, did: last.comment.did, result: `가상 계좌 ${won(last.paper.evalKrw)}, 시작 대비 ${pct(last.paper.totalPct)}예요.`, learned: last.comment.learned, href: `weekly-${last.week}.html` });
  }
  console.log(`페이지 ${all.length}개 회차 생성`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, flag] = process.argv.slice(2);
  if (cmd === "generate") await generate(flag === "--force");
  else if (cmd === "render") render();
  else { console.error("사용법: weekly-report.mjs generate [--force] | render"); process.exit(1); }
}
