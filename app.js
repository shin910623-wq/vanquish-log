(function () {
  const THEME_KEY = "vanquish_theme";
  const state = {
    portfolio: null,
    projects: [],
    journal: null,
    history: { snapshots: [] },
    calendar: { days: [] },
    calYear: 2026,
    calMonth: 12,
    groupFilter: "전체",
    projFilter: "전체",
    journalFilter: "전체",
    sortBy: "weight"
  };

  function applyTheme(t) {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(THEME_KEY, t);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.textContent = t === "light" ? "🌙" : "☀️";
      btn.setAttribute("aria-label", t === "light" ? "다크모드로 전환" : "라이트모드로 전환");
    });
  }

  function fixMenuActive(){const page=(location.pathname.split("/").pop()||"index.html");document.querySelectorAll(".menu a").forEach(a=>{const href=(a.getAttribute("href")||"").split("?")[0];a.classList.toggle("active",href===page||(page===""&&href==="index.html"));});}
  function initTheme() { fixMenuActive();
    applyTheme(localStorage.getItem(THEME_KEY) || "dark");
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      if (btn.dataset.vqThemeBound) return;
      btn.dataset.vqThemeBound = "1";
      btn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    });
  }

  function fmtSignedPct(p) {
    if (p === null || p === undefined || Number.isNaN(Number(p))) return "—";
    const v = Number(p);
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }
  function clsBySign(v) {
    if (v === null || v === undefined) return "";
    return Number(v) > 0 ? "up" : Number(v) < 0 ? "down" : "";
  }
  function esc(str) {
    return String(str || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }
  function statusClass(status) {
    if (status === "진행 중" || status === "운영 중") return "live";
    if (status === "구상" || status === "준비 중") return "plan";
    return "warn";
  }

  function renderChangelog(elId, limit) {
    const el = document.getElementById(elId);
    if (!el) return;
    const list = [...(state.history.snapshots || [])].reverse().slice(0, limit || 20);
    el.innerHTML = list.map((s) => `
      <div class="chg-item">
        <div class="chg-date">${esc(s.date)}</div>
        <div>
          <div class="chg-title">${esc(s.headline)}</div>
          <ul class="chg-list">
            ${(s.changes || []).map((c) => `<li>${esc(c)}</li>`).join("")}
          </ul>
        </div>
      </div>
    `).join("");
  }

  function renderTrendSVG(elId) {
    const el = document.getElementById(elId);
    if (!el) return;
    const pts = state.history.snapshots || [];
    if (!pts.length) return;
    const w = 640, h = 150, padX = 48, padY = 26;
    const vals = pts.map((p) => Number(p.lgWeightPct));
    const minV = Math.max(0, Math.min(...vals) - 2);
    const maxV = Math.min(100, Math.max(...vals) + 2);
    const span = Math.max(maxV - minV, 1);

    const coords = pts.map((p, i) => {
      const x = pts.length === 1 ? w / 2 : padX + (i / (pts.length - 1)) * (w - padX * 2);
      const y = padY + (1 - (Number(p.lgWeightPct) - minV) / span) * (h - padY * 2);
      return { x, y, p };
    });

    const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
    el.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${w} ${h}" aria-label="LG 계열 비중 추이">
        <line x1="${padX}" y1="${h - padY}" x2="${w - padX}" y2="${h - padY}" stroke="var(--line)" stroke-width="1"/>
        <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--line)" stroke-dasharray="3 4" stroke-width="1"/>
        ${coords.length > 1 ? `<polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="${poly}" />` : ""}
        ${coords.map((c) => `
          <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5" fill="var(--accent)" />
          <text x="${c.x.toFixed(1)}" y="${(c.y - 12).toFixed(1)}" text-anchor="middle" fill="var(--ink)" font-size="11" font-weight="700">${Number(c.p.lgWeightPct).toFixed(1)}%</text>
          <text x="${c.x.toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="var(--ink-faint)" font-size="10">${esc(c.p.date.slice(5))}</text>
        `).join("")}
      </svg>
    `;
  }

  function renderPortfolioDonut(holdings) {
    const palette = ["#4F46E5", "#6366F1", "#818CF8", "#38BDF8", "#2DD4BF", "#F59E0B", "#64748B"];
    const sorted = [...(holdings || [])].sort((a, b) => Number(b.weightPct || 0) - Number(a.weightPct || 0));
    const top = sorted.slice(0, 6);
    const restSum = Math.max(0, sorted.slice(6).reduce((acc, h) => acc + Number(h.weightPct || 0), 0));
    const slices = top.map((h, i) => ({ label: h.name, pct: Number(h.weightPct || 0), color: palette[i] }));
    if (restSum > 0.01) slices.push({ label: `기타 ${sorted.length - 6}종목`, pct: restSum, color: palette[6] });

    const r = 68, c = 2 * Math.PI * r;
    let offset = 0;
    const circles = slices.map((sl) => {
      const len = (sl.pct / 100) * c;
      const el = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${sl.color}" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 90 90)"></circle>`;
      offset += len;
      return el;
    }).join("");

    const svg = `
      <svg class="donut-svg" viewBox="0 0 180 180" aria-label="국내주식 구성 비중 도넛 차트">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="20"></circle>
        ${circles}
        <text x="90" y="84" text-anchor="middle" fill="var(--ink-faint)" font-size="11" font-weight="700">국내주식 구성</text>
        <text x="90" y="106" text-anchor="middle" fill="var(--ink)" font-size="22" font-weight="800">${sorted.length}종목</text>
      </svg>
    `;
    const legend = slices.map((sl) => `
      <div class="legend-item"><span class="legend-left"><i class="swatch" style="background:${sl.color}"></i>${esc(sl.label)}</span><strong>${sl.pct.toFixed(1)}%</strong></div>
    `).join("");
    return { svg, legend };
  }

  function projectThumbSVG(slug) {
    const map = {
      "auto-trader": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt1)"/><g stroke="#334155" stroke-width="1" opacity="0.5"><line x1="0" y1="45" x2="320" y2="45"/><line x1="0" y1="90" x2="320" y2="90"/><line x1="0" y1="135" x2="320" y2="135"/></g><polyline points="24,132 72,118 118,124 162,84 208,96 254,56 296,42" fill="none" stroke="#818cf8" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><polyline points="24,142 78,136 132,126 186,108 240,86 296,72" fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="5 5"/><rect x="24" y="20" width="96" height="22" rx="6" fill="#1e293b" stroke="#475569"/><text x="34" y="35" fill="#e2e8f0" font-size="10" font-family="monospace" font-weight="700">AUTO-TRADER</text><circle cx="296" cy="42" r="5" fill="#818cf8"/></svg>`,
      "invest-dashboard": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#111827"/><stop offset="100%" stop-color="#1e1b4b"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt2)"/><circle cx="104" cy="94" r="46" fill="none" stroke="#312e81" stroke-width="18"/><circle cx="104" cy="94" r="46" fill="none" stroke="#818cf8" stroke-width="18" stroke-dasharray="155 290" transform="rotate(-90 104 94)"/><circle cx="104" cy="94" r="46" fill="none" stroke="#38bdf8" stroke-width="18" stroke-dasharray="70 290" stroke-dashoffset="-155" transform="rotate(-90 104 94)"/><circle cx="104" cy="94" r="46" fill="none" stroke="#34d399" stroke-width="18" stroke-dasharray="45 290" stroke-dashoffset="-225" transform="rotate(-90 104 94)"/><rect x="184" y="54" width="108" height="14" rx="5" fill="#312e81"/><rect x="184" y="78" width="82" height="10" rx="4" fill="#38bdf8" opacity="0.8"/><rect x="184" y="98" width="96" height="10" rx="4" fill="#818cf8" opacity="0.8"/><rect x="184" y="118" width="60" height="10" rx="4" fill="#34d399" opacity="0.8"/></svg>`,
      "btc-journal": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#291d0e"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt3)"/><circle cx="88" cy="90" r="38" fill="#f59e0b" opacity="0.16"/><circle cx="88" cy="90" r="28" fill="none" stroke="#fbbf24" stroke-width="2.5"/><text x="88" y="98" text-anchor="middle" fill="#fbbf24" font-size="24" font-weight="800" font-family="sans-serif">₿</text><rect x="148" y="52" width="144" height="12" rx="4" fill="#334155"/><rect x="148" y="74" width="110" height="10" rx="4" fill="#f59e0b" opacity="0.7"/><rect x="148" y="94" width="132" height="10" rx="4" fill="#334155"/><rect x="148" y="114" width="88" height="10" rx="4" fill="#34d399" opacity="0.75"/></svg>`,
      "youtube-daily-me": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt4" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0c192c"/><stop offset="100%" stop-color="#134e4a"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt4)"/><rect x="96" y="46" width="128" height="88" rx="18" fill="#0f172a" stroke="#2dd4bf" stroke-width="2"/><polygon points="148,72 148,108 182,90" fill="#2dd4bf"/><rect x="108" y="146" width="104" height="6" rx="3" fill="#2dd4bf" opacity="0.35"/></svg>`,
      "youtube-buddhism-sleep": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt5" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#111827"/><stop offset="100%" stop-color="#312e81"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt5)"/><circle cx="160" cy="84" r="34" fill="#fbbf24" opacity="0.18"/><path d="M168 58a26 26 0 1 0 12 46 20 20 0 1 1 -12 -46z" fill="#fde68a"/><circle cx="72" cy="48" r="2" fill="#cbd5e1"/><circle cx="246" cy="56" r="2.2" fill="#cbd5e1"/><circle cx="222" cy="128" r="1.8" fill="#cbd5e1"/><circle cx="98" cy="124" r="1.6" fill="#cbd5e1"/></svg>`,
      "rockfish-log": `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="gt7" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0b192c"/><stop offset="100%" stop-color="#0e7490"/></linearGradient></defs><rect width="320" height="180" fill="url(#gt7)"/><path d="M0 116 Q40 100 80 116 T160 116 T240 116 T320 116" fill="none" stroke="#7dd3fc" stroke-width="2.5" opacity="0.65"/><path d="M0 134 Q40 118 80 134 T160 134 T240 134 T320 134" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.45"/><circle cx="226" cy="52" r="18" fill="#fef08a" opacity="0.85"/><path d="M108 82 Q138 64 168 82 Q138 100 108 82 Z" fill="#e2e8f0"/><polygon points="104,82 88,70 88,94" fill="#e2e8f0"/><circle cx="154" cy="79" r="2.5" fill="#0f172a"/></svg>`
    };
    return map[slug] || `<svg viewBox="0 0 320 180" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="180" fill="#1e293b"/><circle cx="160" cy="90" r="34" fill="#818cf8" opacity="0.3"/></svg>`;
  }

  function projectThumb(item) {
    return item.image ? `<img src="${esc(item.image)}" alt="${esc(item.name)} 화면" loading="lazy" />` : projectThumbSVG(item.slug);
  }

  function renderHome() {
    const projEl = document.getElementById("home-projects");
    renderWeekly();
    if (projEl) {
      projEl.innerHTML = state.projects.slice(0, 3).map((item) => `
        <a class="proj-thumb-card" href="project.html?slug=${encodeURIComponent(item.slug)}">
          <div class="proj-thumb">${projectThumb(item)}</div>
          <div class="proj-thumb-body">
            <div class="badges"><span class="badge ${statusClass(item.status)}">${esc(item.status)}</span><span class="badge">${esc(item.updated || "")}</span></div>
            <div class="proj-thumb-title">${esc(item.name)}</div>
            <p class="proj-thumb-desc">${esc(item.summary)}</p>
            <div class="proj-thumb-next"><strong>다음 단계</strong> · ${esc(item.next || item.detail)}</div>
          </div>
        </a>
      `).join("");
    }
    const tlEl = document.getElementById("home-timeline");
    if (tlEl) {
      const items = [
        ...(state.journal.entries||[]).map(e=>({date:e.date,kind:e.category,title:e.title,desc:e.summary,href:`journal-detail.html?id=${encodeURIComponent(e.id)}`})),
        ...(state.history.snapshots||[]).map(x=>({date:x.date,kind:"투자 변경",title:x.headline,desc:(x.changes||[])[0]||"",href:"invest.html#changelog"})),
        ...(state.projects||[]).map(p=>({date:p.updated||"",kind:"프로젝트",title:p.name,desc:p.next||p.summary||"",href:`project.html?slug=${encodeURIComponent(p.slug)}`}))
      ].filter(x=>x.date).sort((x,y)=>String(y.date).localeCompare(String(x.date))).slice(0,6);
      tlEl.innerHTML = items.map(x=>`<a class="vq-tl-row" href="${x.href}"><span class="vq-tl-date">${esc(x.date)}</span><span class="vq-tl-dot"></span><span class="vq-tl-main"><strong>${esc(x.title)}</strong><small>${esc(x.desc)}</small></span><span class="badge">${esc(x.kind)}</span></a>`).join("");
    }
  }

  async function renderWeekly() {
    if (!document.getElementById("weekly-did")) return;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    try {
      const r = await fetch("data/weekly.json", { cache: "no-cache" });
      if (!r.ok) throw 0;
      const w = await r.json();
      const md = (s) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
      // 새 주간 기록이 아직 없으면 지난 기록을 '이번 주'로 부르지 않는다.
      const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      const label = today > w.to ? "최근 한 주" : "이번 주";
      set("weekly-title", label);
      set("weekly-range", `${md(w.from)} ~ ${md(w.to)}`);
      set("weekly-did", w.did); set("weekly-result", w.result); set("weekly-learned", w.learned);
      const cta = document.getElementById("weekly-cta");
      if (cta && w.href) { cta.href = w.href; cta.textContent = `${label} 기록 보기`; }
    } catch {
      ["weekly-did", "weekly-result", "weekly-learned"].forEach((id) => set(id, "불러오지 못했어요."));
    }
  }

  // AI 가상투자 vs 코스피. 둘 다 실험 시작일(코스피는 그날 시가)을 0%로 맞춘다.
  async function renderAiCompare() {
    const boxes = document.querySelectorAll("[data-ai-compare]");
    if (!boxes.length) return;
    let paper;
    try {
      const r = await fetch("data/ai-paper.json", { cache: "no-cache" });
      if (!r.ok) throw 0;
      paper = await r.json();
    } catch {
      boxes.forEach((b) => { b.innerHTML = `<div class="card hw-sub">실험 기록을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</div>`; });
      return;
    }
    const base = Number(paper.config?.totalBudgetKrw || 500000);
    const byDate = {};
    (paper.equityCurve || []).forEach((p) => { byDate[String(p.ts).slice(0, 10)] = (Number(p.evalKrw) / base - 1) * 100; });
    const days = Object.keys(byDate).sort();
    const start = days[0];
    let kospi = [];
    try {
      const r = await fetch(`/api/benchmark?since=${start}`);
      if (r.ok) kospi = (await r.json()).points || [];
    } catch {}
    const k0 = kospi[0]?.date === start ? kospi[0].open : 0;
    const all = [...new Set([...days, ...(k0 ? kospi.map((k) => k.date) : [])])].sort().filter((d) => d <= days[days.length - 1]);
    let a = 0, k = 0;
    const pts = [{ date: start, ai: 0, k: k0 ? 0 : null }];
    all.forEach((d) => {
      if (d in byDate) a = byDate[d];
      const kp = k0 && kospi.find((x) => x.date === d);
      if (kp) k = (kp.close / k0 - 1) * 100;
      pts.push({ date: d, ai: a, k: k0 ? k : null });
    });
    boxes.forEach((b) => { b.innerHTML = aiCompareHtml(paper, pts, base); });
  }

  function aiCompareHtml(paper, pts, base) {
    const st = paper.state || {};
    const last = pts[pts.length - 1];
    const won = (n) => Math.round(Number(n || 0)).toLocaleString("ko-KR") + "원";
    const W = 340, H = 150, L = 46, R = 10, T = 14, B = 24;
    const vals = pts.flatMap((p) => [p.ai, p.k]).filter((v) => v !== null);
    const hi = Math.max(0.5, ...vals), lo = Math.min(-0.5, ...vals);
    const x = (i) => L + (i / Math.max(1, pts.length - 1)) * (W - L - R);
    const y = (v) => T + ((hi - v) / (hi - lo)) * (H - T - B);
    const line = (key, color, dash) => `<polyline fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" ${dash ? 'stroke-dasharray="5 4"' : ""} points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ")}"/><circle cx="${x(pts.length - 1)}" cy="${y(last[key]).toFixed(1)}" r="3.5" fill="${color}"/>`;
    const grid = [hi, 0, lo].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)" ${v ? 'stroke-dasharray="3 3"' : ""}/><text x="${L - 6}" y="${(y(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--ink-faint)">${fmtSignedPct(v)}</text>`).join("");
    const md = (d) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
    const hasK = last.k !== null;
    const diff = hasK ? last.ai - last.k : 0;
    const verdict = !hasK ? "코스피 값을 아직 받지 못해 AI 결과만 보여 드려요."
      : Math.abs(diff) < 0.005 ? "지금은 코스피와 같아요."
      : `지금은 코스피보다 <strong>${Math.abs(diff).toFixed(2)}%p ${diff > 0 ? "앞서" : "뒤처져"}</strong> 있어요.`;
    const cash = (Number(st.cashKrw || 0) / Math.max(1, Number(st.evalKrw || base))) * 100;
    const trades = [...(paper.signals || []), ...(paper.closedPositions || [])]
      .map((t) => ({ when: String(t.ts || t.closedAt || t.date || ""), asset: t.asset, action: t.action || "매도", reason: t.reason || t.exitReason || "" }))
      .filter((t) => t.reason).sort((m, n) => n.when.localeCompare(m.when)).slice(0, 3);
    return `
      <div class="ai-lab-grid">
        <div class="card ai-lab-main">
          <span class="hw-title">가상 평가액 · ${esc(String(paper.updatedAt || "").slice(0, 16).replace("T", " "))} 기준</span>
          <div class="hw-big">${won(st.evalKrw)}</div>
          <div class="ai-lab-legend">
            <span><i style="background:var(--accent)"></i>AI <b class="${clsBySign(last.ai)}">${fmtSignedPct(last.ai)}</b></span>
            ${hasK ? `<span><i class="dash"></i>코스피 <b class="${clsBySign(last.k)}">${fmtSignedPct(last.k)}</b></span>` : ""}
          </div>
          <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="AI 가상투자 ${fmtSignedPct(last.ai)}${hasK ? `, 코스피 ${fmtSignedPct(last.k)}` : ""}">
            ${grid}${hasK ? line("k", "var(--ink-faint)", true) : ""}${line("ai", "var(--accent)")}
            <text x="${L}" y="${H - 6}" font-size="10" fill="var(--ink-faint)">${md(pts[0].date)} 시작</text>
            <text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="10" fill="var(--ink-faint)">${md(last.date)}</text>
          </svg>
          <p class="hw-sub">${verdict} 계좌의 ${cash.toFixed(0)}%가 아직 현금이라 지수보다 덜 움직여요.</p>
        </div>
        <div class="card ai-lab-why">
          <span class="hw-title">왜 사고팔았나</span>
          ${trades.map((t) => `<div class="ai-why"><div class="ai-why-head">${esc(/BTC/.test(t.asset) ? "비트코인" : t.asset)} <small>${md(t.when.slice(0, 10))} · ${esc(String(t.action).replace(/\s*\(.*?\)/g, ""))}</small></div><p>${esc(t.reason)}</p></div>`).join("") || `<p class="hw-sub">아직 매매가 없어요.</p>`}
        </div>
      </div>`;
  }

  function renderCalendar(elId) {
    const el = document.getElementById(elId);
    if (!el) return;
    const y = state.calYear, m = state.calMonth;
    const firstDow = new Date(y, m - 1, 1).getDay();
    const lastDay = new Date(y, m, 0).getDate();
    const map = {};
    (state.calendar.days || []).forEach((d) => { map[d.date] = d; });
    const dows = ["일", "월", "화", "수", "목", "금", "토"];

    let cells = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < firstDow; i++) cells += `<div class="cal-cell empty"></div>`;
    for (let day = 1; day <= lastDay; day++) {
      const dow = (firstDow + day - 1) % 7;
      const key = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const rec = map[key];
      const cls = ["cal-cell"];
      if (dow === 0 || dow === 6) cls.push("weekend");
      if (rec) {
        if (rec.dayPct > 0) cls.push("is-up");
        else if (rec.dayPct < 0) cls.push("is-down");
      }
      cells += `
        <div class="${cls.join(" ")}">
          <div class="cal-day">${day}</div>
          ${rec ? `<div class="cal-pct ${clsBySign(rec.dayPct)}">${fmtSignedPct(rec.dayPct)}</div>` : ""}
        </div>`;
    }

    const monthRecs = (state.calendar.days || []).filter((d) => d.date.startsWith(`${y}-${String(m).padStart(2, "0")}`));
    let monthFactor = 1;
    monthRecs.forEach((d) => { monthFactor *= (1 + Number(d.dayPct || 0) / 100); });
    const monthTotalPct = (monthFactor - 1) * 100;
    const sumBadge = monthRecs.length
      ? `<span class="badge ${monthTotalPct >= 0 ? "up" : "down"}" style="margin-left:8px;font-size:0.76rem;background:var(--bg-elev);border:1px solid var(--line-strong);">합계 ${fmtSignedPct(monthTotalPct)}</span>`
      : "";

    el.innerHTML = `
      <div class="cal-head">
        <div class="cal-title">${y}년 ${m}월 ${sumBadge}</div>
        <div class="cal-nav">
          <button class="btn" type="button" id="cal-prev" style="padding:4px 10px;">‹</button>
          <button class="btn" type="button" id="cal-next" style="padding:4px 10px;" ${(y > new Date().getFullYear() || (y === new Date().getFullYear() && m >= new Date().getMonth() + 1)) ? 'disabled aria-disabled="true"' : ""}>›</button>
        </div>
      </div>
      <div class="cal-grid">${cells}</div>
    `;
    const prev = document.getElementById("cal-prev");
    const next = document.getElementById("cal-next");
    if (prev) prev.onclick = () => { if (state.calMonth === 1) { state.calYear -= 1; state.calMonth = 12; } else state.calMonth -= 1; renderCalendar(elId); };
    if (next) next.onclick = () => { if (state.calMonth === 12) { state.calYear += 1; state.calMonth = 1; } else state.calMonth += 1; renderCalendar(elId); };
  }

  function renderInvest() {
    const summaryEl = document.getElementById("invest-summary");
    const tableEl = document.getElementById("invest-rows");
    const watchEl = document.getElementById("invest-watch");
    const noteEl = document.getElementById("invest-asof");
    if (!summaryEl) return;

    const p = state.portfolio, s = p.summary || {};
    const holdings = Array.isArray(p.holdings) ? p.holdings : [];
    // Summary cards are recomputed from the same holdings shown below,
    // so the cards, donut, bars and table can never disagree.
    const lgPctRaw = holdings.filter((h) => h.group === "LG 계열").reduce((acc, h) => acc + Number(h.weightPct || 0), 0);
    const etcPctRaw = holdings.filter((h) => h.group !== "LG 계열").reduce((acc, h) => acc + Number(h.weightPct || 0), 0);
    const etcPct = etcPctRaw.toFixed(1);
    if (noteEl) noteEl.textContent = p.asOf + " · " + p.sourceNote;

    summaryEl.innerHTML = `
      <div class="card"><div class="kpi-label">추적 종목</div><div class="kpi-value">${holdings.length}종목</div><div class="kpi-sub">국내 보유</div></div>
      <div class="card"><div class="kpi-label">LG 계열 비중</div><div class="kpi-value">${lgPctRaw.toFixed(1)}%</div><div class="kpi-sub">쏠림 주의</div></div>
      <div class="card"><div class="kpi-label">기타 국내 비중</div><div class="kpi-value">${etcPct}%</div><div class="kpi-sub">나눠 담은 비중</div></div>
      <div class="card"><div class="kpi-label">수익률 · 평단 · 금액</div><div class="kpi-value" style="font-size:1.15rem;">관리자 전용</div><div class="kpi-sub"><a href="admin.html" style="color:var(--accent);font-weight:700;">로그인 →</a></div></div>
    `;

    renderCalendar("invest-calendar");
    renderTrendSVG("invest-trend");

    const rbEl = document.getElementById("rebalance-bar");
    if (rbEl) {
      const target = 50.0;
      const cur = lgPctRaw;
      const diff = (cur - target).toFixed(1);
      const over = cur > target;
      rbEl.innerHTML = `
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <strong style="font-size:1.3rem;">${cur.toFixed(1)}%</strong>
          <span class="badge ${over ? "warn" : "live"}">${over ? `+${diff}%p 초과` : `${Math.abs(Number(diff)).toFixed(1)}%p 여유`}</span>
        </div>
        <div class="track" style="height:8px;"><div class="fill ${over ? "up" : "etc"}" style="width:${Math.min(100, cur).toFixed(1)}%"></div></div>
        <div class="kpi-sub" style="margin-top:6px;">목표 기준 50.0% 이하로 점진 분산 점검</div>
      `;
    }
    renderChangelog("invest-changelog", 10);

    const dEl = document.getElementById("invest-donut");
    const lEl = document.getElementById("invest-legend");
    if (dEl && lEl) {
      const { svg, legend } = renderPortfolioDonut(p.holdings);
      dEl.innerHTML = svg;
      lEl.innerHTML = legend;
    }

    const barEl = document.getElementById("invest-top-bars");
    if (barEl) {
      const top = [...holdings].sort((a, b) => Number(b.weightPct || 0) - Number(a.weightPct || 0)).slice(0, 6);
      barEl.innerHTML = top.map((h) => `
        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-name">${esc(h.name)}</span>
            <span class="bar-val"><strong>${Number(h.weightPct).toFixed(1)}%</strong></span>
          </div>
          <div class="track"><div class="fill ${h.group === "LG 계열" ? "lg" : "etc"}" style="width:${Math.min(100, Number(h.weightPct || 0)).toFixed(1)}%"></div></div>
        </div>
      `).join("");
    }

    let rows = p.holdings.filter((h) => state.groupFilter === "전체" || h.group === state.groupFilter);
    if (state.sortBy === "dayDesc") rows = [...rows].sort((a, b) => Number(b.dayChangePct ?? -999) - Number(a.dayChangePct ?? -999));
    else if (state.sortBy === "dayAsc") rows = [...rows].sort((a, b) => Number(a.dayChangePct ?? 999) - Number(b.dayChangePct ?? 999));
    else rows = [...rows].sort((a, b) => b.weightPct - a.weightPct);

    tableEl.innerHTML = rows.map((h) => `
      <tr class="clickable-row" data-chart-code="${esc(h.code)}" data-chart-name="${esc(h.name)}" title="눌러서 차트 보기">
        <td><strong>${esc(h.name)}</strong><div style="font-size:0.75rem;color:var(--ink-faint)">${esc(h.code)} · ${esc(h.group)}</div></td>
        <td class="num">${Number(h.weightPct).toFixed(2)}%</td>
        <td class="num ${clsBySign(h.dayChangePct)}"><strong>${fmtSignedPct(h.dayChangePct)}</strong> <span style="color:var(--ink-faint);font-weight:400;">›</span></td>
      </tr>
    `).join("");
    tableEl.querySelectorAll("[data-chart-code]").forEach((tr) => {
      tr.addEventListener("click", () => {
        if (window.openStockChart) window.openStockChart(tr.getAttribute("data-chart-code"), tr.getAttribute("data-chart-name"));
      });
    });

    watchEl.innerHTML = p.watchlist.map((w) => `
      <div class="card"><div class="badges"><span class="badge plan">${esc(w.broker)}</span></div><div class="item-title">${esc(w.asset)}</div><p class="item-desc">${esc(w.note)}</p></div>
    `).join("");

    const fSum = document.getElementById("filter-summary");
    if (fSum) {
      const wSum = rows.reduce((acc, h) => acc + Number(h.weightPct || 0), 0);
      fSum.textContent = `${rows.length}종목 · 비중 합계 ${wSum.toFixed(1)}%`;
    }
    document.querySelectorAll("[data-group-filter]").forEach((btn) => btn.classList.toggle("active", btn.getAttribute("data-group-filter") === state.groupFilter));
    document.querySelectorAll("[data-sort]").forEach((btn) => btn.classList.toggle("active", btn.getAttribute("data-sort") === state.sortBy));
  }

  function renderProjects() {
    const pill = document.getElementById("proj-count-pill");
    if (pill) pill.textContent = `전체 프로젝트 · ${state.projects.length}개`;
    const el = document.getElementById("projects-list");
    if (!el) return;
    const q = (document.getElementById("proj-search")?.value || "").trim().toLowerCase();
    const filtered = state.projects.filter((item) => {
      const catOk = state.projFilter === "전체" || item.category === state.projFilter;
      if (!catOk) return false;
      if (!q) return true;
      const hay = `${item.name} ${item.summary} ${item.detail} ${(item.tags || []).join(" ")} ${item.category} ${item.status}`.toLowerCase();
      return hay.includes(q);
    });
    el.innerHTML = filtered.map((item) => {
      const upd = item.updated ? `<span class="badge">업데이트 ${esc(item.updated)}</span>` : "";
      const nextLine = item.next ? `<div class="proj-next"><strong>다음 단계</strong> · ${esc(item.next)}</div>` : "";
      const detailUrl = `project.html?slug=${encodeURIComponent(item.slug)}`;
      const extraLinks = (Array.isArray(item.links) && item.links.length) ? item.links : (item.link ? [{ href: item.link, label: item.linkLabel || "관련 페이지 →" }] : []);
      const linkLine = `<div class="proj-link-row" style="display:flex;gap:14px;flex-wrap:wrap;"><a class="proj-link" href="${detailUrl}">상세 보기 →</a>${extraLinks.map((l) => `<a class="proj-link" href="${esc(l.href)}"${/^https?:/.test(l.href) ? ' target="_blank" rel="noopener"' : ""}>${esc(l.label)}</a>`).join("")}</div>`;
      return `
      <div class="card">
        <div class="proj-thumb">${projectThumb(item)}</div>
        <div class="badges"><span class="badge ${statusClass(item.status)}">${esc(item.status)}</span><span class="badge">${esc(item.category)}</span>${upd}</div>
        <div class="item-title"><a href="${detailUrl}">${esc(item.name)}</a></div>
        <p class="item-desc">${esc(item.summary)}</p>
        <div class="outcome">${esc(item.detail)}</div>
        ${nextLine}
        ${linkLine}
      </div>
    `;
    }).join("") || `<p style="color:var(--ink-faint);">검색 결과가 없습니다.</p>`;
    document.querySelectorAll("[data-proj-filter]").forEach((btn) => btn.classList.toggle("active", btn.getAttribute("data-proj-filter") === state.projFilter));
  }

  function renderJournal() {
    const el = document.getElementById("journal-list");
    if (!el) return;
    const searchEl = document.getElementById("journal-search");
    const countEl = document.getElementById("journal-count");
    const q = (searchEl ? searchEl.value : "").trim().toLowerCase();
    const list = (state.journal.entries || []).filter((e) => {
      if (state.journalFilter !== "전체" && e.category !== state.journalFilter) return false;
      if (q) {
        const hay = `${e.title || ""} ${e.summary || ""} ${e.outcome || ""} ${e.why || ""} ${e.blocked || ""} ${e.fixed || ""} ${e.category || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (countEl) countEl.textContent = `${list.length}건 표시 (전체 ${(state.journal.entries || []).length}건)`;
    el.innerHTML = list.map((e) => `
      <a class="tl-item" href="journal-detail.html?id=${encodeURIComponent(e.id)}" style="display:block;text-decoration:none;color:inherit">
        <div class="badges"><span class="badge">${esc(e.date)}</span><span class="badge">${esc(e.category)}</span></div>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
        <div class="outcome"><strong>정리</strong> · ${esc(e.outcome)}</div>
      </a>
    `).join("") || `<p style="color:var(--ink-faint);">조건에 맞는 기록이 없습니다.</p>`;
    document.querySelectorAll("[data-journal-filter]").forEach((btn) =>
      btn.classList.toggle("active", btn.getAttribute("data-journal-filter") === state.journalFilter)
    );
  }

  function bindFilters() {
    document.querySelectorAll("[data-group-filter]").forEach((btn) => btn.addEventListener("click", () => { state.groupFilter = btn.getAttribute("data-group-filter"); renderInvest(); }));
    document.querySelectorAll("[data-sort]").forEach((btn) => btn.addEventListener("click", () => { state.sortBy = btn.getAttribute("data-sort"); renderInvest(); }));
    document.querySelectorAll("[data-proj-filter]").forEach((btn) => btn.addEventListener("click", () => { state.projFilter = btn.getAttribute("data-proj-filter"); renderProjects(); }));
    const searchEl = document.getElementById("proj-search");
    if (searchEl) searchEl.addEventListener("input", () => renderProjects());
    document.querySelectorAll("[data-journal-filter]").forEach((btn) => btn.addEventListener("click", () => { state.journalFilter = btn.getAttribute("data-journal-filter"); renderJournal(); }));
    const jSearchEl = document.getElementById("journal-search");
    if (jSearchEl) jSearchEl.addEventListener("input", () => renderJournal());
    const refreshBtn = document.getElementById("refresh-live-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", async () => {
        refreshBtn.textContent = "불러오는 중…";
        refreshBtn.disabled = true;
        await fetchLivePublic();
        refreshBtn.textContent = "↻ 종가·시세 새로고침";
        refreshBtn.disabled = false;
      });
    }
    const showItab = (target) => {
      document.querySelectorAll("[data-itabs]").forEach((b) => {
        b.classList.toggle("active", b.getAttribute("data-itabs") === target);
      });
      ["kr", "us", "btc", "aikr", "picks"].forEach((id) => {
        const panel = document.getElementById("itab-" + id);
        if (panel) panel.classList.toggle("hidden", id !== target);
      });
      const picksMode = target === "picks";
      ["invest-group-tabs","invest-subtabs-mine"].forEach((id)=>{const el=document.getElementById(id);if(el)el.classList.toggle("hidden",picksMode);});
      const aiMode = target === "btc" || target === "aikr";
      if (aiMode) document.getElementById("invest-subtabs-mine")?.classList.add("hidden");
      if(picksMode){["invest-subtabs-ai","ai-paper-mount","ai-compare"].forEach((id)=>{const el=document.getElementById(id);if(el)el.classList.add("hidden");});}
      if (target === "btc") { fetchBtc(); fetchGlobalMonitor(); }
      if (target === "aikr") fetchGlobalMonitor();
    };
    document.querySelectorAll("[data-igroup]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const grp = btn.getAttribute("data-igroup");
        document.querySelectorAll("[data-igroup]").forEach((b) => b.classList.toggle("active", b === btn));
        const mineNav = document.getElementById("invest-subtabs-mine");
        const aiNav = document.getElementById("invest-subtabs-ai");
        const paperMount = document.getElementById("ai-paper-mount");
        if (mineNav) mineNav.classList.toggle("hidden", grp !== "mine");
        if (aiNav) aiNav.classList.toggle("hidden", grp !== "ai");
        if (paperMount) paperMount.classList.toggle("hidden", grp !== "ai");
        const cmp = document.getElementById("ai-compare");
        if (cmp) cmp.classList.toggle("hidden", grp !== "ai");
        if (grp === "ai" && window.VQ_LOAD_AI_PAPER) window.VQ_LOAD_AI_PAPER();
        showItab(grp === "ai" ? "btc" : "kr");
      });
    });
    document.querySelectorAll("[data-itabs]").forEach((btn) => {
      btn.addEventListener("click", () => showItab(btn.getAttribute("data-itabs")));
    });
    const applyHash = () => {
      const h = (location.hash || "").replace("#", "");
      if (h === "picks") {
        document.querySelectorAll(".menu a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "invest.html#picks"));
        showItab("picks");
        const panel = document.getElementById("itab-picks");
        if (panel) panel.scrollIntoView({ block: "start" });
      } else if (h === "ai") {
        const aiBtn = document.querySelector('[data-igroup="ai"]');
        if (aiBtn) aiBtn.click();
      }
    };
    window.addEventListener("hashchange", applyHash);
    applyHash();
  }

  async function fetchNews() {
    const el = document.getElementById("invest-news");
    if (!el) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch("/api/news", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const d = await res.json();
      const items = d.items || [];
      if (!items.length) {
        el.innerHTML = `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">현재 표시할 뉴스가 없습니다.</span></div></div>`;
        return;
      }
      el.innerHTML = items.map((n) => {
        const dt = n.dt && n.dt.length >= 12 ? `${n.dt.slice(4, 6)}/${n.dt.slice(6, 8)} ${n.dt.slice(8, 10)}:${n.dt.slice(10, 12)}` : "";
        return `
        <a class="clean-row" href="${esc(n.url)}" target="_blank" rel="noopener">
          <div class="clean-row-main">
            <span class="clean-row-title">${esc(n.title)}</span>
            <span class="clean-row-sub">${esc(n.press)}${dt ? " · " + dt : ""}</span>
          </div>
          <span class="badge">↗</span>
        </a>`;
      }).join("");
    } catch {
      el.innerHTML = `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">뉴스 응답이 지연되어 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</span></div></div>`;
    }
  }

  async function fetchBtc() {
    const pEl = document.getElementById("btc-price");
    const cEl = document.getElementById("btc-chg");
    if (!pEl) return;
    try {
      const res = await fetch("/api/btc", { cache: "no-store", signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined });
      if (!res.ok) return;
      const d = await res.json();
      if (!d.price) { pEl.textContent = "—"; return; }
      pEl.textContent = Math.round(d.price / 10000).toLocaleString("ko-KR") + "만 원";
      if (cEl) cEl.innerHTML = `<span class="${clsBySign(d.dayChangePct)}"><strong>${fmtSignedPct(d.dayChangePct)}</strong></span> · 실시간`;
    } catch {
      pEl.textContent = "—";
    }
  }

  async function fetchGlobalMonitor() {
    const kPct = document.getElementById("kimchi-pct");
    const kDet = document.getElementById("kimchi-detail");
    const kMeta = document.getElementById("kimchi-meta");
    const fVal = document.getElementById("fng-val");
    const fSub = document.getElementById("fng-sub");
    const fMeta = document.getElementById("fng-meta");
    const idxWrap = document.getElementById("global-indices");
    const asofEl = document.getElementById("global-asof");
    if (!kPct || !idxWrap) return;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch("/api/global", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(timer);
      const d = await res.json();
      const fmtTime = (iso) => {
        if (!iso) return "미확인";
        const dt = new Date(iso);
        if (Number.isNaN(dt.getTime())) return "미확인";
        return dt.toLocaleString("ko-KR", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
      };
      if (d?.kimchi?.ok) {
        const p = d.kimchi.pct;
        const sign = p > 0 ? "+" : "";
        const cls = Math.abs(p) >= (d.kimchi.alertRangePct || 3) ? "warn" : p >= 0 ? "up" : "down";
        const alertTag = Math.abs(p) >= (d.kimchi.alertRangePct || 3) ? " ⚠️ ±3% 이탈" : "";
        kPct.innerHTML = `<span class="${cls}">${sign}${p.toFixed(2)}%</span>${alertTag}`;
        kDet.textContent = `업비트 ${Math.round(d.kimchi.btcKrw).toLocaleString("ko-KR")}원 · ${d.kimchi.globalExchange} $${Math.round(d.kimchi.btcUsd).toLocaleString("en-US")} · 환율 ${Math.round(d.kimchi.usdKrw).toLocaleString("ko-KR")}원`;
        kMeta.textContent = `시세 기준 ${fmtTime(d.kimchi.btcKrwAsOf)} · 환율 ${fmtTime(d.kimchi.fxAsOf)} · 계산식: ${d.kimchi.formula}`;
      } else {
        kPct.textContent = "지연 · 조회 실패";
        kMeta.textContent = "데이터가 불안정할 때는 자동 주문을 멈추고 다시 확인해요.";
      }
      if (d?.fng?.ok) {
        const v = d.fng.value;
        const tone = v <= 25 ? "down" : v >= 75 ? "up" : "";
        fVal.innerHTML = `<span class="${tone}">${v}</span> · ${d.fng.label}`;
        fSub.textContent = "Alternative.me · 0(극단적 공포) ~ 100(극단적 탐욕)";
        fMeta.textContent = `기준 시각 ${fmtTime(d.fng.asOf)}`;
      } else {
        fVal.textContent = "조회 실패";
        fMeta.textContent = "잠시 후 다시 시도해 주세요.";
      }
      if (Array.isArray(d?.indices)) {
        idxWrap.innerHTML = d.indices.map((it) => {
          if (!it.ok) {
            return `<div class="card"><div class="kpi-label">${esc(it.label)}</div><div class="kpi-value" style="font-size:1rem;">지연/실패</div><div class="kpi-sub">조회 실패 · ${fmtTime(it.asOf)}</div></div>`;
          }
          const chg = Number(it.chgPct);
          const sign = chg > 0 ? "+" : "";
          const cls = chg > 0 ? "up" : chg < 0 ? "down" : "";
          const valStr = it.unit === "%" ? `${it.price.toFixed(2)}%` : `${it.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}${it.unit ? " " + it.unit : ""}`;
          return `<div class="card"><div class="kpi-label">${esc(it.label)}</div><div class="kpi-value" style="font-size:1.05rem;">${valStr}</div><div class="kpi-sub"><span class="${cls}">${Number.isFinite(chg) ? sign + chg.toFixed(2) + "%" : "—"}</span> · ${fmtTime(it.asOf)}</div></div>`;
        }).join("");
      }
      if (asofEl) asofEl.textContent = `※ 조회 시각 ${fmtTime(d.asOf)} (60초 캐시) · 지연·실패 지표가 있으면 자동 주문을 일시 중단하는 원칙이에요.`;
    } catch {
      kPct.textContent = "연결 지연";
      if (asofEl) asofEl.textContent = "※ 글로벌 모니터링 연결이 지연 중이에요. 다시 시도해 주세요.";
    }
  }

  async function fetchLivePublic() {
    if (!document.getElementById("invest-summary")) return;
    try {
      const res = await fetch("/api/live-public", { cache: "no-store", signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined });
      if (!res.ok) return;
      const live = await res.json();
      if (!live || !live.holdings || !live.holdings.length) return;
      const t = new Date(live.asOf);
      const hh = String(t.getHours()).padStart(2, "0");
      const mm = String(t.getMinutes()).padStart(2, "0");
      const st = live.marketStatus === "OPEN" ? "장중 실시간" : `${(state.portfolio.asOf || "2026-12-29").slice(0, 10)} 종가 기준`;
      state.portfolio = {
        ...state.portfolio,
        asOf: `${st} (${hh}:${mm} 조회 · ${live.liveCount}종목)`,
        summary: live.summary,
        holdings: live.holdings
      };
      renderInvest();
    } catch {
      // keep snapshot fallback
    }
  }

  async function fetchFx() {
    const rateEl = document.getElementById("fx-rate");
    const subEl = document.getElementById("fx-sub");
    if (!rateEl) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const cacheKey = "vanquish_fx_last";
    try {
      const res = await fetch("/api/fx", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("fx");
      const d = await res.json();
      if (!d.rate) throw new Error("empty");
      try { localStorage.setItem(cacheKey, JSON.stringify({ ...d, savedAt: new Date().toISOString() })); } catch {}
      rateEl.textContent = Number(d.rate).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "원";
      if (subEl) subEl.innerHTML = `<span class="${clsBySign(d.dayChangePct)}"><strong>${fmtSignedPct(d.dayChangePct)}</strong></span> · USD/KRW 참고 환율 (${d.source || "Yahoo Finance"})`;
      const rt = document.getElementById("fx-rate-tab");
      const st = document.getElementById("fx-sub-tab");
      if (rt) rt.textContent = rateEl.textContent;
      if (st) st.innerHTML = subEl.innerHTML;
    } catch {
      clearTimeout(timer);
      try {
        const last = JSON.parse(localStorage.getItem(cacheKey) || "null");
        if (last && last.rate) {
          rateEl.textContent = Number(last.rate).toLocaleString("ko-KR", { maximumFractionDigits: 1 }) + "원";
          if (subEl) subEl.textContent = "응답 지연 · 마지막 확인 값 표시";
          return;
        }
      } catch {}
      rateEl.textContent = "—";
      if (subEl) subEl.textContent = "환율 조회 지연 (잠시 후 새로고침)";
    }
  }

  const KR_HOLIDAYS = new Set(["2026-12-31","2027-01-01","2027-02-15","2027-02-16","2027-02-17","2027-03-01","2027-05-05","2027-05-13","2027-06-06","2027-08-15","2027-09-24","2027-09-25","2027-09-26","2027-10-03","2027-10-09","2027-12-25","2027-12-31"]);
  function fmtDate(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
  function isKrBiz(d){const w=d.getDay();return w!==0&&w!==6&&!KR_HOLIDAYS.has(fmtDate(d));}
  function nextKrBiz(from){const d=new Date(from);do{d.setDate(d.getDate()+1);}while(!isKrBiz(d));return d;}
  function prevBiz(from){const d=new Date(from);do{d.setDate(d.getDate()-1);}while(d.getDay()===0||d.getDay()===6);return d;}
  async function renderMarketBasis(){
    const badge=document.getElementById("basis-badge");
    const banner=document.getElementById("holiday-banner");
    if(!badge&&!banner)return;
    const now=new Date(new Date().toLocaleString("en-US",{timeZone:"Asia/Seoul"}));
    const todayBiz=isKrBiz(now);
    const nextOpen=todayBiz?now:nextKrBiz(now);
    let krBasis=null;
    try{
      let idx=null;
      try{idx=JSON.parse(sessionStorage.getItem("dp-index")||"null");}catch(e){}
      if(!idx){const r=await fetch("/data/daily-picks/index.json");if(r.ok)idx=await r.json();}
      if(idx)krBasis=idx.latest||null;
    }catch(e){}
    if(!krBasis){let d=new Date(now);if(!isKrBiz(d)){do{d.setDate(d.getDate()-1);}while(!isKrBiz(d));}krBasis=fmtDate(d);}
    const usBasis=fmtDate(prevBiz(new Date(krBasis+"T12:00:00")));
    const md=(s)=>{const p=s.split("-");return Number(p[1])+"/"+Number(p[2]);};
    const dow=["일","월","화","수","목","금","토"][nextOpen.getDay()];
    if(badge)badge.textContent="국내 기준일 "+md(krBasis)+" · 미국 기준일 "+md(usBasis)+" · 다음 개장일 "+md(fmtDate(nextOpen))+"("+dow+")";
    if(banner&&!todayBiz){
      banner.textContent="오늘 국내 휴장 · 다음 개장 "+md(fmtDate(nextOpen))+"("+dow+") 09:00";
      banner.classList.remove("hidden");
    }
  }

  async function init() {
    initTheme();
    bindFilters();
    renderMarketBasis();
    renderAiCompare();
    try {
      const [pRes, prRes, jRes, hRes, cRes] = await Promise.all([
        fetch("data/portfolio.json",{signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined}),
        fetch("data/projects.json",{signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined}),
        fetch("data/journal.json",{signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined}),
        fetch("data/history.json",{signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined}).catch(() => null),
        fetch("data/daily-calendar.json",{signal:(window.AbortSignal&&AbortSignal.timeout)?AbortSignal.timeout(6000):undefined}).catch(() => null)
      ]);
      if (!pRes.ok || !prRes.ok || !jRes.ok) throw new Error("data fetch failed");
      state.portfolio = await pRes.json();
      state.projects = await prRes.json();
      state.journal = await jRes.json();
      state.history = hRes && hRes.ok ? await hRes.json() : { snapshots: [] };
      state.calendar = cRes && cRes.ok ? await cRes.json() : { days: [] };
    } catch {
      const errHtml = `<div class="load-error" style="grid-column:1/-1;"><p style="margin:0 0 10px;">데이터를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.</p><button class="btn primary" type="button" onclick="window.VQ_INIT && window.VQ_INIT()">↻ 다시 시도</button></div>`;
      ["home-focus", "home-projects", "home-journal", "projects-list", "journal-list"].forEach((id) => {
        const box = document.getElementById(id);
        if (box) box.innerHTML = errHtml;
      });
      return;
    }
    if (state.calendar.days && state.calendar.days.length) {
      const last = state.calendar.days[state.calendar.days.length - 1].date;
      state.calYear = Number(last.slice(0, 4));
      state.calMonth = Number(last.slice(5, 7));
    }
    renderHome();
    renderInvest();
    renderProjects();
    renderJournal();
    const startLive=()=>{fetchLivePublic();fetchFx();fetchNews();};
    if((location.hash||"")==="#picks"){
      if(window.requestIdleCallback)requestIdleCallback(startLive,{timeout:2500});else setTimeout(startLive,1500);
    }else startLive();
  }

  window.VQ_INIT = init;
  document.addEventListener("DOMContentLoaded", init);
})();
