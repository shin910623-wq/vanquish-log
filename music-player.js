(function () {
  if (window.VQMusic) return;

  const PLAYLIST = [
    { id: "qYcoJpqCha4", title: "aruarian dance", artist: "Nujabes" },
    { id: "2wK27xW4OFI", title: "reflection eternal", artist: "Nujabes" },
    { id: "0AU41nKXyVM", title: "Waltz for Life Will Born", artist: "Uyama Hiroto" },
    { id: "XQpvCiYVvOc", title: "With Rainy Eyes", artist: "Emancipator" },
    { id: "cHQ-oVSYkeU", title: "Lamp", artist: "haruka nakamura" }
  ];
  let trackIdx = 0;
  let VID = PLAYLIST[0].id;
  let TITLE = PLAYLIST[0].title;
  let ARTIST = PLAYLIST[0].artist;
  let WATCH_URL = `https://www.youtube.com/watch?v=${VID}`;
  const DEFAULT_STATUS = "YouTube 임베드 재생 · 클릭 시에만 시작 · 기본 볼륨 30%";
  const ALLOWED_PAGES = new Set([
    "",
    "/",
    "index.html",
    "projects.html",
    "journal.html",
    "invest.html",
    "metals.html",
    "life.html",
    "project.html"
  ]);

  let ytApiPromise = null;
  let player = null;
  let started = false;
  let ready = false;
  let playing = false;
  let looping = false;
  let connecting = false;
  let errorMsg = "";
  let statusText = DEFAULT_STATUS;
  let statusIsError = false;
  let curSec = 0;
  let lockedDurSec = 0;
  let tickTimer = null;
  let playStartTimer = null;
  let videoCollapsed = false;
  let dockMinimized = false;
  let pjaxBusy = false;

  const fmt = (s) => {
    const n = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
  };

  function preloadYT() {
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve();
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try { if (typeof prev === "function") prev(); } catch {}
        resolve();
      };
      const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
      if (existing) {
        existing.addEventListener("error", () => {
          ytApiPromise = null;
          reject(new Error("api_load_failed"));
        }, { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        ytApiPromise = null;
        reject(new Error("api_load_failed"));
      };
      document.head.appendChild(s);
    });
    return ytApiPromise;
  }

  function clearPlayStartTimer() {
    if (playStartTimer) {
      clearTimeout(playStartTimer);
      playStartTimer = null;
    }
  }

  function ensureTopBar() {
    const header = document.querySelector("header");
    if (!header) return null;
    let bar = document.getElementById("vq-top-music-bar");
    if (bar) return bar;
    bar = document.createElement("div");
    bar.id = "vq-top-music-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "상단 음악 바");
    bar.innerHTML = `
      <div class="vq-tmb-outer">
      <div class="vq-tmb-inner">
        <div class="vq-tmb-left">
          <span class="vq-tmb-badge" aria-hidden="true"><i></i><i></i><i></i></span>
          <div class="vq-tmb-text">
            <span class="vq-tmb-kicker">♪ 홈페이지 BGM</span>
            <span class="vq-tmb-title">aruarian dance <span class="vq-tmb-artist">· Nujabes</span></span>
          </div>
        </div>
        <div class="vq-tmb-mid">
          <div class="vq-tmb-track"><div class="vq-tmb-fill" id="vq-tmb-fill"></div></div>
          <span class="vq-tmb-time" id="vq-tmb-time">0:00 / --:--</span>
        </div>
        <div class="vq-tmb-actions">
          <button class="vq-tmb-btn" id="vq-tmb-prev" type="button" aria-label="이전 곡">‹</button>
          <button class="vq-tmb-btn" id="vq-tmb-next" type="button" aria-label="다음 곡">›</button>
          <button class="vq-tmb-btn" id="vq-tmb-loop" type="button" aria-pressed="false">반복 끔</button>
          <button class="vq-tmb-btn primary" id="vq-tmb-play" type="button">▶ 재생</button>
        </div>
      </div>
      </div>
    `;
    bar.querySelector("#vq-tmb-prev").addEventListener("click", () => switchTrack(-1));
    bar.querySelector("#vq-tmb-next").addEventListener("click", () => switchTrack(1));
    bar.querySelector("#vq-tmb-play").addEventListener("click", togglePlay);
    bar.querySelector("#vq-tmb-loop").addEventListener("click", toggleLoop);
    header.insertAdjacentElement("afterend", bar);
    return bar;
  }

  function ensureNavButton() {
    const navRight = document.querySelector(".nav-right");
    if (!navRight) return null;
    let btn = document.getElementById("vq-nav-music-btn");
    if (btn) return btn;
    btn = document.createElement("button");
    btn.id = "vq-nav-music-btn";
    btn.type = "button";
    btn.className = "vq-nav-music";
    btn.setAttribute("aria-label", "음악 재생/일시정지 (Nujabes - aruarian dance)");
    btn.setAttribute("title", "Nujabes — aruarian dance");
    btn.innerHTML = `<span class="vq-nm-icon">♪</span><span class="vq-nm-label">재생</span>`;
    btn.addEventListener("click", togglePlay);
    const themeBtn = navRight.querySelector("[data-theme-toggle]");
    if (themeBtn) navRight.insertBefore(btn, themeBtn);
    else navRight.appendChild(btn);
    return btn;
  }

  function ensureDock() {
    let dock = document.getElementById("vq-music-dock");
    if (dock) return dock;

    const style = document.createElement("style");
    style.id = "vq-music-dock-style";
    style.textContent = `
      #vq-music-dock {
        position: fixed;
        left: 50%;
        bottom: 12px;
        transform: translateX(-50%);
        width: min(calc(100% - 20px), 740px);
        z-index: 90;
        display: none;
        flex-direction: column;
        gap: 8px;
        padding: 10px 12px;
        border-radius: 16px;
        background: var(--surface);
        border: 1px solid var(--line-strong);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
      }
      #vq-music-dock.is-open { display: flex; }
      #vq-dock-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      #vq-dock-info {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex: 1 1 160px;
      }
      #vq-dock-title {
        font-size: 0.84rem;
        font-weight: 700;
        color: var(--ink);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #vq-dock-sub {
        font-size: 0.72rem;
        color: var(--ink-faint);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        font-variant-numeric: tabular-nums;
      }
      #vq-dock-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-shrink: 0;
      }
      #vq-dock-actions button {
        min-height: 44px;
        padding: 0 10px;
        font-size: 0.78rem;
      }
      #vq-dock-video-wrap {
        width: 100%;
        border-radius: 10px;
        overflow: hidden;
        border: 1px solid var(--line);
        background: #000;
      }
      .vq-nav-music {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        height: 36px;
        padding: 0 11px;
        border-radius: 10px;
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--ink);
        font-size: 0.78rem;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
        flex-shrink: 0;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .vq-nav-music:hover { border-color: var(--accent); }
      .vq-nav-music.is-playing { border-color: var(--accent); background: var(--accent-soft); color: var(--accent); }
      @media (max-width: 640px) {
        .vq-nav-music .vq-nm-label { display: none; }
        .vq-nav-music { padding: 0 9px; }
      }
      #vq-top-music-bar {
        position: sticky;
        top: 62px;
        z-index: 40;
        background: transparent;
        border-bottom: 0;
        padding: 10px 0 0;
        pointer-events: none;
      }
      #vq-top-music-bar .vq-tmb-outer {
        max-width: var(--max, 1120px);
        margin: 0 auto;
        padding: 0 20px;
        display: flex;
        justify-content: flex-end;
      }
      #vq-top-music-bar .vq-tmb-inner {
        pointer-events: auto;
        max-width: 720px;
        width: 100%;
        margin: 0;
        padding: 6px 10px 6px 10px;
        min-height: 44px;
        border-radius: 999px;
        background: var(--surface);
        border: 1px solid var(--line-strong);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.16);
        display: flex;
        align-items: center;
        gap: 10px;
        justify-content: space-between;
      }
      html[data-theme="light"] #vq-top-music-bar .vq-tmb-inner {
        box-shadow: 0 6px 18px rgba(15, 23, 42, 0.08);
      }
      .vq-tmb-left { display: flex; align-items: center; gap: 9px; min-width: 0; }
      .vq-tmb-badge {
        width: 30px; height: 30px; border-radius: 999px;
        background: var(--accent-soft); border: 1px solid var(--line);
        display: flex; align-items: center; justify-content: center;
        gap: 2px; flex-shrink: 0; color: var(--accent); font-size: 0.88rem;
      }
      .vq-tmb-badge i {
        display: block; width: 2.5px; height: 8px; border-radius: 999px; background: var(--accent);
      }
      .vq-tmb-badge i:nth-child(2) { height: 14px; }
      .vq-tmb-badge i:nth-child(3) { height: 10px; }
      #vq-top-music-bar.is-playing .vq-tmb-badge i {
        animation: mwave 0.85s ease-in-out infinite alternate;
      }
      #vq-top-music-bar.is-playing .vq-tmb-badge i:nth-child(2) { animation-delay: 0.16s; }
      #vq-top-music-bar.is-playing .vq-tmb-badge i:nth-child(3) { animation-delay: 0.34s; }
      .vq-tmb-text { min-width: 0; display: flex; flex-direction: column; line-height: 1.2; }
      .vq-tmb-kicker { font-size: 0.65rem; font-weight: 700; color: var(--accent); letter-spacing: 0.02em; }
      .vq-tmb-title { font-size: 0.8rem; font-weight: 750; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .vq-tmb-artist { font-weight: 500; color: var(--ink-faint); white-space: nowrap; }
      .vq-tmb-mid { display: flex; align-items: center; gap: 7px; flex: 0 0 112px; min-width: 96px; }
      .vq-tmb-track { flex: 1; height: 3px; border-radius: 999px; background: var(--line); overflow: hidden; }
      .vq-tmb-fill { height: 100%; width: 0%; background: var(--accent); transition: width 0.3s linear; }
      .vq-tmb-time { font-size: 0.69rem; color: var(--ink-faint); font-variant-numeric: tabular-nums; white-space: nowrap; }
      .vq-tmb-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
      .vq-tmb-btn {
        height: 30px; padding: 0 10px; border-radius: 999px;
        border: 1px solid var(--line); background: var(--bg-elev); color: var(--ink);
        font-size: 0.72rem; font-weight: 700; cursor: pointer; white-space: nowrap;
      }
      .vq-tmb-btn:hover { border-color: var(--accent); }
      .vq-tmb-btn.primary { background: #4f46e5; border-color: #6366f1; color: #fff; padding: 0 12px; }
      @media (max-width: 640px) {
        #vq-top-music-bar { top: 88px; padding: 8px 0 0; }
        #vq-top-music-bar .vq-tmb-outer { padding: 0 14px; justify-content: stretch; }
        #vq-top-music-bar .vq-tmb-inner { max-width: none; padding: 6px 8px; gap: 7px; }
        .vq-tmb-mid { display: none; }
        .vq-tmb-artist { display: none; }
      }
      #vq-music-dock.is-minimized {
        width: auto;
        max-width: calc(100% - 20px);
        left: auto;
        right: 12px;
        transform: none;
        padding: 6px 10px;
        border-radius: 999px;
      }
      #vq-music-dock.is-minimized #vq-dock-video-wrap,
      #vq-music-dock.is-minimized #vq-dock-status,
      #vq-music-dock.is-minimized #vq-dock-loop,
      #vq-music-dock.is-minimized #vq-dock-toggle { display: none; }
      #vq-music-dock.is-minimized #vq-dock-bar { gap: 8px; flex-wrap: nowrap; }
      #vq-music-dock.is-minimized #vq-dock-title { max-width: 140px; }
      #vq-dock-video-wrap.is-collapsed {
        height: 1px;
        opacity: 0.01;
        border: 0;
        pointer-events: none;
        margin-top: -8px;
      }
      #vq-yt-player-frame {
        width: 100%;
        aspect-ratio: 16 / 9;
        max-height: 170px;
      }
      #vq-yt-player-frame iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
      }
      #vq-dock-status {
        font-size: 0.72rem;
        color: var(--ink-faint);
        line-height: 1.4;
      }
      #vq-dock-status.is-error { color: #ef4444; }
      body.has-vq-dock main.wrap { padding-bottom: 120px; }
      @media (max-width: 640px) {
        #vq-music-dock { bottom: 8px; padding: 8px 10px; border-radius: 14px; }
        #vq-yt-player-frame { max-height: 150px; }
      }
    `;
    document.head.appendChild(style);

    dock = document.createElement("aside");
    dock.id = "vq-music-dock";
    dock.setAttribute("aria-label", "계속 듣기 플레이어");
    dock.innerHTML = `
      <div id="vq-dock-bar">
        <div id="vq-dock-info">
          <div class="music-glyph" id="vq-dock-glyph" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
          <div style="min-width:0;">
            <div id="vq-dock-title">${TITLE} · ${ARTIST}</div>
            <div id="vq-dock-sub">0:00 / --:--</div>
          </div>
        </div>
        <div id="vq-dock-actions">
          <button class="btn" id="vq-dock-loop" type="button" aria-pressed="false">반복 끔</button>
          <button class="btn primary" id="vq-dock-play" type="button">▶ 재생</button>
          <button class="btn" id="vq-dock-toggle" type="button" aria-expanded="true">영상 숨김</button>
          <button class="btn" id="vq-dock-min" type="button" aria-expanded="true">접기</button>
        </div>
      </div>
      <div id="vq-dock-video-wrap">
        <div id="vq-yt-player-frame"></div>
      </div>
      <div id="vq-dock-status">${DEFAULT_STATUS} · <a href="${WATCH_URL}" target="_blank" rel="noopener" style="color:var(--accent);">원본 영상 ↗</a></div>
    `;
    document.body.appendChild(dock);

    dock.querySelector("#vq-dock-play").addEventListener("click", togglePlay);
    dock.querySelector("#vq-dock-loop").addEventListener("click", toggleLoop);
    dock.querySelector("#vq-dock-toggle").addEventListener("click", () => {
      videoCollapsed = !videoCollapsed;
      syncUI();
    });
    dock.querySelector("#vq-dock-min").addEventListener("click", () => {
      dockMinimized = !dockMinimized;
      syncUI();
    });
    return dock;
  }

  function setStatus(msg, isError) {
    statusText = msg;
    statusIsError = !!isError;
    syncUI();
  }

  function syncUI() {
    const timeStr = `${fmt(curSec)} / ${lockedDurSec > 0 ? fmt(lockedDurSec) : "--:--"}`;
    const pct = lockedDurSec > 0 ? Math.min(100, (curSec / lockedDurSec) * 100) : 0;
    const playLabel = connecting
      ? "연결 중…"
      : errorMsg
        ? "↻ 다시 시도"
        : playing
          ? "❚❚ 일시정지"
          : "▶ 재생";
    const loopLabel = looping ? "반복 켬" : "반복 끔";
    const topBar = ensureTopBar();
    if (topBar) {
      topBar.classList.toggle("is-playing", playing);
      const tPlay = topBar.querySelector("#vq-tmb-play");
      const tLoop = topBar.querySelector("#vq-tmb-loop");
      const tTime = topBar.querySelector("#vq-tmb-time");
      const tFill = topBar.querySelector("#vq-tmb-fill");
      const tTitle = topBar.querySelector(".vq-tmb-title");
      const tKicker = topBar.querySelector(".vq-tmb-kicker");
      if (tKicker) tKicker.textContent = `♪ 홈페이지 BGM · ${trackIdx + 1}/${PLAYLIST.length}`;
      if (tTitle) tTitle.innerHTML = `${TITLE} <span class="vq-tmb-artist">· ${ARTIST}</span>`;
      if (tPlay) tPlay.textContent = playLabel;
      if (tLoop) { tLoop.textContent = loopLabel; tLoop.setAttribute("aria-pressed", String(looping)); }
      if (tTime) tTime.textContent = timeStr;
      if (tFill) tFill.style.width = `${pct}%`;
    }
    const statusHTML = `${statusText} · <a href="${WATCH_URL}" target="_blank" rel="noopener" style="color:var(--accent);">원본 영상 ↗</a>`;

    // 홈 카드 동기화
    const hPlay = document.getElementById("music-play-btn");
    const hLoop = document.getElementById("music-loop-btn");
    const hBar = document.getElementById("music-bar");
    const hTime = document.getElementById("music-time");
    const hGlyph = document.getElementById("music-glyph");
    const hStatus = document.getElementById("music-status");
    const hWrap = document.getElementById("yt-music-wrap");

    if (hWrap) hWrap.style.display = "none";
    if (hPlay) {
      hPlay.textContent = playLabel;
      hPlay.disabled = connecting;
    }
    if (hLoop) {
      hLoop.textContent = loopLabel;
      hLoop.setAttribute("aria-pressed", String(looping));
    }
    if (hBar) hBar.style.width = `${pct}%`;
    if (hTime) hTime.textContent = timeStr;
    if (hGlyph) hGlyph.classList.toggle("is-playing", playing);
    if (hStatus) {
      hStatus.style.color = statusIsError ? "#ef4444" : "var(--ink-faint)";
      hStatus.innerHTML = statusHTML;
    }

    // 하단 고정 독 동기화
    const dock = document.getElementById("vq-music-dock");
    if (dock) {
      dock.classList.toggle("is-open", started);
      dock.classList.toggle("is-minimized", dockMinimized);
      document.body.classList.toggle("has-vq-dock", started && !dockMinimized);
      const dMin = dock.querySelector("#vq-dock-min");
      if (dMin) {
        dMin.textContent = dockMinimized ? "펼치기" : "접기";
        dMin.setAttribute("aria-expanded", String(!dockMinimized));
      }
      const dPlay = dock.querySelector("#vq-dock-play");
      const dLoop = dock.querySelector("#vq-dock-loop");
      const dSub = dock.querySelector("#vq-dock-sub");
      const dGlyph = dock.querySelector("#vq-dock-glyph");
      const dStatus = dock.querySelector("#vq-dock-status");
      const dWrap = dock.querySelector("#vq-dock-video-wrap");
      const dToggle = dock.querySelector("#vq-dock-toggle");

      if (dPlay) {
        dPlay.textContent = playLabel;
        dPlay.disabled = connecting;
      }
      if (dLoop) {
        dLoop.textContent = loopLabel;
        dLoop.setAttribute("aria-pressed", String(looping));
      }
      const dTitle = dock.querySelector("#vq-dock-title");
      if (dTitle) dTitle.textContent = `${TITLE} · ${ARTIST}`;
      if (dSub) dSub.textContent = `${trackIdx + 1}/${PLAYLIST.length} · ${timeStr}`;
      if (dGlyph) dGlyph.classList.toggle("is-playing", playing);
      if (dStatus) {
        dStatus.classList.toggle("is-error", statusIsError);
        dStatus.innerHTML = statusHTML;
      }
      if (dWrap) dWrap.classList.toggle("is-collapsed", videoCollapsed);
      if (dToggle) {
        dToggle.textContent = videoCollapsed ? "영상 보기" : "영상 숨김";
        dToggle.setAttribute("aria-expanded", String(!videoCollapsed));
      }
    }
  }

  function tick() {
    if (!player || !ready) return;
    try {
      const c = player.getCurrentTime ? player.getCurrentTime() : 0;
      const d = player.getDuration ? player.getDuration() : 0;
      if (c >= 0) curSec = c;
      // 최초 유효 길이를 정수(Math.floor)로 고정해 4:10 ↔ 4:11 깜빡임 방지
      if (d > 0 && lockedDurSec === 0) lockedDurSec = Math.floor(d);
    } catch {}
    syncUI();
  }

  function startPlayTimeout() {
    clearPlayStartTimer();
    playStartTimer = setTimeout(() => {
      if (!playing) {
        connecting = false;
        errorMsg = "timeout";
        setStatus("재생이 자동으로 시작되지 않았어요. 아래 플레이어 중앙 버튼을 누르거나 다시 시도해 주세요", true);
      }
    }, 15000);
  }

  function bindCardControls() {
    ensureTopBar();
    const hPlay = document.getElementById("music-play-btn");
    const hLoop = document.getElementById("music-loop-btn");
    if (hPlay && !hPlay.dataset.vqBound) {
      hPlay.dataset.vqBound = "1";
      hPlay.addEventListener("click", togglePlay);
    }
    if (hLoop && !hLoop.dataset.vqBound) {
      hLoop.dataset.vqBound = "1";
      hLoop.addEventListener("click", toggleLoop);
    }
    syncUI();
  }

  function toggleLoop() {
    looping = !looping;
    syncUI();
  }

  function createPlayer() {
    const dock = ensureDock();
    const frameHost = dock.querySelector("#vq-yt-player-frame");
    frameHost.innerHTML = "";
    const mount = document.createElement("div");
    mount.id = "vq-yt-mount";
    frameHost.appendChild(mount);

    videoCollapsed = false;
    ready = false;
    playing = false;
    errorMsg = "";
    connecting = true;
    setStatus("YouTube 임베드 연결 중… (15초 안에 시작되지 않으면 안내가 뜹니다)", false);
    startPlayTimeout();

    const createInstance = () => {
      if (player && player.destroy) {
        try { player.destroy(); } catch {}
        player = null;
      }
      frameHost.innerHTML = "";
      const m = document.createElement("div");
      m.id = "vq-yt-mount";
      frameHost.appendChild(m);

      player = new YT.Player("vq-yt-mount", {
        videoId: VID,
        playerVars: {
          autoplay: 1,
          controls: 1,
          rel: 0,
          playsinline: 1,
          modestbranding: 1,
          origin: window.location.origin
        },
        events: {
          onReady: (ev) => {
            ready = true;
            try { ev.target.setVolume(30); } catch {}
            try {
              const d = ev.target.getDuration ? ev.target.getDuration() : 0;
              if (d > 0 && lockedDurSec === 0) lockedDurSec = Math.floor(d);
            } catch {}
            try { ev.target.playVideo(); } catch {}
            if (tickTimer) clearInterval(tickTimer);
            tickTimer = setInterval(tick, 500);
            syncUI();
          },
          onStateChange: (ev) => {
            if (ev.data === YT.PlayerState.PLAYING) {
              clearPlayStartTimer();
              connecting = false;
              errorMsg = "";
              playing = true;
              tick();
              setStatus(`재생 중 · ${ARTIST} — ${TITLE} · 볼륨 30%`, false);
            } else if (ev.data === YT.PlayerState.PAUSED) {
              clearPlayStartTimer();
              connecting = false;
              playing = false;
              tick();
              setStatus(`일시정지됨 · ${ARTIST} — ${TITLE}`, false);
            } else if (ev.data === YT.PlayerState.ENDED) {
              if (looping) {
                try { ev.target.seekTo(0); ev.target.playVideo(); } catch {}
              } else {
                switchTrack(1);
              }
            }
          },
          onError: (ev) => {
            clearPlayStartTimer();
            connecting = false;
            playing = false;
            const code = ev && ev.data;
            const map = {
              2: "잘못된 영상 주소예요",
              5: "이 브라우저에서 재생할 수 없어요",
              100: "영상을 찾을 수 없어요",
              101: "권리 정책으로 임베드 재생이 제한된 영상이에요",
              150: "권리 정책으로 임베드 재생이 제한된 영상이에요"
            };
            errorMsg = String(code || "unknown");
            setStatus(map[code] || `재생 오류(코드 ${code}). 원본 영상 링크로 확인해 주세요`, true);
          }
        }
      });

      const createdIframe = frameHost.querySelector("iframe");
      if (createdIframe) {
        createdIframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share");
        createdIframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        createdIframe.setAttribute("title", `${ARTIST} - ${TITLE}`);
      }
    };

    if (window.YT && window.YT.Player) {
      createInstance();
    } else {
      preloadYT()
        .then(createInstance)
        .catch(() => {
          clearPlayStartTimer();
          connecting = false;
          errorMsg = "api_load_failed";
          setStatus("YouTube 플레이어를 불러오지 못했어요. 다시 시도하거나 원본 링크로 들어 주세요", true);
        });
    }
  }

  function switchTrack(delta) {
    trackIdx = (trackIdx + delta + PLAYLIST.length) % PLAYLIST.length;
    const t = PLAYLIST[trackIdx];
    VID = t.id;
    TITLE = t.title;
    ARTIST = t.artist;
    WATCH_URL = `https://www.youtube.com/watch?v=${VID}`;
    curSec = 0;
    lockedDurSec = 0;
    errorMsg = "";
    syncUI();
    if (started && player && ready && player.loadVideoById) {
      connecting = true;
      setStatus(`다음 곡 연결 중 · ${ARTIST} — ${TITLE}`, false);
      startPlayTimeout();
      try { player.loadVideoById(VID); } catch { createPlayer(); }
    } else if (started) {
      createPlayer();
    } else {
      setStatus(`${trackIdx + 1}/${PLAYLIST.length} 대기 · ${ARTIST} — ${TITLE}`, false);
    }
  }

  function togglePlay() {
    if (connecting) return;
    started = true;
    ensureDock();

    if (errorMsg || !player || !ready) {
      createPlayer();
      return;
    }

    if (playing) {
      try { player.pauseVideo(); } catch {}
    } else {
      connecting = true;
      setStatus("재생을 시작합니다 · 기본 볼륨 30%", false);
      startPlayTimeout();
      try {
        player.setVolume(30);
        player.playVideo();
      } catch {
        clearPlayStartTimer();
        connecting = false;
        errorMsg = "play_failed";
        setStatus("재생을 시작하지 못했어요. 아래 플레이어나 원본 링크를 이용해 주세요", true);
      }
    }
  }

  // ---- PJAX 소프트 내비게이션: 게시판/탭 이동 시 음악 유지 ----
  function resolveInternalPage(href) {
    if (!href) return null;
    if (href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:") || href.startsWith("javascript:")) return null;
    let url;
    try {
      url = new URL(href, window.location.href);
    } catch {
      return null;
    }
    if (url.origin !== window.location.origin) return null;
    const base = url.pathname.split("/").pop() || "";
    if (!ALLOWED_PAGES.has(base)) return null;
    return url;
  }

  function updateHeaderActive(targetPath) {
    const base = (targetPath.split("/").pop() || "index.html");
    const activeTarget = (base === "metals.html" ? "invest.html" : base === "project.html" ? "projects.html" : base);
    document.querySelectorAll("header .menu a").forEach((a) => {
      const h = (a.getAttribute("href") || "").split("#")[0];
      a.classList.toggle("active", h === activeTarget);
    });
  }

  async function softNavigate(url, pushHistory) {
    if (pjaxBusy) return;
    pjaxBusy = true;
    try {
      const res = await fetch(url.href, { credentials: "same-origin" });
      if (!res.ok) {
        window.location.href = url.href;
        return;
      }
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const nextMain = doc.querySelector("main");
      const curMain = document.querySelector("main");
      if (!nextMain || !curMain) {
        window.location.href = url.href;
        return;
      }

      document.title = doc.title || document.title;
      curMain.replaceWith(nextMain);

      const nextFoot = doc.querySelector("footer");
      const curFoot = document.querySelector("footer");
      if (nextFoot && curFoot) curFoot.replaceWith(nextFoot);

      updateHeaderActive(url.pathname);
      if (pushHistory) history.pushState({ pjax: true }, "", url.pathname + url.search + url.hash);

      // 필요한 공용 스크립트(chart-modal.js 등) 동적 로드
      const needChart = Array.from(doc.querySelectorAll("script[src]")).some((s) => (s.getAttribute("src") || "").includes("chart-modal.js"));
      if (needChart && !window.__vqChartLoaded) {
        await new Promise((resolve) => {
          const s = document.createElement("script");
          s.src = "chart-modal.js";
          s.onload = () => { window.__vqChartLoaded = true; resolve(); };
          s.onerror = resolve;
          document.body.appendChild(s);
        });
      }

      const needApp = Array.from(doc.querySelectorAll("script[src]")).some((s) => (s.getAttribute("src") || "").includes("app.js"));
      if (needApp) {
        if (typeof window.VQ_INIT === "function") {
          await window.VQ_INIT();
        } else {
          await new Promise((resolve) => {
            const s = document.createElement("script");
            s.src = "app.js?v=17";
            s.onload = resolve;
            s.onerror = resolve;
            document.body.appendChild(s);
          });
          if (typeof window.VQ_INIT === "function") await window.VQ_INIT();
        }
      }

      // 대상 페이지 전용 인라인 스크립트 실행 (theme 중복 제외)
      doc.querySelectorAll("body script:not([src])").forEach((oldScript) => {
        const code = oldScript.textContent || "";
        if (!code.trim()) return;
        const s = document.createElement("script");
        s.textContent = code;
        document.body.appendChild(s);
        s.remove();
      });

      bindCardControls();

      if (url.hash) {
        const target = document.getElementById(url.hash.slice(1));
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, 0);
      }
    } catch {
      window.location.href = url.href;
    } finally {
      pjaxBusy = false;
    }
  }

  function bindNavigation() {
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest("a[href]");
      if (!a) return;
      if (a.target === "_blank" || a.hasAttribute("download")) return;
      const url = resolveInternalPage(a.getAttribute("href"));
      if (!url) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return;
      e.preventDefault();
      softNavigate(url, true);
    });

    window.addEventListener("popstate", () => {
      const url = resolveInternalPage(window.location.href);
      if (url) softNavigate(url, false);
    });
  }

  window.VQMusic = {
    togglePlay,
    toggleLoop,
    syncUI,
    bindCardControls
  };

  function boot() {
    if (document.querySelector('script[src*="chart-modal.js"]')) window.__vqChartLoaded = true;
    ensureDock();
    bindCardControls();
    bindNavigation();
    // JS API 로더만 미리 준비 (영상/오디오 자동재생·임베드 없음)
    preloadYT().catch(() => {});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }

  window.addEventListener("beforeunload", () => {
    try {
      clearPlayStartTimer();
      if (tickTimer) clearInterval(tickTimer);
      if (player && player.stopVideo) player.stopVideo();
    } catch {}
  });
})();
