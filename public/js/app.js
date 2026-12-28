// Chiba-AI · OpenAI Matrix Cloud Client Application
import { TRANSLATIONS, resolveLanguage } from "./i18n.js";
import { renderMarkdown, escapeHtml, CODE_STORE, resetCodeStore } from "./markdown.js";
import { readUploadedFile, buildFileContextBlock, estimateStringTokens } from "./files.js";

const STORAGE = {
  CHATS: "chiba_ai_chats_v1",
  SETTINGS: "chiba_ai_settings_v1",
  PLAN: "chiba_ai_plan_v1",
  QUOTA: "chiba_ai_quota_v1"
};

const DEFAULT_MODELS = [
  {
    id: "@cf/google/gemma-4-26b-a4b-it",
    name: "Gemma 4 (4B Active)",
    tier: "free",
    contextWindow: 131072,
    maxOutput: 4096,
    badge: "FAST · 4B ACTIVE"
  },
  {
    id: "@cf/zai-org/glm-4.7-flash",
    name: "GLM-4.7 Flash",
    tier: "free",
    contextWindow: 131072,
    maxOutput: 4096,
    badge: "MULTILINGUAL · FAST"
  },
  {
    id: "@cf/qwen/qwen3.8-27b",
    name: "Qwen 3.8 27B",
    tier: "pro",
    contextWindow: 262144,
    maxOutput: 8192,
    badge: "262K CONTEXT · FLAGSHIP"
  },
  {
    id: "@cf/qwen/qwen2.5-coder-32b-instruct",
    name: "Qwen 2.5 Coder 32B",
    tier: "pro",
    contextWindow: 131072,
    maxOutput: 8192,
    badge: "EXPERT CODER"
  }
];

const state = {
  models: [...DEFAULT_MODELS],
  aiBound: false,
  freeDailyLimit: 25,
  chats: [],
  activeChatId: null,
  attachedFiles: [],
  streaming: false,
  abortController: null,
  lastPreviewHtml: "",
  settings: {
    langPref: "auto",
    theme: "dark",
    matrixOn: true,
    selectedModel: "@cf/google/gemma-4-26b-a4b-it",
    systemPrompt:
      "You are Chiba-AI, an expert, concise, and helpful cloud AI assistant specializing in software engineering, large codebase analysis, and clear technical writing. Respond in the user's language.",
    temperature: 0.7,
    maxTokens: 4096,
    customEndpoint: "",
    customKey: "",
    customModel: ""
  },
  plan: {
    tier: "free",
    licenseKey: ""
  },
  quota: {
    date: new Date().toISOString().slice(0, 10),
    used: 0
  }
};

// DOM References
const $ = (id) => document.getElementById(id);
const els = {
  sidebar: $("sidebar"),
  scrim: $("sidebar-scrim"),
  chatList: $("chat-list"),
  chatSearch: $("chat-search"),
  chatScroll: $("chat-scroll"),
  chatContainer: $("chat-container"),
  promptInput: $("prompt-input"),
  sendBtn: $("send-btn"),
  attachBtn: $("attach-btn"),
  fileInput: $("file-input"),
  attachedBar: $("attached-bar"),
  voiceBtn: $("voice-btn"),
  modelSelect: $("model-select"),
  langSelect: $("lang-select"),
  themeToggle: $("theme-toggle-btn"),
  matrixToggle: $("toggle-matrix-btn"),
  newChatBtn: $("new-chat-btn"),
  mobileMenuBtn: $("mobile-menu-btn"),
  openPricingBtn: $("open-pricing-btn"),
  openPricingInline: $("open-pricing-inline"),
  openSettingsBtn: $("open-settings-btn"),
  exportChatBtn: $("export-chat-btn"),
  planPill: $("plan-pill"),
  quotaFill: $("quota-fill"),
  quotaText: $("quota-text"),
  statusDot: $("status-dot"),
  statusText: $("status-text"),
  modelBadgeText: $("model-badge-text"),
  contextFill: $("context-fill"),
  contextText: $("context-text"),
  dropOverlay: $("drop-overlay"),
  pricingModal: $("pricing-modal"),
  settingsModal: $("settings-modal"),
  previewModal: $("preview-modal"),
  previewIframe: $("preview-iframe"),
  previewNewTabBtn: $("preview-newtab-btn"),
  freeFeaturesList: $("free-features-list"),
  proFeaturesList: $("pro-features-list"),
  activateKeyInput: $("activate-key-input"),
  activateKeyBtn: $("activate-key-btn"),
  activateStatus: $("activate-status"),
  systemPromptInput: $("system-prompt-input"),
  tempInput: $("temp-input"),
  tempVal: $("temp-val"),
  maxTokensInput: $("max-tokens-input"),
  customEndpointInput: $("custom-endpoint-input"),
  customKeyInput: $("custom-key-input"),
  customModelInput: $("custom-model-input"),
  saveSettingsBtn: $("save-settings-btn"),
  clearAllChatsBtn: $("clear-all-chats-btn"),
  toast: $("toast")
};

