// ==UserScript==
// @name         Homelab Chrome Freeworld Checker
// @namespace    https://github.com/yxyj1919/homelab-chrome-freeworld-checker
// @version      0.5.1
// @description  Floating bubble Google reachability and latency checker with a one-click Clash dashboard shortcut.
// @author       changw
// @match        http://*/*
// @match        https://*/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      www.google.com
// @connect      google.com
// @connect      127.0.0.1
// @connect      localhost
// @connect      *
// @run-at       document-idle
// ==/UserScript==

(function () {
  "use strict";

  const STORAGE_KEY = "freeworld-checker-settings";

  const DEFAULT_CONFIG = {
    checkUrl: "https://www.google.com",
    latencyThresholdMs: 200,
    requestTimeoutMs: 3000,
    checkIntervalMs: 60000,
    clashDashboardUrl: "http://127.0.0.1:9090/ui",
    managementUsername: "",
    managementPassword: "",
    panelPosition: "top-right",
    bubbleTopPx: null,
  };

  const STATE_LABEL = {
    checking: "检测中",
    healthy: "正常",
    slow: "延迟高",
    down: "不可访问",
  };

  const STYLE_ID = "freeworld-checker-style";
  const PANEL_ID = "freeworld-checker-panel";

  let settings = loadSettings();
  let intervalId = null;
  let isChecking = false;
  let dragState = null;
  let suppressNextBubbleClick = false;

  function loadSettings() {
    try {
      const savedSettings = GM_getValue(STORAGE_KEY, {});
      return {
        ...DEFAULT_CONFIG,
        ...(savedSettings && typeof savedSettings === "object" ? savedSettings : {}),
      };
    } catch (error) {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveSettings(nextSettings) {
    settings = {
      ...DEFAULT_CONFIG,
      ...nextSettings,
    };
    GM_setValue(STORAGE_KEY, settings);
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      #${PANEL_ID} {
        position: fixed;
        z-index: 2147483647;
        box-sizing: border-box;
        color: #111827;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 12px;
        line-height: 1.4;
      }

      #${PANEL_ID}[data-position="top-right"] {
        top: 18px;
        right: 18px;
      }

      #${PANEL_ID}[data-position="bottom-right"] {
        right: 18px;
        bottom: 18px;
      }

      #${PANEL_ID}[data-position="top-left"] {
        top: 18px;
        left: 18px;
      }

      #${PANEL_ID}[data-position="bottom-left"] {
        bottom: 18px;
        left: 18px;
      }

      #${PANEL_ID} .fwc-bubble {
        display: grid;
        place-items: center;
        width: 58px;
        height: 58px;
        border: 1px solid rgba(17, 24, 39, 0.18);
        border-radius: 50%;
        background: #f8fafc;
        box-shadow: 0 8px 22px rgba(15, 23, 42, 0.22);
        cursor: pointer;
        touch-action: none;
        user-select: none;
      }

      #${PANEL_ID}[data-state="healthy"] .fwc-bubble {
        border-color: rgba(22, 163, 74, 0.5);
        background: #dcfce7;
      }

      #${PANEL_ID}[data-state="slow"] .fwc-bubble {
        border-color: rgba(217, 119, 6, 0.5);
        background: #fef3c7;
      }

      #${PANEL_ID}[data-state="down"] .fwc-bubble {
        border-color: rgba(220, 38, 38, 0.5);
        background: #fee2e2;
      }

      #${PANEL_ID}[data-state="checking"] .fwc-bubble {
        border-color: rgba(37, 99, 235, 0.5);
        background: #dbeafe;
      }

      #${PANEL_ID} .fwc-bubble-inner {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
      }

      #${PANEL_ID} .fwc-bubble-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        background: #9ca3af;
      }

      #${PANEL_ID}[data-state="healthy"] .fwc-bubble-dot {
        background: #16a34a;
      }

      #${PANEL_ID}[data-state="slow"] .fwc-bubble-dot {
        background: #d97706;
      }

      #${PANEL_ID}[data-state="down"] .fwc-bubble-dot {
        background: #dc2626;
      }

      #${PANEL_ID}[data-state="checking"] .fwc-bubble-dot {
        background: #2563eb;
      }

      #${PANEL_ID} .fwc-bubble-latency {
        max-width: 48px;
        overflow: hidden;
        color: #111827;
        font-size: 11px;
        font-weight: 800;
        text-align: center;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      #${PANEL_ID} .fwc-detail {
        position: absolute;
        top: 68px;
        right: 0;
        display: none;
        width: 260px;
        box-sizing: border-box;
        padding: 10px;
        border: 1px solid rgba(16, 24, 40, 0.14);
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.97);
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.18);
      }

      #${PANEL_ID}[data-position="bottom-right"] .fwc-detail {
        top: auto;
        right: 0;
        bottom: 68px;
      }

      #${PANEL_ID}[data-position="top-left"] .fwc-detail {
        right: auto;
        left: 0;
      }

      #${PANEL_ID}[data-position="bottom-left"] .fwc-detail {
        top: auto;
        right: auto;
        bottom: 68px;
        left: 0;
      }

      #${PANEL_ID}[data-expanded="true"] .fwc-detail {
        display: block;
      }

      #${PANEL_ID} .fwc-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }

      #${PANEL_ID} .fwc-title {
        min-width: 0;
        overflow: hidden;
        color: #111827;
        font-weight: 700;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      #${PANEL_ID} .fwc-status {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        min-width: 66px;
        justify-content: flex-end;
        font-weight: 700;
      }

      #${PANEL_ID} .fwc-dot {
        width: 9px;
        height: 9px;
        flex: 0 0 9px;
        border-radius: 50%;
        background: #9ca3af;
      }

      #${PANEL_ID}[data-state="healthy"] .fwc-dot {
        background: #16a34a;
      }

      #${PANEL_ID}[data-state="slow"] .fwc-dot {
        background: #d97706;
      }

      #${PANEL_ID}[data-state="down"] .fwc-dot {
        background: #dc2626;
      }

      #${PANEL_ID}[data-state="checking"] .fwc-dot {
        background: #2563eb;
      }

      #${PANEL_ID} .fwc-row {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        margin: 4px 0;
      }

      #${PANEL_ID} .fwc-label {
        color: #4b5563;
      }

      #${PANEL_ID} .fwc-value {
        min-width: 0;
        overflow: hidden;
        color: #111827;
        font-weight: 600;
        text-align: right;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      #${PANEL_ID} .fwc-actions {
        display: grid;
        grid-template-columns: 1fr 1fr 1fr;
        gap: 8px;
        margin-top: 10px;
      }

      #${PANEL_ID} button {
        min-height: 30px;
        border: 1px solid rgba(17, 24, 39, 0.16);
        border-radius: 6px;
        background: #f9fafb;
        color: #111827;
        cursor: pointer;
        font: inherit;
        font-weight: 700;
      }

      #${PANEL_ID} button:hover {
        background: #eef2ff;
      }

      #${PANEL_ID} button:disabled {
        cursor: wait;
        opacity: 0.62;
      }

      #${PANEL_ID} .fwc-settings {
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid rgba(17, 24, 39, 0.12);
      }

      #${PANEL_ID} .fwc-settings[hidden] {
        display: none;
      }

      #${PANEL_ID} .fwc-field {
        display: grid;
        gap: 4px;
        margin-bottom: 8px;
      }

      #${PANEL_ID} .fwc-field label {
        color: #4b5563;
        font-weight: 700;
      }

      #${PANEL_ID} input {
        box-sizing: border-box;
        width: 100%;
        min-height: 30px;
        padding: 5px 7px;
        border: 1px solid rgba(17, 24, 39, 0.18);
        border-radius: 6px;
        background: #ffffff;
        color: #111827;
        font: inherit;
      }

      #${PANEL_ID} .fwc-help {
        margin-top: -4px;
        color: #6b7280;
        font-size: 11px;
      }

      #${PANEL_ID} .fwc-settings-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
    `;
    document.documentElement.appendChild(style);
  }

  function createPanel() {
    const existingPanel = document.getElementById(PANEL_ID);
    if (existingPanel) {
      return existingPanel;
    }

    const panel = document.createElement("section");
    panel.id = PANEL_ID;
    panel.dataset.position = settings.panelPosition;
    panel.dataset.state = "checking";
    panel.dataset.expanded = "false";
    panel.innerHTML = `
      <button class="fwc-bubble" type="button" data-action="toggle-detail" title="Google 访问检测">
        <span class="fwc-bubble-inner">
          <span class="fwc-bubble-dot" aria-hidden="true"></span>
          <span class="fwc-bubble-latency" data-role="bubble-latency">--</span>
        </span>
      </button>
      <div class="fwc-detail">
        <div class="fwc-header">
          <div class="fwc-title">Google 访问检测</div>
          <div class="fwc-status" title="当前访问状态">
            <span class="fwc-dot" aria-hidden="true"></span>
            <span data-role="state">${STATE_LABEL.checking}</span>
          </div>
        </div>
        <div class="fwc-row">
          <span class="fwc-label">延时</span>
          <span class="fwc-value" data-role="latency">--</span>
        </div>
        <div class="fwc-row">
          <span class="fwc-label">更新时间</span>
          <span class="fwc-value" data-role="updated">--</span>
        </div>
        <div class="fwc-actions">
          <button type="button" data-action="refresh">刷新</button>
          <button type="button" data-action="open-clash">Clash</button>
          <button type="button" data-action="open-settings">配置</button>
        </div>
        <div class="fwc-settings" data-role="settings-form" hidden>
          <div class="fwc-field">
            <label for="fwc-check-url">检测 URL</label>
            <input id="fwc-check-url" type="url" data-field="checkUrl" placeholder="https://www.google.com">
          </div>
          <div class="fwc-field">
            <label for="fwc-refresh-seconds">自动刷新秒数</label>
            <input id="fwc-refresh-seconds" type="number" data-field="checkIntervalSeconds" min="5" step="1" placeholder="60">
            <div class="fwc-help">最小 5 秒，默认 60 秒。</div>
          </div>
          <div class="fwc-field">
            <label for="fwc-dashboard-url">管理地址</label>
            <input id="fwc-dashboard-url" type="url" data-field="clashDashboardUrl" placeholder="http://127.0.0.1:9090/ui">
          </div>
          <div class="fwc-field">
            <label for="fwc-username">用户名</label>
            <input id="fwc-username" type="text" data-field="managementUsername" autocomplete="username">
          </div>
          <div class="fwc-field">
            <label for="fwc-password">密码</label>
            <input id="fwc-password" type="password" data-field="managementPassword" autocomplete="current-password">
          </div>
          <div class="fwc-settings-actions">
            <button type="button" data-action="save-settings">保存</button>
            <button type="button" data-action="cancel-settings">取消</button>
          </div>
        </div>
      </div>
    `;

    applySavedBubblePosition(panel);

    const bubbleButton = panel.querySelector('[data-action="toggle-detail"]');
    bubbleButton.addEventListener("pointerdown", (event) => {
      startBubbleDrag(event, panel);
    });

    bubbleButton.addEventListener("click", (event) => {
      if (suppressNextBubbleClick) {
        event.preventDefault();
        event.stopPropagation();
        suppressNextBubbleClick = false;
        return;
      }
      panel.dataset.expanded = panel.dataset.expanded === "true" ? "false" : "true";
    });

    panel.querySelector('[data-action="refresh"]').addEventListener("click", () => {
      checkNow();
    });

    panel.querySelector('[data-action="open-clash"]').addEventListener("click", () => {
      window.open(settings.clashDashboardUrl, "_blank", "noopener,noreferrer");
    });

    panel.querySelector('[data-action="open-settings"]').addEventListener("click", () => {
      openSettingsForm(panel);
    });

    panel.querySelector('[data-action="save-settings"]').addEventListener("click", () => {
      saveSettingsFromPanel(panel);
    });

    panel.querySelector('[data-action="cancel-settings"]').addEventListener("click", () => {
      closeSettingsForm(panel);
    });

    document.documentElement.appendChild(panel);
    return panel;
  }

  function applySavedBubblePosition(panel) {
    if (typeof settings.bubbleTopPx !== "number") {
      return;
    }

    const topPx = getConstrainedTop(settings.bubbleTopPx);
    panel.style.top = `${topPx}px`;
    panel.style.bottom = "auto";
  }

  function startBubbleDrag(event, panel) {
    if (event.button !== 0) {
      return;
    }

    const rect = panel.getBoundingClientRect();
    dragState = {
      pointerId: event.pointerId,
      startClientY: event.clientY,
      startTop: rect.top,
      wasDragged: false,
    };

    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function moveBubble(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return;
    }

    const panel = document.getElementById(PANEL_ID);
    if (!panel) {
      return;
    }

    const deltaY = event.clientY - dragState.startClientY;
    if (Math.abs(deltaY) > 4) {
      dragState.wasDragged = true;
    }

    const nextTop = getConstrainedTop(dragState.startTop + deltaY);
    panel.style.top = `${nextTop}px`;
    panel.style.bottom = "auto";
  }

  function finishBubbleDrag(event) {
    if (!dragState || event.pointerId !== dragState.pointerId) {
      return;
    }

    const panel = document.getElementById(PANEL_ID);
    if (panel && dragState.wasDragged) {
      const topPx = Math.round(panel.getBoundingClientRect().top);
      saveSettings({
        ...settings,
        bubbleTopPx: topPx,
      });
      suppressNextBubbleClick = true;
    }

    dragState = null;
  }

  function getConstrainedTop(nextTop) {
    const bubbleSize = 58;
    const margin = 8;
    const maxTop = Math.max(margin, window.innerHeight - bubbleSize - margin);
    return Math.min(Math.max(Math.round(nextTop), margin), maxTop);
  }

  function openSettingsForm(panel) {
    panel.querySelector('[data-field="checkUrl"]').value = settings.checkUrl;
    panel.querySelector('[data-field="checkIntervalSeconds"]').value = Math.round(settings.checkIntervalMs / 1000);
    panel.querySelector('[data-field="clashDashboardUrl"]').value = settings.clashDashboardUrl;
    panel.querySelector('[data-field="managementUsername"]').value = settings.managementUsername;
    panel.querySelector('[data-field="managementPassword"]').value = settings.managementPassword;
    panel.querySelector('[data-role="settings-form"]').hidden = false;
  }

  function closeSettingsForm(panel) {
    panel.querySelector('[data-role="settings-form"]').hidden = true;
  }

  function saveSettingsFromPanel(panel) {
    const nextCheckUrl = panel.querySelector('[data-field="checkUrl"]').value.trim();
    const nextRefreshSeconds = Number.parseInt(panel.querySelector('[data-field="checkIntervalSeconds"]').value, 10);
    const nextDashboardUrl = panel.querySelector('[data-field="clashDashboardUrl"]').value.trim();
    const nextUsername = panel.querySelector('[data-field="managementUsername"]').value.trim();
    const nextPassword = panel.querySelector('[data-field="managementPassword"]').value;
    const nextIntervalMs = Number.isFinite(nextRefreshSeconds)
      ? Math.max(nextRefreshSeconds, 5) * 1000
      : DEFAULT_CONFIG.checkIntervalMs;

    saveSettings({
      ...settings,
      checkUrl: nextCheckUrl || DEFAULT_CONFIG.checkUrl,
      checkIntervalMs: nextIntervalMs,
      clashDashboardUrl: nextDashboardUrl || DEFAULT_CONFIG.clashDashboardUrl,
      managementUsername: nextUsername,
      managementPassword: nextPassword,
    });

    restartCheckInterval();
    closeSettingsForm(panel);
    checkNow();
  }

  function restartCheckInterval() {
    if (intervalId) {
      window.clearInterval(intervalId);
    }
    intervalId = window.setInterval(checkNow, settings.checkIntervalMs);
  }

  function updatePanel(result) {
    const panel = createPanel();
    const stateNode = panel.querySelector('[data-role="state"]');
    const latencyNode = panel.querySelector('[data-role="latency"]');
    const bubbleLatencyNode = panel.querySelector('[data-role="bubble-latency"]');
    const updatedNode = panel.querySelector('[data-role="updated"]');
    const refreshButton = panel.querySelector('[data-action="refresh"]');
    const bubbleButton = panel.querySelector('[data-action="toggle-detail"]');
    const latencyText = typeof result.latencyMs === "number" ? `${result.latencyMs} ms` : "--";

    panel.dataset.state = result.state;
    stateNode.textContent = STATE_LABEL[result.state];
    latencyNode.textContent = latencyText;
    bubbleLatencyNode.textContent = latencyText;
    updatedNode.textContent = formatTime(new Date());
    refreshButton.disabled = result.state === "checking";
    bubbleButton.title = `Google 访问检测：${STATE_LABEL[result.state]} ${latencyText}`;

    if (result.error) {
      panel.title = result.error;
    } else {
      panel.removeAttribute("title");
    }
  }

  function formatTime(date) {
    return date.toLocaleTimeString("zh-CN", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  function classifyLatency(latencyMs) {
    if (latencyMs < settings.latencyThresholdMs) {
      return "healthy";
    }
    return "slow";
  }

  function checkNow() {
    if (isChecking) {
      return;
    }

    isChecking = true;
    updatePanel({ state: "checking" });

    const startedAt = performance.now();
    GM_xmlhttpRequest({
      method: "GET",
      url: `${settings.checkUrl}?_=${Date.now()}`,
      timeout: settings.requestTimeoutMs,
      anonymous: true,
      onload: function () {
        const latencyMs = Math.round(performance.now() - startedAt);
        updatePanel({
          state: classifyLatency(latencyMs),
          latencyMs,
        });
        isChecking = false;
      },
      ontimeout: function () {
        updatePanel({
          state: "down",
          error: `Request timed out after ${settings.requestTimeoutMs} ms`,
        });
        isChecking = false;
      },
      onerror: function () {
        updatePanel({
          state: "down",
          error: `Failed to reach ${settings.checkUrl}`,
        });
        isChecking = false;
      },
      onabort: function () {
        updatePanel({
          state: "down",
          error: `Request aborted for ${settings.checkUrl}`,
        });
        isChecking = false;
      },
    });
  }

  function start() {
    injectStyle();
    createPanel();
    checkNow();
    restartCheckInterval();
  }

  window.addEventListener("beforeunload", () => {
    if (intervalId) {
      window.clearInterval(intervalId);
    }
  });

  window.addEventListener("pointermove", moveBubble);
  window.addEventListener("pointerup", finishBubbleDrag);
  window.addEventListener("pointercancel", finishBubbleDrag);

  start();
})();
