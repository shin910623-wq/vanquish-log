(function () {
  const THEME_KEY = "vanquish_theme";
  const loginView = document.getElementById("login-view");
  const adminView = document.getElementById("admin-view");
  const loginForm = document.getElementById("login-form");
  const loginErr = document.getElementById("login-err");
  const logoutBtn = document.getElementById("logout-btn");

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
      btn.addEventListener("click", () => {
        const cur = document.documentElement.getAttribute("data-theme") || "dark";
        applyTheme(cur === "dark" ? "light" : "dark");
      });
    });
  }

  function fmtWon(n) { return Number(n || 0).toLocaleString("ko-KR") + "원"; }
  function fmtMan(n) { return Math.round(Number(n || 0) / 10000).toLocaleString("ko-KR") + "만 원"; }
  function fmtSignedPct(p) { const v = Number(p || 0); return (v > 0 ? "+" : "") + v.toFixed(2) + "%"; }
  function clsBySign(v) { return v > 0 ? "up" : v < 0 ? "down" : ""; }
  function esc(str) {
    return String(str || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
  }

  let adminCalY = 2026, adminCalM = 12, adminDays = [];

  function renderAdminCalendar() {
    const el = document.getElementById("admin-calendar");
    if (!el) return;
    const firstDow = new Date(adminCalY, adminCalM - 1, 1).getDay();
    const lastDay = new Date(adminCalY, adminCalM, 0).getDate();
    const map = {};
    adminDays.forEach((d) => { map[d.date] = d; });
    const dows = ["일", "월", "화", "수", "목", "금", "토"];

    let cells = dows.map((d) => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < firstDow; i++) cells += `<div class="cal-cell empty"></div>`;
    for (let day = 1; day <= lastDay; day++) {
      const dow = (firstDow + day - 1) % 7;
      const key = `${adminCalY}-${String(adminCalM).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const rec = map[key];
      const cls = ["cal-cell"];
      if (dow === 0 || dow === 6) cls.push("weekend");
      if (rec) cls.push(rec.dayPct > 0 ? "is-up" : rec.dayPct < 0 ? "is-down" : "");
      const amtText = rec ? ((rec.dayPnl > 0 ? "+" : "") + Math.round(rec.dayPnl / 10000).toLocaleString("ko-KR") + "만") : "";
      cells += `
        <div class="${cls.join(" ")}">
          <div class="cal-day">${day}</div>
          ${rec ? `<div class="cal-pct ${clsBySign(rec.dayPct)}">${fmtSignedPct(rec.dayPct)}</div><div class="cal-amt">${amtText}</div>` : ""}
        </div>`;
    }
    const monthRecs = adminDays.filter((d) => d.date.startsWith(`${adminCalY}-${String(adminCalM).padStart(2, "0")}`));
    let mFactor = 1, mPnl = 0;
    monthRecs.forEach((d) => { mFactor *= (1 + Number(d.dayPct || 0) / 100); mPnl += Number(d.dayPnl || 0); });
    const mPct = (mFactor - 1) * 100;
    const mPnlTxt = (mPnl > 0 ? "+" : "") + Math.round(mPnl / 10000).toLocaleString("ko-KR") + "만 원";
    const sumBadge = monthRecs.length
      ? `<span class="badge ${mPct >= 0 ? "up" : "down"}" style="margin-left:8px;font-size:0.76rem;background:var(--bg-elev);border:1px solid var(--line-strong);">합계 ${fmtSignedPct(mPct)} · ${mPnlTxt}</span>`
      : "";

    el.innerHTML = `
      <div class="cal-head">
        <div class="cal-title">${adminCalY}년 ${adminCalM}월 ${sumBadge}</div>
        <div class="cal-nav">
          <button class="btn" type="button" id="acal-prev" style="padding:4px 10px;">‹</button>
          <button class="btn" type="button" id="acal-next" style="padding:4px 10px;">›</button>
        </div>
      </div>
      <div class="cal-grid">${cells}</div>
    `;
    document.getElementById("acal-prev").onclick = () => { if (adminCalM === 1) { adminCalY -= 1; adminCalM = 12; } else adminCalM -= 1; renderAdminCalendar(); };
    document.getElementById("acal-next").onclick = () => { if (adminCalM === 12) { adminCalY += 1; adminCalM = 1; } else adminCalM += 1; renderAdminCalendar(); };
  }

  function fmtTenMan(n) {
    const tenMan = Math.round(Number(n || 0) / 100000) * 10;
    if (tenMan >= 10000) {
      const eok = Math.floor(tenMan / 10000);
      const rest = tenMan % 10000;
      return rest ? `${eok}억 ${rest.toLocaleString("ko-KR")}만 원` : `${eok}억 원`;
    }
    return `${tenMan.toLocaleString("ko-KR")}만 원`;
  }

  function renderAdmin(data) {
    const s = data.summary;
    const ab = data.assetBreakdown;
    document.getElementById("admin-asof").textContent = "기준: " + data.asOf + " · 추정 총자산 " + fmtTenMan(data.totalAssetEstimate);

    const assetsEl = document.getElementById("admin-assets");
    if (assetsEl && ab) {
      assetsEl.innerHTML = `
        <div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">총자산 합계</span><span class="clean-row-sub">${esc(ab.asOf || "")} · 잔돈 계좌 제외</span></div><strong>${fmtTenMan(ab.totalAssets)}</strong></div>
        <div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">주식 투자</span><span class="clean-row-sub">토스 ${fmtTenMan(ab.investToss)} (${ab.investTossReturnPct}%) · 키움 ${fmtTenMan(ab.investKiwoom)} (${ab.investKiwoomReturnPct}%)</span></div><strong>${fmtTenMan(ab.investTotal)}</strong></div>
        <div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">주택청약종합저축 (NH)</span></div><strong>${fmtTenMan(ab.savings)}</strong></div>
        <div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">입출금 (현금)</span><span class="clean-row-sub">NH 주계좌 ${fmtTenMan(ab.cashMain)} · NH 자유저축 ${fmtTenMan(ab.cashSub)}</span></div><strong>${fmtTenMan(ab.cash)}</strong></div>
        <div class="clean-row"><div class="clean-row-main"><span class="clean-row-title">개인형 IRP (NH 연금)</span><span class="clean-row-sub">수익률 +${ab.pensionIrpReturnPct}%</span></div><strong>${fmtTenMan(ab.pensionIrp)}</strong></div>
      `;
    }

    const rmEl = document.getElementById("admin-roadmap");
    if (rmEl && data.totalAssetEstimate) {
      const goal = 2000000000;
      const pct = Math.min(100, (Number(data.totalAssetEstimate) / goal) * 100);
      rmEl.innerHTML = `
        <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:8px;">
          <strong style="font-size:1.35rem;">${pct.toFixed(1)}%</strong>
          <span style="font-size:0.84rem;color:var(--ink-dim);">${fmtTenMan(data.totalAssetEstimate)} / 20억 원</span>
        </div>
        <div class="track" style="height:10px;"><div class="fill etc" style="width:${pct.toFixed(1)}%"></div></div>
        <div class="kpi-sub" style="margin-top:8px;">목표: 50세 (2041-06-23) · 잔여 ${fmtTenMan(Math.max(0, goal - Number(data.totalAssetEstimate)))}</div>
      `;
    }
    renderMemos();

    adminDays = Array.isArray(data.dailyHistory) ? data.dailyHistory : [];
    if (adminDays.length) {
      const last = adminDays[adminDays.length - 1].date;
      adminCalY = Number(last.slice(0, 4));
      adminCalM = Number(last.slice(5, 7));
    }
    renderAdminCalendar();

    document.getElementById("admin-summary").innerHTML = `
      <div class="card"><div class="kpi-label">총자산(추정)</div><div class="kpi-value">${fmtMan(data.totalAssetEstimate)}</div><div class="kpi-sub">국내 주식 외 포함</div></div>
      <div class="card"><div class="kpi-label">총 매입금액</div><div class="kpi-value">${fmtMan(s.totalBuy)}</div><div class="kpi-sub">${s.holdingCount}종목</div></div>
      <div class="card"><div class="kpi-label">총 평가금액</div><div class="kpi-value">${fmtMan(s.totalEval)}</div><div class="kpi-sub">LG 계열 ${s.lgWeightPct.toFixed(1)}%</div></div>
      <div class="card"><div class="kpi-label">평가손익</div><div class="kpi-value ${clsBySign(s.totalPnl)}">${fmtMan(s.totalPnl)}</div><div class="kpi-sub ${clsBySign(s.totalReturnPct)}">${fmtSignedPct(s.totalReturnPct)}</div></div>
    `;

    document.getElementById("admin-rows").innerHTML = data.holdings.map((h) => `
      <tr>
        <td><strong>${esc(h.name)}</strong><div style="font-size:0.76rem;color:var(--ink-faint)">${esc(h.code)} · ${Number(h.weightPct).toFixed(1)}%</div></td>
        <td class="num">${Number(h.qty).toLocaleString("ko-KR")}</td>
        <td class="num">${fmtWon(h.avgPrice)}</td>
        <td class="num">${fmtWon(h.price)}</td>
        <td class="num">${fmtMan(h.buyAmount)}</td>
        <td class="num">${fmtMan(h.evalAmount)}</td>
        <td class="num ${clsBySign(h.pnl)}">${fmtMan(h.pnl)}</td>
        <td class="num ${clsBySign(h.returnPct)}"><strong>${fmtSignedPct(h.returnPct)}</strong></td>
      </tr>
    `).join("");

    loginView.classList.add("hidden");
    adminView.classList.remove("hidden");
  }

  async function loadPrivate() {
    try {
      const res = await fetch("/api/admin/portfolio", { credentials: "same-origin" });
      if (res.ok) { renderAdmin(await res.json()); return true; }
      return false;
    } catch { return false; }
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginErr.textContent = "";
    const id = document.getElementById("admin-id").value.trim();
    const password = document.getElementById("admin-pw").value;
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ id, password })
      });
      if (!res.ok) {
        const msg = await res.json().catch(() => ({}));
        loginErr.textContent = msg.error || "아이디 또는 비밀번호가 맞지 않습니다.";
        return;
      }
      await loadPrivate();
    } catch {
      loginErr.textContent = "서버에 연결할 수 없습니다.";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await fetch("/api/logout", { method: "POST", credentials: "same-origin" });
    adminView.classList.add("hidden");
    loginView.classList.remove("hidden");
    document.getElementById("admin-pw").value = "";
  });

  const MEMO_KEY = "vanquish_admin_memos";
  function getMemos() { try { return JSON.parse(localStorage.getItem(MEMO_KEY) || "[]"); } catch { return []; } }
  function renderMemos() {
    const el = document.getElementById("memo-list");
    if (!el) return;
    const list = getMemos();
    if (!list.length) { el.innerHTML = `<div class="clean-row"><span class="clean-row-sub">아직 저장된 메모가 없습니다.</span></div>`; return; }
    el.innerHTML = list.map((m, idx) => `
      <div class="clean-row">
        <div class="clean-row-main">
          <span class="clean-row-title">${esc(m.text)}</span>
          <span class="clean-row-sub">${esc(m.date)}</span>
        </div>
        <button class="btn" type="button" data-del-memo="${idx}" style="padding:3px 9px;font-size:0.75rem;">삭제</button>
      </div>
    `).join("");
    el.querySelectorAll("[data-del-memo]").forEach((btn) => {
      btn.onclick = () => {
        const next = getMemos();
        next.splice(Number(btn.getAttribute("data-del-memo")), 1);
        localStorage.setItem(MEMO_KEY, JSON.stringify(next));
        renderMemos();
      };
    });
  }
  const memoForm = document.getElementById("memo-form");
  if (memoForm) {
    memoForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("memo-input");
      const text = input.value.trim();
      if (!text) return;
      const list = getMemos();
      const now = new Date();
      const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      list.unshift({ text, date });
      localStorage.setItem(MEMO_KEY, JSON.stringify(list.slice(0, 30)));
      input.value = "";
      renderMemos();
    });
  }

  const PAPER_KEY = "vanquish_ai_paper_override";

  function recalcPaper(doc) {
    const st = doc.state || {};
    const cfg = doc.config || {};
    const alloc = cfg.allocationsKrw || { kr: 350000, btc: 150000 };
    let krInv = 0, btcInv = 0, totalFees = 0;
    (doc.signals || []).forEach((s) => {
      if (s.approvalStatus === "승인") {
        const amt = Number(s.amountKrw || 0);
        const fee = Number(s.estFeeKrw || 0) + Number(s.estSlippageKrw || 0);
        totalFees += fee;
        if (s.marketKey === "btc") btcInv += amt;
        else krInv += amt;
      }
    });
    st.krInvestedKrw = krInv;
    st.krCashKrw = Math.max(0, Number(alloc.kr || 350000) - krInv);
    st.btcInvestedKrw = btcInv;
    st.btcCashKrw = Math.max(0, Number(alloc.btc || 150000) - btcInv);
    st.investedKrw = krInv + btcInv;
    st.cashKrw = st.krCashKrw + st.btcCashKrw;
    st.evalKrw = st.investedKrw + st.cashKrw - totalFees;
    st.simTotalDeltaKrw = -totalFees;
    st.simTotalDeltaPct = cfg.totalBudgetKrw ? (-totalFees / cfg.totalBudgetKrw) * 100 : 0;
    doc.state = st;
    doc.updatedAt = new Date().toISOString();
    return doc;
  }

  async function loadAdminPaper() {
    const sumEl = document.getElementById("admin-paper-summary");
    const listEl = document.getElementById("admin-paper-signals");
    const haltBtn = document.getElementById("admin-paper-halt-btn");
    const copyBtn = document.getElementById("admin-paper-copy-btn");
    if (!sumEl || !listEl) return;

    let doc = null;
    try {
      const saved = localStorage.getItem(PAPER_KEY);
      if (saved) doc = JSON.parse(saved);
    } catch {}
    if (!doc) {
      try {
        const r = await fetch("data/ai-paper.json?v=" + Date.now(), { cache: "no-store" });
        doc = await r.json();
      } catch {
        sumEl.textContent = "가상투자 신호를 불러오지 못했어요.";
        return;
      }
    }

    const render = () => {
      recalcPaper(doc);
      const st = doc.state;
      sumEl.textContent = `${st.halted ? "⛔ 긴급 정지" : "✅ 정상"} · 가상 평가 ${fmtWon(st.evalKrw)} (투자 ${fmtWon(st.investedKrw)} / 현금 ${fmtWon(st.cashKrw)})`;
      if (haltBtn) haltBtn.textContent = st.halted ? "정지 해제" : "긴급 정지";
      listEl.innerHTML = (doc.signals || []).map((s, idx) => `
        <div class="clean-row" style="align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div class="clean-row-main" style="min-width:220px;flex:1;">
            <span class="clean-row-title">${esc(s.id)} · ${esc(s.asset)} (${esc(s.action)})</span>
            <span class="clean-row-sub" style="display:block;margin-top:3px;white-space:normal;">${esc(s.reason)}</span>
            <span class="clean-row-sub" style="display:block;margin-top:3px;font-size:0.75rem;">
              금액 ${fmtWon(s.amountKrw)} · 제안가 ${s.suggestedPriceKrw ? fmtWon(s.suggestedPriceKrw) : "—"} · 수수료/슬리피지 ${fmtWon(s.estFeeKrw)}/${fmtWon(s.estSlippageKrw)} · 현재: <strong>${esc(s.approvalStatus)}</strong>
            </span>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button class="btn btn-accent" type="button" data-ap-approve="${idx}" style="padding:5px 11px;font-size:0.78rem;" ${st.halted ? "disabled" : ""}>승인</button>
            <button class="btn" type="button" data-ap-reject="${idx}" style="padding:5px 11px;font-size:0.78rem;">거절</button>
          </div>
        </div>
      `).join("");

      listEl.querySelectorAll("[data-ap-approve]").forEach((btn) => {
        btn.onclick = () => {
          const i = Number(btn.getAttribute("data-ap-approve"));
          const sig = doc.signals[i];
          sig.approvalStatus = "승인";
          sig.fillStatus = "가상 체결 완료 (관리자 승인)";
          sig.fillPriceKrw = sig.suggestedPriceKrw;
          doc.incidents = doc.incidents || [];
          doc.incidents.unshift({ ts: new Date().toISOString(), level: "info", source: sig.id, message: `관리자 승인 → ${sig.asset} ${fmtWon(sig.amountKrw)} 가상 체결 반영` });
          localStorage.setItem(PAPER_KEY, JSON.stringify(recalcPaper(doc)));
          render();
        };
      });
      listEl.querySelectorAll("[data-ap-reject]").forEach((btn) => {
        btn.onclick = () => {
          const i = Number(btn.getAttribute("data-ap-reject"));
          const sig = doc.signals[i];
          sig.approvalStatus = "거절";
          sig.fillStatus = "미체결 (관리자 거절)";
          sig.fillPriceKrw = null;
          doc.incidents = doc.incidents || [];
          doc.incidents.unshift({ ts: new Date().toISOString(), level: "info", source: sig.id, message: `관리자 거절 → ${sig.asset} 주문 취소` });
          localStorage.setItem(PAPER_KEY, JSON.stringify(recalcPaper(doc)));
          render();
        };
      });
    };

    if (haltBtn) {
      haltBtn.onclick = () => {
        doc.state.halted = !doc.state.halted;
        doc.state.status = doc.state.halted ? "긴급 정지 (관리자 수동)" : "검증 진행 중";
        doc.incidents = doc.incidents || [];
        doc.incidents.unshift({ ts: new Date().toISOString(), level: doc.state.halted ? "error" : "info", source: "긴급 정지", message: doc.state.halted ? "관리자가 긴급 정지를 켰습니다." : "관리자가 긴급 정지를 해제했습니다." });
        localStorage.setItem(PAPER_KEY, JSON.stringify(recalcPaper(doc)));
        render();
      };
    }
    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(JSON.stringify(recalcPaper(doc), null, 2));
          copyBtn.textContent = "복사 완료!";
          setTimeout(() => { copyBtn.textContent = "변경 JSON 복사"; }, 1800);
        } catch {
          copyBtn.textContent = "복사 실패";
        }
      };
    }
    render();
  }

  document.addEventListener("DOMContentLoaded", () => { initTheme(); loadPrivate(); loadAdminPaper(); });
})();