function getT() {
  const lang = resolveLanguage(state.settings.langPref);
  return TRANSLATIONS[lang] || TRANSLATIONS.en;
}

function getActiveLang() {
  return resolveLanguage(state.settings.langPref);
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => els.toast.classList.remove("show"), 2600);
}

function loadState() {
  try {
    const savedSettings = JSON.parse(localStorage.getItem(STORAGE.SETTINGS) || "null");
    if (savedSettings) Object.assign(state.settings, savedSettings);

    const savedPlan = JSON.parse(localStorage.getItem(STORAGE.PLAN) || "null");
    if (savedPlan && savedPlan.tier) Object.assign(state.plan, savedPlan);

    const savedChats = JSON.parse(localStorage.getItem(STORAGE.CHATS) || "null");
    if (Array.isArray(savedChats)) state.chats = savedChats;

    const today = new Date().toISOString().slice(0, 10);
    const savedQuota = JSON.parse(localStorage.getItem(STORAGE.QUOTA) || "null");
    if (savedQuota && savedQuota.date === today) {
      state.quota = savedQuota;
    } else {
      state.quota = { date: today, used: 0 };
      localStorage.setItem(STORAGE.QUOTA, JSON.stringify(state.quota));
    }
  } catch (_) {}

  if (state.chats.length > 0) {
    state.activeChatId = state.chats[0].id;
  }
}

function saveChats() {
  try {
    localStorage.setItem(STORAGE.CHATS, JSON.stringify(state.chats));
  } catch (_) {}
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE.SETTINGS, JSON.stringify(state.settings));
  } catch (_) {}
}

function savePlan() {
  try {
    localStorage.setItem(STORAGE.PLAN, JSON.stringify(state.plan));
  } catch (_) {}
}

function saveQuota() {
  try {
    localStorage.setItem(STORAGE.QUOTA, JSON.stringify(state.quota));
  } catch (_) {}
}

function getActiveChat() {
  return state.chats.find((c) => c.id === state.activeChatId) || null;
}

function createNewChat() {
  const chat = {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    title: getT().newChat,
    createdAt: Date.now(),
    messages: []
  };
  state.chats.unshift(chat);
  state.activeChatId = chat.id;
  state.attachedFiles = [];
  saveChats();
  renderAll();
  closeMobileSidebar();
  els.promptInput.focus();
}

function applyLanguageAndTheme() {
  const lang = getActiveLang();
  const t = getT();
  document.documentElement.lang = lang;
  document.documentElement.dir = t.dir;
  document.documentElement.setAttribute("data-theme", state.settings.theme);
  document.body.classList.toggle("matrix-off", !state.settings.matrixOn);
  els.langSelect.value = state.settings.langPref || "auto";

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (t[key]) el.textContent = t[key];
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (t[key]) el.setAttribute("placeholder", t[key]);
  });

  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title");
    if (t[key]) el.setAttribute("title", t[key]);
  });

  // Render pricing feature lists
  els.freeFeaturesList.innerHTML = (t.freeFeatures || []).map((f) => `<li>${escapeHtml(f)}</li>`).join("");
  els.proFeaturesList.innerHTML = (t.proFeatures || []).map((f) => `<li>${escapeHtml(f)}</li>`).join("");

  updateCloudStatusUI();
  updatePlanUI();
  renderModelsDropdown();
  renderMessages();
}

