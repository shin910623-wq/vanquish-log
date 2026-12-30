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

  function signedWon(n) {
    if (n === null || n === undefined || !Number.isFinite(Number(n))) return "—";
    const v = Math.round(Number(n));
    return (v > 0 ? "+" : "") + v.toLocaleString("ko-KR") + "원";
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

  function buildPositions(signals, liveBtcKrw) {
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
          marketKey: s.marketKey || "kr",
          qty: 0,
          costKrw: 0,
          feeKrw: 0,
          lastPriceKrw: fillPrice,
          isLive: false
        };
      }
      map[key].qty += qty;
      map[key].costKrw += amt;
      map[key].feeKrw += feeTotal;
      if (String(key).includes("BTC") && Number.isFinite(liveBtcKrw) && liveBtcKrw > 0) {
        map[key].lastPriceKrw = liveBtcKrw;
        map[key].isLive = true;
      } else {
        map[key].lastPriceKrw = fillPrice;
      }
    });
    return Object.values(map).map((p) => {
      const avgPrice = p.qty > 0 ? p.costKrw / p.qty : 0;
      const evalKrw = p.qty * p.lastPriceKrw;
      const pnlKrw = evalKrw - p.costKrw;
      const pnlPct = p.costKrw > 0 ? (pnlKrw / p.costKrw) * 100 : 0;
      return { ...p, avgPrice, evalKrw, pnlKrw, pnlPct };
    });
  }

  function renderEquitySvg(curve, baseKrw) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "시작", evalKrw: baseKrw }];
    const W = 640, H = 170, padL = 62, padR = 20, padT = 20, padB = 30;
    const vals = pts.map((p) => Number(p.evalKrw || baseKrw));
    vals.push(baseKrw);
    const minV = Math.min(...vals) - 2000;
    const maxV = Math.max(...vals) + 2000;
    const span = Math.max(1, maxV - minV);
    const xAt = (i) => pts.length === 1 ? (padL + W - padR) / 2 : padL + (i / (pts.length - 1)) * (W - padL - padR);
    const yAt = (v) => padT + (1 - (v - minV) / span) * (H - padT - padB);
    const baseY = yAt(baseKrw);
    const linePts = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}`).join(" ");
    const dots = pts.map((p, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}" r="4" fill="#6366f1" />`).join("");
    const labels = pts.map((p, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--ink-faint)" font-size="11">${esc(p.label || "")}</text>`).join("");
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="자산 추이 그래프">
        <line x1="${padL}" y1="${baseY.toFixed(1)}" x2="${W - padR}" y2="${baseY.toFixed(1)}" stroke="var(--line-strong)" stroke-dasharray="4 4" />
        <text x="${padL - 8}" y="${(baseY + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">${Math.round(baseKrw / 10000)}만</text>
        <text x="${padL - 8}" y="${(padT + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">${(maxV / 10000).toFixed(1)}만</text>
        <text x="${padL - 8}" y="${(H - padB + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">${(minV / 10000).toFixed(1)}만</text>
        <polyline fill="none" stroke="#6366f1" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${linePts}" />
        ${dots}
        ${labels}
      </svg>
    `;
  }

  function renderPerfSvg(curve) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "시작", realizedKrw: 0 }];
    const W = 640, H = 140, padL = 56, padR = 20, padT = 18, padB = 28;
    const vals = pts.map((p) => Number(p.realizedKrw || 0));
    const maxAbs = Math.max(500, ...vals.map((v) => Math.abs(v)));
    const zeroY = padT + (H - padT - padB) / 2;
    const slotW = (W - padL - padR) / Math.max(1, pts.length);
    const barW = Math.min(36, Math.max(12, slotW * 0.45));
    const bars = pts.map((p, i) => {
      const v = Number(p.realizedKrw || 0);
      const h = (Math.abs(v) / maxAbs) * ((H - padT - padB) / 2);
      const x = padL + slotW * i + (slotW - barW) / 2;
      const y = v >= 0 ? zeroY - h : zeroY;
      const color = v >= 0 ? "#22c55e" : "#ef4444";
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, h).toFixed(1)}" rx="3" fill="${color}" opacity="0.85" />
              <text x="${(x + barW / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="var(--ink-faint)" font-size="11">${esc(p.label || "")}</text>`;
    }).join("");
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="누적 손익 막대 그래프">
        <line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${W - padR}" y2="${zeroY.toFixed(1)}" stroke="var(--line-strong)" />
        <text x="${padL - 8}" y="${(zeroY + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">0원</text>
        <text x="${padL - 8}" y="${(padT + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">+${maxAbs.toLocaleString("ko-KR")}</text>
        <text x="${padL - 8}" y="${(H - padB + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10.5">-${maxAbs.toLocaleString("ko-KR")}</text>
        ${bars}
      </svg>
    `;
  }

  async function loadPaperDashboard() {
    const mount = document.getElementById("ai-paper-mount");
    if (!mount) return;

    let paper = null;
    let liveBtcKrw = null;
    try {
      const [rPaper, rGlobal] = await Promise.all([
        fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" }),
        fetch("/api/global", { cache: "no-store" }).catch(() => null)
      ]);
      if (!rPaper.ok) throw new Error("http " + rPaper.status);
      paper = await rPaper.json();
      if (rGlobal && rGlobal.ok) {
        const g = await rGlobal.json();
        if (g?.kimchi?.btcKrw) liveBtcKrw = Number(g.kimchi.btcKrw);
      }
    } catch {
      mount.innerHTML = `<div class="card"><div class="kpi-label">AI 가상투자 대시보드</div><div class="kpi-sub">가상투자 기록을 불러오지 못했어요.</div></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const limits = cfg.lossLimits || {};
    const assum = cfg.assumptions || {};
    const signals = Array.isArray(paper.signals) ? paper.signals : [];
    const notes = Array.isArray(paper.notes) ? paper.notes : [];
    const deposits = Array.isArray(paper.deposits) ? paper.deposits : [];
    const closed = Array.isArray(paper.closedPositions) ? paper.closedPositions : [];
    const incidents = Array.isArray(paper.incidents) ? paper.incidents : [];

    const totalBudget = Number(cfg.totalBudgetKrw || 500000);
    const cashKrw = Number(st.cashKrw || 0);
    const positions = buildPositions(signals, liveBtcKrw);
    const totalFees = positions.reduce((acc, p) => acc + p.feeKrw, 0);
    const totalPosEval = positions.reduce((acc, p) => acc + p.evalKrw, 0);
    const unrealizedKrw = positions.reduce((acc, p) => acc + p.pnlKrw, 0);
    const liveTotalEval = positions.length ? totalPosEval + cashKrw : Number(st.evalKrw || totalBudget);
    const totalDeltaKrw = liveTotalEval - totalBudget;
    const totalDeltaPct = totalBudget ? (totalDeltaKrw / totalBudget) * 100 : 0;

    const curve = Array.isArray(paper.equityCurve) ? [...paper.equityCurve] : [];
    if (liveBtcKrw && curve.length) {
      curve.push({ label: "현재", evalKrw: Math.round(liveTotalEval), realizedKrw: Math.round(totalDeltaKrw) });
    }
    let peak = totalBudget, mddPct = 0;
    curve.forEach((pt) => {
      const v = Number(pt.evalKrw || totalBudget);
      if (v > peak) peak = v;
      const dd = peak > 0 ? ((v - peak) / peak) * 100 : 0;
      if (dd < mddPct) mddPct = dd;
    });

    const dailyStopKrw = Number(limits.dailyStopKrw ?? -10000);
    const totalStopKrw = Number(limits.totalStopKrw ?? -50000);
    const dailyRoomKrw = Math.max(0, totalDeltaKrw - dailyStopKrw);
    const totalRoomKrw = Math.max(0, totalDeltaKrw - totalStopKrw);
    const updatedMs = new Date(paper.updatedAt || 0).getTime();
    const isStale = !Number.isFinite(updatedMs) || (Date.now() - updatedMs) > 24 * 60 * 60 * 1000;
    const lastErr = incidents.find((i) => i.level === "error") || null;

    const krEval = positions.filter((p) => p.marketKey !== "btc").reduce((a, p) => a + p.evalKrw, 0);
    const btcEval = positions.filter((p) => p.marketKey === "btc").reduce((a, p) => a + p.evalKrw, 0);
    const denom = Math.max(1, liveTotalEval);
    const krShare = (krEval / denom) * 100;
    const btcShare = (btcEval / denom) * 100;
    const cashShare = (cashKrw / denom) * 100;
    const targetKr = Number(cfg.targetWeights?.krPct ?? 70);
    const targetBtc = Number(cfg.targetWeights?.btcPct ?? 30);
    const krDiff = krShare - targetKr;
    const btcDiff = btcShare - targetBtc;

    const signCls = (v) => v > 0 ? "up" : v < 0 ? "down" : "";
    const badgeTone = st.halted ? "warn" : "done";

    mount.innerHTML = `
      <div class="card" style="margin-bottom:14px;">
        <div class="badges" style="margin-bottom:6px;">
          <span class="badge ${badgeTone}">${st.halted ? "⛔ 시스템 정지" : "● 자동 가상 운용 중"}</span>
          <span class="badge ${isStale ? "warn" : "done"}">${isStale ? "데이터 지연 확인 필요" : "데이터 상태 정상"}</span>
          <span class="badge plan">${esc(cfg.ruleVersion || "v1.0-paper-auto")}</span>
          ${liveBtcKrw ? `<span class="badge done">BTC 실시간 반영 (60초 갱신)</span>` : `<span class="badge warn">BTC 실시간 응답 대기</span>`}
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:1.12rem;font-weight:800;">AI 가상투자 · 50만 원</div>
            <p class="item-desc" style="margin:6px 0 0;">${esc(paper.publicNotice || "")} · 마지막 체결 갱신 ${fmtTime(paper.updatedAt)}</p>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn" type="button" id="paper-export-json" style="padding:5px 10px;font-size:0.76rem;">JSON 내보내기</button>
            <button class="btn" type="button" id="paper-export-csv" style="padding:5px 10px;font-size:0.76rem;">CSV 내보내기</button>
          </div>
        </div>
        <div style="margin-top:12px;">
          <div style="display:flex;height:9px;border-radius:999px;overflow:hidden;background:var(--line);gap:2px;">
            <div style="width:${krShare}%;background:#4f46e5;"></div>
            <div style="width:${btcShare}%;background:#38bdf8;"></div>
            <div style="width:${cashShare}%;background:rgba(148,163,184,0.35);"></div>
          </div>
          <div class="kpi-sub" style="margin-top:6px;display:flex;gap:12px;flex-wrap:wrap;font-size:0.78rem;">
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#4f46e5;margin-right:4px;"></i>국내 ${krShare.toFixed(1)}% (${won(krEval)})</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#38bdf8;margin-right:4px;"></i>BTC ${btcShare.toFixed(1)}% (${won(btcEval)})</span>
            <span><i style="display:inline-block;width:8px;height:8px;border-radius:50%;background:rgba(148,163,184,0.6);margin-right:4px;"></i>현금 ${cashShare.toFixed(1)}% (${won(cashKrw)})</span>
          </div>
        </div>
      </div>

      <section class="grid-4" style="margin-bottom:16px;">
        <div class="card">
          <div class="kpi-label">총자산 (가상)</div>
          <div class="kpi-value">${won(liveTotalEval)}</div>
          <div class="kpi-sub">시작 원금 ${won(totalBudget)}</div>
        </div>
        <div class="card">
          <div class="kpi-label">누적 손익</div>
          <div class="kpi-value ${signCls(totalDeltaKrw)}">${signedWon(totalDeltaKrw)}</div>
          <div class="kpi-sub">${pct(totalDeltaPct)} · 비용 ${won(totalFees)} 포함</div>
        </div>
        <div class="card">
          <div class="kpi-label">미실현 손익</div>
          <div class="kpi-value ${signCls(unrealizedKrw)}">${signedWon(unrealizedKrw)}</div>
          <div class="kpi-sub">보유 ${positions.length}종목 평가 기준</div>
        </div>
        <div class="card">
          <div class="kpi-label">BTC 시세 (Upbit)</div>
          <div class="kpi-value" style="font-size:1.12rem;">${liveBtcKrw ? won(liveBtcKrw) : "—"}</div>
          <div class="kpi-sub">한도 일일 ${limits.dailyStopPct ?? -2}% · 전체 ${limits.totalStopPct ?? -10}%</div>
        </div>
      </section>

      <div class="section-head">
        <h2>자산 추이 · 최대 낙폭(MDD)</h2>
        <span class="kpi-sub">점선 = 시작 원금 50만 원 · MDD ${mddPct.toFixed(2)}%</span>
      </div>
      <section class="card" style="margin-bottom:16px;">
        ${renderEquitySvg(curve, totalBudget)}
      </section>

      <div class="section-head">
        <h2>안전장치 상태</h2>
        <span class="kpi-sub">목표 대비 차이 · 국내 ${krDiff >= 0 ? "+" : ""}${krDiff.toFixed(1)}%p · BTC ${btcDiff >= 0 ? "+" : ""}${btcDiff.toFixed(1)}%p</span>
      </div>
      <section class="grid-3" style="margin-bottom:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;">
        <div class="card" style="padding:12px;"><div class="kpi-label">일일 -2% 한도 여유</div><div style="font-weight:800;margin-top:4px;">${won(dailyRoomKrw)}</div><div class="kpi-sub">기준 ${won(dailyStopKrw)}</div></div>
        <div class="card" style="padding:12px;"><div class="kpi-label">전체 -10% 한도 여유</div><div style="font-weight:800;margin-top:4px;">${won(totalRoomKrw)}</div><div class="kpi-sub">기준 ${won(totalStopKrw)}</div></div>
        <div class="card" style="padding:12px;"><div class="kpi-label">중복 주문 차단</div><div style="font-weight:800;margin-top:4px;">활성 (${st.duplicateBlockedCount ?? 0}건)</div><div class="kpi-sub">고유 ID 기준</div></div>
        <div class="card" style="padding:12px;"><div class="kpi-label">데이터 지연 중단</div><div style="font-weight:800;margin-top:4px;">${liveBtcKrw ? "정상" : "신규 중단"}</div><div class="kpi-sub">지연 시 주문 차단</div></div>
        <div class="card" style="padding:12px;"><div class="kpi-label">긴급 정지 여부</div><div style="font-weight:800;margin-top:4px;">${st.halted ? "정지됨" : "해제(정상)"}</div><div class="kpi-sub">관리자 제어 가능</div></div>
        <div class="card" style="padding:12px;"><div class="kpi-label">마지막 오류</div><div style="font-weight:800;margin-top:4px;">${lastErr ? esc(lastErr.source) : "없음"}</div><div class="kpi-sub">${lastErr ? fmtTime(lastErr.ts) : "오류 0건"}</div></div>
      </section>

      <div class="section-head">
        <h2>성과</h2>
        <span class="kpi-sub">구간별 누적 손익 (수수료·슬리피지 반영)</span>
      </div>
      <section class="card" style="margin-bottom:16px;">
        ${renderPerfSvg(curve)}
      </section>

      <div class="section-head">
        <h2>열린 포지션</h2>
        <span class="kpi-sub">${positions.length}종목 + 대기 현금</span>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${positions.length ? positions.map((p) => `
          <div class="clean-row" style="align-items:center;gap:10px;flex-wrap:wrap;">
            <div class="clean-row-main" style="min-width:190px;flex:1;">
              <span class="clean-row-title">${esc(p.asset)} <span class="badge ${p.marketKey === "btc" ? "plan" : "done"}" style="margin-left:4px;">${p.marketKey === "btc" ? "코인 현물" : "국내 ETF"}</span>${p.isLive ? ` <span class="badge done">실시간</span>` : ""}</span>
              <span class="clean-row-sub">수량 ${fmtQty(p.asset, p.qty)} · 진입 ${won(p.avgPrice)} · 현재 ${won(p.lastPriceKrw)} · 비용 ${won(p.feeKrw)}</span>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:800;font-size:0.95rem;">${won(p.evalKrw)}</div>
              <div class="kpi-sub ${signCls(p.pnlKrw)}">${signedWon(p.pnlKrw)} (${pct(p.pnlPct)})</div>
            </div>
          </div>
        `).join("") : `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">열린 포지션이 없어요.</span></div></div>`}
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

      <div class="section-head">
        <h2>매매 노트 ${notes.length}편</h2>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${notes.length ? notes.map((n) => `
          <div class="clean-row" style="align-items:flex-start;">
            <div class="clean-row-main">
              <span class="clean-row-sub" style="display:block;font-size:0.75rem;">${esc(n.date)}</span>
              <span class="clean-row-title" style="display:block;margin:3px 0 4px;">${esc(n.title)}</span>
              <span class="clean-row-sub" style="display:block;white-space:normal;line-height:1.55;">${esc(n.body)}</span>
            </div>
          </div>
        `).join("") : `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">아직 작성된 매매 노트가 없어요.</span></div></div>`}
      </section>

      <div class="section-head">
        <h2>입출금 내역</h2>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${deposits.map((d) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(d.date)} · ${esc(d.type)}</span>
              <span class="clean-row-sub">${esc(d.note)}</span>
            </div>
            <span style="font-weight:800;">+${won(d.amountKrw)}</span>
          </div>
        `).join("")}
      </section>

      <div class="section-head">
        <h2>청산된 포지션</h2>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${closed.length ? closed.map((c) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(c.asset)}</span>
              <span class="clean-row-sub">${esc(c.summary)}</span>
            </div>
            <span class="${signCls(c.pnlKrw)}">${signedWon(c.pnlKrw)}</span>
          </div>
        `).join("") : `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">아직 청산(매도 종료)된 포지션이 없어요.</span></div></div>`}
      </section>

      <div class="section-head">
        <h2>주문 신호 · 체결 로그</h2>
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
        ${incidents.map((inc) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(inc.source || "시스템")} · ${esc(inc.message || "")}</span>
              <span class="clean-row-sub">${fmtTime(inc.ts)}</span>
            </div>
            <span class="badge ${inc.level === "error" ? "warn" : "plan"}">${esc(inc.level === "error" ? "오류" : "안내")}</span>
          </div>
        `).join("")}
      </section>

      <div class="meta-note" style="margin-bottom:16px;">
        수수료·슬리피지 가정: 국내 ${assum.krFeePct ?? 0.015}% / 코인 ${assum.btcFeePct ?? 0.05}% / 슬리피지 ${assum.slippagePct ?? 0.05}% · 투자 권유가 아닌 개인 가상 검증 기록입니다.
      </div>
    `;

    const matchFilter = (s, fv) => {
      if (fv === "all") return true;
      if (fv === "filled") return String(s.fillStatus || "").includes("체결 완료");
      if (fv === "pending") return String(s.approvalStatus || "").includes("대기");
      if (fv === "rejected") return String(s.approvalStatus || "").includes("거절");
      return true;
    };

    const renderSignals = (fv) => {
      const listEl = mount.querySelector("#paper-signals-list");
      if (!listEl) return;
      const rows = signals.filter((s) => matchFilter(s, fv));
      if (!rows.length) {
        listEl.innerHTML = `<div class="clean-row"><div class="clean-row-main"><span class="clean-row-sub">해당 조건의 신호가 없어요.</span></div></div>`;
        return;
      }
      listEl.innerHTML = rows.map((s) => {
        const isFilled = String(s.fillStatus || "").includes("체결 완료");
        const isRejected = String(s.approvalStatus || "").includes("거절");
        return `
          <details class="clean-row" style="display:block;padding:12px 14px;">
            <summary style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;cursor:pointer;list-style:none;">
              <div class="clean-row-main" style="min-width:200px;flex:1;">
                <span class="clean-row-title">${esc(s.id)} · ${esc(s.asset)} (${esc(s.action)})</span>
                <span class="clean-row-sub" style="display:block;margin-top:3px;font-size:0.75rem;">${fmtTime(s.ts)} · 금액 ${won(s.amountKrw)} · 체결가 ${won(s.fillPriceKrw || s.suggestedPriceKrw)} · 눌러서 근거 보기 ▾</span>
              </div>
              <span class="badge ${isFilled ? "done" : isRejected ? "warn" : "plan"}">${esc(isFilled ? "체결 완료" : s.approvalStatus)}</span>
            </summary>
            <div class="kpi-sub" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line);line-height:1.65;white-space:normal;">
              <strong>판단 이유</strong>: ${esc(s.reason || "—")}<br/>
              <strong>데이터 근거</strong>: ${esc(s.dataBasis || "—")}<br/>
              <strong>규칙 버전</strong>: ${esc(s.ruleVersion || "—")} · <strong>승인 상태</strong>: ${esc(s.approvalStatus || "—")}<br/>
              <strong>기준가 → 체결가</strong>: ${won(s.suggestedPriceKrw)} → ${won(s.fillPriceKrw || s.suggestedPriceKrw)}<br/>
              <strong>수수료 / 슬리피지 가정</strong>: ${won(s.estFeeKrw)} / ${won(s.estSlippageKrw)} · <strong>체결 상태</strong>: ${esc(s.fillStatus || "미체결")}
            </div>
          </details>
        `;
      }).join("");
    };

    const dl = (name, text, mime) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: mime }));
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    const jBtn = mount.querySelector("#paper-export-json");
    if (jBtn) jBtn.onclick = () => dl("ai-paper-log.json", JSON.stringify(paper, null, 2), "application/json");
    const cBtn = mount.querySelector("#paper-export-csv");
    if (cBtn) {
      cBtn.onclick = () => {
        const hdr = "id,ts,market,asset,action,amountKrw,suggestedPriceKrw,fillPriceKrw,feeKrw,slippageKrw,approvalStatus,fillStatus,ruleVersion";
        const body = signals.map((s) => [s.id, s.ts, s.market, s.asset, s.action, s.amountKrw, s.suggestedPriceKrw, s.fillPriceKrw || "", s.estFeeKrw, s.estSlippageKrw, s.approvalStatus, s.fillStatus, s.ruleVersion].map((x) => `"${String(x ?? "").replaceAll('"', '""')}"`).join(","));
        dl("ai-paper-signals.csv", [hdr, ...body].join("\n"), "text/csv;charset=utf-8");
      };
    }

    if (window._vqPaperTimer) clearInterval(window._vqPaperTimer);
    window._vqPaperTimer = setInterval(() => {
      if (document.getElementById("ai-paper-mount") && !document.hidden) loadPaperDashboard();
    }, 60000);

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
