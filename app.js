(function () {
  const state = {
    portfolio: null,
    projects: [],
    journal: null,
    groupFilter: "전체"
  };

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

  function renderHome() {
    const statsEl = document.getElementById("home-stats");
    const projEl = document.getElementById("home-projects");
    const jourEl = document.getElementById("home-journal");
    if (!statsEl) return;

    const p = state.portfolio;
    const s = p.summary;
    statsEl.innerHTML = `
      <div class="card">
        <div class="stat-label">국내 주식 수익률</div>
        <div class="stat-value ${clsBySign(s.totalReturnPct)}">${fmtSignedPct(s.totalReturnPct)}</div>
        <div class="stat-sub">기준: ${esc(p.asOf.slice(0, 10))}</div>
      </div>
      <div class="card">
        <div class="stat-label">보유 종목 수</div>
        <div class="stat-value">${s.holdingCount}종목</div>
        <div class="stat-sub">금액 비공개 모드</div>
      </div>
      <div class="card">
        <div class="stat-label">LG 계열 비중</div>
        <div class="stat-value">${s.lgWeightPct.toFixed(1)}%</div>
        <div class="stat-sub">기타 ${s.etcWeightPct.toFixed(1)}%</div>
      </div>
      <div class="card">
        <div class="stat-label">기록 · 프로젝트</div>
        <div class="stat-value">${state.journal.entries.length} · ${state.projects.length}</div>
        <div class="stat-sub">복기·개발 아카이브</div>
      </div>
    `;

    projEl.innerHTML = state.projects.slice(0, 3).map((item) => `
      <div class="card">
        <span class="badge ${statusClass(item.status)}">${esc(item.status)}</span>
        <span class="badge">${esc(item.category)}</span>
        <div class="item-title">${esc(item.name)}</div>
        <p class="item-desc">${esc(item.summary)}</p>
      </div>
    `).join("");

    jourEl.innerHTML = state.journal.entries.slice(0, 3).map((e) => `
      <div class="card">
        <span class="badge">${esc(e.date)}</span>
        <span class="badge plan">${esc(e.category)}</span>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
      </div>
    `).join("");
  }

  function renderInvest() {
    const summaryEl = document.getElementById("invest-summary");
    const tableEl = document.getElementById("invest-rows");
    const allocEl = document.getElementById("invest-alloc");
    const watchEl = document.getElementById("invest-watch");
    const noteEl = document.getElementById("invest-asof");
    if (!summaryEl) return;

    const p = state.portfolio;
    const s = p.summary;
    const etcPct = Number(s.etcWeightPct ?? Math.max(0, 100 - s.lgWeightPct)).toFixed(1);

    if (noteEl) noteEl.textContent = p.asOf + " · " + p.sourceNote;

    summaryEl.innerHTML = `
      <div class="card">
        <div class="stat-label">전체 수익률</div>
        <div class="stat-value ${clsBySign(s.totalReturnPct)}">${fmtSignedPct(s.totalReturnPct)}</div>
        <div class="stat-sub">국내 ${s.holdingCount}종목 합산</div>
      </div>
      <div class="card">
        <div class="stat-label">LG 계열 비중</div>
        <div class="stat-value">${s.lgWeightPct.toFixed(1)}%</div>
        <div class="stat-sub">집중도 관리 대상</div>
      </div>
      <div class="card">
        <div class="stat-label">기타 국내 비중</div>
        <div class="stat-value">${etcPct}%</div>
        <div class="stat-sub">분산 확대 영역</div>
      </div>
      <div class="card">
        <div class="stat-label">상세 금액</div>
        <div class="stat-value">비공개</div>
        <div class="stat-sub"><a href="admin.html" style="color:var(--accent);font-weight:600;">관리자 로그인 →</a></div>
      </div>
    `;

    allocEl.innerHTML = `
      <div class="bar-wrap" aria-label="LG 계열 vs 기타 비중">
        <div class="bar-lg" style="width:${s.lgWeightPct}%"></div>
        <div class="bar-etc" style="width:${etcPct}%"></div>
      </div>
      <div class="legend">
        <span><i style="background:#18181b"></i>LG 계열 ${s.lgWeightPct.toFixed(1)}%</span>
        <span><i style="background:#94a3b8"></i>기타 국내 ${etcPct}%</span>
      </div>
    `;

    const filtered = p.holdings.filter((h) => state.groupFilter === "전체" || h.group === state.groupFilter);
    tableEl.innerHTML = filtered.map((h) => `
      <tr>
        <td><strong>${esc(h.name)}</strong><br><span style="font-size:0.78rem;color:var(--muted)">${esc(h.code)} · ${esc(h.group)}</span></td>
        <td class="num">${Number(h.weightPct).toFixed(2)}%</td>
        <td class="num ${clsBySign(h.returnPct)}"><strong>${fmtSignedPct(h.returnPct)}</strong></td>
      </tr>
    `).join("");

    watchEl.innerHTML = p.watchlist.map((w) => `
      <div class="card">
        <span class="badge plan">${esc(w.broker)}</span>
        <div class="item-title">${esc(w.asset)}</div>
        <p class="item-desc">${esc(w.note)}</p>
      </div>
    `).join("");

    document.querySelectorAll("[data-group-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-group-filter") === state.groupFilter);
    });
  }

  function renderProjects() {
    const el = document.getElementById("projects-list");
    if (!el) return;
    el.innerHTML = state.projects.map((item) => `
      <div class="card">
        <span class="badge ${statusClass(item.status)}">${esc(item.status)}</span>
        <span class="badge">${esc(item.category)}</span>
        <div class="item-title">${esc(item.name)}</div>
        <p class="item-desc">${esc(item.summary)}</p>
        <p class="item-desc" style="margin-top:8px;">${esc(item.detail)}</p>
      </div>
    `).join("");
  }

  function renderJournal() {
    const el = document.getElementById("journal-list");
    if (!el) return;
    el.innerHTML = state.journal.entries.map((e) => `
      <div class="card">
        <span class="badge">${esc(e.date)}</span>
        <span class="badge plan">${esc(e.category)}</span>
        <div class="item-title">${esc(e.title)}</div>
        <p class="item-desc">${esc(e.summary)}</p>
        <p class="meta-note" style="margin-top:10px;"><strong>정리:</strong> ${esc(e.outcome)}</p>
      </div>
    `).join("");
  }

  function bindFilters() {
    document.querySelectorAll("[data-group-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.groupFilter = btn.getAttribute("data-group-filter");
        renderInvest();
      });
    });
  }

  async function init() {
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