function updateCloudStatusUI() {
  const t = getT();
  const hasCustom = Boolean(state.settings.customEndpoint && state.settings.customKey);
  if (state.aiBound || hasCustom) {
    els.statusDot.classList.remove("warn");
    els.statusText.textContent = hasCustom ? "Custom API · Connected" : t.cloudOnline;
  } else {
    els.statusDot.classList.add("warn");
    els.statusText.textContent = t.cloudFallback;
  }
}

function updatePlanUI() {
  const t = getT();
  const isPro = state.plan.tier === "pro";
  els.planPill.textContent = isPro ? "PRO" : "FREE";
  els.planPill.classList.toggle("pro", isPro);

  if (isPro) {
    els.quotaFill.style.width = "100%";
    els.quotaText.textContent = t.unlimited;
    els.openPricingBtn.textContent = t.proActive;
    els.openPricingInline.textContent = t.proActive;
  } else {
    const pct = Math.min(100, Math.round((state.quota.used / state.freeDailyLimit) * 100));
    els.quotaFill.style.width = `${pct}%`;
    els.quotaText.textContent = `${state.quota.used} / ${state.freeDailyLimit}`;
    els.openPricingBtn.textContent = t.upgrade;
    els.openPricingInline.textContent = t.upgrade;
  }
  updateContextMeter();
}

function renderModelsDropdown() {
  const isPro = state.plan.tier === "pro";
  els.modelSelect.innerHTML = state.models
    .map((m) => {
      const lock = m.tier === "pro" && !isPro ? " 🔒 PRO" : m.tier === "pro" ? " ⚡ PRO" : " · FREE";
      return `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}${lock}</option>`;
    })
    .join("");

  const exists = state.models.some((m) => m.id === state.settings.selectedModel);
  if (!exists) state.settings.selectedModel = state.models[0].id;
  els.modelSelect.value = state.settings.selectedModel;

  const activeModel = state.models.find((m) => m.id === state.settings.selectedModel) || state.models[0];
  els.modelBadgeText.textContent = activeModel.badge || activeModel.name;
}

function updateContextMeter() {
  const chat = getActiveChat();
  const isPro = state.plan.tier === "pro";
  const modelMeta = state.models.find((m) => m.id === state.settings.selectedModel) || state.models[0];
  const maxCtx = isPro ? modelMeta.contextWindow : 32000;

  let usedTokens = estimateStringTokens(state.settings.systemPrompt);
  if (chat) {
    for (const m of chat.messages) {
      usedTokens += estimateStringTokens(m.content);
    }
  }
  for (const f of state.attachedFiles) {
    usedTokens += f.tokens;
  }
  usedTokens += estimateStringTokens(els.promptInput.value);

  const pct = Math.min(100, (usedTokens / maxCtx) * 100);
  els.contextFill.style.width = `${pct.toFixed(1)}%`;
  const fmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n));
  els.contextText.textContent = `${fmt(usedTokens)} / ${fmt(maxCtx)}`;
}

function renderChatList() {
  const q = (els.chatSearch.value || "").trim().toLowerCase();
  const filtered = state.chats.filter((c) => !q || c.title.toLowerCase().includes(q));
  const t = getT();

  if (filtered.length === 0) {
    els.chatList.innerHTML = `<div style="padding:12px 8px;font-size:12.5px;color:var(--text-muted);">${escapeHtml(t.noChats)}</div>`;
    return;
  }

  els.chatList.innerHTML = filtered
    .map(
      (c) => `
      <div class="chat-item ${c.id === state.activeChatId ? "active" : ""}" data-chat-id="${c.id}">
        <span class="chat-item-title">${escapeHtml(c.title)}</span>
        <button type="button" class="chat-item-del" data-del-chat="${c.id}" title="${escapeHtml(t.delete)}">✕</button>
      </div>
    `
    )
    .join("");
}

function renderAttachedFiles() {
  const t = getT();
  els.attachedBar.innerHTML = state.attachedFiles
    .map(
      (f) => `
      <span class="attach-chip">
        <span>📄 ${escapeHtml(f.name)}</span>
        <span style="color:var(--accent-bright);">${escapeHtml(f.sizeLabel)} · ~${f.tokens} ${escapeHtml(t.tokensUnit)}</span>
        <button type="button" data-remove-file="${f.id}">✕</button>
      </span>
    `
    )
    .join("");
  updateContextMeter();
}

