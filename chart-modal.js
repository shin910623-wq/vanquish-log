(function () {
  let modal, titleEl, subEl, bodyEl, naverLink;
  let currentCode = "", currentName = "", currentRange = "3m";

  function ensureModal() {
    if (modal) return;
    modal = document.createElement("div");
    modal.className = "modal-backdrop hidden";
    modal.innerHTML = `
      <div class="modal-panel" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div>
            <div class="modal-title" id="cm-title">차트</div>
            <div class="modal-sub" id="cm-sub"></div>
          </div>
          <button class="icon-btn" type="button" id="cm-close" aria-label="닫기">✕</button>
        </div>
        <div class="filters" style="margin:12px 0;">
          <button class="filter-btn" type="button" data-cm-range="1m">1개월</button>
          <button class="filter-btn active" type="button" data-cm-range="3m">3개월</button>
          <button class="filter-btn" type="button" data-cm-range="1y">1년</button>
        </div>
        <div id="cm-body" style="min-height:200px;display:flex;align-items:center;justify-content:center;color:var(--ink-faint);font-size:0.88rem;">불러오는 중…</div>
        <div style="display:flex;justify-content:flex-end;margin-top:12px;">
          <a id="cm-naver" class="btn" href="#" target="_blank" rel="noopener noreferrer">네이버 증권에서 자세히 보기 →</a>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    titleEl = modal.querySelector("#cm-title");
    subEl = modal.querySelector("#cm-sub");
    bodyEl = modal.querySelector("#cm-body");
    naverLink = modal.querySelector("#cm-naver");

    modal.querySelector("#cm-close").onclick = close;
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    modal.querySelectorAll("[data-cm-range]").forEach((btn) => {
      btn.onclick = () => {
        currentRange = btn.getAttribute("data-cm-range");
        modal.querySelectorAll("[data-cm-range]").forEach((b) => b.classList.toggle("active", b === btn));
        loadChart();
      };
    });
  }

  function close() {
    if (modal) modal.classList.add("hidden");
  }

  async function loadChart() {
    bodyEl.innerHTML = `<span style="color:var(--ink-faint);">차트 불러오는 중…</span>`;
    try {
      const res = await fetch(`/api/chart?code=${encodeURIComponent(currentCode)}&range=${currentRange}`, { cache: "no-store" });
      const data = await res.json();
      const pts = data.points || [];
      if (pts.length < 2) {
        bodyEl.innerHTML = `<span style="color:var(--ink-faint);">표시할 차트 데이터가 없습니다.</span>`;
        return;
      }

      const first = pts[0].close;
      const last = pts[pts.length - 1].close;
      const pct = first > 0 ? ((last - first) / first) * 100 : 0;
      const minP = Math.min(...pts.map((p) => p.low));
      const maxP = Math.max(...pts.map((p) => p.high));
      const span = Math.max(maxP - minP, 1);
      const isUp = pct >= 0;
      const stroke = isUp ? "var(--up)" : "var(--down)";

      const w = 560, h = 190, px = 16, py = 20;
      const coords = pts.map((p, i) => {
        const x = px + (i / (pts.length - 1)) * (w - px * 2);
        const y = py + (1 - (p.close - minP) / span) * (h - py * 2);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(" ");

      const lastFmt = last.toLocaleString("ko-KR") + "원";
      const pctFmt = (pct > 0 ? "+" : "") + pct.toFixed(2) + "%";
      subEl.innerHTML = `${currentCode} · 최근 종가 <strong>${lastFmt}</strong> (<span class="${isUp ? "up" : "down"}"><strong>${pctFmt}</strong></span>)`;

      bodyEl.innerHTML = `
        <div style="width:100%;">
          <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:190px;display:block;background:var(--bg-elev);border:1px solid var(--line);border-radius:10px;">
            <polyline fill="none" stroke="${stroke}" stroke-width="2.4" points="${coords}" />
          </svg>
          <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:var(--ink-faint);margin-top:8px;">
            <span>${pts[0].date} · 저가 ${minP.toLocaleString("ko-KR")}원</span>
            <span>${pts[pts.length - 1].date} · 고가 ${maxP.toLocaleString("ko-KR")}원</span>
          </div>
        </div>
      `;
    } catch {
      bodyEl.innerHTML = `<span style="color:var(--ink-faint);">차트를 불러오지 못했습니다.</span>`;
    }
  }

  window.openStockChart = function (code, name) {
    ensureModal();
    currentCode = code;
    currentName = name;
    currentRange = "3m";
    titleEl.textContent = name;
    subEl.textContent = code;
    naverLink.href = `https://finance.naver.com/item/main.naver?code=${encodeURIComponent(code)}`;
    modal.querySelectorAll("[data-cm-range]").forEach((b) => b.classList.toggle("active", b.getAttribute("data-cm-range") === "3m"));
    modal.classList.remove("hidden");
    loadChart();
  };
})();
