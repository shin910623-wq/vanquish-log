// 댓글 상자. <section data-comments="페이지 이름"></section> 을 댓글로 채운다.
(function () {
  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter((c) => c != null));
    return node;
  }

  async function api(path, method, body) {
    const res = await fetch("/api/community/" + path, body
      ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : undefined);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요."), { status: res.status });
    return data;
  }

  function say(node, text, kind) {
    node.textContent = text;
    node.className = "cm-msg" + (kind ? " is-" + kind : "");
  }

  const when = (ts) => new Date(ts).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });
  const savedNickname = (value) => {
    try {
      if (value) localStorage.setItem("vq_nickname", value);
      return localStorage.getItem("vq_nickname") || "";
    } catch {
      return "";
    }
  };

  window.VQ_COMMUNITY = { api, el, say, when, savedNickname };

  async function mount(root) {
    const page = root.dataset.comments;
    const list = el("div", { className: "cm-list" });
    const msg = el("p", { className: "cm-msg" });
    msg.setAttribute("role", "status");
    const nickname = el("input", { name: "nickname", required: true, minLength: 2, maxLength: 12, autocomplete: "nickname", value: savedNickname() });
    const body = el("textarea", { name: "body", required: true, minLength: 2, maxLength: 500 });
    const trap = el("input", { name: "website", tabIndex: -1, autocomplete: "off" });
    const trapBox = el("div", { className: "cm-trap" }, el("label", {}, "비워 두세요", trap));
    trapBox.setAttribute("aria-hidden", "true");
    const submit = el("button", { className: "btn btn-accent", type: "submit", textContent: "댓글 남기기" });
    const form = el("form", { className: "cm-form" },
      el("div", {}, el("label", {}, "별명", nickname)),
      el("div", {}, el("label", {}, "댓글", body)),
      trapBox, submit);

    async function refresh() {
      const { comments } = await api("comments?page=" + encodeURIComponent(page));
      list.replaceChildren(...(comments.length ? comments.map((c) => {
        const head = el("div", { className: "cm-head" }, el("b", { textContent: c.nickname }), el("span", { textContent: when(c.createdAt) }));
        if (c.pending) head.append(el("span", { className: "badge warn", textContent: "확인 중" }));
        if (c.mine) {
          const del = el("button", { className: "cm-link", type: "button", textContent: "지우기" });
          del.addEventListener("click", async () => {
            del.disabled = true;
            try {
              await api("comments", "DELETE", { id: c.id });
              await refresh();
              say(msg, "댓글을 지웠어요.", "ok");
            } catch (e) {
              del.disabled = false;
              say(msg, e.message, "error");
            }
          });
          head.append(del);
        }
        return el("div", { className: "cm-item" }, head, el("p", { className: "cm-body", textContent: c.body }));
      }) : [el("p", { className: "cm-note", textContent: "아직 댓글이 없어요. 첫 댓글을 남겨 보세요." })]));
    }

    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      submit.disabled = true;
      say(msg, "올리는 중…");
      try {
        await api("comments", "POST", { page, nickname: nickname.value, body: body.value, website: trap.value });
        savedNickname(nickname.value);
        body.value = "";
        say(msg, "댓글을 받았어요. 확인한 뒤 공개할게요.", "ok");
        await refresh();
      } catch (e) {
        say(msg, e.message, "error");
      }
      submit.disabled = false;
    });

    try {
      await refresh();
      root.append(el("h2", { textContent: "댓글" }), form, msg,
        el("p", { className: "cm-note", textContent: "광고와 비방을 막으려고 확인한 댓글만 공개해요. 내 댓글은 이 브라우저에서 언제든 지울 수 있어요." }), list);
    } catch (e) {
      // 댓글은 부가 기능이라, 준비 전이면 글만 보여 준다.
      if (e.status !== 503) root.append(el("p", { className: "cm-note", textContent: "댓글을 불러오지 못했어요." }));
    }
  }

  document.querySelectorAll("[data-comments]").forEach(mount);
})();