function renderMessages() {
  const t = getT();
  const chat = getActiveChat();
  resetCodeStore();

  if (!chat || chat.messages.length === 0) {
    els.chatContainer.innerHTML = `
      <div class="welcome">
        <div class="welcome-emblem">C</div>
        <h1>${escapeHtml(t.welcomeTitle)}</h1>
        <p>${escapeHtml(t.welcomeSub)}</p>
        <div class="starter-grid">
          <button type="button" class="starter-card" data-starter="${escapeHtml(t.starter1Prompt)}">
            <strong>${escapeHtml(t.starter1Title)}</strong>
            <span>${escapeHtml(t.starter1Prompt)}</span>
          </button>
          <button type="button" class="starter-card" data-starter="${escapeHtml(t.starter2Prompt)}">
            <strong>${escapeHtml(t.starter2Title)}</strong>
            <span>${escapeHtml(t.starter2Prompt)}</span>
          </button>
          <button type="button" class="starter-card" data-starter="${escapeHtml(t.starter3Prompt)}">
            <strong>${escapeHtml(t.starter3Title)}</strong>
            <span>${escapeHtml(t.starter3Prompt)}</span>
          </button>
          <button type="button" class="starter-card" data-starter="${escapeHtml(t.starter4Prompt)}">
            <strong>${escapeHtml(t.starter4Title)}</strong>
            <span>${escapeHtml(t.starter4Prompt)}</span>
          </button>
        </div>
      </div>
    `;
    updateContextMeter();
    return;
  }

  els.chatContainer.innerHTML = chat.messages
    .map((m, idx) => {
      const isUser = m.role === "user";
      const fileTags =
        Array.isArray(m.files) && m.files.length > 0
          ? `<div class="msg-files-tags">${m.files
              .map((f) => `<span class="file-tag">📄 ${escapeHtml(f.name)} (${escapeHtml(f.sizeLabel)})</span>`)
              .join("")}</div>`
          : "";
      const bodyHtml = isUser
        ? `<p style="white-space:pre-wrap;margin:0;">${escapeHtml(m.displayText ?? m.content)}</p>`
        : renderMarkdown(m.content || "▌", t);

      return `
        <article class="msg ${isUser ? "user" : "assistant"}" data-msg-idx="${idx}">
          <div class="msg-avatar">${isUser ? "U" : "C"}</div>
          <div class="msg-body">
            ${fileTags}
            <div class="msg-content">${bodyHtml}</div>
            <div class="msg-actions">
              <button type="button" class="msg-act-btn" data-copy-msg="${idx}">${escapeHtml(t.copy)}</button>
              ${!isUser && idx === chat.messages.length - 1 ? `<button type="button" class="msg-act-btn" data-regen-msg="${idx}">${escapeHtml(t.regenerate)}</button>` : ""}
              ${m.model ? `<span style="margin-inline-start:auto;font-family:var(--font-mono);font-size:10.5px;opacity:0.7;">${escapeHtml(m.model)}</span>` : ""}
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
  updateContextMeter();
}

function renderAll() {
  renderChatList();
  renderAttachedFiles();
  renderMessages();
  updatePlanUI();
}

async function fetchBackendInfo() {
  try {
    const res = await fetch("/api/models");
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.models) && data.models.length > 0) {
      state.models = data.models;
    }
    state.aiBound = Boolean(data.aiBound);
    if (data.freeDailyLimit) state.freeDailyLimit = Number(data.freeDailyLimit);
    updateCloudStatusUI();
    renderModelsDropdown();
    updatePlanUI();
  } catch (_) {
    state.aiBound = false;
    updateCloudStatusUI();
  }
}

async function handleFiles(fileList) {
  const t = getT();
  const isPro = state.plan.tier === "pro";
  for (const file of Array.from(fileList || [])) {
    try {
      const parsed = await readUploadedFile(file, isPro);
      state.attachedFiles.push(parsed);
    } catch (err) {
      if (String(err.message).startsWith("SIZE_LIMIT:")) {
        const mb = err.message.split(":")[1];
        showToast(`${t.fileTooBig} (${mb} MB)`);
        if (!isPro) openModal("pricing-modal");
      } else {
        showToast(`Error reading ${file.name}`);
      }
    }
  }
  renderAttachedFiles();
}

async function sendMessage(overrideText = null, isRegen = false) {
  const t = getT();
  if (state.streaming) {
    if (state.abortController) state.abortController.abort();
    return;
  }

  const isPro = state.plan.tier === "pro";
  const selectedMeta = state.models.find((m) => m.id === state.settings.selectedModel) || state.models[0];

  if (selectedMeta.tier === "pro" && !isPro && !state.settings.customEndpoint) {
    showToast(t.proModelLocked);
    openModal("pricing-modal");
    return;
  }

  if (!isPro && !state.settings.customEndpoint && state.quota.used >= state.freeDailyLimit) {
    showToast(t.quotaReached);
    openModal("pricing-modal");
    return;
  }

  let chat = getActiveChat();
  if (!chat) {
    createNewChat();
    chat = getActiveChat();
  }

  if (!isRegen) {
    const rawText = (overrideText !== null ? overrideText : els.promptInput.value).trim();
    if (!rawText && state.attachedFiles.length === 0) return;

    const filesSnapshot = [...state.attachedFiles];
    const fileContext = buildFileContextBlock(filesSnapshot);
    const fullContent = fileContext
      ? `${rawText || "Analyze the attached files:"}\n\n${fileContext}`
      : rawText;

    chat.messages.push({
      role: "user",
      displayText: rawText || filesSnapshot.map((f) => f.name).join(", "),
      content: fullContent,
      files: filesSnapshot.map((f) => ({ name: f.name, sizeLabel: f.sizeLabel }))
    });

    if (chat.messages.length === 1) {
      chat.title = (rawText || filesSnapshot[0]?.name || t.newChat).slice(0, 42);
    }

    els.promptInput.value = "";
    els.promptInput.style.height = "auto";
    state.attachedFiles = [];
    renderAttachedFiles();
  }

  // Append assistant placeholder
  const assistantMsg = {
    role: "assistant",
    content: "",
    model: state.settings.customModel || selectedMeta.name
  };
  chat.messages.push(assistantMsg);
  saveChats();
  renderChatList();
  renderMessages();

  // Start streaming
  state.streaming = true;
  state.abortController = new AbortController();
  els.sendBtn.textContent = "■";
  els.sendBtn.classList.add("stop-mode");

  const apiMessages = [
    { role: "system", content: state.settings.systemPrompt },
    ...chat.messages.slice(0, -1).map((m) => ({ role: m.role, content: m.content }))
  ];

  try {
    const useCustom = Boolean(state.settings.customEndpoint && state.settings.customKey);
    let response;

    if (useCustom) {
      response = await fetch(state.settings.customEndpoint, {
        method: "POST",
        signal: state.abortController.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${state.settings.customKey}`
        },
        body: JSON.stringify({
          model: state.settings.customModel || "gpt-4o-mini",
          messages: apiMessages,
          temperature: Number(state.settings.temperature),
          max_tokens: Number(state.settings.maxTokens),
          stream: true
        })
      });
    } else {
      response = await fetch("/api/chat", {
        method: "POST",
        signal: state.abortController.signal,
        headers: {
          "Content-Type": "application/json",
          "X-Chiba-License": state.plan.licenseKey || ""
        },
        body: JSON.stringify({
          model: selectedMeta.id,
          messages: apiMessages,
          temperature: Number(state.settings.temperature),
          max_tokens: Number(state.settings.maxTokens),
          stream: true
        })
      });
    }

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      if (errData.error === "PRO_REQUIRED") {
        assistantMsg.content = `🔒 ${t.proModelLocked}`;
        openModal("pricing-modal");
      } else if (errData.error === "AI_BINDING_MISSING") {
        assistantMsg.content =
          `⚠️ **Cloudflare Workers AI Binding Required**\n\n` +
          `Go to **Cloudflare Dashboard → Workers & Pages → chiba-ai → Settings → Bindings → Add → Workers AI** with variable name \`AI\`, then redeploy.\n\n` +
          `Or configure a Custom OpenAI-Compatible API inside **Settings ⚙**.`;
      } else {
        assistantMsg.content = `⚠️ Error (${response.status}): ${errData.message || errData.error || "Request failed."}`;
      }
      renderMessages();
      return;
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream") && response.body) {
      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const dataStr = trimmed.slice(5).trim();
          if (!dataStr || dataStr === "[DONE]") continue;
          try {
            const parsed = JSON.parse(dataStr);
            const delta =
              parsed?.response ??
              parsed?.choices?.[0]?.delta?.content ??
              parsed?.choices?.[0]?.text ??
              "";
            if (delta) {
              assistantMsg.content += delta;
              updateLastAssistantDom(assistantMsg.content);
            }
          } catch (_) {}
        }
      }
    } else {
      const data = await response.json();
      assistantMsg.content =
        data?.response || data?.choices?.[0]?.message?.content || JSON.stringify(data);
    }

    if (!isPro && !useCustom) {
      state.quota.used += 1;
      saveQuota();
      updatePlanUI();
    }
  } catch (err) {
    if (err.name !== "AbortError") {
      assistantMsg.content += `\n\n⚠️ ${err.message || "Network error"}`;
    }
  } finally {
    state.streaming = false;
    state.abortController = null;
    els.sendBtn.textContent = "➤";
    els.sendBtn.classList.remove("stop-mode");
    saveChats();
    renderMessages();
  }
}

