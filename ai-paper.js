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

  function fmtQty(asset, qty) {
    if (!Number.isFinite(qty) || qty <= 0) return "—";
    return String(asset || "").includes("BTC")
      ? qty.toFixed(8) + " BTC"
      : Math.round(qty).toLocaleString("ko-KR") + "주";
  }

  function buildPositions(signals) {
    const map = {};
    (signals || []).forEach((s) => {
      if (!String(s.fillStatus || "").includes("체결 완료")) return;
      const key = s.asset || "UNKNOWN";
      const fillPrice = Number(s.fillPriceKrw || s.suggestedPriceKrw || 0);
      const amt = Number(s.amountKrw || 0);
      const feeTotal = Number(s.estFeeKrw || 0) + Number(s.estSlippageKrw || 0);
      const qty = fillPrice > 0 ? (String(key).includes("BTC") ? amt / fillPrice : Math.max(1, Math.round(amt / fillPrice))) : 0;
      if (!map[key]) {
        map[key] = {
          asset: key,
          market: s.market || "",
          marketKey: s.marketKey || "kr",
          qty: 0,
          costKrw: 0,
          feeKrw: 0,
          lastPriceKrw: fillPrice
        };
      }
      map[key].qty += qty;
      map[key].costKrw += amt;
      map[key].feeKrw += feeTotal;
      map[key].lastPriceKrw = fillPrice;
    });
    return Object.values(map);
  }

  async function loadPaperDashboard() {
    const mount = document.getElementById("ai-paper-mount");
    if (!mount) return;

    let paper = null;
    try {
      const r = await fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" });
      if (!r.ok) throw new Error("http " + r.status);
      paper = await r.json();
    } catch {
      mount.innerHTML = `<div class="card"><div class="kpi-label">AI 가상투자 대시보드</div><div class="kpi-sub">가상투자 기록 파일 응답이 지연되고 있어요.</div></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const limits = cfg.lossLimits || {};
    const assum = cfg.assumptions || {};
    const signals = Array.isArray(paper.signals) ? paper.signals : [];
    const incidents = Array.isArray(paper.incidents) ? paper.incidents : [];

    const totalBudget = Number(cfg.totalBudgetKrw || 500000);
    const krInv = Number(st.krInvestedKrw || 0);
    const btcInv = Number(st.btcInvestedKrw || 0);
    const cashKrw = Number(st.cashKrw || 0);
    const krShare = totalBudget ? (krInv / totalBudget) * 100 : 0;
    const btcShare = totalBudget ? (btcInv / totalBudget) * 100 : 0;
    const cashShare = totalBudget ? (cashKrw / totalBudget) * 100 : 100;

    const dailyDeltaPct = Number(st.simDailyDeltaPct || 0);
    const totalDeltaPct = Number(st.simTotalDeltaPct || 0);
    const dailyStopPct = Math.abs(Number(limits.dailyStopPct ?? -2));
    const totalStopPct = Math.abs(Number(limits.totalStopPct ?? -10));
    const dailyUsedPct = dailyDeltaPct < 0 ? Math.min(100, (Math.abs(dailyDeltaPct) / dailyStopPct) * 100) : 0;
    const totalUsedPct = totalDeltaPct < 0 ? Math.min(100, (Math.abs(totalDeltaPct) / totalStopPct) * 100) : 0;

    const dailyCls = dailyDeltaPct > 0 ? "up" : dailyDeltaPct < 0 ? "down" : "";
    const totalCls = totalDeltaPct > 0 ? "up" : totalDeltaPct < 0 ? "down" : "";
    const positions = buildPositions(signals);
    const badgeTone = st.halted ? "warn" : (String(paper.mode || "").includes("AUTO") ? "done" : "plan");

    mount.innerHTML = `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <div class="badges" style="margin-bottom:6px;">
              <span class="badge ${badgeTone}">${st.halted ? "⛔ 시스템 정지" : "● 자동 가상 운용 중"}</span>
              <span class="badge plan">${esc(cfg.ruleVersion || "v1.0-paper")}</span>
            </div>
            <div style="font-size:1.05rem;font-weight:800;">50만 원 AI 가상투자 현황</div>
            <div class="kpi-sub" style="margin-top:4px;">${esc(paper.publicNotice || "")} · 갱신 ${fmtTime(paper.updatedAt)}</div>
          </div>
          <div style="text-align:right;">
            <div class="kpi-sub">실행 방식</div>
            <div style="font-size:0.84rem;font-weight:700;">${esc(cfg.approvalMode || "자동 가상 실행")}</div>
          </div>
        </div>
        <div style="margin-top:12px;">
          <div style="display:flex;height:10px;border-radius:999px;overflow:hidden;background:var(--line);gap:2px;">
            <div title="국내주식 ${krShare.toFixed(1)}%" style="width:${krShare}%;background:#4f46e5;"></div>
            <div title="비트코인 ${btcShare.toFixed(1)}%" style="width:${btcShare}%;background:#38bdf8;"></div>
            <div title="현금 ${cashShare.toFixed(1)}%" style="width:${cashShare}%;background:rgba(148,163,184,0.35);"></div>
          </div>
          <div class="kpi-sub" style="margin-top:6px;display:flex;gap:12px;flex-wrap:wrap;font-size:0.78rem;">
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#4f46e5;margin-right:4px;"></i>국내 ${krShare.toFixed(1)}% (${won(krInv)})</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#38bdf8;margin-right:4px;"></i>BTC ${btcShare.toFixed(1)}% (${won(btcInv)})</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgba(148,163,184,0.6);margin-right:4px;"></i>현금 ${cashShare.toFixed(1)}% (${won(cashKrw)})</span>
          </div>
        </div>
      </div>

      <section class="grid-4" style="margin-bottom:14px;">
        <div class="card">
          <div class="kpi-label">총 평가금액</div>
          <div class="kpi-value">${won(st.evalKrw)}</div>
          <div class="kpi-sub">투자 ${won(st.investedKrw)} · 현금 ${won(st.cashKrw)}</div>
        </div>
        <div class="card">
          <div class="kpi-label">누적 손익 (비용 반영)</div>
          <div class="kpi-value ${totalCls}">${won(st.simTotalDeltaKrw)}</div>
          <div class="kpi-sub">${pct(st.simTotalDeltaPct)} · 예산 ${won(totalBudget)}</div>
        </div>
        <div class="card">
          <div class="kpi-label">일일 손실 한도 사용률</div>
          <div class="kpi-value ${dailyCls}">${pct(st.simDailyDeltaPct)}</div>
          <div style="height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin:6px 0 4px;">
            <div style="width:${dailyUsedPct}%;height:100%;background:${dailyUsedPct >= 80 ? "#ef4444" : "#22c55e"};"></div>
          </div>
          <div class="kpi-sub">정지 기준 ${limits.dailyStopPct ?? -2}% (${won(limits.dailyStopKrw ?? -10000)})</div>
        </div>
        <div class="card">
          <div class="kpi-label">전체 손실 한도 사용률</div>
          <div class="kpi-value">${st.halted ? "정지" : "정상"}</div>
          <div style="height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin:6px 0 4px;">
            <div style="width:${totalUsedPct}%;height:100%;background:${totalUsedPct >= 80 ? "#ef4444" : "#38bdf8"};"></div>
          </div>
          <div class="kpi-sub">정지 기준 ${limits.totalStopPct ?? -10}% (${won(limits.totalStopKrw ?? -50000)})</div>
        </div>
      </section>

      <div class="section-head">
        <h2>가상 보유 포지션</h2>
        <span class="kpi-sub">${positions.length}종목 보유 + 현금</span>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${positions.length ? positions.map((p) => {
          const avgPrice = p.qty > 0 ? p.costKrw / p.qty : 0;
          const share = totalBudget ? (p.costKrw / totalBudget) * 100 : 0;
          return `
            <div class="clean-row" style="align-items:center;gap:10px;flex-wrap:wrap;">
              <div class="clean-row-main" style="min-width:190px;flex:1;">
                <span class="clean-row-title">${esc(p.asset)} <span class="badge ${p.marketKey === "btc" ? "plan" : "done"}" style="margin-left:4px;">${esc(p.marketKey === "btc" ? "코인" : "국내")}</span></span>
                <span class="clean-row-sub">수량 ${fmtQty(p.asset, p.qty)} · 평균 체결가 ${won(avgPrice)} · 비용 ${won(p.feeKrw)}</span>
              </div>
              <div style="text-align:right;">
                <div style="font-weight:800;font-size:0.95rem;">${won(p.costKrw)}</div>
                <div class="kpi-sub">비중 ${share.toFixed(1)}%</div>
              </div>
            </div>
          `;
        }).join("") : `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">아직 체결된 포지션이 없어요.</span></div></div>`}
        <div class="clean-row" style="align-items:center;gap:10px;">
          <div class="clean-row-main">
            <span class="clean-row-title">현금 (대기 예수금)</span>
            <span class="clean-row-sub">국내 대기 ${won(st.krCashKrw)} · BTC 대기 ${won(st.btcCashKrw)}</span>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800;font-size:0.95rem;">${won(cashKrw)}</div>
            <div class="kpi-sub">비중 ${cashShare.toFixed(1)}%</div>
          </div>
        </div>
      </section>

      <section class="grid-2" style="margin-bottom:16px;">
        <div class="card">
          <div class="kpi-label">목표 비중 vs 현재 투자금 (전체 50만 원 대비)</div>
          <div style="margin-top:10px;">
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
              <strong>국내주식 목표 ${cfg.targetWeights?.krPct ?? 70}%</strong>
              <span>배정 ${won(cfg.allocationsKrw?.kr ?? 350000)} · 투자 ${won(krInv)} (${krShare.toFixed(1)}%)</span>
            </div>
            <div class="bar-track" style="height:8px;border-radius:999px;background:var(--line);overflow:hidden;margin-bottom:10px;">
              <div style="width:${Math.min(100, krShare)}%;height:100%;background:#4f46e5;"></div>
            </div>
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
              <strong>비트코인 목표 ${cfg.targetWeights?.btcPct ?? 30}%</strong>
              <span>배정 ${won(cfg.allocationsKrw?.btc ?? 150000)} · 투자 ${won(btcInv)} (${btcShare.toFixed(1)}%)</span>
            </div>
            <div class="bar-track" style="height:8px;border-radius:999px;background:var(--line);overflow:hidden;">
              <div style="width:${Math.min(100, btcShare)}%;height:100%;background:#38bdf8;"></div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="kpi-label">수수료·슬리피지 가정 · 안전장치</div>
          <div class="kpi-sub" style="margin-top:8px;line-height:1.65;">
            · 국내주식 수수료: <strong>${assum.krFeePct ?? 0.015}%</strong> / 슬리피지 <strong>${assum.slippagePct ?? 0.05}%</strong><br/>
            · 비트코인 수수료: <strong>${assum.btcFeePct ?? 0.05}%</strong> / 슬리피지 <strong>${assum.slippagePct ?? 0.05}%</strong><br/>
            · 중복 주문 차단: <strong>${st.duplicateBlockedCount ?? 0}건</strong> · 평일 16:00 자동 시세 재평가<br/>
            · 전략: ${esc(cfg.strategy || "정기 분할 매수 + 급락 소액 보조")}
          </div>
        </div>
      </section>

      <div class="section-head">
        <h2>주문 신호 · 가상 체결 로그</h2>
        <div class="filters" id="paper-sig-filters">
          <button class="filter-btn active" type="button" data-psig="all">전체</button>
          <button class="filter-btn" type="button" data-psig="filled">체결 완료</button>
          <button class="filter-btn" type="button" data-psig="pending">승인 대기</button>
          <button class="filter-btn" type="button" data-psig="rejected">거절</button>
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
        <h2>운영 중 다듬을 기준 (4가지)</h2>
      </div>
      <section class="card" style="margin-bottom:16px;">
        <div class="kpi-sub" style="line-height:1.75;">
          ${(cfg.pendingDecisions || []).map((t, i) => `${i + 1}. ${esc(t)}`).join("<br/>")}
        </div>
      </section>
    `;

    const matchFilter = (s, filterVal) => {
      if (filterVal === "all") return true;
      if (filterVal === "filled") return String(s.fillStatus || "").includes("체결 완료");
      if (filterVal === "pending") return String(s.approvalStatus || "").includes("대기");
      if (filterVal === "rejected") return String(s.approvalStatus || "").includes("거절");
      return true;
    };

    const renderSignals = (filterVal) => {
      const listEl = mount.querySelector("#paper-signals-list");
      if (!listEl) return;
      const rows = signals.filter((s) => matchFilter(s, filterVal));
      if (!rows.length) {
        listEl.innerHTML = `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">해당 조건의 신호가 없어요.</span></div></div>`;
        return;
      }
      listEl.innerHTML = rows.map((s) => {
        const isFilled = String(s.fillStatus || "").includes("체결 완료");
        const isRejected = String(s.approvalStatus || "").includes("거절");
        const tone = isFilled ? "done" : isRejected ? "warn" : "plan";
        const label = isFilled ? "체결 완료" : s.approvalStatus;
        return `
          <div class="clean-row" style="align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div class="clean-row-main" style="min-width:220px;flex:1;">
              <span class="clean-row-title">${esc(s.id)} · ${esc(s.market)} · ${esc(s.asset)} (${esc(s.action)})</span>
              <span class="clean-row-sub" style="display:block;margin-top:4px;white-space:normal;">${esc(s.reason)}</span>
              <span class="clean-row-sub" style="display:block;margin-top:4px;font-size:0.74rem;white-space:normal;">
                근거: ${esc(s.dataBasis || "—")} · 규칙: ${esc(s.ruleVersion || "—")}<br/>
                기준가 ${won(s.suggestedPriceKrw)} → 체결가 ${won(s.fillPriceKrw || s.suggestedPriceKrw)} · 금액 ${won(s.amountKrw)} · 비용 ${won((s.estFeeKrw || 0) + (s.estSlippageKrw || 0))} · ${fmtTime(s.ts)}
              </span>
            </div>
            <span class="badge ${tone}">${esc(label)}</span>
          </div>
        `;
      }).join("");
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
