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

  function initTheme() {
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
    const palette = ["#4F46E5", "#6366F1", "#818CF8", "#38BDF8", "#2DD4BF", "#64748B"];
    const sorted = [...(holdings || [])].sort((a, b) => Number(b.weightPct || 0) - Number(a.weightPct || 0));
    const top5 = sorted.slice(0, 5);
    const restSum = Math.max(0, sorted.slice(5).reduce((acc, h) => acc + Number(h.weightPct || 0), 0));
    const slices = top5.map((h, i) => ({ label: h.name, pct: Number(h.weightPct || 0), color: palette[i] }));
    if (restSum > 0.01) slices.push({ label: `기타 ${sorted.length - 5}종목`, pct: Number(restSum.toFixed(1)), color: palette[5] });

    const r = 68, c = 2 * Math.PI * r;
    let offset = 0;
    const circles = slices.map((sl) => {
      const len = (sl.pct / 100) * c;
      const el = `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${sl.color}" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${c.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 90 90)"></circle>`;
      offset += len;
      return el;
    }).join("");

    const svg = `
      <svg class="donut-svg" viewBox="0 0 180 180" aria-label="전체 포트폴리오 비중 도넛 차트">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="20"></circle>
        ${circles}
        <text x="90" y="84" text-anchor="middle" fill="var(--ink-faint)" font-size="11" font-weight="700">전체 포트폴리오</text>
        <text x="90" y="106" text-anchor="middle" fill="var(--ink)" font-size="22" font-weight="800">${sorted.length}종목</text>
      </svg>
    `;
    const legend = slices.map((sl) => `
      <div class="legend-item"><span class="legend-left"><i class="swatch" style="background:${sl.color}"></i>${esc(sl.label)}</span><strong>${sl.pct.toFixed(1)}%</strong></div>
    `).join("");
    return { svg, legend };
  }

  function renderHome() {
    const stripEl = document.getElementById("home-strip");
    const projEl = document.getElementById("home-projects");
    const jourEl = document.getElementById("home-journal");
    const focusEl = document.getElementById("home-focus");
    if (focusEl) {
      const topFocus = state.projects.filter((x) => x.status === "진행 중").slice(0, 2);
      focusEl.innerHTML = topFocus.map((item) => `
        <a class="clean-row" href="project.html?slug=${encodeURIComponent(item.slug)}">
          <div class="clean-row-main">
            <span class="clean-row-title">${esc(item.name)}</span>
            <span class="clean-row-sub">다음 단계 · ${esc(item.next || item.detail)}</span>
          </div>
          <span class="badge done">${esc(item.status)}</span>
        </a>
      `).join("");
    }

    const chgEl = document.getElementById("home-changelog");
    if (!stripEl) return;

    stripEl.innerHTML = `
      <div class="stat-cell"><div class="k">프로젝트</div><div class="v">${state.projects.length}</div></div>
      <div class="stat-cell"><div class="k">기록</div><div class="v">${state.journal.entries.length}</div></div>
      <div class="stat-cell"><div class="k">변경 이력</div><div class="v">${(state.history.snapshots || []).length}회</div></div>
      <div class="stat-cell"><div class="k">종목</div><div class="v">${state.portfolio.summary.holdingCount}</div></div>
    `;

    if (chgEl) {
      const latest = [...(state.history.snapshots || [])].reverse().slice(0, 2);
      chgEl.innerHTML = latest.map((s) => `
        <div class="clean-row">
          <div class="clean-row-main">
            <span class="clean-row-title">${esc(s.headline)}</span>
            <span class="clean-row-sub">${esc((s.changes || [])[0] || "")}</span>
          </div>
          <span class="clean-row-date">${esc(s.date.slice(5))}</span>
        </div>
      `).join("");
    }

    projEl.innerHTML = state.projects.slice(0, 3).map((item) => `
      <div class="clean-row">
        <div class="clean-row-main">
          <span class="clean-row-title">${esc(item.name)}</span>
        </div>
        <span class="badge ${statusClass(item.status)}">${esc(item.status)}</span>
      </div>
    `).join("");

    jourEl.innerHTML = state.journal.entries.slice(0, 3).map((e) => `
      <div class="clean-row">
        <div class="clean-row-main">
          <span class="clean-row-title">${esc(e.title)}</span>
        </div>
        <span class="clean-row-date">${esc(e.date.slice(5))}</span>
      </div>
    `).join("");

    const teaserEl = document.getElementById("home-invest-meta");
    if (teaserEl) {
      teaserEl.textContent = `${state.portfolio.asOf.slice(0, 10)} · 비중(%)만 공개, 수익률·금액은 관리자 전용`;
    }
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
      ? `<span class="badge ${monthTotalPct >= 0 ? "up" : "down"}" style="margin-left:8px;font-size:0.76rem;background:var(--bg-elev);border:1px solid var(--line-strong);">월 합계 ${fmtSignedPct(monthTotalPct)}</span>`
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

    const p = state.portfolio, s = p.summary;
    const etcPct = Number(s.etcWeightPct ?? Math.max(0, 100 - s.lgWeightPct)).toFixed(1);
    if (noteEl) noteEl.textContent = p.asOf + " · " + p.sourceNote;

    summaryEl.innerHTML = `
      <div class="card"><div class="kpi-label">추적 종목</div><div class="kpi-value">${s.holdingCount}종목</div><div class="kpi-sub">국내 보유</div></div>
      <div class="card"><div class="kpi-label">LG 계열 비중</div><div class="kpi-value">${s.lgWeightPct.toFixed(1)}%</div><div class="kpi-sub">집중도 점검</div></div>
      <div class="card"><div class="kpi-label">기타 국내 비중</div><div class="kpi-value">${etcPct}%</div><div class="kpi-sub">분산 영역</div></div>
      <div class="card"><div class="kpi-label">수익률 · 평단 · 금액</div><div class="kpi-value" style="font-size:1.15rem;">관리자 전용</div><div class="kpi-sub"><a href="admin.html" style="color:var(--accent);font-weight:700;">로그인 →</a></div></div>
    `;

    renderCalendar("invest-calendar");
    renderTrendSVG("invest-trend");

    const rbEl = document.getElementById("rebalance-bar");
    if (rbEl) {
      const target = 50.0;
      const cur = Number(s.lgWeightPct || 0);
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
      const top = p.holdings.slice(0, 6);
      const maxW = Math.max(...top.map((x) => Number(x.weightPct || 0)), 1);
      barEl.innerHTML = top.map((h) => `
        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-name">${esc(h.name)}</span>
            <span class="bar-val"><strong>${Number(h.weightPct).toFixed(1)}%</strong></span>
          </div>
          <div class="track"><div class="fill ${h.group === "LG 계열" ? "lg" : "etc"}" style="width:${Math.min(100, (h.weightPct / maxW) * 100).toFixed(1)}%"></div></div>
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
    if (pill) pill.textContent = `Archive · ${state.projects.length} Projects`;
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
      const linkLine = `<div class="proj-link-row" style="display:flex;gap:14px;flex-wrap:wrap;"><a class="proj-link" href="${detailUrl}">상세 보기 →</a>${item.link ? `<a class="proj-link" href="${esc(item.link)}">${esc(item.linkLabel || "관련 페이지 →")}</a>` : ""}</div>`;
      return `
      <div class="card">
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
        const hay = `${e.title || ""} ${e.summary || ""} ${e.outcome || ""} ${e.category || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (countEl) countEl.textContent = `${list.length}건 표시 (전체 ${(state.journal.entries || []).length}건)`;
    el.innerHTML = list.map((e) => `
      <article class="tl-item">
        <div class="badges"><span class="badge">${esc(e.date)}</span><span class="badge">${esc(e.category)}</span></div>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
        <div class="outcome"><strong>정리</strong> · ${esc(e.outcome)}</div>
      </article>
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
    document.querySelectorAll("[data-itabs]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-itabs");
        document.querySelectorAll("[data-itabs]").forEach((b) => b.classList.toggle("active", b === btn));
        ["kr", "us", "btc"].forEach((id) => {
          const panel = document.getElementById("itab-" + id);
          if (panel) panel.classList.toggle("hidden", id !== target);
        });
        if (target === "btc") fetchBtc();
      });
    });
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
      const res = await fetch("/api/btc", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      if (!d.price) { pEl.textContent = "—"; return; }
      pEl.textContent = Math.round(d.price / 10000).toLocaleString("ko-KR") + "만 원";
      if (cEl) cEl.innerHTML = `<span class="${clsBySign(d.dayChangePct)}"><strong>${fmtSignedPct(d.dayChangePct)}</strong></span> · 실시간`;
    } catch {
      pEl.textContent = "—";
    }
  }

  async function fetchLivePublic() {
    if (!document.getElementById("invest-summary")) return;
    try {
      const res = await fetch("/api/live-public", { cache: "no-store" });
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
      if (subEl) subEl.innerHTML = `<span class="${clsBySign(d.dayChangePct)}"><strong>${fmtSignedPct(d.dayChangePct)}</strong></span> · 해외주식 티커 추가 대기`;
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

  async function init() {
    initTheme();
    bindFilters();
    const [pRes, prRes, jRes, hRes, cRes] = await Promise.all([
      fetch("data/portfolio.json"),
      fetch("data/projects.json"),
      fetch("data/journal.json"),
      fetch("data/history.json").catch(() => null),
      fetch("data/daily-calendar.json").catch(() => null)
    ]);
    state.portfolio = await pRes.json();
    state.projects = await prRes.json();
    state.journal = await jRes.json();
    state.history = hRes && hRes.ok ? await hRes.json() : { snapshots: [] };
    state.calendar = cRes && cRes.ok ? await cRes.json() : { days: [] };
    if (state.calendar.days && state.calendar.days.length) {
      const last = state.calendar.days[state.calendar.days.length - 1].date;
      state.calYear = Number(last.slice(0, 4));
      state.calMonth = Number(last.slice(5, 7));
    }
    renderHome();
    renderInvest();
    renderProjects();
    renderJournal();
    fetchLivePublic();
    fetchFx();
    fetchNews();
  }

  window.VQ_INIT = init;
  document.addEventListener("DOMContentLoaded", init);
})();