function updateLastAssistantDom(markdownText) {
  const lastContent = els.chatContainer.querySelector(".msg.assistant:last-child .msg-content");
  if (!lastContent) return;
  lastContent.innerHTML = renderMarkdown(markdownText, getT());
  els.chatScroll.scrollTop = els.chatScroll.scrollHeight;
}

// Modals
function openModal(id) {
  const modal = $(id);
  if (modal) modal.classList.add("open");
}

function closeModal(id) {
  const modal = $(id);
  if (modal) modal.classList.remove("open");
}

function closeMobileSidebar() {
  els.sidebar.classList.remove("open");
  els.scrim.classList.remove("show");
}

// Matrix Digital Rain (Lightweight, battery-friendly)
function initMatrixCanvas() {
  const canvas = $("matrix-canvas");
  const ctx = canvas.getContext("2d");
  const chars = "01CHIBA⚡QWENMATRIXアイウエオカキクケコ";
  let cols = 0;
  let drops = [];

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    cols = Math.floor(canvas.width / 22);
    drops = Array(cols).fill(1);
  };
  resize();
  window.addEventListener("resize", resize);

  setInterval(() => {
    if (!state.settings.matrixOn) return;
    ctx.fillStyle = state.settings.theme === "dark" ? "rgba(5, 10, 8, 0.14)" : "rgba(244, 250, 247, 0.18)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#10b981";
    ctx.font = "14px JetBrains Mono, monospace";

    for (let i = 0; i < drops.length; i++) {
      const ch = chars[Math.floor(Math.random() * chars.length)];
      ctx.fillText(ch, i * 22, drops[i] * 22);
      if (drops[i] * 22 > canvas.height && Math.random() > 0.975) drops[i] = 0;
      drops[i]++;
    }
  }, 65);
}

