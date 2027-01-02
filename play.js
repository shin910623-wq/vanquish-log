(function () {
  const { api, el, say, savedNickname } = window.VQ_COMMUNITY;
  const $ = (id) => document.getElementById(id);
  const signed = (n) => (n > 0 ? "+" : "") + n.toFixed(2) + "%";
  const tone = (n) => (n > 0 ? "cm-up" : n < 0 ? "cm-down" : "");

  const POPULAR = [
    ["005930", "삼성전자"], ["000660", "SK하이닉스"], ["005380", "현대차"], ["035420", "NAVER"],
    ["035720", "카카오"], ["068270", "셀트리온"], ["373220", "LG에너지솔루션"], ["069500", "KODEX 200"]
  ];
  const names = new Map(POPULAR);
  const chosen = new Set();

  // ---- 투표 ----
  let showAll = false;

  function voteCard(item, date) {
    const card = el("article", { className: "card" });
    function draw() {
      const total = item.up + item.down;
      const buttons = [["up", "오를 것 같아요"], ["down", "내릴 것 같아요"]].map(([choice, text]) => {
        const b = el("button", { className: "vote-btn", type: "button", textContent: text });
        b.dataset.choice = choice;
        b.setAttribute("aria-pressed", String(item.mine === choice));
        b.addEventListener("click", async () => {
          buttons.forEach((x) => { x.disabled = true; });
          try {
            Object.assign(item, await api("votes", "POST", { date, ticker: item.ticker, choice }));
            say($("vote-msg"), "");
            draw();
          } catch (e) {
            say($("vote-msg"), e.message, "error");
            buttons.forEach((x) => { x.disabled = false; });
          }
        });
        return b;
      });
      const parts = [
        el("h3", { className: "vote-name", textContent: item.name }),
        el("p", { className: "vote-theme", textContent: item.theme || item.market }),
        el("div", { className: "vote-btns" }, ...buttons)
      ];
      if (item.mine && total) {
        const up = Math.round((item.up / total) * 100);
        const bar = el("div", { className: "vote-bar" }, el("span"), el("span"));
        bar.children[0].style.width = up + "%";
        bar.children[1].style.width = 100 - up + "%";
        parts.push(bar, el("div", { className: "vote-count" },
          el("span", { className: "cm-up", textContent: `오름 ${up}% · ${item.up}명` }),
          el("span", { className: "cm-down", textContent: `내림 ${100 - up}% · ${item.down}명` })));
      }
      card.replaceChildren(...parts);
    }
    draw();
    return card;
  }

  async function loadVotes() {
    const { date, items } = await api("votes");
    const list = $("vote-list");
    const more = $("vote-more");
    $("vote-date").textContent = date ? `${date} AI 추천주식 · ${items.length}종목` : "";
    if (!items.length) {
      list.replaceChildren(el("p", { className: "cm-note", textContent: "아직 투표할 종목이 없어요." }));
      return;
    }
    const cards = items.map((it) => voteCard(it, date));
    const draw = () => {
      list.replaceChildren(...(showAll ? cards : cards.slice(0, 3)));
      more.classList.toggle("hidden", showAll || cards.length <= 3);
      more.textContent = `나머지 ${cards.length - 3}종목도 투표하기`;
    };
    more.addEventListener("click", () => { showAll = true; draw(); });
    draw();
    items.filter((it) => it.market === "KR").forEach((it) => names.set(it.ticker, it.name));
    drawChips();
  }

  // ---- AI와 대결 ----
  function drawChips() {
    $("pick-chips").replaceChildren(...[...names].map(([code, name]) => {
      const b = el("button", { className: "chip", type: "button", textContent: name });
      b.setAttribute("aria-pressed", String(chosen.has(code)));
      b.addEventListener("click", () => toggle(code));
      return b;
    }));
    $("pick-count").textContent = `${chosen.size}/3개 골랐어요`;
  }

  function toggle(code) {
    if (chosen.has(code)) chosen.delete(code);
    else if (chosen.size >= 3) return say($("join-msg"), "종목은 3개까지 고를 수 있어요.", "error");
    else chosen.add(code);
    say($("join-msg"), "");
    drawChips();
  }

  async function addCode() {
    const input = $("pick-code");
    const code = input.value.trim().toUpperCase();
    if (!/^\d[0-9A-Z]{5}$/.test(code)) return say($("join-msg"), "종목코드 6자리를 적어 주세요.", "error");
    $("pick-add").disabled = true;
    try {
      const quote = await api("challenge?code=" + code);
      names.set(code, quote.name);
      input.value = "";
      say($("join-msg"), "");
      if (chosen.has(code)) drawChips();
      else toggle(code);
    } catch (e) {
      say($("join-msg"), e.message, "error");
    }
    $("pick-add").disabled = false;
  }

  function drawMe(me) {
    $("me-card").classList.toggle("hidden", !me);
    const locked = me && Date.now() < me.restartAt;
    $("join-form").classList.toggle("hidden", !!locked);
    $("join-title").textContent = me ? "종목 다시 고르기" : "내 종목 고르기";
    if (!me) return;
    const days = Math.floor((Date.now() - me.startedAt) / 86400000);
    const result = me.diff > 0 ? "AI를 이기고 있어요" : me.diff < 0 ? "AI가 앞서고 있어요" : "AI와 비기고 있어요";
    const box = (label, value) => el("div", {}, el("span", { textContent: label }), el("b", { className: tone(value), textContent: signed(value) }));
    $("me-card").replaceChildren(
      el("h3", { className: "vote-name", textContent: `${me.nickname}님, ${result}` }),
      el("div", { className: "me-score" }, box("내 수익률", me.pct), box("같은 기간 AI", me.aiPct)),
      el("p", { className: "rank-picks", textContent: me.picks.map((p) => `${p.name} ${signed(p.pct)}`).join(" · ") }),
      el("p", { className: "cm-note", textContent: `${days ? `시작한 지 ${days}일째` : "오늘 시작했어요"}${me.rank ? ` · 현재 ${me.rank}위` : " · 30일이 지나 순위에서는 빠졌어요"}${locked ? ` · ${new Date(me.restartAt).toLocaleDateString("ko-KR", { month: "long", day: "numeric" })}부터 종목을 다시 고를 수 있어요` : ""}` })
    );
  }

  async function loadChallenge() {
    const data = await api("challenge");
    drawMe(data.me);
    $("rank-summary").textContent = data.total ? `${data.total}명 중 ${data.beating}명이 AI를 이기고 있어요` : "";
    $("rank-list").replaceChildren(...(data.ranking.length ? data.ranking.map((e, i) => el("li", { className: "rank-item" + (e.mine ? " is-me" : "") },
      el("span", { className: "rank-no", textContent: i + 1 }),
      el("div", {}, el("span", { className: "rank-name", textContent: e.nickname }), el("div", { className: "rank-picks", textContent: e.picks.map((p) => p.name).join(" · ") })),
      el("div", { className: "rank-score" }, el("span", { className: tone(e.diff), textContent: signed(e.diff) }), el("small", { textContent: `수익률 ${signed(e.pct)}` }))
    )) : [el("li", { className: "cm-note", textContent: "아직 도전한 사람이 없어요. 첫 번째로 겨뤄 보세요." })]));
    $("ai-asof").textContent = data.aiUpdatedAt ? `AI 수익률 기준: ${new Date(data.aiUpdatedAt).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "";
  }

  $("pick-add").addEventListener("click", addCode);
  $("pick-code").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); addCode(); } });
  $("join-nickname").value = savedNickname();
  $("join-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!chosen.size) return say($("join-msg"), "종목을 1개 이상 골라 주세요.", "error");
    $("join-submit").disabled = true;
    say($("join-msg"), "시세를 확인하는 중…");
    try {
      await api("challenge", "POST", { nickname: $("join-nickname").value, codes: [...chosen] });
      savedNickname($("join-nickname").value);
      say($("join-msg"), "");
      await loadChallenge();
      $("battle").scrollIntoView();
    } catch (e) {
      say($("join-msg"), e.message, "error");
    }
    $("join-submit").disabled = false;
  });

  // ---- 알림 ----
  fetch("/data/community.json").then((r) => r.json()).then(({ telegramChannel }) => {
    if (!/^\w{5,32}$/.test(telegramChannel || "")) return;
    $("telegram-link").href = "https://t.me/" + telegramChannel;
    $("telegram-box").classList.remove("hidden");
  }).catch(() => {});

  // ---- 내 기록 지우기 ----
  let armed = false;
  $("erase-btn").addEventListener("click", async () => {
    if (!armed) {
      armed = true;
      $("erase-btn").textContent = "정말 지울까요? 한 번 더 누르면 지워져요";
      return;
    }
    $("erase-btn").disabled = true;
    try {
      await api("me", "DELETE", {});
      try { localStorage.removeItem("vq_nickname"); } catch { /* 저장소를 못 쓰는 브라우저 */ }
      location.reload();
    } catch (e) {
      say($("erase-msg"), e.message, "error");
      $("erase-btn").disabled = false;
    }
  });

  drawChips();
  Promise.allSettled([loadVotes(), loadChallenge()]).then((results) => {
    const errors = results.map((r) => r.reason);
    if (errors.some((e) => e?.status === 503)) {
      $("preparing").classList.remove("hidden");
      document.querySelectorAll("[data-needs-db]").forEach((s) => s.classList.add("hidden"));
      return;
    }
    if (errors[0]) $("vote-list").replaceChildren(el("p", { className: "cm-note", textContent: errors[0].message }));
    if (errors[1]) $("rank-list").replaceChildren(el("li", { className: "cm-note", textContent: errors[1].message }));
  });
})();
