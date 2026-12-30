(function () {
  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function won(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
    return Math.round(Number(n)).toLocaleString("ko-KR") + "원";
  }

  function pct(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
    const v = Number(n);
    return (v > 0 ? "+" : "") + v.toFixed(2) + "%";
  }

  function fmtTime(iso) {
    if (!iso) return "미확인";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "미확인";
    return dt.toLocaleString("ko-KR", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
  }

  async function loadPaperDashboard() {
    const mount = document.getElementById("ai-paper-mount");
    if (!mount) return;

    let paper = null;
    let paperErr = null;
    try {
      const r = await fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("http " + r.status);
      paper = await r.json();
    } catch (e) {
      paperErr = "가상투자 기록 파일 응답이 지연되고 있어요.";
    }

    if (!paper) {
      mount.innerHTML = `<div class="card"><div class="kpi-label">AI 가상투자 대시보드</div><div class="kpi-sub">${esc(paperErr || "불러오기 실패")}</div></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const limits = cfg.lossLimits || {};
    const assum = cfg.assumptions || {};
    const signals = Array.isArray(paper.signals) ? paper.signals : [];
    const incidents = Array.isArray(paper.incidents) ? paper.incidents : [];

    const totalBudget = Number(cfg.totalBudgetKrw || 500000);
    const krEval = Number(st.krInvestedKrw || 0) + Number(st.krCashKrw || 0);
    const btcEval = Number(st.btcInvestedKrw || 0) + Number(st.btcCashKrw || 0);
    const krShare = totalBudget > 0 ? (krEval / totalBudget) * 100 : 70;
    const btcShare = totalBudget > 0 ? (btcEval / totalBudget) * 100 : 30;
    const dailyCls = st.simDailyDeltaPct <= (limits.dailyStopPct ?? -2) ? "down" : st.simDailyDeltaPct > 0 ? "up" : "";
    const totalCls = st.simTotalDeltaPct <= (limits.totalStopPct ?? -10) ? "down" : st.simTotalDeltaPct > 0 ? "up" : "";

    mount.innerHTML = `
      <div class="card" style="margin-bottom:14px;border-color:rgba(129,140,248,0.35);">
        <div class="badges">
          <span class="badge ${st.halted ? "warn" : "plan"}">${st.halted ? "정지됨" : esc(st.status || "모의 검증")}</span>
          <span class="badge">${esc(cfg.approvalMode || "주문 전 사람 승인")}</span>
          <span class="badge">규칙 ${esc(cfg.ruleVersion || "v1.0-paper")}</span>
        </div>
        <div class="item-title" style="margin-top:6px;">AI 가상투자 검증 대시보드 (50만 원 · 실주문 없음)</div>
        <p class="item-desc">${esc(paper.publicNotice || "")} · 전략: ${esc(cfg.strategy || "")}</p>
        <div class="kpi-sub" style="margin-top:6px;">기준 시각 ${fmtTime(paper.updatedAt)} · 코인 기준 자산: ${esc(cfg.coinAsset || "비트코인 (BTC)")}</div>
      </div>

      <section class="grid-4" style="margin-bottom:14px;">
        <div class="card">
          <div class="kpi-label">가상 평가금액</div>
          <div class="kpi-value">${won(st.evalKrw)}</div>
          <div class="kpi-sub">투자 ${won(st.investedKrw)} · 현금 ${won(st.cashKrw)}</div>
        </div>
        <div class="card">
          <div class="kpi-label">누적 손익</div>
          <div class="kpi-value ${totalCls}">${won(st.simTotalDeltaKrw)}</div>
          <div class="kpi-sub">${pct(st.simTotalDeltaPct)} · 시작 50만 원</div>
        </div>
        <div class="card">
          <div class="kpi-label">일일 손익 vs 한도</div>
          <div class="kpi-value ${dailyCls}">${pct(st.simDailyDeltaPct)}</div>
          <div class="kpi-sub">정지 기준 ${limits.dailyStopPct ?? -2}% (${won(limits.dailyStopKrw ?? -10000)})</div>
        </div>
        <div class="card">
          <div class="kpi-label">전체 손실 한도</div>
          <div class="kpi-value">${st.halted ? "시스템 정지" : "정상"}</div>
          <div class="kpi-sub">정지 기준 ${limits.totalStopPct ?? -10}% (${won(limits.totalStopKrw ?? -50000)})</div>
        </div>
      </section>

      <section class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div class="kpi-label">목표 비중 vs 현재 투자금 (전체 50만 원 대비)</div>
          <div style="margin-top:10px;">
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
              <strong>국내주식 목표 ${cfg.targetWeights?.krPct ?? 70}%</strong>
              <span>배정 ${won(cfg.allocationsKrw?.kr ?? 350000)} · 투자 ${won(st.krInvestedKrw || 0)} (${krShare.toFixed(1)}%)</span>
            </div>
            <div class="bar-track" style="height:8px;border-radius:999px;background:var(--line);overflow:hidden;margin-bottom:10px;">
              <div style="width:${Math.min(100, krShare)}%;height:100%;background:#4f46e5;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
              <strong>비트코인 목표 ${cfg.targetWeights?.btcPct ?? 30}%</strong>
              <span>배정 ${won(cfg.allocationsKrw?.btc ?? 150000)} · 투자 ${won(st.btcInvestedKrw || 0)} (${btcShare.toFixed(1)}%)</span>
            </div>
            <div class="bar-track" style="height:8px;border-radius:999px;background:var(--line);overflow:hidden;">
              <div style="width:${Math.min(100, btcShare)}%;height:100%;background:#38bdf8;"></div>
            </div>
            <div class="kpi-sub" style="margin-top:8px;">
              현재 상태: 투자 <strong>${((Number(st.investedKrw || 0) / totalBudget) * 100).toFixed(1)}%</strong> (${won(st.investedKrw || 0)}) · 현금 <strong>${((Number(st.cashKrw || 0) / totalBudget) * 100).toFixed(1)}%</strong> (${won(st.cashKrw || 0)})
            </div>
          </div>
        </div>
        <div class="card">
          <div class="kpi-label">수수료·슬리피지 가정 · 안전장치</div>
          <div class="kpi-sub" style="margin-top:8px;line-height:1.6;">
            · 국내주식 수수료 가정: <strong>${assum.krFeePct ?? 0.015}%</strong> / 슬리피지 <strong>${assum.slippagePct ?? 0.05}%</strong><br/>
            · 비트코인 수수료 가정: <strong>${assum.btcFeePct ?? 0.05}%</strong> / 슬리피지 <strong>${assum.slippagePct ?? 0.05}%</strong><br/>
            · 중복 주문 차단: <strong>${st.duplicateBlockedCount ?? 0}건</strong> · 데이터 지연 시 신규 주문 자동 중단
          </div>
        </div>
      </section>

      <div class="section-head">
        <h2>주문 신호 · 승인 · 가상 체결 로그</h2>
        <div class="filters" id="paper-sig-filters">
          <button class="filter-btn active" type="button" data-psig="all">전체</button>
          <button class="filter-btn" type="button" data-psig="승인 대기">승인 대기</button>
          <button class="filter-btn" type="button" data-psig="승인">승인</button>
          <button class="filter-btn" type="button" data-psig="거절">거절</button>
        </div>
      </div>
      <section class="clean-list" id="paper-signals-list" style="margin-bottom:16px;"></section>

      <div class="section-head">
        <h2>오류 · 전환 · 정지 이력</h2>
      </div>
      <section class="clean-list" id="paper-incidents-list" style="margin-bottom:16px;">
        ${incidents.length ? incidents.map((inc) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(inc.source || "시스템")} · ${esc(inc.message || "")}</span>
              <span class="clean-row-sub">${fmtTime(inc.ts)}</span>
            </div>
            <span class="badge ${inc.level === "error" ? "warn" : "plan"}">${esc(inc.level === "error" ? "오류" : "안내")}</span>
          </div>
        `).join("") : `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">기록된 오류나 정지 이력이 없어요.</span></div></div>`}
      </section>

      <div class="section-head">
        <h2>아직 확정할 항목 (4가지)</h2>
      </div>
      <section class="card" style="margin-bottom:16px;">
        <div class="kpi-sub" style="line-height:1.7;">
          ${(cfg.pendingDecisions || []).map((t, i) => `${i + 1}. ${esc(t)}`).join("<br/>")}
        </div>
      </section>
    `;

    const renderSignals = (filterVal) => {
      const listEl = mount.querySelector("#paper-signals-list");
      if (!listEl) return;
      const rows = filterVal === "all" ? signals : signals.filter((s) => s.approvalStatus === filterVal);
      if (!rows.length) {
        listEl.innerHTML = `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">해당 조건의 신호가 없어요.</span></div></div>`;
        return;
      }
      listEl.innerHTML = rows.map((s) => `
        <div class="clean-row" style="align-items:flex-start;">
          <div class="clean-row-main">
            <span class="clean-row-title">${esc(s.id)} · ${esc(s.market)} · ${esc(s.asset)} (${esc(s.action)})</span>
            <span class="clean-row-sub" style="display:block;margin-top:4px;white-space:normal;">${esc(s.reason)}</span>
            <span class="clean-row-sub" style="display:block;margin-top:4px;font-size:0.74rem;white-space:normal;">
              근거: ${esc(s.dataBasis || "—")} · 규칙: ${esc(s.ruleVersion || "—")}<br/>
              제안가: ${won(s.suggestedPriceKrw)} · 금액: ${won(s.amountKrw)} · 수수료/슬리피지 가정: ${won(s.estFeeKrw)} / ${won(s.estSlippageKrw)} · 체결: ${esc(s.fillStatus || "미체결")} (${fmtTime(s.ts)})
            </span>
          </div>
          <span class="badge ${s.approvalStatus === "승인" ? "done" : s.approvalStatus === "거절" ? "warn" : "plan"}">${esc(s.approvalStatus)}</span>
        </div>
      `).join("");
    };

    renderSignals("all");
    mount.querySelectorAll("[data-psig]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mount.querySelectorAll("[data-psig]").forEach((b) => b.classList.toggle("active", b === btn));
        renderSignals(btn.getAttribute("data-psig"));
      });
    });
  }

  window.VQ_LOAD_AI_PAPER = loadPaperDashboard;
})();