// Voice Input
function startVoiceInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    showToast("Speech recognition is not supported on this browser.");
    return;
  }
  const rec = new SR();
  const langMap = { ar: "ar-SA", en: "en-US", fr: "fr-FR", es: "es-ES" };
  rec.lang = langMap[getActiveLang()] || "en-US";
  rec.interimResults = false;
  els.voiceBtn.style.borderColor = "var(--danger)";
  rec.onresult = (e) => {
    const transcript = e.results?.[0]?.[0]?.transcript || "";
    if (transcript) {
      els.promptInput.value = (els.promptInput.value + " " + transcript).trim();
      els.promptInput.dispatchEvent(new Event("input"));
    }
  };
  rec.onend = () => {
    els.voiceBtn.style.borderColor = "";
  };
  rec.start();
}

function bindEvents() {
  els.newChatBtn.addEventListener("click", createNewChat);
  els.chatSearch.addEventListener("input", renderChatList);

  els.mobileMenuBtn.addEventListener("click", () => {
    els.sidebar.classList.toggle("open");
    els.scrim.classList.toggle("show");
  });
  els.scrim.addEventListener("click", closeMobileSidebar);

  els.langSelect.addEventListener("change", () => {
    state.settings.langPref = els.langSelect.value;
    saveSettings();
    applyLanguageAndTheme();
  });

  els.themeToggle.addEventListener("click", () => {
    state.settings.theme = state.settings.theme === "dark" ? "light" : "dark";
    saveSettings();
    applyLanguageAndTheme();
  });

  els.matrixToggle.addEventListener("click", () => {
    state.settings.matrixOn = !state.settings.matrixOn;
    saveSettings();
    document.body.classList.toggle("matrix-off", !state.settings.matrixOn);
  });

  els.modelSelect.addEventListener("change", () => {
    const chosen = state.models.find((m) => m.id === els.modelSelect.value);
    if (chosen && chosen.tier === "pro" && state.plan.tier !== "pro" && !state.settings.customEndpoint) {
      showToast(getT().proModelLocked);
      openModal("pricing-modal");
      els.modelSelect.value = state.settings.selectedModel;
      return;
    }
    state.settings.selectedModel = els.modelSelect.value;
    saveSettings();
    renderModelsDropdown();
    updateContextMeter();
  });

  // Sidebar click delegation
  els.chatList.addEventListener("click", (e) => {
    const delBtn = e.target.closest("[data-del-chat]");
    if (delBtn) {
      e.stopPropagation();
      const id = delBtn.getAttribute("data-del-chat");
      state.chats = state.chats.filter((c) => c.id !== id);
      if (state.activeChatId === id) {
        state.activeChatId = state.chats[0]?.id || null;
      }
      saveChats();
      renderAll();
      return;
    }
    const item = e.target.closest("[data-chat-id]");
    if (item) {
      state.activeChatId = item.getAttribute("data-chat-id");
      renderAll();
      closeMobileSidebar();
    }
  });

  // Composer auto-resize & Enter to send
  els.promptInput.addEventListener("input", () => {
    els.promptInput.style.height = "auto";
    els.promptInput.style.height = Math.min(200, els.promptInput.scrollHeight) + "px";
    updateContextMeter();
  });

  els.promptInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  els.sendBtn.addEventListener("click", () => sendMessage());
  els.attachBtn.addEventListener("click", () => els.fileInput.click());
  els.fileInput.addEventListener("change", (e) => {
    handleFiles(e.target.files);
    els.fileInput.value = "";
  });
  els.voiceBtn.addEventListener("click", startVoiceInput);

  els.attachedBar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove-file]");
    if (!btn) return;
    const fid = btn.getAttribute("data-remove-file");
    state.attachedFiles = state.attachedFiles.filter((f) => f.id !== fid);
    renderAttachedFiles();
  });

  // Drag & Drop anywhere
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    els.dropOverlay.classList.add("show");
  });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) els.dropOverlay.classList.remove("show");
  });
  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropOverlay.classList.remove("show");
    if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
  });

  // Chat container actions (starters, copy code, download code, preview HTML, copy msg, regen)
  els.chatContainer.addEventListener("click", async (e) => {
    const starter = e.target.closest("[data-starter]");
    if (starter) {
      sendMessage(starter.getAttribute("data-starter"));
      return;
    }

    const codeBtn = e.target.closest("[data-action]");
    if (codeBtn) {
      const action = codeBtn.getAttribute("data-action");
      const entry = CODE_STORE.get(codeBtn.getAttribute("data-id"));
      if (!entry) return;

      if (action === "copy-code") {
        await navigator.clipboard.writeText(entry.code);
        showToast(getT().copied);
      } else if (action === "download-code") {
        const extMap = { javascript: "js", python: "py", html: "html", css: "css", json: "json", bash: "sh", kotlin: "kt", svg: "svg" };
        const ext = extMap[entry.lang.toLowerCase()] || "txt";
        const blob = new Blob([entry.code], { type: "text/plain;charset=utf-8" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `chiba-code.${ext}`;
        a.click();
      } else if (action === "preview-code") {
        state.lastPreviewHtml = entry.code;
        els.previewIframe.srcdoc = entry.code;
        openModal("preview-modal");
      }
      return;
    }

    const copyMsgBtn = e.target.closest("[data-copy-msg]");
    if (copyMsgBtn) {
      const chat = getActiveChat();
      const idx = Number(copyMsgBtn.getAttribute("data-copy-msg"));
      const msg = chat?.messages?.[idx];
      if (msg) {
        await navigator.clipboard.writeText(msg.content);
        showToast(getT().copied);
      }
      return;
    }

    const regenBtn = e.target.closest("[data-regen-msg]");
    if (regenBtn) {
      const chat = getActiveChat();
      if (chat && chat.messages.length >= 2) {
        chat.messages.pop();
        sendMessage(null, true);
      }
    }
  });

  // Preview new tab
  els.previewNewTabBtn.addEventListener("click", () => {
    const blob = new Blob([state.lastPreviewHtml], { type: "text/html;charset=utf-8" });
    window.open(URL.createObjectURL(blob), "_blank", "noopener");
  });

  // Pricing modal & activation
  els.openPricingBtn.addEventListener("click", () => openModal("pricing-modal"));
  els.openPricingInline.addEventListener("click", () => openModal("pricing-modal"));

  els.activateKeyBtn.addEventListener("click", async () => {
    const t = getT();
    const key = els.activateKeyInput.value.trim();
    if (!key) return;
    els.activateStatus.textContent = "...";

    try {
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ licenseKey: key })
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        state.plan = { tier: "pro", licenseKey: key };
        state.settings.selectedModel = "@cf/qwen/qwen3.8-27b";
        savePlan();
        saveSettings();
        els.activateStatus.style.color = "var(--accent-bright)";
        els.activateStatus.textContent = t.proActivatedMsg;
        showToast(t.proActivatedMsg);
        renderModelsDropdown();
        updatePlanUI();
      } else {
        els.activateStatus.style.color = "var(--danger)";
        els.activateStatus.textContent = t.invalidKeyMsg;
      }
    } catch (_) {
      // Offline/local preview fallback check
      if (key.toUpperCase() === "CHIBA-PRO-2026") {
        state.plan = { tier: "pro", licenseKey: key };
        savePlan();
        els.activateStatus.style.color = "var(--accent-bright)";
        els.activateStatus.textContent = t.proActivatedMsg;
        renderModelsDropdown();
        updatePlanUI();
      } else {
        els.activateStatus.style.color = "var(--danger)";
        els.activateStatus.textContent = t.invalidKeyMsg;
      }
    }
  });

  // Settings modal
  els.openSettingsBtn.addEventListener("click", () => {
    els.systemPromptInput.value = state.settings.systemPrompt;
    els.tempInput.value = state.settings.temperature;
    els.tempVal.textContent = state.settings.temperature;
    els.maxTokensInput.value = state.settings.maxTokens;
    els.customEndpointInput.value = state.settings.customEndpoint || "";
    els.customKeyInput.value = state.settings.customKey || "";
    els.customModelInput.value = state.settings.customModel || "";
    openModal("settings-modal");
  });

  els.tempInput.addEventListener("input", () => {
    els.tempVal.textContent = els.tempInput.value;
  });

  els.saveSettingsBtn.addEventListener("click", () => {
    state.settings.systemPrompt = els.systemPromptInput.value.trim() || state.settings.systemPrompt;
    state.settings.temperature = Number(els.tempInput.value);
    state.settings.maxTokens = Number(els.maxTokensInput.value) || 4096;
    state.settings.customEndpoint = els.customEndpointInput.value.trim();
    state.settings.customKey = els.customKeyInput.value.trim();
    state.settings.customModel = els.customModelInput.value.trim();
    saveSettings();
    updateCloudStatusUI();
    closeModal("settings-modal");
    showToast(getT().settingsSaved);
  });

  els.clearAllChatsBtn.addEventListener("click", () => {
    state.chats = [];
    state.activeChatId = null;
    saveChats();
    renderAll();
    closeModal("settings-modal");
  });

  // Export active chat to Markdown
  els.exportChatBtn.addEventListener("click", () => {
    const chat = getActiveChat();
    if (!chat || chat.messages.length === 0) return;
    const md = chat.messages
      .map((m) => `## ${m.role === "user" ? "User" : "Chiba-AI"}\n\n${m.content}`)
      .join("\n\n---\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${chat.title.replace(/[^\w\u0600-\u06FF-]+/g, "_")}.md`;
    a.click();
  });

  // Modal close buttons & backdrop click
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
  });
  document.querySelectorAll(".modal-backdrop").forEach((bd) => {
    bd.addEventListener("click", (e) => {
      if (e.target === bd) bd.classList.remove("open");
    });
  });
}

// Bootstrap
loadState();
bindEvents();
applyLanguageAndTheme();
initMatrixCanvas();
fetchBackendInfo();
