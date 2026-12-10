(() => {
  "use strict";

  if (!location.pathname.startsWith("/wap/")) return;
  if (document.getElementById("xj-flow-widget")) return;

  const REFRESH_MS = 60 * 1000;
  const POS_KEY = "xjFlowWidgetPos";
  const COLLAPSE_KEY = "xjFlowWidgetCollapsed";

  const host = document.createElement("div");
  host.id = "xj-flow-widget";
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .box {
        width: 232px;
        font: 13px/1.45 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
        color: #1f2329;
        background: rgba(255, 255, 255, .97);
        border: 1px solid rgba(0, 0, 0, .08);
        border-radius: 14px;
        box-shadow: 0 8px 28px rgba(0, 0, 0, .16);
        overflow: hidden;
        backdrop-filter: blur(8px);
      }
      .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 9px 10px 7px 12px;
        cursor: move;
        user-select: none;
        background: linear-gradient(135deg, #2f6bff, #35a7ff);
        color: #fff;
      }
      .title { font-size: 13px; font-weight: 600; letter-spacing: .2px; }
      .head-actions { display: flex; gap: 2px; }
      .icon-btn {
        width: 22px; height: 22px; padding: 0;
        display: grid; place-items: center;
        border: 0; border-radius: 6px;
        background: rgba(255, 255, 255, .18);
        color: #fff; font-size: 13px; line-height: 1;
        cursor: pointer;
      }
      .icon-btn:hover { background: rgba(255, 255, 255, .3); }
      .body { padding: 10px 12px 11px; }
      .row { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 4px; }
      .label { color: #6b7280; font-size: 12px; }
      .value { font-variant-numeric: tabular-nums; font-weight: 600; }
      .used { color: #0b63f6; font-size: 18px; }
      .muted { color: #8a9099; font-size: 11px; font-weight: 400; }
      .bar { height: 6px; border-radius: 999px; background: #e8edf5; margin: 7px 0 8px; overflow: hidden; }
      .bar > i { display: block; height: 100%; width: 0; border-radius: inherit; background: linear-gradient(90deg, #2f6bff, #35a7ff); transition: width .4s ease; }
      .bar.warn > i { background: linear-gradient(90deg, #ff9f43, #ff6b6b); }
      .foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .status { color: #8a9099; font-size: 11px; min-height: 14px; }
      .refresh {
        border: 0; border-radius: 7px; padding: 4px 9px;
        background: #eef3ff; color: #0b63f6; font-size: 11px; cursor: pointer;
      }
      .refresh:hover { background: #e1ebff; }
      .refresh[disabled] { opacity: .55; cursor: default; }
      .box.collapsed .body { display: none; }
      .error { color: #e5484d; }
      a { color: #0b63f6; text-decoration: none; }
    </style>
    <div class="box">
      <div class="head">
        <span class="title">小鲸流量</span>
        <span class="head-actions">
          <button class="icon-btn" data-act="refresh" title="刷新">⟳</button>
          <button class="icon-btn" data-act="collapse" title="收起">–</button>
        </span>
      </div>
      <div class="body">
        <div class="row">
          <span class="label">已用</span>
          <span class="value used" data-field="used">--</span>
        </div>
        <div class="row">
          <span class="label">总量</span>
          <span class="value" data-field="total">--</span>
        </div>
        <div class="bar" data-field="bar"><i></i></div>
        <div class="row">
          <span class="label">剩余</span>
          <span class="value" data-field="free">--</span>
        </div>
        <div class="foot">
          <span class="status" data-field="status">读取中…</span>
          <button class="refresh" data-act="refresh">刷新</button>
        </div>
      </div>
    </div>
  `;

  const box = shadow.querySelector(".box");
  const bar = shadow.querySelector('[data-field="bar"]');
  const barFill = bar.querySelector("i");
  const statusEl = shadow.querySelector('[data-field="status"]');
  const refreshBtn = shadow.querySelector(".refresh");
  const field = (name) => shadow.querySelector(`[data-field="${name}"]`);

  let timer = null;
  let loading = false;

  const fmtGB = (mb) => `${(mb / 1024).toFixed(2)} GB`;

  function setStatus(text, isError = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle("error", isError);
  }

  function render(data) {
    const used = Number(data.used || 0);
    const freeRaw = data.free;
    const free = freeRaw === null || freeRaw === undefined ? null : Number(freeRaw);
    const total = free === null ? null : used + free;

    field("used").textContent = fmtGB(used);
    field("total").textContent = total === null ? "不限量" : fmtGB(total);
    field("free").textContent = free === null ? "不限量" : fmtGB(free);

    if (total === null || total <= 0) {
      barFill.style.width = "100%";
      bar.classList.remove("warn");
    } else {
      const percent = Math.min(100, Math.max(0, (used / total) * 100));
      barFill.style.width = `${percent.toFixed(1)}%`;
      bar.classList.toggle("warn", percent >= 85);
    }

    const updated = data.flowRefreshTime ? ` · ${data.flowRefreshTime.slice(5, 16)}` : "";
    setStatus(`已更新${updated}`);
  }

  async function load() {
    if (loading) return;
    loading = true;
    refreshBtn.disabled = true;
    setStatus("读取中…");
    try {
      const response = await fetch("/app/client/card/get", {
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      const json = await response.json();
      if (json.code !== 0) {
        if (json.code === 14 || json.code === 27) {
          statusEl.innerHTML = '未登录，<a href="/wap/pages/index/index">去登录</a>';
        } else {
          setStatus(json.msg || `接口错误 ${json.code}`, true);
        }
        return;
      }
      render(json.data || {});
    } catch (error) {
      setStatus("网络异常，请稍后重试", true);
    } finally {
      loading = false;
      refreshBtn.disabled = false;
    }
  }

  function startTimer() {
    if (timer) clearInterval(timer);
    timer = setInterval(load, REFRESH_MS);
  }

  function applyCollapsed(collapsed) {
    box.classList.toggle("collapsed", collapsed);
    const btn = shadow.querySelector('[data-act="collapse"]');
    btn.textContent = collapsed ? "+" : "–";
    chrome.storage.local.set({ [COLLAPSE_KEY]: collapsed });
  }

  function applyPosition(pos) {
    if (!pos) return;
    const maxX = window.innerWidth - 60;
    const maxY = window.innerHeight - 60;
    host.style.left = `${Math.min(Math.max(0, pos.x), maxX)}px`;
    host.style.top = `${Math.min(Math.max(0, pos.y), maxY)}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  }

  shadow.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-act]");
    if (!btn) return;
    if (btn.dataset.act === "refresh") load();
    if (btn.dataset.act === "collapse") {
      applyCollapsed(!box.classList.contains("collapsed"));
    }
  });

  const head = shadow.querySelector(".head");
  let drag = null;

  head.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    const rect = host.getBoundingClientRect();
    drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
    head.setPointerCapture(event.pointerId);
  });

  head.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const x = Math.min(Math.max(0, event.clientX - drag.dx), window.innerWidth - 60);
    const y = Math.min(Math.max(0, event.clientY - drag.dy), window.innerHeight - 60);
    host.style.left = `${x}px`;
    host.style.top = `${y}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  });

  head.addEventListener("pointerup", () => {
    if (!drag) return;
    drag = null;
    const rect = host.getBoundingClientRect();
    chrome.storage.local.set({ [POS_KEY]: { x: rect.left, y: rect.top } });
  });

  host.style.position = "fixed";
  host.style.right = "12px";
  host.style.bottom = "96px";
  host.style.zIndex = "2147483000";
  document.documentElement.appendChild(host);

  chrome.storage.local.get([POS_KEY, COLLAPSE_KEY], (stored) => {
    applyPosition(stored[POS_KEY]);
    applyCollapsed(Boolean(stored[COLLAPSE_KEY]));
    load();
    startTimer();
  });
})();
