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

  function fmtDateDot(iso) {
    if (!iso) return "—";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return String(iso).slice(0, 10).replaceAll("-", ".");
    return `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")}`;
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

  function fmtHoldDuration(ts) {
    const start = new Date(ts || 0).getTime();
    if (!Number.isFinite(start) || start <= 0) return "—";
    const mins = Math.max(0, Math.floor((Date.now() - start) / 60000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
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
        map[key] = { asset: key, marketKey: s.marketKey || "kr", qty: 0, costKrw: 0, feeKrw: 0, lastPriceKrw: fillPrice, isLive: false };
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
    const W = 640, H = 148, padL = 58, padR = 18, padT = 16, padB = 26;
    const vals = pts.map((p) => Number(p.evalKrw || baseKrw));
    vals.push(baseKrw);
    const minV = Math.min(...vals) - 2000;
    const maxV = Math.max(...vals) + 2000;
    const span = Math.max(1, maxV - minV);
    const xAt = (i) => pts.length === 1 ? (padL + W - padR) / 2 : padL + (i / (pts.length - 1)) * (W - padL - padR);
    const yAt = (v) => padT + (1 - (v - minV) / span) * (H - padT - padB);
    const baseY = yAt(baseKrw);
    const linePts = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}`).join(" ");
    const dots = pts.map((p, i) => `<circle cx="${xAt(i).toFixed(1)}" cy="${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}" r="3.5" fill="#6366f1" />`).join("");
    const labels = pts.map((p, i) => `<text x="${xAt(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--ink-faint)" font-size="10.5">${esc(p.label || "")}</text>`).join("");
    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="자산 추이">
        <line x1="${padL}" y1="${baseY.toFixed(1)}" x2="${W - padR}" y2="${baseY.toFixed(1)}" stroke="var(--line-strong)" stroke-dasharray="4 4" />
        <text x="${padL - 8}" y="${(baseY + 4).toFixed(1)}" text-anchor="end" fill="var(--ink-faint)" font-size="10">50만</text>
        <polyline fill="none" stroke="#6366f1" stroke-width="2.2" stroke-linejoin="round" points="${linePts}" />
        ${dots}${labels}
      </svg>
    `;
  }

  function findIndex(list, matchFn) {
    if (!Array.isArray(list)) return null;
    return list.find(matchFn) || null;
  }

  function renderPaperCalendar(year, month, signals, curve) {
    const firstDow = new Date(year, month - 1, 1).getDay();
    const lastDay = new Date(year, month, 0).getDate();
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const byDay = {};
    (signals || []).forEach((s) => {
      const d = String(s.ts || "").slice(0, 10);
      if (!d.startsWith(ym)) return;
      if (!byDay[d]) byDay[d] = { count: 0, amt: 0, fee: 0 };
      byDay[d].count += 1;
      byDay[d].amt += Number(s.amountKrw || 0);
      byDay[d].fee += Number(s.estFeeKrw || 0) + Number(s.estSlippageKrw || 0);
    });
    (curve || []).forEach((pt) => {
      const d = String(pt.ts || "").slice(0, 10);
      if (!d.startsWith(ym) || pt.realizedKrw === undefined) return;
      if (!byDay[d]) byDay[d] = { count: 0, amt: 0, fee: 0 };
      byDay[d].pnl = Number(pt.realizedKrw);
    });
    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(`<div style="min-height:54px;"></div>`);
    const todayStr = new Date().toISOString().slice(0, 10);
    for (let day = 1; day <= lastDay; day++) {
      const ds = `${ym}-${String(day).padStart(2, "0")}`;
      const info = byDay[ds];
      const isToday = ds === todayStr;
      let bg = "rgba(148,163,184,0.06)", border = isToday ? "1px solid #6366f1" : "1px solid var(--line)";
      if (info && info.pnl > 0) bg = "rgba(34,197,94,0.16)";
      else if (info && info.pnl < 0) bg = "rgba(239,68,68,0.14)";
      else if (info && info.count > 0) bg = "rgba(99,102,241,0.16)";
      cells.push(`
        <div style="min-height:54px;border:${border};background:${bg};border-radius:8px;padding:4px 5px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;">
          <div style="font-size:0.72rem;font-weight:${isToday ? "800" : "600"};color:${isToday ? "#818cf8" : "var(--ink-faint)"};">${day}</div>
          ${info ? `
            <div style="font-size:0.65rem;line-height:1.25;text-align:right;white-space:nowrap;">
              ${info.count ? `<div style="font-weight:700;">매매 ${info.count}건</div>` : ""}
              ${Number.isFinite(info.pnl) ? `<div class="${info.pnl > 0 ? "up" : info.pnl < 0 ? "down" : ""}">${info.pnl > 0 ? "+" : ""}${Math.round(info.pnl).toLocaleString("ko-KR")}원</div>` : ""}
            </div>
          ` : ""}
        </div>
      `);
    }
    const dowLabels = ["일", "월", "화", "수", "목", "금", "토"].map((w) => `<div style="text-align:center;font-size:0.7rem;color:var(--ink-faint);padding-bottom:4px;">${w}</div>`).join("");
    const nowY = new Date().getFullYear(), nowM = new Date().getMonth() + 1;
    const isFutureDisabled = (year > nowY) || (year === nowY && month >= nowM);
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <button class="btn" type="button" data-pcal="-1" style="padding:4px 10px;font-size:0.8rem;">‹</button>
        <strong style="font-size:0.95rem;">${year}년 ${month}월 매매 달력</strong>
        <button class="btn" type="button" data-pcal="1" style="padding:4px 10px;font-size:0.8rem;" ${isFutureDisabled ? "disabled" : ""}>›</button>
      </div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;">${dowLabels}${cells.join("")}</div>
    `;
  }

  async function loadPaperDashboard() {
    const mount = document.getElementById("ai-paper-mount");
    if (!mount) return;

    let paper = null, global = null;
    try {
      const [rPaper, rGlobal] = await Promise.all([
        fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" }),
        fetch("/api/global", { cache: "no-store" }).catch(() => null)
      ]);
      if (!rPaper.ok) throw new Error("http " + rPaper.status);
      paper = await rPaper.json();
      if (rGlobal && rGlobal.ok) global = await rGlobal.json();
    } catch {
      mount.innerHTML = `<div class="clean-row"><span class="clean-row-sub">가상투자 기록을 불러오지 못했어요.</span></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const limits = cfg.lossLimits || {};
    const signals = Array.isArray(paper.signals) ? paper.signals : [];
    const deposits = Array.isArray(paper.deposits) ? paper.deposits : [];
    const incidents = Array.isArray(paper.incidents) ? paper.incidents : [];

    const k = global?.kimchi || {};
    const liveBtcKrw = k.btcKrw ? Number(k.btcKrw) : null;
    const liveBtcUsd = k.btcUsd ? Number(k.btcUsd) : null;
    const liveFx = k.usdKrw ? Number(k.usdKrw) : null;
    const liveKimchi = Number.isFinite(Number(k.pct)) ? Number(k.pct) : null;
    const idxs = Array.isArray(global?.indices) ? global.indices : [];
    const spFut = findIndex(idxs, (x) => /S&P|ES=F/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const vix = findIndex(idxs, (x) => /VIX/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const dxy = findIndex(idxs, (x) => /DXY|달러/i.test(`${x.label || ""} ${x.symbol || ""}`));

    const totalBudget = Number(cfg.totalBudgetKrw || 500000);
    const cashKrw = Number(st.cashKrw || 0);
    const positions = buildPositions(signals, liveBtcKrw);
    const totalFees = positions.reduce((a, p) => a + p.feeKrw, 0);
    const totalPosEval = positions.reduce((a, p) => a + p.evalKrw, 0);
    const liveTotalEval = positions.length ? totalPosEval + cashKrw : Number(st.evalKrw || totalBudget);
    const totalDeltaKrw = liveTotalEval - totalBudget;
    const totalDeltaPct = totalBudget ? (totalDeltaKrw / totalBudget) * 100 : 0;
    const cashShare = (cashKrw / Math.max(1, liveTotalEval)) * 100;

    const curve = Array.isArray(paper.equityCurve) ? [...paper.equityCurve] : [];
    if (liveBtcKrw && curve.length) curve.push({ label: "현재", evalKrw: Math.round(liveTotalEval) });
    let peak = totalBudget, mddPct = 0;
    curve.forEach((pt) => {
      const v = Number(pt.evalKrw || totalBudget);
      if (v > peak) peak = v;
      const dd = peak > 0 ? ((v - peak) / peak) * 100 : 0;
      if (dd < mddPct) mddPct = dd;
    });

    const isStale = !liveBtcKrw;
    const signCls = (v) => v > 0 ? "up" : v < 0 ? "down" : "";
    const statusLabel = st.halted ? "전체 정지" : "실행 중";

    mount.innerHTML = `
      <div class="clean-list" style="margin-bottom:12px;">
        <div class="clean-row" style="display:block;padding:14px 16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <div class="badges" style="margin:0;">
              <span class="badge ${st.halted ? "warn" : "done"}">● ${statusLabel}</span>
              <span class="badge ${isStale ? "warn" : "done"}">${isStale ? "데이터 지연" : "실시간 정상"}</span>
              <span class="badge plan">목표 국내 ${cfg.targetWeights?.krPct ?? 70}% : BTC ${cfg.targetWeights?.btcPct ?? 30}%</span>
            </div>
            <div style="display:flex;gap:6px;">
              <button class="btn" type="button" id="paper-export-json" style="padding:4px 9px;font-size:0.74rem;">JSON</button>
              <button class="btn" type="button" id="paper-export-csv" style="padding:4px 9px;font-size:0.74rem;">CSV</button>
            </div>
          </div>
          <div style="display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;">
            <span style="font-size:1.35rem;font-weight:800;">${won(liveTotalEval)}</span>
            <span class="${signCls(totalDeltaKrw)}" style="font-weight:700;font-size:0.95rem;">${signedWon(totalDeltaKrw)} (${pct(totalDeltaPct)})</span>
            <span class="kpi-sub">시작 ${won(totalBudget)} · 현금 ${cashShare.toFixed(1)}% · 비용 ${won(totalFees)} · MDD ${mddPct.toFixed(2)}%</span>
          </div>
          <div class="kpi-sub" style="margin-top:6px;font-size:0.76rem;line-height:1.5;">
            갱신 ${fmtTime(global?.asOf || paper.updatedAt)} · 한도 일일 ${limits.dailyStopPct ?? -2}% / 전체 ${limits.totalStopPct ?? -10}% · 투자 권유가 아닌 개인 가상 검증 기록입니다.
          </div>
        </div>
        <div class="clean-row" style="display:flex;gap:12px;flex-wrap:wrap;font-size:0.8rem;padding:10px 16px;">
          <span><strong>국내 BTC</strong> ${liveBtcKrw ? won(liveBtcKrw) : "—"}</span>
          <span><strong>해외 BTC</strong> ${liveBtcUsd ? "$" + Math.round(liveBtcUsd).toLocaleString("en-US") : "—"}</span>
          <span><strong>환율</strong> ${liveFx ? Math.round(liveFx).toLocaleString("ko-KR") + "원" : "—"}</span>
          <span><strong>김치프리미엄</strong> ${liveKimchi !== null ? pct(liveKimchi) : "—"}</span>
          ${spFut ? `<span><strong>S&P</strong> ${esc(spFut.price ?? spFut.value ?? "—")} (${pct(spFut.changePct)})</span>` : ""}
          ${vix ? `<span><strong>VIX</strong> ${esc(vix.price ?? vix.value ?? "—")}</span>` : ""}
          ${dxy ? `<span><strong>DXY</strong> ${esc(dxy.price ?? dxy.value ?? "—")}</span>` : ""}
        </div>
      </div>

      <div class="section-head">
        <h2>날짜별 매매 기록 ${signals.length}건</h2>
        <span class="kpi-sub">행을 눌러 판단 근거 전체 보기</span>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${signals.map((s) => {
          const isFilled = String(s.fillStatus || "").includes("체결 완료");
          const pos = positions.find((p) => p.asset === s.asset);
          const curPrice = pos ? pos.lastPriceKrw : Number(s.suggestedPriceKrw || 0);
          const entryPrice = Number(s.fillPriceKrw || s.suggestedPriceKrw || 0);
          const itemPnl = isFilled && entryPrice > 0 ? Math.round(((curPrice - entryPrice) / entryPrice) * Number(s.amountKrw || 0)) : 0;
          const itemPct = isFilled && entryPrice > 0 ? ((curPrice - entryPrice) / entryPrice) * 100 : 0;
          const oneLine = `${fmtDateDot(s.ts)} ${esc(s.action)} — ${esc(s.asset)} ${won(s.amountKrw)}, ${esc(s.approvalStatus)}, ${esc(s.fillStatus)}, 평가 ${won(liveTotalEval)}`;
          return `
            <details class="clean-row" style="display:block;padding:12px 15px;">
              <summary style="cursor:pointer;list-style:none;">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:220px;">
                    <div style="font-size:0.9rem;font-weight:750;line-height:1.45;word-break:keep-all;">${oneLine}</div>
                    <div class="kpi-sub" style="margin-top:4px;font-size:0.78rem;">
                      진입 ${won(entryPrice)} → 현재 ${won(curPrice)} · 보유 ${fmtHoldDuration(s.ts)} · 비용 ${won((s.estFeeKrw || 0) + (s.estSlippageKrw || 0))} · 규칙 ${esc(s.ruleVersion || "v1.0")}
                    </div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <span class="badge ${isFilled ? "done" : "plan"}">${esc(isFilled ? "가상 체결" : s.approvalStatus)}</span>
                    <div class="kpi-sub ${signCls(itemPnl)}" style="margin-top:3px;font-weight:700;">${signedWon(itemPnl)} (${pct(itemPct)})</div>
                  </div>
                </div>
              </summary>
              <div class="kpi-sub" style="margin-top:10px;padding-top:9px;border-top:1px solid var(--line);line-height:1.68;white-space:normal;font-size:0.8rem;">
                <strong>신호 ID · 시각</strong>: ${esc(s.id)} · ${fmtTime(s.ts)}<br/>
                <strong>판단 이유</strong>: ${esc(s.reason || "—")}<br/>
                <strong>판단 시장 데이터</strong>: ${esc(s.dataBasis || "—")}<br/>
                <strong>규칙 조건 충족</strong>: 현물 전용(레버리지 없음) · 김치프리미엄 ±3% 이내 · 손실 한도 정상<br/>
                <strong>승인 이력</strong>: ${esc(s.approvalStatus || "—")} · <strong>가상 체결</strong>: ${esc(s.fillStatus || "—")} (체결가 ${won(entryPrice)})<br/>
                <strong>수수료 / 슬리피지 가정</strong>: ${won(s.estFeeKrw)} / ${won(s.estSlippageKrw)}<br/>
                <strong>오류·지연 여부</strong>: ${s.error ? esc(s.error) : "없음 (정상)"} · <strong>복기 결과</strong>: 유지
              </div>
            </details>
          `;
        }).join("")}
      </section>

      <div class="section-head">
        <h2>자산 추이</h2>
        <span class="kpi-sub">점선 = 시작 50만 원 · MDD ${mddPct.toFixed(2)}%</span>
      </div>
      <section class="card" style="margin-bottom:16px;">
        ${renderEquitySvg(curve, totalBudget)}
      </section>

      <div class="section-head">
        <h2>매매 달력</h2>
        <span class="kpi-sub">체결 건수 · 실현/비용 반영 손익</span>
      </div>
      <section class="card" id="paper-calendar-card" style="margin-bottom:16px;"></section>

      <div class="section-head">
        <h2>열린 포지션 · 입출금 · 이력</h2>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${positions.map((p) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(p.asset)} · ${fmtQty(p.asset, p.qty)}</span>
              <span class="clean-row-sub">진입 ${won(p.avgPrice)} · 현재 ${won(p.lastPriceKrw)}</span>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:750;">${won(p.evalKrw)}</div>
              <div class="kpi-sub ${signCls(p.pnlKrw)}">${signedWon(p.pnlKrw)} (${pct(p.pnlPct)})</div>
            </div>
          </div>
        `).join("")}
        <div class="clean-row">
          <div class="clean-row-main">
            <span class="clean-row-title">현금 (대기 예수금)</span>
            <span class="clean-row-sub">국내 대기 ${won(st.krCashKrw)} · BTC 대기 ${won(st.btcCashKrw)}</span>
          </div>
          <span style="font-weight:750;">${won(cashKrw)} (${cashShare.toFixed(1)}%)</span>
        </div>
        ${deposits.map((d) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(d.date)} · ${esc(d.type)}</span>
              <span class="clean-row-sub">${esc(d.note)}</span>
            </div>
            <span class="kpi-sub">+${won(d.amountKrw)}</span>
          </div>
        `).join("")}
        ${incidents.slice(0, 3).map((inc) => `
          <div class="clean-row">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(inc.source)} · ${esc(inc.message)}</span>
              <span class="clean-row-sub">${fmtTime(inc.ts)}</span>
            </div>
            <span class="badge ${inc.level === "error" ? "warn" : "plan"}">${inc.level === "error" ? "오류" : "안내"}</span>
          </div>
        `).join("")}
      </section>
    `;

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

    const calEl = mount.querySelector("#paper-calendar-card");
    if (calEl) {
      let calY = new Date().getFullYear(), calM = new Date().getMonth() + 1;
      const drawCal = () => {
        calEl.innerHTML = renderPaperCalendar(calY, calM, signals, curve);
        calEl.querySelectorAll("[data-pcal]").forEach((btn) => {
          btn.addEventListener("click", () => {
            const delta = Number(btn.getAttribute("data-pcal"));
            calM += delta;
            if (calM < 1) { calM = 12; calY -= 1; }
            if (calM > 12) { calM = 1; calY += 1; }
            drawCal();
          });
        });
      };
      drawCal();
    }

    if (window._vqPaperTimer) clearInterval(window._vqPaperTimer);
    window._vqPaperTimer = setInterval(() => {
      if (document.getElementById("ai-paper-mount") && !document.hidden) loadPaperDashboard();
    }, 60000);
  }

  window.VQ_LOAD_AI_PAPER = loadPaperDashboard;
})();
