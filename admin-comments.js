(function () {
  const { el, say, when } = window.VQ_COMMUNITY;
  const msg = document.getElementById("msg");
  const STATUS = { pending: ["확인 전", "warn"], approved: ["공개", "live"], hidden: ["숨김", ""] };

  async function call(init) {
    const res = await fetch("/api/admin/comments", init);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "불러오지 못했어요."), { status: res.status });
    return data;
  }

  function action(id, name, text) {
    const b = el("button", { className: "btn", type: "button", textContent: text });
    let armed = name !== "delete";
    b.addEventListener("click", async () => {
      if (!armed) {
        armed = true;
        b.textContent = "정말 삭제";
        return;
      }
      b.disabled = true;
      try {
        await call({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action: name }) });
        await load();
      } catch (e) {
        b.disabled = false;
        say(msg, e.message, "error");
      }
    });
    return b;
  }

  async function load() {
    const { comments } = await call();
    const waiting = comments.filter((c) => c.status === "pending").length;
    say(msg, comments.length ? `확인할 댓글 ${waiting}개 · 전체 ${comments.length}개` : "아직 댓글이 없어요.");
    document.getElementById("box").classList.toggle("hidden", !comments.length);
    document.getElementById("list").replaceChildren(...comments.map((c) => {
      const href = c.page === "play" ? "play.html#talk" : "journal-detail.html?id=" + encodeURIComponent(c.page.replace("journal:", ""));
      const buttons = el("div", { className: "cm-jump", style: "margin-top:10px;" });
      if (c.status !== "approved") buttons.append(action(c.id, "approve", "공개"));
      if (c.status !== "hidden") buttons.append(action(c.id, "hide", "숨기기"));
      buttons.append(action(c.id, "delete", "삭제"));
      return el("div", { className: "cm-item" },
        el("div", { className: "cm-head" }, el("b", { textContent: c.nickname }), el("span", { textContent: when(c.createdAt) }),
          el("span", { className: "badge " + STATUS[c.status][1], textContent: STATUS[c.status][0] }), el("a", { className: "cm-link", href, textContent: "글 보기" })),
        el("p", { className: "cm-body", textContent: c.body }), buttons);
    }));
  }

  load().catch((e) => {
    say(msg, e.message, "error");
    if (e.status === 401) msg.append(" ", el("a", { className: "cm-link", href: "admin.html", textContent: "로그인하기" }));
  });
})();
