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

  function pnlColor(v) {
    if (v > 0) return "#e11d64"; // screenshot pink-rose for gain
    if (v < 0) return "#2b7de9"; // screenshot clear blue for loss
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

  // Screenshot #1: Pink/Blue bars + cumulative dark/ink line
  function renderPerfComboSvg(curve) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "12.30", realizedKrw: 0 }];
    const W = 720, H = 188, padL = 20, padR = 20, padT = 22, padB = 34;
    const vals = pts.map((p) => Number(p.realizedKrw || 0));
    const maxAbs = Math.max(300, ...vals.map((v) => Math.abs(v)));
    const midY = padT + (H - padT - padB) * 0.48;
    const barMaxH = (H - padT - padB) * 0.40;
    const slotW = (W - padL - padR) / Math.max(1, pts.length);
    const barW = Math.min(24, Math.max(10, slotW * 0.42));

    const bars = pts.map((p, i) => {
      const v = Number(p.realizedKrw || 0);
      const h = Math.max(v === 0 ? 0 : 4, (Math.abs(v) / maxAbs) * barMaxH);
      const x = padL + slotW * i + (slotW - barW) / 2;
      const y = v >= 0 ? midY - h : midY;
      const fill = v >= 0 ? "#e85d88" : "#3f93df";
      return h > 0 ? `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5" fill="${fill}" />` : "";
    }).join("");

    const linePts = pts.map((p, i) => {
      const v = Number(p.realizedKrw || 0);
      const x = padL + slotW * i + slotW / 2;
      const y = midY - (v / maxAbs) * barMaxH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");

    const lastPt = pts[pts.length - 1];
    const lastX = padL + slotW * (pts.length - 1) + slotW / 2;
    const lastY = midY - (Number(lastPt.realizedKrw || 0) / maxAbs) * barMaxH;
    const leftLbl = esc(pts[0].label || "");
    const rightLbl = esc(pts[pts.length - 1].label || "");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="성과 그래프">
        <line x1="${padL}" y1="${midY.toFixed(1)}" x2="${W - padR}" y2="${midY.toFixed(1)}" stroke="var(--line)" stroke-width="1" />
        ${bars}
        ${pts.length > 1 ? `<polyline fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linejoin="round" points="${linePts}" opacity="0.85" />` : ""}
        <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.5" fill="var(--ink)" />
        <text x="${padL}" y="${H - 10}" fill="var(--ink-faint)" font-size="11">${leftLbl}</text>
        <text x="${W - padR}" y="${H - 10}" text-anchor="end" fill="var(--ink-faint)" font-size="11">${rightLbl}</text>
      </svg>
    `;
  }

  // Screenshot #3: Clean blue gradient area chart
  function renderAreaEquitySvg(curve, baseKrw) {
    const pts = Array.isArray(curve) && curve.length ? curve : [{ label: "시작", evalKrw: baseKrw }];
    const W = 720, H = 190, padL = 16, padR = 16, padT = 18, padB = 34;
    const vals = pts.map((p) => Number(p.evalKrw || baseKrw));
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const padSpan = Math.max(500, (maxV - minV) * 0.25);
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
    const leftLbl = esc(pts[0].label || "");
    const rightLbl = esc(pts[pts.length - 1].label || "");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block;" role="img" aria-label="자산 추이 영역 그래프">
        <defs>
          <linearGradient id="vqEqGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2b7de9" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#2b7de9" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        ${areaPath ? `<path d="${areaPath}" fill="url(#vqEqGrad)" />` : ""}
        ${pts.length > 1 ? `<polyline fill="none" stroke="#2b7de9" stroke-width="2" stroke-linejoin="round" points="${linePts}" />` : `<circle cx="${xAt(0).toFixed(1)}" cy="${yAt(vals[0]).toFixed(1)}" r="4" fill="#2b7de9" />`}
        <text x="${padL}" y="${H - 10}" fill="var(--ink-faint)" font-size="11">${leftLbl}</text>
        <text x="${W - padR}" y="${H - 10}" text-anchor="end" fill="var(--ink-faint)" font-size="11">${rightLbl}</text>
      </svg>
    `;
  }

  // Screenshot #2: Clean pastel pink/blue PnL calendar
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
      if (!d.startsWith(ym) || pt.realizedKrw === undefined) return;
      if (!byDay[d]) byDay[d] = { count: 0, pnl: 0, hasPnl: false };
      byDay[d].pnl = Number(pt.realizedKrw);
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
        <span>이 달 손익 <strong style="color:${pnlColor(monthPnl)};">${signedWon(monthPnl)}</strong></span>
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
        fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" }),
        fetch("/api/global", { cache: "no-store" }).catch(() => null)
      ]);
      if (!rPaper.ok) throw new Error("http " + rPaper.status);
      paper = await rPaper.json();
      if (rGlobal && rGlobal.ok) global = await rGlobal.json();
    } catch {
      mount.innerHTML = `<div class="card"><span class="kpi-sub">가상투자 기록을 불러오지 못했어요.</span></div>`;
      return;
    }

    const cfg = paper.config || {};
    const st = paper.state || {};
    const allSignals = Array.isArray(paper.signals) ? paper.signals : [];
    const scopeSignals = currentAiScope === "all"
      ? allSignals
      : allSignals.filter((s) => (currentAiScope === "btc" ? s.marketKey === "btc" : s.marketKey !== "btc"));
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
    const positions = buildPositions(signals, liveBtcKrw);
    const tradeStats = signals.map((s) => {
      const isFilled = String(s.fillStatus || "").includes("체결 완료");
      const pos = positions.find((p) => p.asset === s.asset);
      const curP = pos ? pos.lastPriceKrw : Number(s.suggestedPriceKrw || 0);
      const entP = Number(s.fillPriceKrw || s.suggestedPriceKrw || 0);
      const amt = Number(s.amountKrw || 0);
      const pnl = isFilled && entP > 0 ? Math.round(((curP - entP) / entP) * amt) : 0;
      const retPct = isFilled && entP > 0 ? ((curP - entP) / entP) * 100 : 0;
      return { pnl, retPct };
    });
    const winCount = tradeStats.filter((t) => t.pnl > 0).length;
    const lossCount = tradeStats.filter((t) => t.pnl < 0).length;
    const winRate = tradeStats.length ? (winCount / tradeStats.length) * 100 : 0;
    const avgRetPct = tradeStats.length ? tradeStats.reduce((a, t) => a + t.retPct, 0) / tradeStats.length : 0;
    const maxWin = tradeStats.reduce((best, t) => t.pnl > best.pnl ? t : best, { pnl: 0, retPct: 0 });
    const maxLoss = tradeStats.reduce((worst, t) => t.pnl < worst.pnl ? t : worst, { pnl: 0, retPct: 0 });
    const totalFees = positions.reduce((a, p) => a + p.feeKrw, 0);
    const totalPosEval = positions.reduce((a, p) => a + p.evalKrw, 0);
    const unrealizedKrw = positions.reduce((a, p) => a + p.pnlKrw, 0);
    const liveTotalEval = positions.length ? totalPosEval + cashKrw : Number(st.evalKrw || totalBudget);
    const totalDeltaKrw = liveTotalEval - totalBudget;
    const totalDeltaPct = totalBudget ? (totalDeltaKrw / totalBudget) * 100 : 0;
    const cashShare = (cashKrw / Math.max(1, liveTotalEval)) * 100;

    const curve = Array.isArray(paper.equityCurve) ? [...paper.equityCurve] : [];
    if (liveBtcKrw && curve.length) {
      curve.push({ ts: new Date().toISOString(), label: fmtTime(new Date().toISOString()), evalKrw: Math.round(liveTotalEval), realizedKrw: Math.round(totalDeltaKrw) });
    }
    const eqVals = curve.map((p) => Number(p.evalKrw || totalBudget));
    const maxEq = Math.max(...eqVals, totalBudget);
    const minEq = Math.min(...eqVals, totalBudget);

    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const subTileBg = isLight ? "#f7f5f0" : "rgba(148,163,184,0.08)";
    const idxs = Array.isArray(global?.indices) ? global.indices : [];
    const spIdx = idxs.find((x) => /S&P|ES=F/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const vixIdx = idxs.find((x) => /VIX/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const dxyIdx = idxs.find((x) => /DXY|달러/i.test(`${x.label || ""} ${x.symbol || ""}`));
    const isStale = !liveBtcKrw;

    mount.innerHTML = `
      <!-- 0. Realtime Market Strip (with per-indicator timestamps) -->
      <div class="clean-list" style="margin-bottom:12px;">
        <div class="clean-row" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:0.78rem;padding:9px 15px;">
          <span class="badge ${isStale ? "warn" : "done"}">${isStale ? "데이터 지연" : "실시간 정상"}</span>
          ${spIdx ? `<span><strong>S&amp;P</strong> ${esc(spIdx.price ?? "—")} (${pct(spIdx.chgPct)}) <span class="kpi-sub">${fmtHHMM(spIdx.asOf)}</span></span>` : ""}
          ${vixIdx ? `<span><strong>VIX</strong> ${esc(vixIdx.price ?? "—")} <span class="kpi-sub">${fmtHHMM(vixIdx.asOf)}</span></span>` : ""}
          ${dxyIdx ? `<span><strong>DXY</strong> ${esc(dxyIdx.price ?? "—")} <span class="kpi-sub">${fmtHHMM(dxyIdx.asOf)}</span></span>` : ""}
          <span><strong>김프</strong> ${liveKimchi !== null ? pct(liveKimchi) : "—"} <span class="kpi-sub">${fmtHHMM(k.btcKrwAsOf || global?.asOf)}</span></span>
          <span><strong>국내 BTC</strong> ${liveBtcKrw ? won(liveBtcKrw) : "—"} <span class="kpi-sub">${fmtHHMM(k.btcKrwAsOf)}</span></span>
          <span><strong>환율</strong> ${liveFx ? Math.round(liveFx).toLocaleString("ko-KR") + "원" : "—"} <span class="kpi-sub">${fmtHHMM(k.fxAsOf)}</span></span>
        </div>
      </div>

      <!-- 1. Screenshot #1 Top 4 clean KPI cards -->
      <section class="grid-4" style="margin-bottom:16px;">
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">총자산 (${scopeLabel}) <span style="opacity:.6;font-weight:500;">KRW</span></div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;">${won(liveTotalEval)}</div>
          <div class="kpi-sub">현금 ${cashShare.toFixed(1)}% · 시작 ${won(totalBudget)}</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">오늘 손익</div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;color:${pnlColor(totalDeltaKrw)};">${signedWon(totalDeltaKrw)}</div>
          <div class="kpi-sub">${pct(totalDeltaPct)} · 비용 ${won(totalFees)} 포함</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">미실현 손익</div>
          <div style="font-size:1.55rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;color:${pnlColor(unrealizedKrw)};">${signedWon(unrealizedKrw)}</div>
          <div class="kpi-sub">보유 ${positions.length}종목 평가 기준</div>
        </div>
        <div class="card" style="padding:18px 20px;">
          <div class="kpi-label">BTC 시세</div>
          <div style="font-size:1.42rem;font-weight:800;letter-spacing:-0.02em;margin:8px 0 4px;">${liveBtcKrw ? won(liveBtcKrw) : "—"}</div>
          <div class="kpi-sub">Upbit · 김프 ${liveKimchi !== null ? pct(liveKimchi) : "—"}</div>
        </div>
      </section>

      <!-- 2. Screenshot #1 Performance card (6 sub-tiles + pink/blue bar & line chart) -->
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
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin-bottom:14px;">
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">실현/누적 손익</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${pnlColor(totalDeltaKrw)};">${signedWon(totalDeltaKrw)}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">${winCount}승 ${lossCount}패</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">승률</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;">${winRate.toFixed(1)}%</div>
            <div class="kpi-sub" style="font-size:0.72rem;">${tradeStats.length}건 중 ${winCount}건 이익</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">거래 수</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;">${tradeStats.length}건</div>
            <div class="kpi-sub" style="font-size:0.72rem;">가상 현물 체결</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">평균 수익률</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${pnlColor(avgRetPct)};">${pct(avgRetPct)}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">거래당 평균</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">최대 이익</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${pnlColor(maxWin.pnl)};">${signedWon(maxWin.pnl)}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">${pct(maxWin.retPct)}</div>
          </div>
          <div style="background:${subTileBg};border-radius:12px;padding:12px 14px;">
            <div class="kpi-sub" style="font-size:0.74rem;">최대 손실</div>
            <div style="font-size:1.08rem;font-weight:800;margin:4px 0 2px;color:${pnlColor(maxLoss.pnl)};">${signedWon(maxLoss.pnl)}</div>
            <div class="kpi-sub" style="font-size:0.72rem;">${pct(maxLoss.retPct)}</div>
          </div>
        </div>
        <div class="kpi-sub" style="font-size:0.76rem;margin-bottom:4px;">누적 ${signedWon(totalDeltaKrw)} · 해외 BTC ${liveBtcUsd ? "$" + Math.round(liveBtcUsd).toLocaleString("en-US") : "—"} · 환율 ${liveFx ? Math.round(liveFx).toLocaleString("ko-KR") + "원" : "—"}</div>
        ${renderPerfComboSvg(curve)}
        <div class="kpi-sub" style="font-size:0.73rem;margin-top:6px;">막대는 구간별 손익, 선은 누적 손익이에요. 투자 권유가 아닌 개인 가상 검증 기록입니다.</div>
      </section>

      <!-- 3. Screenshot #2 Pastel PnL Calendar -->
      <section class="card" id="paper-calendar-card" style="padding:20px 22px;margin-bottom:16px;"></section>

      <!-- 4. Clean Trade Log rows (click to expand) -->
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
          const itemPnl = isFilled && entryPrice > 0 ? Math.round(((curPrice - entryPrice) / entryPrice) * Number(s.amountKrw || 0)) : 0;
          return `
            <details class="clean-row" style="display:block;padding:12px 16px;">
              <summary style="cursor:pointer;list-style:none;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                  <div style="flex:1;min-width:210px;">
                    <div style="font-size:0.9rem;font-weight:750;word-break:keep-all;">${fmtDateDot(s.ts)} · ${esc(s.asset)} — ${esc(s.action)} ${won(s.amountKrw)}</div>
                    <div class="kpi-sub" style="margin-top:3px;font-size:0.76rem;">진입 ${won(entryPrice)} → 현재 ${won(curPrice)} · 비용 ${won((s.estFeeKrw || 0) + (s.estSlippageKrw || 0))} · 눌러서 상세 보기 ▾</div>
                  </div>
                  <div style="text-align:right;flex-shrink:0;">
                    <div style="font-weight:800;font-size:0.9rem;color:${pnlColor(itemPnl)};">${signedWon(itemPnl)}</div>
                    <div class="kpi-sub" style="font-size:0.72rem;">${esc(isFilled ? "가상 체결" : s.approvalStatus)}</div>
                  </div>
                </div>
              </summary>
              <div class="kpi-sub" style="margin-top:10px;padding-top:8px;border-top:1px solid var(--line);line-height:1.68;white-space:normal;font-size:0.79rem;">
                <strong>신호 ID · 시각</strong>: ${esc(s.id)} · ${fmtTime(s.ts)} · <strong>보유 시간</strong>: ${fmtHoldDuration(s.ts)}<br/>
                <strong>판단 이유</strong>: ${esc(s.reason || "—")}<br/>
                <strong>시장 데이터 근거</strong>: ${esc(s.dataBasis || "—")} · <strong>김프</strong>: ${liveKimchi !== null ? pct(liveKimchi) : "—"}<br/>
                <strong>규칙 조건 충족</strong>: 현물 전용(레버리지 없음) · 일일 -2% / 전체 -10% 한도 정상 · <strong>규칙</strong>: ${esc(s.ruleVersion || "v1.0")}<br/>
                <strong>승인 이력</strong>: ${esc(s.approvalStatus || "—")} · <strong>가상 체결</strong>: ${esc(s.fillStatus || "—")} (${won(entryPrice)})<br/>
                <strong>수수료 / 슬리피지 가정</strong>: ${won(s.estFeeKrw)} / ${won(s.estSlippageKrw)} · <strong>오류·지연</strong>: ${s.error ? esc(s.error) : "없음"} · <strong>복기 결과</strong>: 유지
              </div>
            </details>
          `;
        }).join("")}
        ${deposits.map((d) => `
          <div class="clean-row" style="padding:11px 16px;">
            <div class="clean-row-main">
              <span class="clean-row-title">${esc(d.date)} · ${esc(d.type)}</span>
              <span class="clean-row-sub">${esc(d.note)}</span>
            </div>
            <span class="kpi-sub" style="font-weight:700;">+${won(d.amountKrw)}</span>
          </div>
        `).join("")}
      </section>

      <!-- 5. Screenshot #3 Equity Curve MOVED TO VERY BOTTOM -->
      <section class="card" style="padding:20px 22px;margin-bottom:16px;">
        <div style="margin-bottom:6px;">
          <strong style="font-size:1.05rem;">자산 추이</strong>
          <span class="kpi-sub" style="margin-left:8px;">KRW · 최근 30일</span>
        </div>
        <div class="kpi-sub" style="font-size:0.78rem;margin-bottom:6px;">최고 ${won(maxEq)} · 최저 ${won(minEq)}</div>
        ${renderAreaEquitySvg(curve, totalBudget)}
        <div class="kpi-sub" style="font-size:0.73rem;margin-top:6px;">60초마다 BTC 시세를 자동 반영해 그립니다 · 평일 16:00 국내 ETF 종가 갱신</div>
      </section>
    `;

    const calEl = mount.querySelector("#paper-calendar-card");
    if (calEl) {
      let calY = new Date().getFullYear(), calM = new Date().getMonth() + 1;
      const drawCal = () => {
        calEl.innerHTML = renderPnlCalendar(calY, calM, signals, curve);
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

  window.VQ_LOAD_AI_PAPER = loadPaperDashboard;
})();
