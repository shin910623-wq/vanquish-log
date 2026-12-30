(function () {
  const STALE_MS = 20 * 60 * 1000; // 20분 이내 갱신 시 실시간 정상, 초과 시 지연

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

  function fmtHHMM(iso) {
    if (!iso) return "—";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "—";
    return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
  }

  function fmtTime(iso) {
    if (!iso) return "미확인";
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return "미확인";
    return `${String(dt.getMonth() + 1).padStart(2, "0")}.${String(dt.getDate()).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
  }

  function isIndicatorStale(iso) {
    if (!iso) return true;
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return true;
    return (Date.now() - t) > STALE_MS;
  }

  function fmtHoldDuration(ts) {
    const start = new Date(ts || 0).getTime();
    if (!Number.isFinite(start) || start <= 0) return "—";
    const mins = Math.max(0, Math.floor((Date.now() - start) / 60000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
  }

  function pnlColor(v) {
    if (v > 0) return "#e11d64"; // 이익: 핑크
    if (v < 0) return "#2b7de9"; // 손실: 파랑
    return "var(--ink)";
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
      map[key].costKrw += fillPrice * qty; // 체결가 기준 원가로 통일 (행 손익과 합계 일치)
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

  // #6: Y-axis labels, unit (원), 0-line, gain up / loss down, compact height when sparse, no exaggerated crash
  function renderPerfComboSvg(curve, baseBudget) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "시작", deltaKrw: 0 }];
    const isSparse = pts.length <= 3;
    const W = 720, H = isSparse ? 150 : 184, padL = 64, padR = 24, padT = 20, padB = 30;
    const vals = pts.flatMap((p) => [Number(p.barKrw ?? p.deltaKrw ?? 0), Number(p.cumKrw ?? p.deltaKrw ?? 0)]);
    const minScale = Math.max(200, Math.round(baseBudget * 0.001)); // 작은 손익도 읽히되 과장 방지
    const maxAbs = Math.max(minScale, ...vals.map((v) => Math.abs(v) * 1.15));
    const midY = padT + (H - padT - padB) * 0.5;
    const barMaxH = (H - padT - padB) * 0.44;
    const slotW = (W - padL - padR) / Math.max(1, pts.length);
    const barW = Math.min(26, Math.max(10, slotW * 0.28));

    const yTop = padT;
    const yBot = H - padB;
    const yLabel = (v) => `${v > 0 ? "+" : ""}${Math.round(v).toLocaleString("ko-KR")}원`;

    const bars = pts.map((p, i) => {
      const v = Number(p.barKrw ?? p.deltaKrw ?? 0);
      const h = Math.max(v === 0 ? 0 : 4, (Math.abs(v) / maxAbs) * barMaxH);
      const x = padL + slotW * i + (slotW - barW) / 2;
      const y = v >= 0 ? midY - h : midY;
      const fill = v >= 0 ? "#e5484d" : "#2b7de9";
      return h > 0 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${fill}" />` : "";
    }).join("");

    const linePts = pts.map((p, i) => {
      const v = Number(p.cumKrw ?? p.deltaKrw ?? 0);
      const x = padL + slotW * i + slotW / 2;
      const y = midY - (v / maxAbs) * barMaxH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");

    const lastPt = pts[pts.length - 1];
    const lastX = padL + slotW * (pts.length - 1) + slotW / 2;
    const lastCum = Number(lastPt.cumKrw ?? lastPt.deltaKrw ?? 0);
    const lastY = midY - (lastCum / maxAbs) * barMaxH;

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="손익 추이 그래프">
        <line x1="${padL}" y1="${yTop}" x2="${W - padR}" y2="${yTop}" stroke="var(--line)" stroke-dasharray="3 3" stroke-width="0.8" />
        <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${W - padR}" y2="${midY.toFixed(1)}" stroke="var(--line-strong, var(--line))" stroke-width="1.2" />
        <line x1="${padL}" y1="${yBot}" x2="${W - padR}" y2="${yBot}" stroke="var(--line)" stroke-dasharray="3 3" stroke-width="0.8" />
        <text x="${padL - 8}" y="${yTop + 4}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${yLabel(maxAbs)}</text>
        <text x="${padL - 8}" y="${midY + 4}" text-anchor="end" fill="var(--ink-faint)" font-size="10">0원</text>
        <text x="${padL - 8}" y="${yBot + 4}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${yLabel(-maxAbs)}</text>
        ${bars}
        ${pts.length > 1 ? `<polyline fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round" points="${linePts}" opacity="0.85" />` : ""}
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.5" fill="var(--ink)" />
        <text x="${Math.min(W - padR, lastX + 8).toFixed(1)}" y="${Math.max(12, lastY - 8).toFixed(1)}" text-anchor="${lastX > W - 150 ? "end" : "start"}" fill="var(--ink)" font-size="11" font-weight="700">누적 ${yLabel(lastCum)}</text>
        <text x="${padL}" y="${H - 8}" fill="var(--ink-faint)" font-size="10">${esc(pts[0].label || "")}</text>
        <text x="${W - padR}" y="${H - 8}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${esc(lastPt.label || "")}</text>
      </svg>
    `;
  }

  // #2 & #6: Equity curve scaled strictly to tab budget with Y-axis labels
  function renderAreaEquitySvg(curve, baseKrw) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "시작", evalKrw: baseKrw }];
    const isSparse = pts.length <= 3;
    const W = 720, H = isSparse ? 150 : 184, padL = 70, padR = 20, padT = 18, padB = 30;
    const vals = pts.map((p) => Number(p.evalKrw || baseKrw));
    const minV = Math.min(...vals, baseKrw);
    const maxV = Math.max(...vals, baseKrw);
    const padSpan = Math.max(Math.round(baseKrw * 0.005), (maxV - minV) * 0.35);
    const lo = minV - padSpan;
    const hi = maxV + padSpan;
    const span = Math.max(1, hi - lo);
    const xAt = (i) => pts.length === 1 ? (padL + W - padR) / 2 : padL + (i / (pts.length - 1)) * (W - padL - padR);
    const yAt = (v) => padT + (1 - (v - lo) / span) * (H - padT - padB);
    const bottomY = H - padB;
    const linePts = pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}`).join(" ");
    const areaPath = pts.length > 1
      ? `M ${xAt(0).toFixed(1)},${bottomY} L ${pts.map((p, i) => `${xAt(i).toFixed(1)},${yAt(Number(p.evalKrw || baseKrw)).toFixed(1)}`).join(" L ")} L ${xAt(pts.length - 1).toFixed(1)},${bottomY} Z`
      : "";

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="자산 추이 영역 그래프">
        <defs>
          <linearGradient id="vqEqGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2b7de9" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#2b7de9" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        <line x1="${padL}" y1="${padT}" x2="${W - padR}" y2="${padT}" stroke="var(--line)" stroke-dasharray="3 3" stroke-width="0.8" />
        <line x1="${padL}" y1="${bottomY}" x2="${W - padR}" y2="${bottomY}" stroke="var(--line)" stroke-width="1" />
        <text x="${padL - 8}" y="${padT + 4}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${won(hi)}</text>
        <text x="${padL - 8}" y="${bottomY + 4}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${won(lo)}</text>
        ${areaPath ? `<path d="${areaPath}" fill="url(#vqEqGrad)" />` : ""}
        ${pts.length > 1 ? `<polyline fill="none" stroke="#2b7de9" stroke-width="2" stroke-linejoin="round" points="${linePts}" />` : `<circle cx="${xAt(0).toFixed(1)}" cy="${yAt(vals[0]).toFixed(1)}" r="4" fill="#2b7de9" />`}
        <text x="${padL}" y="${H - 8}" fill="var(--ink-faint)" font-size="10">${esc(pts[0].label || "")}</text>
        <text x="${W - padR}" y="${H - 8}" text-anchor="end" fill="var(--ink-faint)" font-size="10">${esc(pts[pts.length - 1].label || "")}</text>
      </svg>
    `;
  }

  function renderPnlCalendar(year, month, signals, curve) {
    const firstDow = new Date(year, month - 1, 1).getDay();
    const lastDay = new Date(year, month, 0).getDate();
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const byDay = {};
    (signals || []).forEach((s) => {
      const d = String(s.ts || "").slice(0, 10);
      if (!d.startsWith(ym)) return;
      if (!byDay[d]) byDay[d] = { count: 0, pnl: 0, hasPnl: false };
      byDay[d].count += 1;
    });
    (curve || []).forEach((pt) => {
      const d = String(pt.ts || "").slice(0, 10);
      if (!d.startsWith(ym) || pt.deltaKrw === undefined) return;
      if (!byDay[d]) byDay[d] = { count: 0, pnl: 0, hasPnl: false };
      byDay[d].pnl = Number(pt.deltaKrw);
      byDay[d].hasPnl = true;
    });

    let monthPnl = 0, winDays = 0, lossDays = 0, totalTrades = 0;
    Object.values(byDay).forEach((v) => {
      totalTrades += v.count;
      if (v.hasPnl) {
        monthPnl += v.pnl;
        if (v.pnl > 0) winDays += 1;
        else if (v.pnl < 0) lossDays += 1;
      }
    });

    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const gainBg = isLight ? "#fdf0f4" : "rgba(232,93,136,0.16)";
    const lossBg = isLight ? "#eaf3fc" : "rgba(63,147,223,0.16)";
    const emptyBg = isLight ? "#f6f5f2" : "rgba(148,163,184,0.06)";
    const todayStr = new Date().toISOString().slice(0, 10);

    const cells = [];
    for (let i = 0; i < firstDow; i++) cells.push(`<div></div>`);
    for (let day = 1; day <= lastDay; day++) {
      const ds = `${ym}-${String(day).padStart(2, "0")}`;
      const info = byDay[ds];
      const isToday = ds === todayStr;
      let bg = emptyBg;
      if (info && info.hasPnl && info.pnl > 0) bg = gainBg;
      else if (info && info.hasPnl && info.pnl < 0) bg = lossBg;
      const border = isToday ? "1.5px solid #2b7de9" : "1px solid transparent";
      cells.push(`
        <div style="min-height:66px;border:${border};background:${bg};border-radius:10px;padding:7px 8px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;">
          <div style="font-size:0.75rem;color:var(--ink-faint);font-weight:${isToday ? "700" : "500"};">${day}</div>
          ${info ? `
            <div>
              ${info.hasPnl ? `<div style="font-size:0.82rem;font-weight:800;color:${pnlColor(info.pnl)};white-space:nowrap;">${info.pnl > 0 ? "+" : ""}${Math.round(info.pnl).toLocaleString("ko-KR")}</div>` : ""}
              ${info.count ? `<div style="font-size:0.68rem;color:var(--ink-faint);margin-top:1px;">${info.count}건</div>` : ""}
            </div>
          ` : `<div></div>`}
        </div>
      `);
    }

    const dowHtml = ["일", "월", "화", "수", "목", "금", "토"].map((w, i) =>
      `<div style="text-align:center;font-size:0.74rem;font-weight:600;color:${i === 0 ? "#e11d64" : "var(--ink-faint)"};padding-bottom:6px;">${w}</div>`
    ).join("");
    const nowY = new Date().getFullYear(), nowM = new Date().getMonth() + 1;
    const isFutureDisabled = (year > nowY) || (year === nowY && month >= nowM);

    return `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;gap:8px;flex-wrap:wrap;">
        <h2 style="margin:0;font-size:1.05rem;font-weight:800;">손익 달력</h2>
        <div style="display:flex;align-items:center;gap:10px;">
          <button class="btn" type="button" data-pcal="-1" style="padding:4px 10px;font-size:0.82rem;border-radius:8px;">‹</button>
          <strong style="font-size:0.9rem;min-width:86px;text-align:center;">${year}년 ${month}월</strong>
          <button class="btn" type="button" data-pcal="1" style="padding:4px 10px;font-size:0.82rem;border-radius:8px;" ${isFutureDisabled ? "disabled" : ""}>›</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;">${dowHtml}${cells.join("")}</div>
      <div class="kpi-sub" style="margin-top:12px;font-size:0.82rem;display:flex;gap:14px;flex-wrap:wrap;">
        <span>이 달 평가 변동 <strong style="color:${pnlColor(monthPnl)};">${signedWon(monthPnl)}</strong></span>
        <span>이익 난 날 <strong style="color:#e11d64;">${winDays}일</strong></span>
        <span>손실 난 날 <strong style="color:#2b7de9;">${lossDays}일</strong></span>
        <span>체결 <strong>${totalTrades}건</strong></span>
      </div>
    `;
  }

  let currentAiScope = "all"; // "all" | "btc" | "kr"
  let currentPerfDays = 30; // 1 | 7 | 30 | 90

  function bindScopeTabs() {
    const wrap = document.getElementById("invest-subtabs-ai");
    if (!wrap || wrap.dataset.vqScopeBound) return;
    wrap.dataset.vqScopeBound = "1";
    wrap.querySelectorAll("[data-ai-scope]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentAiScope = btn.getAttribute("data-ai-scope") || "all";
        wrap.querySelectorAll("[data-ai-scope]").forEach((b) => b.classList.toggle("active", b === btn));
        loadPaperDashboard();
      });
    });
  }

  async function loadPaperDashboard() {
    bindScopeTabs();
    const mount = document.getElementById("ai-paper-mount");
    if (!mount) return;

    let paper = null, global = null;
    try {
      const [rPaper, rGlobal] = await Promise.all([
        fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store", signal: AbortSignal.timeout(8000) }),
        fetch("/api/global", { cache: "no-store", signal: AbortSignal.timeout(8000) }).catch(() => null)
      ]);
      if (!rPaper.ok) throw new Error("http " + rPaper.status);
      paper = await rPaper.json();
      if (rGlobal && rGlobal.ok) global = await rGlobal.json();
    } catch {
      mount.innerHTML = `<div class="card"><span class="kpi-sub">불러오지 못했어요. <button class="btn" type="button" onclick="window.VQ_LOAD_AI_PAPER&&window.VQ_LOAD_AI_PAPER()">다시 시도</button></span></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const allSignals = Array.isArray(paper.signals) ? paper.signals : [];
    const allClosed = Array.isArray(paper.closedPositions) ? paper.closedPositions : [];
    const scopeSignals = currentAiScope === "all"
      ? allSignals
      : allSignals.filter((s) => (currentAiScope === "btc" ? s.marketKey === "btc" : s.marketKey !== "btc"));
    const scopeClosed = currentAiScope === "all"
      ? allClosed
      : allClosed.filter((c) => (currentAiScope === "btc" ? c.marketKey === "btc" : c.marketKey !== "btc"));
    const cutoffMs = Date.now() - currentPerfDays * 24 * 60 * 60 * 1000;
    const signals = scopeSignals.filter((s) => {
      const t = new Date(s.ts || 0).getTime();
      return !Number.isFinite(t) || t >= cutoffMs;
    });
    const perfLabel = currentPerfDays === 1 ? "최근 24시간" : `최근 ${currentPerfDays}일`;
    const deposits = Array.isArray(paper.deposits) ? paper.deposits : [];

    const k = global?.kimchi || {};
    const liveBtcKrw = k.btcKrw ? Number(k.btcKrw) : null;
    const liveBtcUsd = k.btcUsd ? Number(k.btcUsd) : null;
    const liveFx = k.usdKrw ? Number(k.usdKrw) : null;
    const liveKimchi = Number.isFinite(Number(k.pct)) ? Number(k.pct) : null;

    // #2: strictly tab-scoped budget & cash
    const totalBudget = currentAiScope === "btc"
      ? Number(cfg.allocationsKrw?.btc ?? 150000)
      : currentAiScope === "kr"
        ? Number(cfg.allocationsKrw?.kr ?? 350000)
        : Number(cfg.totalBudgetKrw || 500000);
    const cashKrw = currentAiScope === "btc"
      ? Number(st.btcCashKrw ?? 0)
      : currentAiScope === "kr"
        ? Number(st.krCashKrw ?? 0)
        : Number(st.cashKrw || 0);
    const scopeLabel = currentAiScope === "btc" ? "비트코인" : currentAiScope === "kr" ? "국내주식" : "종합";

    const allPositions = buildPositions(allSignals, liveBtcKrw);
    const positions = buildPositions(signals, liveBtcKrw);
    const totalFees = positions.reduce((a, p) => a + p.feeKrw, 0);
    const totalFeeOnly = signals.filter((s) => String(s.fillStatus || "").includes("체결 완료")).reduce((a, s) => a + Number(s.estFeeKrw || 0), 0);
    const totalSlipOnly = signals.filter((s) => String(s.fillStatus || "").includes("체결 완료")).reduce((a, s) => a + Number(s.estSlippageKrw || 0), 0);
    const totalPosEval = positions.reduce((a, p) => a + p.evalKrw, 0);
    const unrealizedKrw = positions.reduce((a, p) => a + p.pnlKrw, 0);
    const realizedKrw = scopeClosed.reduce((a, c) => a + Number(c.realizedPnlKrw || 0), 0);
    const liveTotalEval = totalPosEval + cashKrw;
    const netEvalDeltaKrw = liveTotalEval - totalBudget; // 비용 포함 순 평가 변동
    const netEvalDeltaPct = totalBudget ? (netEvalDeltaKrw / totalBudget) * 100 : 0;
    const cashShare = (cashKrw / Math.max(1, liveTotalEval)) * 100;

    // #1: closed-only win rate & avg return
    const closedCount = scopeClosed.length;
    const closedWins = scopeClosed.filter((c) => Number(c.realizedPnlKrw || 0) > 0).length;
    const winRateText = closedCount > 0 ? `${((closedWins / closedCount) * 100).toFixed(1)}%` : "청산 없음";
    const avgRetText = closedCount > 0
      ? pct(scopeClosed.reduce((a, c) => a + Number(c.returnPct || 0), 0) / closedCount)
      : "청산 없음";
    const closedPnls = scopeClosed.map((c) => Number(c.realizedPnlKrw || 0));
    const maxGainText = closedCount > 0 ? signedWon(Math.max(...closedPnls)) : "청산 없음";
    const maxLossText = closedCount > 0 ? signedWon(Math.min(...closedPnls)) : "청산 없음";
    const tradeCount = signals.filter((s) => String(s.fillStatus || "").includes("체결 완료")).length;

    // #3: sync bottom status cards directly from source data
    const aiStatusEl = document.getElementById("ai-status-text");
    const aiStatusSub = document.getElementById("ai-status-sub");
    const aiPosEl = document.getElementById("ai-pos-value");
    const aiPosSub = document.getElementById("ai-pos-sub");
    if (aiStatusEl) aiStatusEl.textContent = st.halted ? "일시 정지" : "가상 운용 중";
    if (aiStatusSub) aiStatusSub.textContent = st.halted ? (st.haltReason || "한도 도달") : "자동 분할 매수 · 일일 -2% / 전체 -10%";
    if (aiPosEl) aiPosEl.textContent = positions.length > 0 ? `${positions.length}건 보유` : "없음";
    if (aiPosSub) aiPosSub.textContent = `${scopeLabel} 기준 · 기록 ${signals.length}회 · 청산 ${scopeClosed.length}건`;

    // #2: build scoped equity curve starting from tab budget
    const nowIso = new Date().toISOString();
    const scopedCurve = [
      { ts: signals[0]?.ts || nowIso, label: "시작", evalKrw: totalBudget, deltaKrw: 0 },
      { ts: nowIso, label: fmtTime(nowIso), evalKrw: Math.round(liveTotalEval), deltaKrw: Math.round(netEvalDeltaKrw) }
    ];
    const eqVals = scopedCurve.map((p) => Number(p.evalKrw));
    const maxEq = Math.max(...eqVals);
    const minEq = Math.min(...eqVals);

    // #4: per-indicator staleness badge (20 min threshold)
    const idxs = Array.isArray(global?.indices) ? global.indices : [];
    const spIdx = idxs.find((x) => /S&P|ES=F/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const vixIdx = idxs.find((x) => /VIX/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const dxyIdx = idxs.find((x) => /DXY|달러/i.test(`${x.label || ""} ${x.symbol || ""}`));

    const stripItems = [
      { label: "S&P", val: spIdx ? `${esc(spIdx.price)} (${pct(spIdx.chgPct)})` : "—", asOf: spIdx?.asOf },
      { label: "VIX", val: vixIdx ? esc(vixIdx.price) : "—", asOf: vixIdx?.asOf },
      { label: "DXY", val: dxyIdx ? esc(dxyIdx.price) : "—", asOf: dxyIdx?.asOf },
      { label: "김프", val: liveKimchi !== null ? pct(liveKimchi) : "—", asOf: k.btcKrwAsOf || global?.asOf },
      { label: "국내 BTC", val: liveBtcKrw ? won(liveBtcKrw) : "—", asOf: k.btcKrwAsOf },
      { label: "환율(USD/KRW)", val: liveFx ? Math.round(liveFx).toLocaleString("ko-KR") + "원" : "—", asOf: k.fxAsOf }
    ];
    const anyStale = stripItems.some((it) => isIndicatorStale(it.asOf));
    const allStale = stripItems.every((it) => isIndicatorStale(it.asOf));
    const overallLabel = allStale ? "데이터 지연" : anyStale ? "일부 지연" : "실시간 정상";
    const overallCls = allStale ? "warn" : anyStale ? "plan" : "done";

    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const subTileBg = isLight ? "#f7f5f0" : "rgba(148,163,184,0.08)";
    const fxNote = liveFx
      ? `환율 출처: ${esc(k.fxSource || "open.er-api.com")} (USD/KRW · ${fmtTime(k.fxAsOf)}) — 투자 상단 Yahoo Finance 실시간 환율과 차이는 출처·갱신 시각 차이입니다.`
      : "";

    // 구간별 막대(실현+오늘 평가 변동) + 누적 꺾은선
    const dayMs = 24 * 60 * 60 * 1000;
    const bucketDays = currentPerfDays === 90 ? 7 : 1;
    const bucketCount = currentPerfDays === 1 ? 1 : Math.ceil(currentPerfDays / bucketDays);
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const rangeStart = todayStart.getTime() - (bucketCount - 1) * bucketDays * dayMs;
    const buckets = Array.from({ length: bucketCount }, (_, i) => {
      const start = rangeStart + i * bucketDays * dayMs;
      const d = new Date(start);
      return { start, label: `${d.getMonth() + 1}/${d.getDate()}`, barKrw: 0, has: false };
    });
    let realizedBeforeRange = 0;
    scopeClosed.forEach((c) => {
      const ct = new Date(c.closedAt || c.ts || c.date || 0).getTime();
      const v = Number(c.realizedPnlKrw || 0);
      if (!Number.isFinite(ct) || ct < rangeStart) { realizedBeforeRange += v; return; }
      const idx = Math.min(bucketCount - 1, Math.floor((ct - rangeStart) / (bucketDays * dayMs)));
      buckets[idx].barKrw += v; buckets[idx].has = true;
    });
    signals.forEach((s) => {
      const st2 = new Date(s.ts || 0).getTime();
      if (!Number.isFinite(st2) || st2 < rangeStart) return;
      const idx = Math.min(bucketCount - 1, Math.floor((st2 - rangeStart) / (bucketDays * dayMs)));
      buckets[idx].has = true;
    });
    buckets[bucketCount - 1].has = true;
    buckets[bucketCount - 1].barKrw += netEvalDeltaKrw - realizedBeforeRange - buckets.reduce((a, b) => a + b.barKrw, 0);
    let firstHas = buckets.findIndex((b) => b.has);
    if (firstHas < 0) firstHas = bucketCount - 1;
    let cumRun = 0;
    const perfSeries = buckets.slice(firstHas).map((b) => {
      cumRun += b.barKrw;
      return { label: b.label, barKrw: Math.round(b.barKrw), cumKrw: Math.round(cumRun), deltaKrw: Math.round(b.barKrw) };
    });
    const rangeLabel = perfSeries.length > 1
      ? `${perfSeries[0].label} ~ ${perfSeries[perfSeries.length - 1].label}`
      : `${perfSeries[0].label} (오늘)`;

    mount.innerHTML = `
      <!-- 0. Realtime Market Strip with per-item stale badges -->
      <div class="clean-list" style="margin-bottom:12px;">
        <div class="clean-row" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:0.77rem;padding:9px 15px;">
          <span class="badge ${overallCls}" title="판정 기준: 모든 항목이 20분 이내 갱신 시 '실시간 정상', 1개 이상 초과 시 '일부 지연'">${overallLabel}</span>
          ${stripItems.map((it) => {
            const stale = isIndicatorStale(it.asOf);
            return `<span style="display:inline-flex;align-items:center;gap:4px;"><strong>${it.label}</strong> ${it.val} <span class="kpi-sub">${fmtHHMM(it.asOf)}</span>${stale ? `<span class="badge warn" style="font-size:0.62rem;padding:1px 5px;">지연</span>` : ""}</span>`;
          }).join("")}
        </div>
      </div>

      <!-- 1. Top 4 KPI cards (separated realized / unrealized / fee) -->
      <section class="grid-4" style="margin-bottom:16px;">
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">총자산 (${scopeLabel}) <span style="opacity:.6;font-weight:500;">KRW</span></div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;">${won(liveTotalEval)}</div>
          <div class="kpi-sub">현금 ${cashShare.toFixed(1)}% · 배정 ${won(totalBudget)}</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">순 평가 변동 (비용 포함)</div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;color:${pnlColor(netEvalDeltaKrw)};">${signedWon(netEvalDeltaKrw)}</div>
          <div class="kpi-sub">${pct(netEvalDeltaPct)} · 비용 ${won(totalFees)} 중 수수료만 현금 차감 · 슬리피지는 체결가 반영</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">미실현 손익 (평가)</div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;color:${pnlColor(unrealizedKrw)};">${signedWon(unrealizedKrw)}</div>
          <div class="kpi-sub">보유 ${positions.length}종목 · 비용 제외 기준</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">BTC 시세 (Upbit)</div>
          <div style="font-size:1.42rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;">${liveBtcKrw ? won(liveBtcKrw) : "—"}</div>
          <div class="kpi-sub">김프 ${liveKimchi !== null ? pct(liveKimchi) : "—"} · ${fmtHHMM(k.btcKrwAsOf)}</div>
        </div>
      </section>

      <!-- 2. Performance Card (clean separated definitions, no misleading win rate when unclosed) -->
      <section class="card" style="padding:20px 22px;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <strong style="font-size:1.05rem;">성과</strong>
            <span class="kpi-sub" style="margin-left:8px;">가상 검증 · ${perfLabel}</span>
          </div>
          <div style="display:flex;gap:4px;background:${subTileBg};padding:3px;border-radius:999px;">
            ${[1, 7, 30, 90].map((d) => `<button type="button" data-perf-days="${d}" class="filter-btn ${currentPerfDays === d ? "active" : ""}" style="padding:4px 10px;font-size:0.74rem;border:0;${currentPerfDays === d ? "" : "background:transparent;"}">${d}D</button>`).join("")}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin-bottom:10px;">
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">실현 손익</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${pnlColor(realizedKrw)};">${closedCount ? signedWon(realizedKrw) : "청산 없음"}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">청산 ${closedCount}건</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">승률 (청산 기준)</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;">${winRateText}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">이익 청산 ${closedWins}건</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">거래 수</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;">${tradeCount + "건"}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">체결 기준 · 청산 ${closedCount}건</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">평균 수익률</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;">${avgRetText}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">청산 건당 평균</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">최대 이익</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${closedCount ? pnlColor(Math.max(...closedPnls)) : "inherit"};">${maxGainText}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">청산 1건 기준</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">최대 손실</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${closedCount ? pnlColor(Math.min(...closedPnls)) : "inherit"};">${maxLossText}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">청산 1건 기준</div>
          </div>
        </div>
        <div class="kpi-sub" style="font-size:0.78rem;margin-bottom:12px;display:flex;gap:14px;flex-wrap:wrap;">
          <span>미실현 손익 <strong style="color:${pnlColor(unrealizedKrw)};">${signedWon(unrealizedKrw)}</strong> (보유 ${positions.length}건 평가)</span>
          <span>누적 비용 <strong>${won(totalFees)}</strong> (수수료 ${won(totalFeeOnly)} · 슬리피지 ${won(totalSlipOnly)})</span>
          <span>손실 한도 <strong>-2% / -10%</strong> (일일 / 전체)</span>
        </div>
        ${renderPerfComboSvg(perfSeries, totalBudget)}
        <div class="kpi-sub" style="font-size:0.73rem;margin-top:6px;">
          ${rangeLabel} · 막대는 구간 손익(수익 빨강·손실 파랑, 0선 기준), 꺾은선은 누적 손익 · ${fxNote}
        </div>
      </section>

      <!-- 3. Pastel PnL Calendar -->
      <section class="card" id="paper-calendar-card" style="padding:20px 22px;margin-bottom:16px;"></section>

      <!-- 4. Trade Log rows (with execution time, return %, cost tag, timestamped detail) -->
      <div class="section-head">
        <h2>매매 기록 ${signals.length}건</h2>
        <div style="display:flex;gap:6px;">
          <button class="btn" type="button" id="paper-export-json" style="padding:4px 9px;font-size:0.74rem;">JSON</button>
          <button class="btn" type="button" id="paper-export-csv" style="padding:4px 9px;font-size:0.74rem;">CSV</button>
        </div>
      </div>
      <section class="clean-list" style="margin-bottom:16px;">
        ${signals.map((s) => {
          const isFilled = String(s.fillStatus || "").includes("체결 완료");
          const pos = positions.find((p) => p.asset === s.asset);
          const curPrice = pos ? pos.lastPriceKrw : Number(s.suggestedPriceKrw || 0);
          const entryPrice = Number(s.fillPriceKrw || s.suggestedPriceKrw || 0);
          const feeTotal = Number(s.estFeeKrw || 0) + Number(s.estSlippageKrw || 0);
          const itemPnl = isFilled && entryPrice > 0 ? Math.round(((curPrice - entryPrice) / entryPrice) * Number(s.amountKrw || 0)) : 0;
          const itemRetPct = isFilled && entryPrice > 0 ? ((curPrice - entryPrice) / entryPrice) * 100 : 0;
          const shortAction = String(s.action || "").replace(/\s*\(.*?\)/g, "").trim();
          const priceTime = pos && pos.isLive ? fmtHHMM(k.btcKrwAsOf) : fmtHHMM(s.ts);
          return `
            <details class="clean-row" style="display:block;padding:12px 16px;">
              <summary style="cursor:pointer;list-style:none;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:210px;">
                    <div style="font-size:0.9rem;font-weight:750;word-break:keep-all;">${fmtDateDot(s.ts)} ${fmtHHMM(s.ts)} · ${esc(s.asset)} · ${esc(shortAction)}</div>
                    <div style="margin-top:3px;font-size:0.77rem;color:var(--ink-soft, var(--ink-faint));">금액 ${won(s.amountKrw)} · 진입 ${won(entryPrice)} → ${won(curPrice)} (${priceTime}) · 비용 ${won(feeTotal)} (수수료 현금 차감·슬리피지 체결가 반영)</div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-weight:800;font-size:0.9rem;color:${pnlColor(itemPnl)};">${signedWon(itemPnl)} <span style="font-size:0.76rem;">(${pct(itemRetPct)})</span></div>
                    <div class="kpi-sub" style="font-size:0.72rem;">평가 기준 · 비용 별도 · 상세 ▾</div>
                  </div>
                </div>
              </summary>
              <div class="kpi-sub" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line);line-height:1.68;white-space:normal;font-size:0.79rem;">
                <strong>신호 ID · 시각</strong>: ${esc(s.id)} · ${fmtTime(s.ts)} · <strong>보유 시간</strong>: ${fmtHoldDuration(s.ts)}<br/>
                <strong>판단 이유</strong>: ${esc(s.reason || "—")}<br/>
                <strong>시장 근거</strong>: ${esc(s.dataBasis || "—")} · <strong>현재 시세 기준</strong>: ${won(curPrice)} (${priceTime}) · <strong>김프</strong>: ${liveKimchi !== null ? pct(liveKimchi) : "—"} (${fmtHHMM(k.btcKrwAsOf)})<br/>
                <strong>규칙 조건 충족</strong>: 현물 전용 · 일일 -2% / 전체 -10% 정상 · <strong>규칙</strong>: ${esc(s.ruleVersion || "v1.0")}<br/>
                <strong>승인 이력</strong>: ${esc(s.approvalStatus || "—")} · <strong>체결 상태</strong>: ${esc(s.fillStatus || "—")} (${won(entryPrice)})<br/>
                <strong>수수료 / 슬리피지</strong>: ${won(s.estFeeKrw)} / ${won(s.estSlippageKrw)} · <strong>오류·지연</strong>: ${s.error ? esc(s.error) : "없음"} · <strong>복기 결과</strong>: 유지
              </div>
            </details>
          `;
        }).join("")}
        ${currentAiScope === "all" ? deposits.map((d) => `
          <div class="clean-row" style="padding:11px 16px;">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(d.date)} · ${esc(d.type)}</span>
              <span class="clean-row-sub">${esc(d.note)}</span>
            </div>
            <span class="kpi-sub" style="font-weight:700;">+${won(d.amountKrw)}</span>
          </div>
        `).join("") : ""}
      </section>

      <!-- 5. Equity Curve strictly scoped to active tab budget -->
      <section class="card" style="padding:20px 22px;margin-bottom:16px;">
        <div style="margin-bottom:6px;">
          <strong style="font-size:1.05rem;">자산 추이 (${scopeLabel})</strong>
          <span class="kpi-sub" style="margin-left:8px;">배정 ${won(totalBudget)} 기준</span>
        </div>
        <div class="kpi-sub" style="font-size:0.78rem;margin-bottom:6px;">최고 ${won(maxEq)} · 최저 ${won(minEq)}</div>
        ${renderAreaEquitySvg(scopedCurve, totalBudget)}
        <div class="kpi-sub" style="font-size:0.73rem;margin-top:6px;">60초마다 BTC 시세 자동 반영 · <span style="color:#f59e0b;font-weight:700;">국내 ETF 장중 미반영</span> (평일 16:00 종가 갱신)</div>
      </section>
    `;

    const calEl = mount.querySelector("#paper-calendar-card");
    if (calEl) {
      let calY = new Date().getFullYear(), calM = new Date().getMonth() + 1;
      const drawCal = () => {
        calEl.innerHTML = renderPnlCalendar(calY, calM, signals, scopedCurve);
        calEl.querySelectorAll("[data-pcal]").forEach((btn) => {
          btn.addEventListener("click", () => {
            calM += Number(btn.getAttribute("data-pcal"));
            if (calM < 1) { calM = 12; calY -= 1; }
            if (calM > 12) { calM = 1; calY += 1; }
            drawCal();
          });
        });
      };
      drawCal();
    }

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

    mount.querySelectorAll("[data-perf-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentPerfDays = Number(btn.getAttribute("data-perf-days") || 30);
        loadPaperDashboard();
      });
    });

    if (window._vqPaperTimer) clearInterval(window._vqPaperTimer);
    window._vqPaperTimer = setInterval(() => {
      if (document.getElementById("ai-paper-mount") && !document.hidden) loadPaperDashboard();
    }, 60000);
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ai-scope]");
    if (!btn) return;
    currentAiScope = btn.getAttribute("data-ai-scope") || "all";
    document.querySelectorAll("[data-ai-scope]").forEach((b) => b.classList.toggle("active", b === btn));
    loadPaperDashboard();
  });
  window.VQ_LOAD_AI_PAPER = loadPaperDashboard;
})();
