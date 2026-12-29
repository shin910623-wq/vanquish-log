(function () {
  const THEME_KEY = "vanquish_theme";
  const state = {
    portfolio: null,
    projects: [],
    journal: null,
    groupFilter: "전체",
    projFilter: "전체",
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
    const saved = localStorage.getItem(THEME_KEY) || "dark";
    applyTheme(saved);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    });
  }

  function fmtSignedPct(p) {
    const v = Number(p || 0);
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }

  function clsBySign(v) {
    if (v > 0) return "up";
    if (v < 0) return "down";
    return "";
  }

  function esc(str) {
    return String(str || "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function statusClass(status) {
    if (status === "진행 중" || status === "운영 중") return "live";
    if (status === "구상" || status === "준비 중") return "plan";
    return "warn";
  }

  function renderDonutSVG(lgPct, etcPct) {
    const r = 72;
    const c = 2 * Math.PI * r;
    const lgLen = (lgPct / 100) * c;
    const etcLen = (etcPct / 100) * c;
    return `
      <svg class="donut-svg" viewBox="0 0 180 180" aria-label="그룹별 비중 도넛 차트">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="22"></circle>
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="url(#lgGrad)" stroke-width="22"
          stroke-dasharray="${lgLen.toFixed(2)} ${c.toFixed(2)}"
          stroke-linecap="butt" transform="rotate(-90 90 90)"></circle>
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="#34d399" stroke-width="22"
          stroke-dasharray="${etcLen.toFixed(2)} ${c.toFixed(2)}"
          stroke-dashoffset="${(-lgLen).toFixed(2)}"
          stroke-linecap="butt" transform="rotate(-90 90 90)"></circle>
        <defs>
          <linearGradient id="lgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#818cf8" />
            <stop offset="100%" stop-color="#38bdf8" />
          </linearGradient>
        </defs>
        <text x="90" y="84" text-anchor="middle" fill="var(--ink-faint)" font-size="11" font-weight="700">LG 계열 비중</text>
        <text x="90" y="108" text-anchor="middle" fill="var(--ink)" font-size="25" font-weight="800">${lgPct.toFixed(1)}%</text>
      </svg>
    `;
  }

  function renderAllocCard(donutId, legendId) {
    const dEl = document.getElementById(donutId);
    const lEl = document.getElementById(legendId);
    if (!dEl || !lEl) return;
    const s = state.portfolio.summary;
    const lgPct = Number(s.lgWeightPct || 0);
    const etcPct = Number(s.etcWeightPct ?? Math.max(0, 100 - lgPct));
    dEl.innerHTML = renderDonutSVG(lgPct, etcPct);
    lEl.innerHTML = `
      <div class="legend-item">
        <span class="legend-left"><i class="swatch" style="background:linear-gradient(135deg,#818cf8,#38bdf8)"></i>LG 계열</span>
        <strong>${lgPct.toFixed(1)}%</strong>
      </div>
      <div class="legend-item">
        <span class="legend-left"><i class="swatch" style="background:#34d399"></i>기타 국내</span>
        <strong>${etcPct.toFixed(1)}%</strong>
      </div>
    `;
  }

  function renderTopBars(elId, count) {
    const el = document.getElementById(elId);
    if (!el) return;
    const list = state.portfolio.holdings.slice(0, count);
    const maxW = Math.max(...list.map((x) => Number(x.weightPct || 0)), 1);
    el.innerHTML = list.map((h) => {
      const pct = Math.min(100, (Number(h.weightPct) / maxW) * 100);
      return `
        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-name">${esc(h.name)} <span style="color:var(--ink-faint);font-weight:500;font-size:0.76rem">${esc(h.code)}</span></span>
            <span class="bar-val"><strong>${Number(h.weightPct).toFixed(1)}%</strong> · <span class="${clsBySign(h.returnPct)}">${fmtSignedPct(h.returnPct)}</span></span>
          </div>
          <div class="track"><div class="fill ${h.group === "LG 계열" ? "lg" : "etc"}" style="width:${pct.toFixed(1)}%"></div></div>
        </div>
      `;
    }).join("");
  }

  function renderReturnRankings() {
    const bestEl = document.getElementById("invest-best");
    const worstEl = document.getElementById("invest-worst");
    if (!bestEl || !worstEl) return;
    const sorted = [...state.portfolio.holdings].sort((a, b) => b.returnPct - a.returnPct);
    const best = sorted.slice(0, 4);
    const worst = sorted.slice(-4).reverse();
    const maxAbs = Math.max(...sorted.map((x) => Math.abs(x.returnPct)), 1);

    const draw = (items, isBest) => items.map((h) => {
      const w = Math.min(100, (Math.abs(h.returnPct) / maxAbs) * 100);
      const cls = h.returnPct >= 0 ? "up" : "down";
      return `
        <div class="bar-row">
          <div class="bar-head">
            <span class="bar-name">${esc(h.name)}</span>
            <span class="bar-val ${cls}"><strong>${fmtSignedPct(h.returnPct)}</strong></span>
          </div>
          <div class="track"><div class="fill ${isBest && h.returnPct >= 0 ? "up" : "down"}" style="width:${w.toFixed(1)}%"></div></div>
        </div>
      `;
    }).join("");

    bestEl.innerHTML = draw(best, true);
    worstEl.innerHTML = draw(worst, false);
  }

  function renderHome() {
    const statsEl = document.getElementById("home-stats");
    const projEl = document.getElementById("home-projects");
    const jourEl = document.getElementById("home-journal");
    if (!statsEl) return;

    const p = state.portfolio;
    const s = p.summary;
    statsEl.innerHTML = `
      <div class="card">
        <div class="kpi-label">국내 주식 수익률</div>
        <div class="kpi-value ${clsBySign(s.totalReturnPct)}">${fmtSignedPct(s.totalReturnPct)}</div>
        <div class="kpi-sub">스냅샷 ${esc(p.asOf.slice(0, 10))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">보유 종목</div>
        <div class="kpi-value">${s.holdingCount}종목</div>
        <div class="kpi-sub">공개용 · 금액 비공개</div>
      </div>
      <div class="card">
        <div class="kpi-label">LG 계열 비중</div>
        <div class="kpi-value">${s.lgWeightPct.toFixed(1)}%</div>
        <div class="kpi-sub">기타 국내 ${Number(s.etcWeightPct).toFixed(1)}%</div>
      </div>
      <div class="card">
        <div class="kpi-label">아카이브 규모</div>
        <div class="kpi-value">${state.projects.length} · ${state.journal.entries.length}</div>
        <div class="kpi-sub">프로젝트 · 기록 로그</div>
      </div>
    `;

    renderAllocCard("home-donut", "home-legend");
    renderTopBars("home-top-bars", 5);

    projEl.innerHTML = state.projects.slice(0, 4).map((item) => `
      <div class="card">
        <div class="badges">
          <span class="badge ${statusClass(item.status)}">${esc(item.status)}</span>
          <span class="badge">${esc(item.category)}</span>
        </div>
        <div class="item-title">${esc(item.name)}</div>
        <p class="item-desc">${esc(item.summary)}</p>
      </div>
    `).join("");

    jourEl.innerHTML = state.journal.entries.slice(0, 3).map((e) => `
      <article class="tl-item">
        <div class="badges">
          <span class="badge">${esc(e.date)}</span>
          <span class="badge plan">${esc(e.category)}</span>
        </div>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
        <div class="outcome"><strong>정리</strong> · ${esc(e.outcome)}</div>
      </article>
    `).join("");
  }

  function renderInvest() {
    const summaryEl = document.getElementById("invest-summary");
    const tableEl = document.getElementById("invest-rows");
    const watchEl = document.getElementById("invest-watch");
    const noteEl = document.getElementById("invest-asof");
    if (!summaryEl) return;

    const p = state.portfolio;
    const s = p.summary;
    const etcPct = Number(s.etcWeightPct ?? Math.max(0, 100 - s.lgWeightPct)).toFixed(1);

    if (noteEl) noteEl.textContent = p.asOf + " · " + p.sourceNote;

    summaryEl.innerHTML = `
      <div class="card">
        <div class="kpi-label">전체 수익률</div>
        <div class="kpi-value ${clsBySign(s.totalReturnPct)}">${fmtSignedPct(s.totalReturnPct)}</div>
        <div class="kpi-sub">국내 ${s.holdingCount}종목</div>
      </div>
      <div class="card">
        <div class="kpi-label">LG 계열 비중</div>
        <div class="kpi-value">${s.lgWeightPct.toFixed(1)}%</div>
        <div class="kpi-sub">집중도 점검 대상</div>
      </div>
      <div class="card">
        <div class="kpi-label">기타 국내 비중</div>
        <div class="kpi-value">${etcPct}%</div>
        <div class="kpi-sub">분산 확대 영역</div>
      </div>
      <div class="card">
        <div class="kpi-label">상세 금액 · 평단</div>
        <div class="kpi-value" style="font-size:1.22rem;">비공개 보호</div>
        <div class="kpi-sub"><a href="admin.html" style="color:var(--accent);font-weight:700;">관리자 로그인 →</a></div>
      </div>
    `;

    renderAllocCard("invest-donut", "invest-legend");
    renderTopBars("invest-top-bars", 6);
    renderReturnRankings();

    let rows = p.holdings.filter((h) => state.groupFilter === "전체" || h.group === state.groupFilter);
    if (state.sortBy === "returnDesc") rows = [...rows].sort((a, b) => b.returnPct - a.returnPct);
    else if (state.sortBy === "returnAsc") rows = [...rows].sort((a, b) => a.returnPct - b.returnPct);
    else rows = [...rows].sort((a, b) => b.weightPct - a.weightPct);

    tableEl.innerHTML = rows.map((h) => `
      <tr>
        <td>
          <strong>${esc(h.name)}</strong>
          <div style="font-size:0.76rem;color:var(--ink-faint)">${esc(h.code)} · ${esc(h.group)}</div>
        </td>
        <td class="num">${Number(h.weightPct).toFixed(2)}%</td>
        <td class="num ${clsBySign(h.returnPct)}"><strong>${fmtSignedPct(h.returnPct)}</strong></td>
      </tr>
    `).join("");

    watchEl.innerHTML = p.watchlist.map((w) => `
      <div class="card">
        <div class="badges"><span class="badge plan">${esc(w.broker)}</span></div>
        <div class="item-title">${esc(w.asset)}</div>
        <p class="item-desc">${esc(w.note)}</p>
      </div>
    `).join("");

    document.querySelectorAll("[data-group-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-group-filter") === state.groupFilter);
    });
    document.querySelectorAll("[data-sort]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-sort") === state.sortBy);
    });
  }

  function renderProjects() {
    const el = document.getElementById("projects-list");
    if (!el) return;
    const filtered = state.projects.filter((item) => state.projFilter === "전체" || item.category === state.projFilter);
    el.innerHTML = filtered.map((item) => `
      <div class="card">
        <div class="badges">
          <span class="badge ${statusClass(item.status)}">${esc(item.status)}</span>
          <span class="badge">${esc(item.category)}</span>
        </div>
        <div class="item-title">${esc(item.name)}</div>
        <p class="item-desc">${esc(item.summary)}</p>
        <div class="outcome">${esc(item.detail)}</div>
      </div>
    `).join("");

    document.querySelectorAll("[data-proj-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-proj-filter") === state.projFilter);
    });
  }

  function renderJournal() {
    const el = document.getElementById("journal-list");
    if (!el) return;
    el.innerHTML = state.journal.entries.map((e) => `
      <article class="tl-item">
        <div class="badges">
          <span class="badge">${esc(e.date)}</span>
          <span class="badge plan">${esc(e.category)}</span>
        </div>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
        <div class="outcome"><strong>정리</strong> · ${esc(e.outcome)}</div>
      </article>
    `).join("");
  }

  function bindFilters() {
    document.querySelectorAll("[data-group-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.groupFilter = btn.getAttribute("data-group-filter");
        renderInvest();
      });
    });
    document.querySelectorAll("[data-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sortBy = btn.getAttribute("data-sort");
        renderInvest();
      });
    });
    document.querySelectorAll("[data-proj-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.projFilter = btn.getAttribute("data-proj-filter");
        renderProjects();
      });
    });
  }

  async function init() {
    initTheme();
    bindFilters();
    const [pRes, prRes, jRes] = await Promise.all([
      fetch("data/portfolio.json"),
      fetch("data/projects.json"),
      fetch("data/journal.json")
    ]);
    state.portfolio = await pRes.json();
    state.projects = await prRes.json();
    state.journal = await jRes.json();
    renderHome();
    renderInvest();
    renderProjects();
    renderJournal();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
