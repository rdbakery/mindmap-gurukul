
if (typeof window.APP_CONFIG === 'undefined') {
  console.error("APP_CONFIG is missing! Please make sure config.js is loaded before index.js in your HTML file.");
  window.APP_CONFIG = { dev: { inspectMode: true }, features: {}, preImportedMaps: [], preImportedQuizzes: [], preImportedTests: [] };
}
const APP_CONFIG = window.APP_CONFIG;
document.documentElement.dataset.watermark = APP_CONFIG.features?.watermark === false ? "off" : "on";
document.documentElement.dataset.canvasGrid = APP_CONFIG.features?.canvasGrid === false ? "off" : "on";

function getGeminiGenerateContentUrl(apiKey) {
  const model = APP_CONFIG.ai?.geminiModel || "gemini-3.6-flash";
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

if (!APP_CONFIG.dev.inspectMode) {
  document.addEventListener("contextmenu", function (e) {
    e.preventDefault();
  });
  document.addEventListener("keydown", function (e) {
    if (
      e.key === "F12" ||
      (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "J")) ||
      (e.ctrlKey && e.key === "U")
    ) {
      e.preventDefault();
    }
  });
  setInterval(function () {
    const start = performance.now();
    debugger;
    const end = performance.now();
    if (end - start > 100) {
      alert("DevTools is open!");
      window.location.reload();
    }
  }, 1000);
}

/* ================= UTIL ================= */
let focusedNodeId = null;
let searchQuery = "";

let isAdmin = false;
let pyqFilters = new Set(); // 🔥 multi-select
let activeRenderTree = null; // 🔥 global

let searchResults = [];
let searchIndex = -1;
let globalSearchActive = false;
let crossMapSearchResults = [];
let crossMapSearchVersion = 0;
let masteryByMap = {};
let quizMode = false;
let quizRevealed = new Set();


const uid = () => Math.random().toString(36).slice(2);
const clone = o => JSON.parse(JSON.stringify(o));
const safeName = n => {
  const cleaned = String(n || "mindmap").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || "export";
};
const istFilenameTimestamp = (date = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.day}-${parts.month}-${parts.year}_${parts.hour}-${parts.minute}_IST`;
};

function resetQuizState() {
  quizMode = false;
  quizRevealed = new Set();
}

function isNodeHiddenInQuiz(node) {
  return quizMode && node.id !== currentMap.id && !quizRevealed.has(node.id);
}

function connectorColor(level) {
  const palette = ["#635bdb", "#168a61", "#267ac8", "#d27818", "#a044a2", "#c14458", "#168b91", "#81720f", "#c026d3"];
  return palette[level - 1] || `hsl(${Math.round((level * 137.508) % 360)} 62% 42%)`;
}

/* ===== Node Color by Level ===== */
function nodeColor(depth) {
  const palette = [
  "#7c79da",  // Purple
  "#6dc98c",  // Green
  "#74afe7",  // Blue
  "#a8ea75",  // Lime
  "#77d0da",  // Cyan
  "#bde081",  // Yellow-green
  "#73c8e7",  // Sky Blue
  "#78ecb0",  // Mint
  "#7c79da",  // Purple
  "#8cdda7",  // Green
  "#71ddc9",  // Teal
  "#6ee2c1"   // Aqua
];



  return palette[Math.min(depth, palette.length - 1)];
}

function getTodayPassword() {
  const d = new Date();

  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();

  return `${day}${month}${year}@YT`; // 🔑 your pattern
}

function promptForAdminPassword() {
  return new Promise((resolve) => {
    const existingModal = document.getElementById('adminPasswordModal');
    const existingOverlay = document.getElementById('adminPasswordOverlay');
    if (existingModal) existingModal.remove();
    if (existingOverlay) existingOverlay.remove();

    const overlay = document.createElement('div');
    overlay.id = 'adminPasswordOverlay';
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99998;";
    document.body.appendChild(overlay);

    const modal = document.createElement('div');
    modal.id = 'adminPasswordModal';
    modal.className = 'note-editor';
    modal.style.cssText = "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:90%;max-width:380px;z-index:99999;padding:0;box-sizing:border-box;cursor:default;";

    modal.innerHTML = `
      <div class="note-editor-header" style="padding:20px; border-bottom:1px solid rgba(128,128,128,0.2); display:flex; justify-content:space-between; align-items:center; font-size:16px;">
        <span>🔐 Admin Login</span>
        <button class="close" id="closeAdminPasswordBtn" style="background:transparent;border:none;font-size:18px;cursor:pointer;color:inherit;">✖</button>
      </div>
      <div style="padding:20px;">
        <div style="margin-bottom:18px; font-size:14px; color:#4b5563;">Enter the daily admin password to enable admin mode.</div>
        <div style="position:relative; display:flex; align-items:center; gap:8px;">
          <input id="adminPasswordInput" type="password" placeholder="Admin password" style="width:100%; padding:10px 44px 10px 12px; border-radius:10px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit; box-sizing:border-box;" />
          <button id="adminPasswordToggleBtn" type="button" style="position:absolute; right:12px; background:transparent; border:none; cursor:pointer; font-size:16px; color:#6b7280;">👁️</button>
        </div>
        <div class="note-editor-actions" style="margin-top:20px; justify-content:flex-end;">
          <button id="cancelAdminPasswordBtn" class="cancel">Cancel</button>
          <button id="submitAdminPasswordBtn" class="save">Enter</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const passwordInput = document.getElementById('adminPasswordInput');
    const toggleBtn = document.getElementById('adminPasswordToggleBtn');

    const closeModal = () => {
      modal.remove();
      overlay.remove();
    };

    toggleBtn.onclick = () => {
      if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleBtn.textContent = '🙈';
      } else {
        passwordInput.type = 'password';
        toggleBtn.textContent = '👁️';
      }
      passwordInput.focus();
    };

    document.getElementById('closeAdminPasswordBtn').onclick = () => { closeModal(); resolve(null); };
    document.getElementById('cancelAdminPasswordBtn').onclick = () => { closeModal(); resolve(null); };
    document.getElementById('submitAdminPasswordBtn').onclick = () => {
      const value = passwordInput.value.trim();
      closeModal();
      resolve(value);
    };

    passwordInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('submitAdminPasswordBtn').click();
      }
    });

    passwordInput.focus();
  });
}

async function enableAdminMode() {
  const pass = await promptForAdminPassword();
  if (pass === null) return;

  if (pass === getTodayPassword()) {
    isAdmin = true;
    localStorage.setItem("isAdmin", "true");
    alert("Admin mode enabled");
    render();
  } else {
    alert("Wrong password");
  }
}
function disableAdminMode() {
  isAdmin = false;
  localStorage.removeItem("isAdmin");
  alert("Admin mode disabled");
  render();
}

function searchNodes(q){
  const normalizedQuery = q.trim().toLowerCase();
  if (globalSearchActive) {
    searchAllMaps(normalizedQuery);
    return;
  }
  searchQuery = normalizedQuery.length >= 3 ? normalizedQuery : "";

  searchResults = [];
  collectSearchResults(currentMap);

  searchIndex = searchResults.length ? 0 : -1;

  if (searchIndex !== -1) {
    expandPathToNode(currentMap, searchResults[0]);
  }

  render().then(() => {
    if (searchIndex !== -1) {
      focusNode(searchResults[searchIndex]);
    }
    updateSearchIndicator();
  });
}

async function searchAllMaps(query) {
  const searchVersion = ++crossMapSearchVersion;
  crossMapSearchResults = [];
  searchQuery = "";
  searchResults = [];
  searchIndex = -1;
  const countEl = document.getElementById("searchCount");
  document.querySelectorAll(".node.search-hit, .node.active-hit").forEach(node => {
    node.classList.remove("search-hit", "active-hit");
  });
  renderCrossMapSearchResults();
  if (query.length < 3) {
    if (countEl) countEl.textContent = "0/0";
    return;
  }

  try {
    const maps = await listMaps();
    const results = [];
    for (const map of maps) {
      const root = await loadMap(map.id);
      if (!root) continue;
      const visit = node => {
        if (`${node.text || ""}\n${node.note || ""}`.toLowerCase().includes(query)) {
          results.push({
            mapId: map.id,
            mapName: map.name || root.text || "Untitled Map",
            nodeId: node.id,
            nodeText: node.text || "Untitled node"
          });
        }
        (node.children || []).forEach(visit);
      };
      visit(root);
    }

    if (searchVersion !== crossMapSearchVersion) return;
    crossMapSearchResults = results;
    renderCrossMapSearchResults();
    if (countEl) countEl.textContent = `${results.length}/${results.length}`;
  } catch (error) {
    console.error("Unable to search saved mind maps", error);
    showFlashMessage("Unable to search all saved maps.");
  }
}

function renderCrossMapSearchResults() {
  const searchBox = document.querySelector(".search-box");
  if (!searchBox) return;
  let list = document.querySelector(".cross-map-search-results");
  const query = document.getElementById("searchInput").value.trim();
  if (!globalSearchActive || (!crossMapSearchResults.length && query.length < 3)) {
    list?.remove();
    return;
  }
  if (!list) {
    list = document.createElement("div");
    list.className = "cross-map-search-results";
    list.setAttribute("role", "listbox");
    document.body.appendChild(list);
  }
  const searchRect = searchBox.getBoundingClientRect();
  const listWidth = Math.min(Math.max(searchRect.width, 280), window.innerWidth - 20);
  list.style.left = `${Math.max(10, Math.min(searchRect.left, window.innerWidth - listWidth - 10))}px`;
  list.style.top = `${Math.min(searchRect.bottom + 6, Math.max(10, window.innerHeight - 340))}px`;
  list.style.width = `${listWidth}px`;
  list.innerHTML = crossMapSearchResults.slice(0, 30).map(result => `
    <button type="button" class="cross-map-search-result" role="option" data-map-id="${escapeHtml(result.mapId)}" data-node-id="${escapeHtml(result.nodeId)}">
      <strong>${escapeHtml(result.nodeText)}</strong><small>${escapeHtml(result.mapName)}</small>
    </button>
  `).join("") + (crossMapSearchResults.length > 30
    ? `<div class="cross-map-search-more">Showing first 30 of ${crossMapSearchResults.length} matches</div>`
    : crossMapSearchResults.length ? "" : `<div class="cross-map-search-more">No matching nodes found.</div>`);
  list.onclick = async event => {
    const resultButton = event.target.closest("[data-map-id][data-node-id]");
    if (!resultButton) return;
    const result = crossMapSearchResults.find(item =>
      item.mapId === resultButton.dataset.mapId && item.nodeId === resultButton.dataset.nodeId
    );
    if (!result) return;
    try {
      if (activeId !== result.mapId) {
        const selectedMap = await loadMap(result.mapId);
        if (!selectedMap) {
          alert("The selected mind map could not be loaded.");
          return;
        }
        currentMap = selectedMap;
        activeId = result.mapId;
        localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
        undoStack = [];
        redoStack = [];
        resetQuizState();
        await refreshSelector();
      }
      globalSearchActive = false;
      const scopeButton = document.getElementById("searchScopeBtn");
      scopeButton.setAttribute("aria-pressed", "false");
      scopeButton.textContent = "This map";
      scopeButton.title = "Search only the current map";
      searchQuery = document.getElementById("searchInput").value.trim().toLowerCase();
      searchResults = [];
      collectSearchResults(currentMap);
      expandPathToNode(currentMap, result.nodeId);
      searchIndex = searchResults.indexOf(result.nodeId);
      list.remove();
      await render();
      focusNode(result.nodeId);
      updateSearchIndicator();
    } catch (error) {
      console.error("Unable to open the selected cross-map search result", error);
      alert("Unable to open the selected mind map result.");
    }
  };
}

function nodeMatchesSearch(node) {
  if (!searchQuery) return false;

  const textMatch = node.text.toLowerCase().includes(searchQuery);
  const noteMatch = (node.note || "").toLowerCase().includes(searchQuery);

  return textMatch || noteMatch;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeNoteLinkHref(value) {
  let href = String(value || "").trim();
  if (!href || /[\u0000-\u001f\u007f]/.test(href)) return "";
  if (/^www\./i.test(href)) href = `https://${href}`;
  if (/^(https?:|mailto:|tel:)/i.test(href)) {
    try {
      const url = new URL(href);
      if (!["http:", "https:", "mailto:", "tel:"].includes(url.protocol)) return "";
      if ((url.protocol === "http:" || url.protocol === "https:") && !url.hostname) return "";
      return url.href;
    } catch {
      return "";
    }
  }
  if (/^(\/|\.\/|\.\.\/|#)/.test(href) && !/^\/\//.test(href)) return href;
  return "";
}

function normalizeNoteCodeLanguage(value) {
  const language = String(value || "").trim().toLowerCase();
  const aliases = new Map([
    ["", "plaintext"], ["plain", "plaintext"], ["text", "plaintext"], ["plaintext", "plaintext"],
    ["java", "java"], ["cpp", "cpp"], ["c++", "cpp"], ["cxx", "cpp"], ["cc", "cpp"],
    ["sql", "sql"], ["mysql", "sql"], ["postgres", "sql"], ["postgresql", "sql"], ["sqlite", "sql"],
    ["json", "json"], ["xml", "xml"]
  ]);
  return aliases.get(language) || "plaintext";
}

function getNoteCodeText(codeElement) {
  const readNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
    if (node.nodeType !== Node.ELEMENT_NODE) return "";
    const element = node;
    if (element.tagName === "BR") return "\n";
    const content = Array.from(element.childNodes, readNode).join("");
    return ["DIV", "P"].includes(element.tagName) ? `${content}\n` : content;
  };
  return Array.from(codeElement.childNodes, readNode).join("").replace(/\n+$/, "");
}

function sanitizeNoteHtml(rawHtml) {
  const template = document.createElement("template");
  template.innerHTML = String(rawHtml || "");
  const safeContainer = document.createElement("div");
  const allowedTags = new Set([
    "A", "B", "BLOCKQUOTE", "BR", "CAPTION", "CODE", "COL", "COLGROUP", "DIV",
    "EM", "FONT", "I", "IMG", "INPUT", "LI", "OL", "P", "PRE", "S", "SPAN", "STRIKE",
    "H1", "H2", "H3", "H4", "H5", "H6", "STRONG", "TABLE", "TBODY", "TD", "TFOOT",
    "TH", "THEAD", "TR", "U", "UL"
  ]);
  const blockedTags = new Set(["IFRAME", "OBJECT", "SCRIPT", "STYLE", "SVG"]);
  const allowedFontFamilies = new Map([
    ["arial", "Arial"],
    ["courier new", "Courier New"],
    ["georgia", "Georgia"],
    ["segoe ui", "Segoe UI"],
    ["times new roman", "Times New Roman"],
    ["verdana", "Verdana"]
  ]);
  const allowedFontSizes = new Map([
    ["1", "12px"],
    ["2", "12px"],
    ["3", "14px"],
    ["4", "16px"],
    ["5", "18px"],
    ["6", "24px"],
    ["7", "32px"],
    ["12px", "12px"],
    ["14px", "14px"],
    ["16px", "16px"],
    ["18px", "18px"],
    ["24px", "24px"],
    ["32px", "32px"]
  ]);

  const copySafeNodes = (source, target, insideNoteDefinition = false) => {
    Array.from(source.childNodes).forEach((sourceNode) => {
      if (sourceNode.nodeType === Node.TEXT_NODE) {
        target.appendChild(document.createTextNode(sourceNode.nodeValue || ""));
        return;
      }
      if (sourceNode.nodeType !== Node.ELEMENT_NODE) return;

      const sourceElement = sourceNode;
      const tagName = sourceElement.tagName.toUpperCase();
      if (blockedTags.has(tagName)) return;

      if (!allowedTags.has(tagName)) {
        copySafeNodes(sourceElement, target, insideNoteDefinition);
        return;
      }

      const outputTag = tagName === "FONT" ? "SPAN" : tagName.toLowerCase();
      const safeElement = document.createElement(outputTag);
      const definitionText = tagName === "SPAN" && sourceElement.classList.contains("note-definition")
        ? (sourceElement.getAttribute("data-note-definition") || "").trim().slice(0, 500)
        : "";
      const isNoteDefinition = Boolean(definitionText);
      if (tagName === "INPUT") {
        if (sourceElement.type !== "checkbox") return;
        safeElement.type = "checkbox";
        safeElement.className = "note-checklist-checkbox";
        safeElement.setAttribute("contenteditable", "false");
        if (sourceElement.checked || sourceElement.hasAttribute("checked")) {
          safeElement.setAttribute("checked", "");
        }
        target.appendChild(safeElement);
        return;
      }
      if (tagName === "UL" && sourceElement.classList.contains("note-checklist")) {
        safeElement.classList.add("note-checklist");
      }
      if (tagName === "CODE") {
        const language = normalizeNoteCodeLanguage(sourceElement.getAttribute("data-language"));
        if (language !== "plaintext") safeElement.setAttribute("data-language", language);
        if (sourceElement.parentElement?.tagName === "PRE") {
          safeElement.textContent = getNoteCodeText(sourceElement);
          target.appendChild(safeElement);
          return;
        }
      }
      if (tagName === "PRE" && sourceElement.getAttribute("data-collapsed") === "true") {
        safeElement.setAttribute("data-collapsed", "true");
      }
      if (tagName === "A") {
        const href = normalizeNoteLinkHref(sourceElement.getAttribute("href"));
        if (href) {
          safeElement.setAttribute("href", href);
          safeElement.setAttribute("target", "_blank");
          safeElement.setAttribute("rel", "noopener noreferrer");
        }
      }
      if (tagName === "IMG") {
        const src = sourceElement.getAttribute("src") || "";
        if (!/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z\d+/]+=*$/i.test(src) || src.length > 7_000_000) {
          return;
        }
        safeElement.setAttribute("src", src);
        safeElement.setAttribute("alt", (sourceElement.getAttribute("alt") || "").slice(0, 500));
        safeElement.setAttribute("loading", "lazy");
        const width = sourceElement.style.width;
        if (/^(?:[1-9]\d?|100)%$/.test(width) || /^(?:[1-9]\d{0,3})px$/.test(width)) {
          safeElement.style.width = width;
        }
      }
      if (tagName === "TABLE") {
        const width = sourceElement.style.width;
        const height = sourceElement.style.height;
        if (/^(?:[1-9]\d?|100)%$/.test(width) || /^(?:[1-9]\d{0,3})px$/.test(width)) {
          safeElement.style.width = width;
        }
        if (/^(?:[4-9]\d|[1-9]\d{2,3})px$/.test(height)) {
          safeElement.style.height = height;
        }
        if (sourceElement.style.tableLayout === "fixed") safeElement.style.tableLayout = "fixed";
      }
      if (tagName === "COL") {
        const width = sourceElement.style.width;
        if (/^(?:[1-9]\d?|100)%$/.test(width) || /^(?:[1-9]\d{0,3})px$/.test(width)) {
          safeElement.style.width = width;
        }
      }
      if (tagName === "TD" || tagName === "TH") {
        ["colspan", "rowspan"].forEach((attribute) => {
          const value = Number.parseInt(sourceElement.getAttribute(attribute) || "", 10);
          if (Number.isInteger(value) && value >= 1 && value <= 100) {
            safeElement.setAttribute(attribute, String(value));
          }
        });
        if (tagName === "TH" && ["row", "col", "rowgroup", "colgroup"].includes(sourceElement.getAttribute("scope"))) {
          safeElement.setAttribute("scope", sourceElement.getAttribute("scope"));
        }
      }
      const sourceStyle = sourceElement.style;
      const textAlign = sourceStyle.textAlign.toLowerCase();
      if (["left", "center", "right", "justify", "start", "end"].includes(textAlign)) {
        safeElement.style.textAlign = textAlign;
      }
      if (["B", "DIV", "EM", "I", "LI", "P", "SPAN", "STRONG", "TD", "TH"].includes(tagName)) {
        const color = sourceStyle.color;
        if (color && CSS.supports("color", color)) safeElement.style.color = color;
        if (["normal", "bold", "100", "200", "300", "400", "500", "600", "700", "800", "900"].includes(sourceStyle.fontWeight)) {
          safeElement.style.fontWeight = sourceStyle.fontWeight;
        }
        if (["normal", "italic", "oblique"].includes(sourceStyle.fontStyle)) {
          safeElement.style.fontStyle = sourceStyle.fontStyle;
        }
        if (["underline", "line-through", "overline", "none"].includes(sourceStyle.textDecorationLine)) {
          safeElement.style.textDecorationLine = sourceStyle.textDecorationLine;
        }
      }
      if ((tagName === "TD" || tagName === "TH") && sourceStyle.backgroundColor && CSS.supports("color", sourceStyle.backgroundColor)) {
        safeElement.style.backgroundColor = sourceStyle.backgroundColor;
      }
      if (tagName === "DIV" && sourceElement.classList.contains("note-table-wrap")) {
        safeElement.classList.add("note-table-wrap");
      }
      if (tagName === "FONT" || tagName === "SPAN") {
        const color = sourceElement.getAttribute("color") || sourceElement.style.color || "";
        safeElement.style.color = color;
        if (sourceElement.classList.contains("note-default-font-color")) {
          safeElement.classList.add("note-default-font-color");
        }
        if (isNoteDefinition && !insideNoteDefinition) {
          safeElement.classList.add("note-definition");
          safeElement.setAttribute("data-note-definition", definitionText);
        }
        const fontFamily = (sourceElement.getAttribute("face") || sourceElement.style.fontFamily || "")
          .replace(/["']/g, "")
          .trim()
          .toLowerCase();
        if (allowedFontFamilies.has(fontFamily)) {
          safeElement.style.fontFamily = allowedFontFamilies.get(fontFamily);
        }
        const fontSize = sourceElement.getAttribute("size") || sourceElement.style.fontSize || "";
        if (allowedFontSizes.has(fontSize.toLowerCase())) {
          safeElement.style.fontSize = allowedFontSizes.get(fontSize.toLowerCase());
        }
      }
      target.appendChild(safeElement);
      copySafeNodes(sourceElement, safeElement, insideNoteDefinition || isNoteDefinition);
    });
  };

  copySafeNodes(template.content, safeContainer);
  while (safeContainer.firstChild) {
    const first = safeContainer.firstChild;
    if (first.nodeType === Node.TEXT_NODE && !first.nodeValue.trim()) {
      first.remove();
      continue;
    }
    if (first.nodeType !== Node.ELEMENT_NODE) break;
    const isEmptyBreak = first.tagName === "BR";
    const isEmptyBlock = ["DIV", "P"].includes(first.tagName)
      && !first.textContent.replace(/[\s\u00a0\u200b]/g, "")
      && !first.querySelector("img, table, input, pre");
    if (!isEmptyBreak && !isEmptyBlock) break;
    first.remove();
  }
  return safeContainer.innerHTML;
}

function makeNoteChecklistReadOnly(container) {
  container.querySelectorAll("input.note-checklist-checkbox").forEach((checkbox) => {
    checkbox.disabled = true;
    checkbox.tabIndex = -1;
  });
}

function noteHtmlToText(rawHtml) {
  const container = document.createElement("div");
  container.innerHTML = sanitizeNoteHtml(rawHtml);
  const blockTags = new Set(["BLOCKQUOTE", "DIV", "H1", "H2", "H3", "H4", "H5", "H6", "LI", "P", "PRE", "TABLE", "TR"]);
  let text = "";

  const appendText = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += node.nodeValue || "";
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    if (node.tagName === "BR") {
      text += "\n";
      return;
    }
    if (node.tagName === "IMG") {
      text += node.getAttribute("alt") || "[Image]";
      return;
    }
    if (node.tagName === "INPUT" && node.type === "checkbox") {
      text += node.checked ? "[x] " : "[ ] ";
      return;
    }

    const isBlock = blockTags.has(node.tagName);
    if (isBlock && text && !text.endsWith("\n")) text += "\n";
    Array.from(node.childNodes).forEach(appendText);
    if (node.tagName === "TD" || node.tagName === "TH") text += "\t";
  };

  Array.from(container.childNodes).forEach(appendText);
  return text === "\n" ? "" : text;
}

function renderMarkdown(raw) {
  let text = String(raw || "").replace(/\r/g, "");

  const codeBlocks = [];
  text = text.replace(/```([^\n`]*)\n([\s\S]*?)```/g, (_m, language, code) => {
    const safeCode = escapeHtml(code);
    const placeholder = `@@CODEBLOCK_${codeBlocks.length}@@`;
    const normalizedLanguage = normalizeNoteCodeLanguage(language);
    const languageAttribute = normalizedLanguage === "plaintext" ? "" : ` data-language="${normalizedLanguage}"`;
    codeBlocks.push(`<pre><code${languageAttribute}>${safeCode}</code></pre>`);
    return placeholder;
  });

  text = escapeHtml(text);

  const lines = text.split('\n');
  const blocks = [];
  let currentParagraph = [];
  let currentList = null;

  const flushParagraph = () => {
    if (!currentParagraph.length) return;
    blocks.push({ type: 'paragraph', content: currentParagraph });
    currentParagraph = [];
  };

  const flushList = () => {
    if (!currentList) return;
    blocks.push(currentList);
    currentList = null;
  };

  const inlineFormat = (str) => {
    str = str.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    str = str.replace(/`([^`]+)`/g, '<code>$1</code>');
    str = str.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    str = str.replace(/__(.*?)__/g, '<strong>$1</strong>');
    str = str.replace(/\*(.*?)\*/g, '<em>$1</em>');
    str = str.replace(/_(.*?)_/g, '<em>$1</em>');
    return str;
  };

  lines.forEach((rawLine) => {
    const line = rawLine;

    if (line.trim() === '') {
      flushParagraph();
      flushList();
      return;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      blocks.push({ type: 'heading', level, content: inlineFormat(headingMatch[2]) });
      return;
    }

    const blockquoteMatch = line.match(/^>\s?(.*)$/);
    if (blockquoteMatch) {
      flushParagraph();
      flushList();
      blocks.push({ type: 'blockquote', content: inlineFormat(blockquoteMatch[1]) });
      return;
    }

    const unorderedMatch = line.match(/^([\-\*\+\.]\s+)(.*)$/);
    const orderedMatch = line.match(/^(\d+)(?:[\.)])\s+(.*)$/);
    if (unorderedMatch || orderedMatch) {
      const listType = unorderedMatch ? 'ul' : 'ol';
      const itemText = inlineFormat(unorderedMatch ? unorderedMatch[2] : orderedMatch[2]);

      if (!currentList || currentList.type !== listType) {
        flushParagraph();
        flushList();
        currentList = { type: listType, items: [] };
      }
      currentList.items.push(itemText);
      return;
    }

    currentParagraph.push(inlineFormat(line));
  });

  flushParagraph();
  flushList();

  const html = blocks
    .map((block) => {
      if (block.type === 'paragraph') {
        return `<p>${block.content.join('<br>')}</p>`;
      }
      if (block.type === 'heading') {
        return `<h${block.level}>${block.content}</h${block.level}>`;
      }
      if (block.type === 'blockquote') {
        return `<blockquote>${block.content}</blockquote>`;
      }
      if (block.type === 'ul' || block.type === 'ol') {
        const items = block.items.map(item => `<li>${item}</li>`).join('');
        return `<${block.type}>${items}</${block.type}>`;
      }
      return '';
    })
    .join('');

  const rendered = html.replace(/@@CODEBLOCK_(\d+)@@/g, (_match, idx) => codeBlocks[Number(idx)] || '');
  return rendered;
}

function highlightRenderedHtml(html, query) {
  if (!query) return html;

  const container = document.createElement('div');
  container.innerHTML = html;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
  const textNodes = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode);
  }

  const needle = query.toLowerCase();
  textNodes.forEach(node => {
    const raw = node.nodeValue;
    const lower = raw.toLowerCase();
    let idx = lower.indexOf(needle);
    if (idx === -1) return;

    const frag = document.createDocumentFragment();
    let start = 0;

    while (idx !== -1) {
      if (idx > start) {
        frag.appendChild(document.createTextNode(raw.slice(start, idx)));
      }
      const mark = document.createElement('span');
      mark.className = 'search-match';
      mark.textContent = raw.slice(idx, idx + needle.length);
      frag.appendChild(mark);
      start = idx + needle.length;
      idx = lower.indexOf(needle, start);
    }

    if (start < raw.length) {
      frag.appendChild(document.createTextNode(raw.slice(start)));
    }

    node.parentNode.replaceChild(frag, node);
  });

  return container.innerHTML;
}

function highlightSearchMatch(text, query) {
  const raw = String(text || "");
  if (!query) return escapeHtml(raw);

  const source = raw.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return escapeHtml(raw);

  let out = "";
  let start = 0;

  while (true) {
    const idx = source.indexOf(needle, start);
    if (idx === -1) {
      out += escapeHtml(raw.slice(start));
      break;
    }

    out += escapeHtml(raw.slice(start, idx));
    out += `<span class="search-match">${escapeHtml(raw.slice(idx, idx + needle.length))}</span>`;
    start = idx + needle.length;
  }

  return out;
}

function collectSearchResults(node){
  if (!searchQuery) return;   // ✅ FIX

  if (nodeMatchesSearch(node)) {
    searchResults.push(node.id);
  }
  node.children.forEach(collectSearchResults);
}

function toggleFocus(id){
  if (focusedNodeId === id) {
    focusedNodeId = null;   // unfocus
  } else {
    focusedNodeId = id;     // focus
  }
  render();
}


function isInFocusedPath(node, focusId) {
  if (!focusId) return true;
  if (node.id === focusId) return true;
  return node.children.some(c => isInFocusedPath(c, focusId));
}




/* ================= INDEXED DB ================= */
const DB_NAME="mindmapDB", STORE="files";

function stripLayoutState(node) {
  if (!node || typeof node !== "object") return node;

  const cleanNode = { ...node };
  delete cleanNode._h;
  delete cleanNode._x;
  delete cleanNode._y;
  delete cleanNode._realH;
  delete cleanNode._realW;
  cleanNode.children = Array.isArray(node.children)
    ? node.children.map(stripLayoutState)
    : [];

  return cleanNode;
}

function openDB(){
  return new Promise((resolve, reject)=>{
    const r=indexedDB.open(DB_NAME,1);
    r.onupgradeneeded=e=>{
      e.target.result.createObjectStore(STORE,{keyPath:"key"});
    };
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error || new Error("Unable to open the mind map database."));
  });
}

async function saveMap(id,name,data){
  const db=await openDB();
  const transaction = db.transaction(STORE,"readwrite");
  transaction.objectStore(STORE)
    .put({key:`mindmaps/${id}.json`,id,name,json:stripLayoutState(data)});
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Unable to save the mind map."));
    transaction.onabort = () => reject(transaction.error || new Error("Saving the mind map was aborted."));
  });
}

async function loadMap(id){
  const db=await openDB();
  return new Promise(res=>{
    db.transaction(STORE)
      .objectStore(STORE)
      .get(`mindmaps/${id}.json`)
      .onsuccess=e=>res(stripLayoutState(e.target.result?.json));
  });
}

async function listMaps(){
  const db=await openDB();
  return new Promise(res=>{
    const out=[];
    db.transaction(STORE)
      .objectStore(STORE)
      .openCursor().onsuccess=e=>{
        const c=e.target.result;
        if(!c) return res(out);
        if (!c.value.key || c.value.key.startsWith("mindmaps/")) {
          out.push({id:c.value.id,name:c.value.name});
        }
        c.continue();
      };
  });
}

async function saveTest(id, name, data){
  const db=await openDB();
  db.transaction(STORE,"readwrite")
    .objectStore(STORE)
    .put({key:`tests/${id}.json`, id, name, json: data});
}

async function loadTest(id){
  const db=await openDB();
  return new Promise(res=>{
    db.transaction(STORE)
      .objectStore(STORE)
      .get(`tests/${id}.json`)
      .onsuccess=e=>res(e.target.result?.json);
  });
}

async function deleteTestDB(id){
  const db=await openDB();
  db.transaction(STORE,"readwrite")
    .objectStore(STORE)
    .delete(`tests/${id}.json`);
}

async function listTests(){
  const db=await openDB();
  return new Promise(res=>{
    const out=[];
    db.transaction(STORE)
      .objectStore(STORE)
      .openCursor().onsuccess=e=>{
        const c=e.target.result;
        if(!c) return res(out);
        if (c.value.key && c.value.key.startsWith("tests/")) {
          out.push({id:c.value.id,name:c.value.name});
        }
        c.continue();
      };
  });
}

async function deleteMapDB(id){
  const db=await openDB();
  db.transaction(STORE,"readwrite")
    .objectStore(STORE)
    .delete(`mindmaps/${id}.json`);
}

async function saveQuiz(id, name, data){
  const db=await openDB();
  db.transaction(STORE,"readwrite")
    .objectStore(STORE)
    .put({key:`quizzes/${id}.json`, id, name, json: data});
}

async function loadQuiz(id){
  const db=await openDB();
  return new Promise(res=>{
    db.transaction(STORE)
      .objectStore(STORE)
      .get(`quizzes/${id}.json`)
      .onsuccess=e=>res(e.target.result?.json);
  });
}

async function deleteQuizDB(id){
  const db=await openDB();
  db.transaction(STORE,"readwrite")
    .objectStore(STORE)
    .delete(`quizzes/${id}.json`);
}

async function listQuizzes(){
  const db=await openDB();
  return new Promise(res=>{
    const out=[];
    db.transaction(STORE)
      .objectStore(STORE)
      .openCursor().onsuccess=e=>{
        const c=e.target.result;
        if(!c) return res(out);
        if (c.value.key && c.value.key.startsWith("quizzes/")) {
          out.push({id:c.value.id,name:c.value.name});
        }
        c.continue();
      };
  });
}

const PROGRESS_KEY = "progress/dashboard.json";
const studyTodoDates = new Map();

function emptyStudyProgress() {
  return { attempts: [], reviewItems: {}, todos: [], reviewHistory: [], dailyGoals: {}, mastery: {} };
}

function normalizeNodeMasteryData(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const validStatuses = new Set(["learning", "mastered"]);
  return Object.fromEntries(Object.entries(value)
    .filter(([, nodes]) => nodes && typeof nodes === "object" && !Array.isArray(nodes))
    .map(([mapId, nodes]) => [
      mapId,
      Object.fromEntries(Object.entries(nodes).filter(([, status]) => validStatuses.has(status)))
    ]));
}

async function loadStudyProgress() {
  const db = await openDB();
  return new Promise(resolve => {
    db.transaction(STORE)
      .objectStore(STORE)
      .get(PROGRESS_KEY)
      .onsuccess = event => {
        const data = event.target.result?.json || emptyStudyProgress();
        const reviewItems = data.reviewItems && typeof data.reviewItems === "object" ? data.reviewItems : {};
        Object.values(reviewItems).forEach(item => {
          if (item.type === "quiz" && item.subject === item.title) item.subject = "General";
        });
        resolve({
          attempts: Array.isArray(data.attempts) ? data.attempts : [],
          reviewItems,
          todos: Array.isArray(data.todos) ? data.todos : [],
          reviewHistory: Array.isArray(data.reviewHistory) ? data.reviewHistory : [],
          dailyGoals: data.dailyGoals && typeof data.dailyGoals === "object" ? data.dailyGoals : {},
          mastery: normalizeNodeMasteryData(data.mastery)
        });
      };
  });
}

async function saveStudyProgress(progress) {
  const db = await openDB();
  const transaction = db.transaction(STORE, "readwrite");
  transaction.objectStore(STORE).put({ key: PROGRESS_KEY, json: progress });
  await new Promise((resolve, reject) => {
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Unable to save study progress"));
    transaction.onabort = () => reject(transaction.error || new Error("Study progress save was aborted"));
  });
}

function updateStudyReviewItems(progress, { type, title, items, now, countAttempts = true }) {
  items.forEach(item => {
    const hasUserAnswer = item.userAnswer !== null && item.userAnswer !== undefined && item.userAnswer !== "";
    if (!hasUserAnswer) return;

    const key = `${type}:${safeName(title || "untitled")}:${item.id}`;
    const previous = progress.reviewItems[key];
    const intervalDays = item.correct
      ? Math.min((previous?.intervalDays || 1) * 2 + 1, 30)
      : 1;
    progress.reviewItems[key] = {
      ...previous,
      id: key,
      type,
      title: title || "Untitled",
      subject: item.subject || "General",
      question: item.question,
      answer: item.answer,
      userAnswer: item.userAnswer,
      explanation: item.explanation || "",
      nodeId: item.nodeId || previous?.nodeId || null,
      correct: item.correct,
      attempts: (previous?.attempts || 0) + (countAttempts ? 1 : 0),
      wrongAttempts: (previous?.wrongAttempts || 0) + (countAttempts && !item.correct ? 1 : 0),
      intervalDays,
      updatedAt: now.toISOString(),
      nextReviewAt: new Date(now.getTime() + intervalDays * 86400000).toISOString()
    };
  });
}

async function recordStudyReviewItems({ type, title, items }) {
  const progress = await loadStudyProgress();
  updateStudyReviewItems(progress, { type, title, items, now: new Date(), countAttempts: false });
  await saveStudyProgress(progress);
}

async function recordStudyAttempt({ type, title, items, score, total }) {
  const progress = await loadStudyProgress();
  const now = new Date();
  const attempt = {
    id: uid(),
    type,
    title: title || "Untitled",
    score,
    total,
    correct: items.filter(item => item.correct).length,
    attempted: items.filter(item => item.userAnswer !== null && item.userAnswer !== undefined && item.userAnswer !== "").length,
    date: now.toISOString()
  };

  progress.attempts.unshift(attempt);
  progress.attempts = progress.attempts.slice(0, 200);

  updateStudyReviewItems(progress, { type, title, items, now });

  await saveStudyProgress(progress);
}

function getNodeMastery(nodeId) {
  const mapMastery = masteryByMap[activeId];
  return mapMastery && Object.hasOwn(mapMastery, nodeId) ? mapMastery[nodeId] : "not-started";
}

async function setNodeMastery(nodeId, status) {
  const allowedStatuses = ["not-started", "learning", "mastered"];
  if (!APP_CONFIG.features.mastery || !allowedStatuses.includes(status) || !find(currentMap, nodeId)) return;

  const progress = await loadStudyProgress();
  progress.mastery = progress.mastery && typeof progress.mastery === "object" ? progress.mastery : {};
  const mapMastery = progress.mastery[activeId] || {};
  progress.mastery[activeId] = Object.fromEntries([
    ...Object.entries(mapMastery).filter(([id]) => id !== nodeId),
    ...(status === "not-started" ? [] : [[nodeId, status]])
  ]);

  await saveStudyProgress(progress);
  masteryByMap = progress.mastery;
  await render();
}

async function cycleNodeMastery(nodeId) {
  if (!APP_CONFIG.features.mastery) return;
  const nextStatus = {
    "not-started": "learning",
    learning: "mastered",
    mastered: "not-started"
  }[getNodeMastery(nodeId)];
  try {
    await setNodeMastery(nodeId, nextStatus);
  } catch (error) {
    console.error("Unable to update node mastery", error);
    alert("Unable to save this node's mastery status.");
  }
}

function localDateKey(date = new Date()) {
  const local = new Date(date);
  const year = local.getFullYear();
  const month = String(local.getMonth() + 1).padStart(2, "0");
  const day = String(local.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateKey(dateKey, amount) {
  const date = new Date(`${dateKey}T12:00:00`);
  date.setDate(date.getDate() + amount);
  return localDateKey(date);
}

async function addStudyTodo(nodeId) {
  if (!APP_CONFIG.features.studyDashboard) return;
  const node = find(currentMap, nodeId);
  if (!node) return;
  const progress = await loadStudyProgress();
  const today = localDateKey();
  const alreadyAdded = progress.todos.some(todo => todo.nodeId === nodeId && todo.date === today);
  if (alreadyAdded) {
    showFlashMessage("This node is already in today's study todos.");
    return;
  }
  progress.todos.push({ id: uid(), nodeId, nodeText: node.text, mapId: activeId, date: today, completed: false, createdAt: new Date().toISOString() });
  await saveStudyProgress(progress);
  studyTodoDates.set(nodeId, today);
  render();
  showFlashMessage("✅ Added to today's study todos");
}

async function toggleStudyTodo(id) {
  const progress = await loadStudyProgress();
  const todo = progress.todos.find(item => item.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  todo.completedAt = todo.completed ? new Date().toISOString() : null;
  await saveStudyProgress(progress);
}

async function removeStudyTodo(id) {
  const progress = await loadStudyProgress();
  const todo = progress.todos.find(item => item.id === id);
  if (!todo) return;
  progress.todos = progress.todos.filter(item => item.id !== id);
  await saveStudyProgress(progress);
  if (!progress.todos.some(item => item.nodeId === todo.nodeId)) {
    studyTodoDates.delete(todo.nodeId);
  }
  await render();
}

async function markReviewItemComplete(id) {
  const progress = await loadStudyProgress();
  if (!progress.reviewItems[id]) return;
  progress.reviewItems[id].reviewed = true;
  progress.reviewItems[id].nextReviewAt = new Date(Date.now() + 86400000).toISOString();
  progress.reviewItems[id].updatedAt = new Date().toISOString();
  progress.reviewHistory.push({ id: uid(), reviewItemId: id, date: localDateKey(), completedAt: new Date().toISOString() });
  await saveStudyProgress(progress);
}

function isReviewItemReviewed(item, now = Date.now()) {
  const nextReviewAt = new Date(item?.nextReviewAt).getTime();
  return Boolean(item?.reviewed && Number.isFinite(nextReviewAt) && nextReviewAt > now);
}

async function removeReviewItem(id) {
  const progress = await loadStudyProgress();
  if (!progress.reviewItems[id]) return;
  delete progress.reviewItems[id];
  await saveStudyProgress(progress);
}

async function removeReviewItems(ids) {
  const progress = await loadStudyProgress();
  let removed = false;
  ids.forEach(id => {
    if (!progress.reviewItems[id]) return;
    delete progress.reviewItems[id];
    removed = true;
  });
  if (removed) await saveStudyProgress(progress);
}

/* ================= STATE ================= */
let currentMap=null, activeId=null;
let undoStack=[], redoStack=[];
const LAST_ACTIVE_MAP_KEY = "lastActiveMapId";
const BACKUP_WARNING_DATE_KEY = "backupWarningLastShownDate";
const IMPORT_GUIDE_SEEN_KEY = "importGuideSeen";
const IMPORT_GUIDE_PENDING_KEY = "importGuidePending";

function getLocalDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

async function disableOfflineCaching() {
  const isServiceWorkerOrigin = location.protocol === "https:" || (
    location.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  );
  if (!isServiceWorkerOrigin) return false;

  try {
    const wasControlled = "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration) await registration.unregister();
    }

    if ("caches" in window) {
      const appCaches = (await caches.keys()).filter(key => key.startsWith("mindmap-gurukul-"));
      await Promise.all(appCaches.map(key => caches.delete(key)));
    }

    const reloadKey = "mindmap-gurukul-service-worker-cleanup";
    if (wasControlled && sessionStorage.getItem(reloadKey) !== "true") {
      sessionStorage.setItem(reloadKey, "true");
      window.location.reload();
      return true;
    }
    if (!wasControlled) sessionStorage.removeItem(reloadKey);

    return false;
  } catch (error) {
    console.warn("Unable to fully disable offline caching", error);
    return false;
  }
}

/* ================= INIT ================= */
(async()=>{
  if (await disableOfflineCaching()) return;

  if (localStorage.getItem("isAdmin") === "true") {
    isAdmin = true;
  }

  const progressDashboardBtn = document.getElementById("progressDashboardBtn");
  if (progressDashboardBtn) progressDashboardBtn.hidden = !APP_CONFIG.features.studyDashboard;

  await document.fonts.ready;
  const maps=await listMaps();
  const shouldShowImportGuide = localStorage.getItem(IMPORT_GUIDE_SEEN_KEY) !== "true"
    && (maps.length === 0 || localStorage.getItem(IMPORT_GUIDE_PENDING_KEY) === "true");
  if (maps.length === 0) localStorage.setItem(IMPORT_GUIDE_PENDING_KEY, "true");
  if(!maps.length){
    activeId=uid();
currentMap={
  id: activeId,
  text: "Untitled Map",
  collapsed: false,
  important: false,
  note: "",
  youtube: "",   // ✅ ADD
  children: []
};

    await saveMap(activeId,currentMap.text,currentMap);
  } else {
    const savedActiveId = localStorage.getItem(LAST_ACTIVE_MAP_KEY);
    activeId = maps.some(map => map.id === savedActiveId) ? savedActiveId : maps[0].id;
    currentMap=await loadMap(activeId);
  }
  localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);

    const savedStudyProgress = await loadStudyProgress();
    savedStudyProgress.todos.forEach(todo => studyTodoDates.set(todo.nodeId, todo.date));
    masteryByMap = savedStudyProgress.mastery;

  if (APP_CONFIG.features.darkMode) {
    const toolbarUtilities = document.querySelector('.toolbar-utilities');
    if (toolbarUtilities && !document.getElementById('darkModeBtn')) {
      const darkModeBtn = document.createElement('button');
      darkModeBtn.id = 'darkModeBtn';
      darkModeBtn.textContent = '🌙 Dark Mode';
      darkModeBtn.onclick = toggleDarkMode;
      toolbarUtilities.appendChild(darkModeBtn);
    }

    const savedTheme = localStorage.getItem('appTheme') === 'default' ? 'default' : 'study';
    document.body.classList.remove('theme-default', 'theme-study');
    document.body.classList.add(`theme-${savedTheme}`);
    if (localStorage.getItem('darkMode') === 'true') {
      document.body.classList.add('dark-mode');
      const btn = document.getElementById('darkModeBtn');
      if (btn) btn.textContent = '☀️ Light Mode';
    }
  }

  refreshSelector();
  refreshTestSelector();
  await render();
  const backupWarningShown = showBackupWarningPopup(() => {
    if (shouldShowImportGuide) showImportGuide();
  });
  if (shouldShowImportGuide && !backupWarningShown) showImportGuide();
})().catch(error => {
  console.error("Application failed to initialize", error);

  const errorScreen = document.createElement("main");
  errorScreen.setAttribute("role", "alert");
  errorScreen.style.cssText = "position:fixed;inset:0;z-index:100000;display:grid;place-content:center;gap:12px;padding:24px;background:#f8fafc;color:#172033;font:16px system-ui,sans-serif;text-align:center;";

  const heading = document.createElement("h1");
  heading.textContent = "Mindmap Gurukul could not start";

  const message = document.createElement("p");
  message.textContent = error?.message || "An unexpected error occurred while loading the app.";

  const retryButton = document.createElement("button");
  retryButton.type = "button";
  retryButton.textContent = "Reload page";
  retryButton.style.cssText = "justify-self:center;padding:10px 16px;border:0;border-radius:8px;background:#2563eb;color:#fff;font:inherit;cursor:pointer;";
  retryButton.onclick = () => window.location.reload();

  errorScreen.append(heading, message, retryButton);
  document.body.appendChild(errorScreen);
});

function showBackupWarningPopup(onClose) {
  if (localStorage.getItem(BACKUP_WARNING_DATE_KEY) === getLocalDateKey()) return false;
  localStorage.setItem(BACKUP_WARNING_DATE_KEY, getLocalDateKey());

  const existingOverlay = document.getElementById('backupWarningOverlay');
  const existingModal = document.getElementById('backupWarningModal');
  if (existingOverlay) existingOverlay.remove();
  if (existingModal) existingModal.remove();

  const overlay = document.createElement('div');
  overlay.id = 'backupWarningOverlay';
  overlay.className = "backup-warning-overlay";
  document.body.appendChild(overlay);

  const modal = document.createElement('div');
  modal.id = 'backupWarningModal';
  modal.className = "important-notice-modal";

  modal.innerHTML = `
    <div class="important-notice-header">
      <div class="backup-notice-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M12 3v11m0 0 4-4m-4 4-4-4"></path><path d="M5 15v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"></path></svg>
      </div>
      <h3>Back up your notes</h3>
    </div>
    <div class="important-notice-body">
      <p class="backup-notice-message">Export a backup before clearing browser data.</p>
    </div>
    <div class="important-notice-actions">
      <button id="backupExportBtn" class="backup-export-button" type="button">Export all mind maps</button>
      <button id="closeBackupWarningBtn" class="save" type="button" disabled>Continue (5)</button>
    </div>
  `;

  document.body.appendChild(modal);

  const understandButton = document.getElementById('closeBackupWarningBtn');
  const exportButton = document.getElementById('backupExportBtn');
  let secondsRemaining = 5;
  const countdownInterval = window.setInterval(() => {
    secondsRemaining -= 1;
    if (secondsRemaining <= 0) {
      window.clearInterval(countdownInterval);
      understandButton.disabled = false;
      understandButton.textContent = 'Continue';
      return;
    }
    understandButton.textContent = `Continue (${secondsRemaining})`;
  }, 1000);

  const closeModal = () => {
    window.clearInterval(countdownInterval);
    modal.remove();
    overlay.remove();
  };

  understandButton.onclick = () => {
    closeModal();
    if (onClose) {
      onClose();
      return;
    }

    highlightPreImportedPicker();
  };
  exportButton.onclick = () => {
    exportButton.disabled = true;
    exportButton.textContent = "Preparing backup…";
    exportAllMaps().then(() => {
      exportButton.textContent = "Backup downloaded";
    }).catch(error => {
      console.error("Unable to export backup from reminder", error);
      showFlashMessage("Unable to export backup. Please try again.");
      exportButton.disabled = false;
      exportButton.textContent = "Retry backup export";
    });
  };
  return true;
}

function highlightPreImportedPicker() {
  const picker = document.querySelector(".preimported-picker");
  if (!picker) return;

  picker.classList.remove("is-highlighting", "is-highlighted");
  void picker.offsetWidth;
  picker.classList.add("is-highlighting");
  window.setTimeout(() => {
    picker.classList.remove("is-highlighting");
    picker.classList.add("is-highlighted");
  }, 5000);
}

function showImportGuide() {
  if (document.getElementById("importGuide")) return;

  const steps = [
    {
      target: () => window.matchMedia("(max-width: 1024px)").matches
        ? "#toolbarMenuToggle"
        : "#toolbarMenuItems .nav-menu-group:nth-child(1) .nav-menu-trigger",
      title: "Find your navigation",
      description: () => window.matchMedia("(max-width: 1024px)").matches
        ? "Tap ☰ to open the menu. Manage contains saved maps and pre-imported samples."
        : "Use Manage to choose saved maps and pre-imported samples."
    },
    {
      target: "#importGuideSampleTarget",
      title: "Start with a sample",
      description: "Open this list and choose a map under “PRE-IMPORTED NOTES”."
    },
    {
      target: "#importGuideSingleTarget",
      title: "Import a mind map",
      description: "Open Import / Export to import one JSON map or a collection of maps."
    },
    {
      target: "#importGuideExportTarget",
      title: "Export this mind map",
      description: "Export JSON from the Export section of Import / Export to save a backup."
    },
    {
      target: ".node[data-depth=\"0\"] .menu-btn",
      title: "Explore node actions",
      description: "Open this menu to add or edit nodes, add notes, and mark important topics."
    }
  ];
  let stepIndex = 0;
  const guide = document.createElement("div");
  guide.id = "importGuide";
  guide.className = "import-guide";
  guide.setAttribute("role", "status");
  guide.setAttribute("aria-live", "polite");
  guide.innerHTML = `
    <span class="import-guide-step"></span>
    <strong class="import-guide-title"></strong>
    <span class="import-guide-description"></span>
    <div class="import-guide-actions">
      <button class="import-guide-skip" type="button">Skip</button>
      <button class="import-guide-next" type="button">Next</button>
    </div>
  `;
  document.body.appendChild(guide);
  guide.addEventListener("click", event => event.stopPropagation());

  let currentTarget = null;
  let isClosing = false;
  let closeTimeout = 0;
  const finishClose = () => {
    if (!isClosing) return;
    window.clearTimeout(closeTimeout);
    window.removeEventListener("resize", positionGuide);
    window.removeEventListener("scroll", positionGuide, true);
    document.removeEventListener("keydown", handleGuideKeydown);
    guide.removeEventListener("animationend", onGuideAnimationEnd);
    closeGuideNavigation();
    guide.remove();
    localStorage.setItem(IMPORT_GUIDE_SEEN_KEY, "true");
    localStorage.removeItem(IMPORT_GUIDE_PENDING_KEY);
  };
  const closeGuideNavigation = () => {
    const menuItems = document.getElementById("toolbarMenuItems");
    const menuToggle = document.getElementById("toolbarMenuToggle");
    menuItems?.classList.remove("is-open");
    menuItems?.querySelectorAll("[data-nav-group]").forEach(group => {
      group.classList.remove("is-open");
      group.querySelector(".nav-menu-trigger")?.setAttribute("aria-expanded", "false");
    });
    menuToggle?.setAttribute("aria-expanded", "false");
    menuToggle?.setAttribute("aria-label", "Open navigation menu");
  };
  const prepareGuideNavigation = () => {
    const menuItems = document.getElementById("toolbarMenuItems");
    const menuToggle = document.getElementById("toolbarMenuToggle");
    if (!menuItems) return;

    const compact = window.matchMedia("(max-width: 1024px)").matches;
    const navGroupIndex = stepIndex === 1 ? 0 : (stepIndex === 2 || stepIndex === 3 ? 1 : -1);
    if (navGroupIndex < 0) {
      closeGuideNavigation();
      return;
    }

    if (compact) {
      menuItems.classList.add("is-open");
      menuToggle?.setAttribute("aria-expanded", "true");
      menuToggle?.setAttribute("aria-label", "Close navigation menu");
    }

    const groups = [...menuItems.querySelectorAll("[data-nav-group]")];
    groups.forEach((group, index) => {
      const open = index === navGroupIndex;
      group.classList.toggle("is-open", open);
      group.querySelector(".nav-menu-trigger")?.setAttribute("aria-expanded", String(open));
    });
  };
  const onGuideAnimationEnd = event => {
    if (event.target === guide && guide.classList.contains("is-exiting")) finishClose();
  };
  const positionGuide = () => {
    if (!currentTarget) return;
    const targetRect = currentTarget.getBoundingClientRect();
    const guideWidth = Math.min(320, window.innerWidth - 32);
    const left = Math.max(16, Math.min(
      targetRect.left + targetRect.width / 2 - guideWidth / 2,
      window.innerWidth - guideWidth - 16
    ));
    guide.style.left = `${left}px`;
    guide.style.width = `${guideWidth}px`;
    const guideHeight = guide.offsetHeight;
    const below = targetRect.bottom + 14;
    const top = below + guideHeight <= window.innerHeight - 12
      ? below
      : Math.max(76, targetRect.top - guideHeight - 14);
    guide.classList.toggle("is-above", top < targetRect.bottom);
    guide.style.top = `${top}px`;
    guide.style.setProperty("--import-guide-arrow-left", `${Math.max(18, Math.min(targetRect.left + targetRect.width / 2 - left - 8, guideWidth - 26))}px`);
  };
  const closeGuide = () => {
    if (isClosing) return;
    isClosing = true;
    currentTarget?.classList.remove("import-guide-target");
    guide.classList.add("is-exiting");
    closeTimeout = window.setTimeout(finishClose, 240);
  };
  const showStep = () => {
    currentTarget?.classList.remove("import-guide-target");
    prepareGuideNavigation();
    const targetSelector = typeof steps[stepIndex].target === "function"
      ? steps[stepIndex].target()
      : steps[stepIndex].target;
    currentTarget = document.querySelector(targetSelector);
    if (!currentTarget) {
      closeGuide();
      return;
    }

    currentTarget.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    currentTarget.classList.add("import-guide-target");
    if (stepIndex === 1) highlightPreImportedPicker();
    guide.querySelector(".import-guide-step").textContent = `${stepIndex + 1} of ${steps.length}`;
    guide.querySelector(".import-guide-title").textContent = steps[stepIndex].title;
    const description = typeof steps[stepIndex].description === "function"
      ? steps[stepIndex].description()
      : steps[stepIndex].description;
    guide.querySelector(".import-guide-description").textContent = description;
    guide.querySelector(".import-guide-next").textContent = stepIndex === steps.length - 1 ? "Done" : "Next";
    window.requestAnimationFrame(positionGuide);
  };
  const handleGuideKeydown = event => {
    if (event.key === "Escape") closeGuide();
  };

  guide.querySelector(".import-guide-skip").onclick = closeGuide;
  guide.querySelector(".import-guide-next").onclick = () => {
    if (isClosing) return;
    stepIndex += 1;
    if (stepIndex === steps.length) {
      closeGuide();
      return;
    }
    showStep();
  };
  guide.addEventListener("animationend", onGuideAnimationEnd);
  document.addEventListener("keydown", handleGuideKeydown);
  window.addEventListener("resize", positionGuide);
  window.addEventListener("scroll", positionGuide, true);
  showStep();
}

/* ================= MAP MGMT ================= */
function toggleDarkMode() {
  const isDark = document.body.classList.toggle('dark-mode');
  localStorage.setItem('darkMode', isDark);
  const btn = document.getElementById('darkModeBtn');
  if (btn) {
    btn.textContent = isDark ? '☀️ Light Mode' : '🌙 Dark Mode';
  }
}

async function refreshSelector(){
  mapSelector.innerHTML="";
  const maps=await listMaps();
  maps.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  const savedGroup = document.createElement("optgroup");
  savedGroup.label = "Saved Mind Maps";
  maps.forEach(m=>{
    const o=document.createElement("option");
    o.value=m.id; o.textContent=m.name;
    if(m.id===activeId) o.selected=true;
    savedGroup.appendChild(o);
  });
  mapSelector.appendChild(savedGroup);

  const preImportedGroup = document.createElement("optgroup");
  preImportedGroup.label = "PRE-IMPORTED NOTES — select to import";
  APP_CONFIG.preImportedMaps
    .slice()
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
    .forEach(map=>{
      const option = document.createElement("option");
      option.value = `preimport:${map.file}`;
      option.textContent = map.label;
      preImportedGroup.appendChild(option);
    });
  mapSelector.appendChild(preImportedGroup);
}

async function refreshTestSelector() {
  let selector = document.getElementById("testSelector");
  if (!selector) {
    selector = document.createElement('select');
    selector.id = 'testSelector';
    
    const toolbarInner = document.querySelector('.toolbar-inner');
    if (toolbarInner) {
      toolbarInner.appendChild(selector);
    }
  }

  selector.onchange = async e => {
    if (!e.target.value) return;

    if (e.target.value.startsWith("preimport:")) {
      await startSelectedTest(e.target.value.replace("preimport:", ""));
      e.target.value = "";
      return;
    }

    const testId = e.target.value;
    const testData = await loadTest(testId);
    if (testData) {
      try {
        const examJson = normalizeExamTestJSON(testData, testId);
        validateExamTestJSON(examJson);
        activeExamTest = examJson;
        activeExamTest.savedTestId = testId;
        openExamTestScreen(examJson);
      } catch(err) {
          alert(err.message || "Invalid test data");
      }
    }
    e.target.value = ""; 
  };

  const defaultOption = document.createElement('option');
  defaultOption.value = "";
  defaultOption.textContent = "📝 Start Test...";
  selector.innerHTML = "";
  selector.appendChild(defaultOption);

  const savedTests = await listTests();
  savedTests.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));

  if (savedTests.length > 0) {
    const savedGroup = document.createElement("optgroup");
    savedGroup.label = "Saved Tests";
    savedTests.forEach(t => {
      const o = document.createElement("option");
      o.value = t.id;
      o.textContent = t.name;
      savedGroup.appendChild(o);
    });
    selector.appendChild(savedGroup);
  }

  const preImportedTests = APP_CONFIG.preImportedTests || [];
  if (preImportedTests.length > 0) {
    const group = document.createElement("optgroup");
    group.label = "Pre Imported Tests";
    preImportedTests
      .slice()
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base' }))
      .forEach(test => {
        const option = document.createElement("option");
        option.value = `preimport:${test.file}`;
        option.textContent = test.label;
        group.appendChild(option);
      });
    selector.appendChild(group);
  }

  selector.style.display = (savedTests.length > 0 || preImportedTests.length > 0) ? "inline-block" : "none";

  let genAiTestBtn = document.getElementById("genAiTestBtn");
  if (!genAiTestBtn) {
    genAiTestBtn = document.createElement("button");
    genAiTestBtn.id = "genAiTestBtn";
    genAiTestBtn.textContent = "🤖 Generate AI Test";
    genAiTestBtn.onclick = openTestSettingsModal;
    
    if (selector.parentNode) {
      selector.parentNode.insertBefore(genAiTestBtn, selector.nextSibling);
    }
  }
  genAiTestBtn.style.display = isAdmin ? "inline-block" : "none";
}

let allCollapsed = false;

/* Collapse / Expand ALL nodes */
function toggleAllNodes() {
  pushHistory();

  allCollapsed = !allCollapsed;
  toggleRecursive(currentMap, allCollapsed);

  render();
}


/* Recursively apply collapsed state */
function toggleRecursive(node, collapse) {
  if (node !== currentMap) {
    node.collapsed = collapse;
  }
  node.children.forEach(c => toggleRecursive(c, collapse));
}




function showMindMapLoading() {
  const overlay = document.createElement("div");
  overlay.className = "mindmap-loading-overlay";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-live", "polite");
  overlay.innerHTML = '<span class="mindmap-loading-spinner" aria-hidden="true"></span><span>Loading mind map…</span>';
  document.body.appendChild(overlay);
  return overlay;
}

mapSelector.onchange = async e => {
  if (e.target.value.startsWith("preimport:")) {
    await importPreImportedMap(e.target.value.replace("preimport:", ""));
    return;
  }

  const loadingOverlay = showMindMapLoading();
  mapSelector.disabled = true;
  try {
    activeId = e.target.value;
    currentMap = await loadMap(activeId);
    localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
    undoStack = [];
    redoStack = [];
    allCollapsed = false;
    resetQuizState();
    render();
  } finally {
    mapSelector.disabled = false;
    loadingOverlay.remove();
  }
};


async function createMap(){
  const n=prompt("Map name"); if(!n) return;
  activeId=uid();
  currentMap={id:activeId,text:n,collapsed:false,children:[]};
  undoStack=[]; redoStack=[];
  resetQuizState();
  await saveMap(activeId,n,currentMap);
  localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
  refreshSelector(); render();
}

async function renameMap(){
  const n=prompt("Rename",currentMap.text); if(!n) return;
  currentMap.text=n;
  await saveMap(activeId,n,currentMap);
  refreshSelector(); render();
}

async function deleteMap(){
  if(!confirm("Delete map?")) return;
  await deleteMapDB(activeId);
  const maps=await listMaps();
  if(!maps.length) location.reload();
  activeId=maps[0].id;
  currentMap=await loadMap(activeId);
  localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
  resetQuizState();
  refreshSelector(); render();
}

/* ================= UNDO / REDO ================= */
function pushHistory(){ undoStack.push(clone(currentMap)); redoStack=[]; }

function showFlashMessage(msg) {
  let flashMsg = document.getElementById('flashMsg');
  if (!flashMsg) {
    flashMsg = document.createElement('div');
    flashMsg.id = 'flashMsg';
    flashMsg.style.cssText = "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.8);color:#fff;padding:8px 16px;border-radius:20px;font-size:14px;z-index:99999;opacity:0;transition:opacity 0.2s ease;pointer-events:none;";
    document.body.appendChild(flashMsg);
  }
  flashMsg.textContent = msg;
  flashMsg.style.opacity = "1";
  
  clearTimeout(flashMsg.hideTimeout);
  flashMsg.hideTimeout = setTimeout(() => {
    flashMsg.style.opacity = "0";
  }, 1500);
}

function flashButton(id) {
  const btn = document.getElementById(id);
  if (!btn) return;
  
  btn.style.transition = "all 0.1s ease-in-out";
  btn.style.transform = "scale(0.85)"; // Shrink slightly to simulate a click
  btn.style.opacity = "0.7";
  
  setTimeout(() => {
    btn.style.transform = "scale(1)";
    btn.style.opacity = "1";
  }, 150); // Restore after 150ms
}

function undo(){ if(!undoStack.length) return;
  redoStack.push(clone(currentMap));
  currentMap=undoStack.pop(); render();
  flashButton('undoBtn');
  showFlashMessage("↩️ Undo successful");
}
function redo(){ if(!redoStack.length) return;
  undoStack.push(clone(currentMap));
  currentMap=redoStack.pop(); render();
  flashButton('redoBtn');
  showFlashMessage("↪️ Redo successful");
}

/* ================= TREE ================= */
function find(n,id){
  if(n.id===id) return n;
  for(const c of n.children){ const f=find(c,id); if(f) return f; }
}
function removeNode(p,id){
  p.children=p.children.filter(c=>c.id!==id);
  p.children.forEach(c=>removeNode(c,id));
}


/* Find parent of a node */
function findParent(root, childId, parent = null) {
  if (root.id === childId) return parent;
  for (const c of root.children) {
    const found = findParent(c, childId, root);
    if (found) return found;
  }
  return null;
}

/* Prevent circular nesting */
function isDescendant(node, targetId) {
  if (node.id === targetId) return true;
  return node.children.some(c => isDescendant(c, targetId));
}

function toggleImportant(id){
  pushHistory();
  const node = find(currentMap, id);  // ✅ FIX
  node.important = !node.important;
  render();
}

async function copyNodeToMap(nodeId) {
  if (!isAdmin || !currentMap || nodeId === currentMap.id) return;
  const sourceNode = find(currentMap, nodeId);
  if (!sourceNode) return;

  const destinations = (await listMaps()).filter(map => map.id !== activeId);
  if (!destinations.length) {
    showFlashMessage("Create another note before copying nodes.");
    return;
  }

  document.getElementById("copyNodeOverlay")?.remove();
  document.getElementById("copyNodeDialog")?.remove();

  const countNodes = node => 1 + (node.children || []).reduce((count, child) => count + countNodes(child), 0);
  const overlay = document.createElement("div");
  overlay.id = "copyNodeOverlay";
  overlay.className = "copy-node-overlay";
  const dialog = document.createElement("section");
  dialog.id = "copyNodeDialog";
  dialog.className = "copy-node-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "copyNodeTitle");
  dialog.innerHTML = `
    <div class="copy-node-dialog-heading">
      <span class="copy-node-dialog-icon" aria-hidden="true">⧉</span>
      <div>
        <h2 id="copyNodeTitle">Copy node to another note</h2>
        <p>The original node stays where it is.</p>
      </div>
      <button type="button" class="copy-node-close" aria-label="Close">×</button>
    </div>
    <div class="copy-node-summary">
      <span class="copy-node-summary-label">Copying</span>
      <strong>${escapeHtml(sourceNode.text || "Untitled node")}</strong>
      <span>${countNodes(sourceNode)} ${countNodes(sourceNode) === 1 ? "node" : "nodes"}, including all children</span>
    </div>
    <label class="copy-node-destination-label" for="copyNodeDestination">Destination note</label>
    <select id="copyNodeDestination" class="copy-node-destination">
      <option value="">Choose a saved note...</option>
      ${destinations.map(map => `<option value="${escapeHtml(map.id)}">${escapeHtml(map.name || "Untitled note")}</option>`).join("")}
    </select>
    <div class="copy-node-dialog-actions">
      <button type="button" class="copy-node-cancel">Cancel</button>
      <button type="button" class="copy-node-confirm" disabled>Copy node</button>
    </div>
  `;
  document.body.append(overlay, dialog);

  const closeDialog = () => {
    overlay.remove();
    dialog.remove();
    document.removeEventListener("keydown", onKeyDown);
  };
  const destinationSelect = dialog.querySelector("#copyNodeDestination");
  const copyButton = dialog.querySelector(".copy-node-confirm");
  const onKeyDown = event => {
    if (event.key === "Escape") closeDialog();
  };
  destinationSelect.onchange = () => {
    copyButton.disabled = !destinationSelect.value;
  };
  dialog.querySelector(".copy-node-close").onclick = closeDialog;
  dialog.querySelector(".copy-node-cancel").onclick = closeDialog;
  overlay.onclick = closeDialog;
  document.addEventListener("keydown", onKeyDown);
  destinationSelect.focus();

  copyButton.onclick = async () => {
    const destination = destinations.find(map => map.id === destinationSelect.value);
    if (!destination) return;
    copyButton.disabled = true;
    copyButton.textContent = "Copying...";

    const destinationMap = await loadMap(destination.id);
    if (!destinationMap) {
      closeDialog();
      alert("The destination note could not be loaded.");
      return;
    }

    const copySubtree = node => ({
      ...clone(node),
      id: uid(),
      children: (node.children || []).map(copySubtree)
    });
    const copiedNode = copySubtree(sourceNode);
    destinationMap.children = Array.isArray(destinationMap.children) ? destinationMap.children : [];
    destinationMap.children.push(copiedNode);
    await saveMap(destination.id, destinationMap.text, destinationMap);
    closeDialog();
    showFlashMessage(`Copied "${sourceNode.text}" and its children to ${destination.name}.`);
  };
}



function addChild(id){
  pushHistory();
  find(currentMap,id).children.push({
  id: uid(),
  text: "New Node",
  collapsed: false,
  important: false,
  note: "",
  youtube: "",
  viewMap: "",
  examHistory: [],   // ✅ NEW
  children: []
});
  render();
}

/* ================= PYQ FEATURE ================= */

// 🔐 ADMIN EDIT
function editExamHistory(id) {
  if (!isAdmin) return;

  const node = find(currentMap, id);

const input = prompt(
"Enter PYQ (e.g., SSC-2022, UPSC-2021).\nLeave empty to remove.",
(node.examHistory || [])
  .map(e => `${e.exam}-${e.year}`)
  .join(", ")
);

  if (input === null) return; // cancel

  pushHistory();

  // ✅ CLEAN PARSE
  const parsed = input.split(",").map(x => {
    const [exam, year] = x.trim().split("-");
    return {
      exam: exam?.trim() || "",
      year: year?.trim() || ""
    };
  }).filter(e => e.exam);  // 🔥 REMOVE EMPTY

  // ✅ FINAL DECISION
  node.examHistory = parsed.length ? parsed : [];

  // ✅ REMOVE OPEN POPUP
  document.querySelectorAll(".exam-popup").forEach(p => p.remove());

  render();
}


// 👁 USER VIEW
function viewExamHistory(id){
  const node = find(currentMap, id);
  const nodeEl = document.querySelector(`.node[data-id="${id}"]`);
  if (!nodeEl || !node.examHistory?.length) return;

  // ❌ remove old popups
  document.querySelectorAll(".exam-popup").forEach(p => p.remove());

  const list = node.examHistory
    .map(e => `• ${e.exam}${e.year ? " " + e.year : ""}`)
    .join("<br>");

  const popup = document.createElement("div");
  popup.className = "exam-popup";

  popup.innerHTML = `
    <div class="exam-popup-header">
      <span>📚 PYQ</span>
      <button onclick="this.closest('.exam-popup').remove()">✖</button>
    </div>
    <div class="exam-popup-body">${list}</div>
  `;

  // ✅ IMPORTANT: append inside canvas
  const canvasEl = document.getElementById("canvas");
  canvasEl.appendChild(popup);

  // ✅ POSITION FIX (KEY PART)
  const rect = nodeEl.getBoundingClientRect();
  const canvasRect = canvasEl.getBoundingClientRect();

  let left = rect.right - canvasRect.left;
  let top = rect.top - canvasRect.top;

  // adjust with scroll
  left += canvasEl.scrollLeft;
  top += canvasEl.scrollTop;

  // ✅ keep popup near node (not far right)
  const POPUP_WIDTH = 240;

  if (left + POPUP_WIDTH > canvasEl.scrollWidth) {
    left = rect.left - canvasRect.left - POPUP_WIDTH;
  }

  if (left < 10) {
    left = 10;
  }
  const popupHeight = popup.offsetHeight;
  if (top + popupHeight > canvasEl.scrollHeight) {
    top = canvasEl.scrollHeight - popupHeight - 10;
  }
  if (top < 10) {
    top = 10;
  }

  popup.style.left = left + "px";
  popup.style.top = top + "px";
}

function editNote(id, onReturnToViewer = null){
  const node = find(currentMap, id); // ✅ FIX DATA SOURCE
  if (!node) return;

  const getDefaultNoteFontColor = () =>
    document.body.classList.contains("dark-mode") ? "#ffffff" : "#000000";
  const noteColorPalette = [
    ["#000000", "#434343", "#666666", "#808080", "#999999", "#b7b7b7", "#d9d9d9", "#ffffff"],
    ["#f4cccc", "#e6b8af", "#ea9999", "#dd7e6b", "#e06666", "#cc4125", "#cc0000", "#660000"],
    ["#fce5cd", "#f9cb9c", "#f4b183", "#f6b26b", "#e69138", "#ed7d31", "#b45f06", "#783f04"],
    ["#fff2cc", "#ffe599", "#ffd966", "#f1c232", "#d6b656", "#bf9000", "#a68a00", "#7f6000"],
    ["#d9ead3", "#b6d7a8", "#a9d18e", "#93c47d", "#6aa84f", "#548235", "#38761d", "#274e13"],
    ["#d0e0e3", "#a2c4c9", "#76a5af", "#00b0f0", "#45818e", "#0070c0", "#134f5c", "#0c343d"],
    ["#c9daf8", "#a4c2f4", "#6d9eeb", "#3c78d8", "#4472c4", "#1155cc", "#1c4587", "#203864"],
    ["#d9d2e9", "#b4a7d6", "#8e7cc3", "#674ea7", "#7030a0", "#351c75", "#4b1f6f", "#20124d"],
    ["#ead1dc", "#d5a6bd", "#ff6699", "#c27ba0", "#a64d79", "#c0007f", "#741b47", "#4c1130"]
  ].flat();

  closeNoteEditors();

  const editor = document.createElement("div");
  editor.className = "note-editor note-editor-fullscreen";
  editor.dataset.id = id;
  editor.setAttribute("role", "dialog");
  editor.setAttribute("aria-modal", "true");
  editor.setAttribute("aria-label", `Edit note: ${node.text || "Untitled node"}`);

  editor.innerHTML = `
    <div class="note-editor-header">
      <div class="note-editor-title-group">
        <span class="note-editor-title">${escapeHtml(node.text || "Untitled node")}</span>
      </div>
    </div>
    <div class="note-editor-toolbar" role="toolbar" aria-label="Note formatting">
      <button class="note-format-bold" type="button" title="Bold selected text" aria-label="Bold selected text"><strong>B</strong></button>
      <button class="note-format-italic" type="button" title="Italic selected text" aria-label="Italic selected text"><em>I</em></button>
      <button class="note-format-underline" type="button" title="Underline selected text" aria-label="Underline selected text"><u>U</u></button>
      <button class="note-definition-button" type="button" title="Add or edit a definition for selected text" aria-label="Add or edit a definition for selected text" disabled>ⓘ</button>
      <button class="note-history-undo" type="button" title="Undo note edit (Ctrl/Cmd+Z)" aria-label="Undo note edit" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"></path><path d="M4 9h9a7 7 0 0 1 0 14h-1"></path></svg></button>
      <button class="note-history-redo" type="button" title="Redo note edit (Ctrl/Cmd+Shift+Z)" aria-label="Redo note edit" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 14 5-5-5-5"></path><path d="M20 9h-9a7 7 0 0 0 0 14h1"></path></svg></button>
      <button class="note-format-link-toggle" type="button" title="Add or remove a hyperlink" aria-label="Add or remove a hyperlink"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 13.5 4-4"></path><path d="M8.5 15H7a4 4 0 0 1 0-8h4"></path><path d="M15.5 9H17a4 4 0 0 1 0 8h-4"></path></svg></button>
      <select class="note-format-code-language" aria-label="Code language" title="Choose code language">
        <option value="plaintext">Plain text</option>
        <option value="java">Java</option>
        <option value="cpp">C++</option>
        <option value="sql">SQL</option>
        <option value="json">JSON</option>
        <option value="xml">XML</option>
      </select>
      <button class="note-format-code" type="button" title="Insert a syntax-highlighted code block" aria-label="Insert a code block"><code>{ }</code></button>
      <button class="note-format-unordered-list" type="button" title="Bulleted list" aria-label="Bulleted list">
        <span class="note-list-icon note-bulleted-list-icon" aria-hidden="true">
          <span class="note-list-icon-row"><span class="note-list-marker">•</span><span class="note-list-line"></span></span>
          <span class="note-list-icon-row"><span class="note-list-marker">•</span><span class="note-list-line"></span></span>
          <span class="note-list-icon-row"><span class="note-list-marker">•</span><span class="note-list-line"></span></span>
        </span>
      </button>
      <button class="note-format-ordered-list" type="button" title="Numbered list" aria-label="Numbered list">
        <span class="note-list-icon note-numbered-list-icon" aria-hidden="true">
          <span class="note-list-icon-row"><span class="note-list-marker">1</span><span class="note-list-line"></span></span>
          <span class="note-list-icon-row"><span class="note-list-marker">2</span><span class="note-list-line"></span></span>
          <span class="note-list-icon-row"><span class="note-list-marker">3</span><span class="note-list-line"></span></span>
        </span>
      </button>
      <button class="note-format-checklist" type="button" title="Insert checklist" aria-label="Insert checklist">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5 5.5 8 8 5"></path><path d="M11 6.5h9"></path><path d="M4 13.5 5.5 15 8 12"></path><path d="M11 13.5h9"></path><rect x="4" y="18" width="4" height="4" rx="0.8"></rect><path d="M11 20h9"></path></svg>
      </button>
      <button class="note-format-table" type="button" title="Insert table" aria-label="Insert table">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"></rect><path d="M3.5 10h17M9 10v9.5M15 10v9.5"></path></svg>
        <span>Table</span>
      </button>
      <button class="note-format-image" type="button" title="Insert image" aria-label="Insert image">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="1.5"></rect><circle cx="9" cy="9.5" r="1.5"></circle><path d="m5 17 4.5-4.5 3 3 2-2 4.5 4.5"></path></svg>
        <span>Image</span>
      </button>
      <select class="note-format-font-family" aria-label="Font style" title="Font style">
        <option value="Arial">Arial</option>
        <option value="Segoe UI" selected>Segoe UI</option>
        <option value="Georgia">Georgia</option>
        <option value="Times New Roman">Times New Roman</option>
        <option value="Verdana">Verdana</option>
        <option value="Courier New">Courier New</option>
      </select>
      <select class="note-format-font-size" aria-label="Font size" title="Font size">
        <option value="2">12</option>
        <option value="3">14</option>
        <option value="4" selected>16</option>
        <option value="5">18</option>
        <option value="6">24</option>
        <option value="7">32</option>
      </select>
      <div class="note-format-color-control">
        <button class="note-format-color-toggle" type="button" title="Font color" aria-label="Font color" aria-expanded="false">
          <span aria-hidden="true">A</span>
        </button>
        <div class="note-format-popover" hidden>
          <div class="note-format-palette" role="group" aria-label="Font color presets">
            ${noteColorPalette.map(color => `<button class="note-format-swatch" type="button" data-color="${color}" style="--swatch-color:${color}" title="Apply ${color} text color" aria-label="Apply ${color} text color"></button>`).join("")}
          </div>
          <div class="note-format-recent" hidden>
            <span>Recent colors</span>
            <div class="note-format-recent-swatches"></div>
          </div>
          <button class="note-format-default-color" type="button" title="Reset selected text to the default font color">
            <span aria-hidden="true">A</span>
            <span>Default font color</span>
          </button>
          <label class="note-format-color-picker">
            <span>Custom color</span>
            <input class="note-format-color-input" type="color" value="${getDefaultNoteFontColor()}" aria-label="Choose custom font color">
          </label>
        </div>
      </div>
    </div>
    <input class="note-format-image-input" type="file" accept="image/png,image/jpeg,image/gif,image/webp" hidden>
    <div class="note-editor-content">
      <div class="note-editor-context-tools" role="toolbar" aria-label="Selected image or table controls" hidden>
        <div class="note-editor-image-tools" hidden>
          <button class="note-format-image-remove" type="button" title="Remove selected image" aria-label="Remove selected image">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"></path><path d="M10 11v6M14 11v6"></path><path d="m5 7 1 13h12l1-13M9 7V4h6v3"></path></svg>
            <span>Remove image</span>
          </button>
        </div>
        <div class="note-editor-table-tools" hidden>
          <button class="note-format-table-add-row-before" type="button" title="Add row above" aria-label="Add row above">↑ Row</button>
          <button class="note-format-table-add-row-after" type="button" title="Add row below" aria-label="Add row below">↓ Row</button>
          <button class="note-format-table-add-column-before" type="button" title="Add column before" aria-label="Add column before">← Column</button>
          <button class="note-format-table-add-column-after" type="button" title="Add column after" aria-label="Add column after">→ Column</button>
          <button class="note-format-table-remove-row" type="button" title="Remove current row" aria-label="Remove current row">− Row</button>
          <button class="note-format-table-remove-column" type="button" title="Remove current column" aria-label="Remove current column">− Column</button>
        </div>
      </div>
      <div class="note-editor-resize-handle" role="button" tabindex="-1" aria-label="Resize selected image or table" hidden></div>
      <div class="note-editor-column-resize-handle" role="button" tabindex="-1" aria-label="Resize selected table column" hidden></div>
      <div class="note-editor-textarea" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Node note" spellcheck="true"></div>
    </div>
    <div class="note-editor-actions">
      <button class="cancel">Cancel</button>
      <button class="save">Save changes</button>
    </div>
  `;
  const toolbar = editor.querySelector(".note-editor-toolbar");
  const toolbarGroups = [
    ["Text style", [".note-format-bold", ".note-format-italic", ".note-format-underline", ".note-definition-button", ".note-format-link-toggle"]],
    ["Edit history", [".note-history-undo", ".note-history-redo"]],
    ["Links and code", [".note-format-code-language", ".note-format-code"]],
    ["Lists", [".note-format-unordered-list", ".note-format-ordered-list", ".note-format-checklist"]],
    ["Insert content", [".note-format-table", ".note-format-image"]],
    ["Font settings", [".note-format-font-family", ".note-format-font-size", ".note-format-color-control"]]
  ];
  toolbarGroups.forEach(([label, selectors]) => {
    const group = document.createElement("div");
    group.className = "note-toolbar-group";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", label);
    selectors.forEach(selector => {
      const control = toolbar.querySelector(selector);
      if (control) group.appendChild(control);
    });
    toolbar.appendChild(group);
  });
  const textarea = editor.querySelector(".note-editor-textarea");
  textarea.innerHTML = typeof node.noteHtml === "string" && node.noteHtml
    ? sanitizeNoteHtml(node.noteHtml)
    : escapeHtml(node.note || "").replace(/\r\n?/g, "\n").replace(/\n/g, "<br>");

  const undoButton = editor.querySelector(".note-history-undo");
  const redoButton = editor.querySelector(".note-history-redo");
  const noteHistoryLimit = 30;
  const getNoteCaretOffset = () => {
    const selection = window.getSelection();
    if (!selection?.rangeCount || !selection.anchorNode || !textarea.contains(selection.anchorNode)) return 0;
    try {
      const range = document.createRange();
      range.selectNodeContents(textarea);
      range.setEnd(selection.anchorNode, selection.anchorOffset);
      return range.toString().length;
    } catch {
      return 0;
    }
  };
  const moveNoteCaretToOffset = (offset) => {
    const walker = document.createTreeWalker(textarea, NodeFilter.SHOW_TEXT);
    let remaining = Math.max(0, offset);
    let textNode;
    let lastTextNode = null;
    while ((textNode = walker.nextNode())) {
      lastTextNode = textNode;
      if (remaining <= textNode.textContent.length) {
        const range = document.createRange();
        range.setStart(textNode, remaining);
        range.collapse(true);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
      remaining -= textNode.textContent.length;
    }
    const range = document.createRange();
    if (lastTextNode) range.setStart(lastTextNode, lastTextNode.textContent.length);
    else range.selectNodeContents(textarea);
    range.collapse(false);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  };
  const captureNoteState = () => ({ html: textarea.innerHTML, caret: getNoteCaretOffset() });
  const noteHistory = [captureNoteState()];
  let noteHistoryIndex = 0;
  let noteHistoryTimer = null;
  let noteHistoryObserver = null;
  let noteHistoryPending = false;
  const updateNoteHistoryButtons = () => {
    undoButton.disabled = noteHistoryIndex <= 0 && !noteHistoryPending;
    redoButton.disabled = noteHistoryPending || noteHistoryIndex >= noteHistory.length - 1;
  };
  const commitNoteHistory = () => {
    window.clearTimeout(noteHistoryTimer);
    noteHistoryTimer = null;
    noteHistoryPending = false;
    const nextState = captureNoteState();
    if (noteHistory[noteHistoryIndex]?.html === nextState.html) {
      noteHistory[noteHistoryIndex].caret = nextState.caret;
      updateNoteHistoryButtons();
      return;
    }
    noteHistory.splice(noteHistoryIndex + 1);
    noteHistory.push(nextState);
    if (noteHistory.length > noteHistoryLimit) noteHistory.shift();
    noteHistoryIndex = noteHistory.length - 1;
    updateNoteHistoryButtons();
  };
  const queueNoteHistoryCommit = () => {
    noteHistoryPending = true;
    updateNoteHistoryButtons();
    window.clearTimeout(noteHistoryTimer);
    noteHistoryTimer = window.setTimeout(commitNoteHistory, 450);
  };
  const applyNoteHistory = (direction) => {
    commitNoteHistory();
    const nextIndex = noteHistoryIndex + direction;
    if (nextIndex < 0 || nextIndex >= noteHistory.length) return;
    noteHistoryIndex = nextIndex;
    const state = noteHistory[noteHistoryIndex];
    noteHistoryObserver?.disconnect();
    textarea.innerHTML = state.html;
    textarea.focus();
    moveNoteCaretToOffset(state.caret);
    noteHistoryObserver?.observe(textarea, { subtree: true, childList: true, characterData: true, attributes: true });
    rememberSelection();
    updateNoteHistoryButtons();
  };
  undoButton.addEventListener("mousedown", event => event.preventDefault());
  redoButton.addEventListener("mousedown", event => event.preventDefault());
  undoButton.onclick = () => applyNoteHistory(-1);
  redoButton.onclick = () => applyNoteHistory(1);
  noteHistoryObserver = new MutationObserver(queueNoteHistoryCommit);
  noteHistoryObserver.observe(textarea, { subtree: true, childList: true, characterData: true, attributes: true });
  updateNoteHistoryButtons();

  editor.dataset.previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.body.appendChild(editor);

  const closeEditor = () => {
    window.clearTimeout(noteHistoryTimer);
    noteHistoryObserver?.disconnect();
    document.removeEventListener("keydown", handleEditorEscape);
    document.body.style.overflow = editor.dataset.previousBodyOverflow || "";
    editor.remove();
  };
  const handleEditorEscape = (event) => {
    if (event.key !== "Escape") return;
    editor.closeNoteEditor?.();
    onReturnToViewer?.();
  };
  editor.closeNoteEditor = closeEditor;
  document.addEventListener("keydown", handleEditorEscape);

  const linkToggleButton = editor.querySelector(".note-format-link-toggle");
  const definitionButton = editor.querySelector(".note-definition-button");
  const codeLanguageSelect = editor.querySelector(".note-format-code-language");
  const fontFamilySelect = editor.querySelector(".note-format-font-family");
  const fontSizeSelect = editor.querySelector(".note-format-font-size");
  const findLinkForRange = (range) => {
    if (!range || !textarea.contains(range.commonAncestorContainer)) return null;
    const startElement = range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
    const startLink = startElement?.closest("a");
    if (startLink && textarea.contains(startLink)) return startLink;
    return Array.from(textarea.querySelectorAll("a")).find(link => {
      try {
        return range.intersectsNode(link);
      } catch {
        return false;
      }
    }) || null;
  };
  const updateLinkToggleButton = () => {
    const isOnLink = Boolean(findLinkForRange(savedSelection));
    linkToggleButton.classList.toggle("is-unlink", isOnLink);
    linkToggleButton.title = isOnLink ? "Remove hyperlink" : "Add hyperlink to selected text";
    linkToggleButton.setAttribute("aria-label", linkToggleButton.title);
    linkToggleButton.innerHTML = isOnLink
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07l-1.22 1.22"></path><path d="M14 11a5 5 0 0 0-7.07 0L4.81 8.88a5 5 0 0 1 7.07-7.07l1.22 1.22"></path><path d="m3 3 18 18"></path></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 13.5 4-4"></path><path d="M8.5 15H7a4 4 0 0 1 0-8h4"></path><path d="M15.5 9H17a4 4 0 0 1 0 8h-4"></path></svg>';
  };
  const findCodeForRange = (range) => {
    if (!range || !textarea.contains(range.commonAncestorContainer)) return null;
    const startElement = range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
    const code = startElement?.closest("pre > code");
    return code && textarea.contains(code) ? code : null;
  };
  let savedSelection = null;
  const updateFontControls = (range) => {
    if (!range || !textarea.contains(range.commonAncestorContainer)) return;

    let elements = [];
    if (range.collapsed) {
      const anchor = range.startContainer instanceof Element
        ? range.startContainer
        : range.startContainer?.parentElement;
      const leaf = anchor?.closest("span, strong, em, b, i, u, font, code, p, li, h1, h2, h3, h4, h5, h6, div");
      if (leaf && textarea.contains(leaf)) elements = [leaf];
    } else {
      const walker = document.createTreeWalker(textarea, NodeFilter.SHOW_TEXT);
      let textNode;
      while ((textNode = walker.nextNode())) {
        if (!textNode.textContent.trim()) continue;
        try {
          if (range.intersectsNode(textNode) && textNode.parentElement) elements.push(textNode.parentElement);
        } catch {}
      }
    }
    if (!elements.length) {
      const node = range.startContainer instanceof Element ? range.startContainer : range.startContainer?.parentElement;
      if (node && textarea.contains(node)) elements = [node];
    }

    const uniqueValues = getter => [...new Set(elements.map(element => getter(getComputedStyle(element))))];
    const setCurrentOption = (select, value, display, isMixed = false) => {
      select.querySelectorAll("option[data-current-format]").forEach(option => option.remove());
      const matched = Array.from(select.options).find(option =>
        !option.dataset.currentFormat && option.value.toLowerCase() === value.toLowerCase()
      );
      if (matched) {
        select.value = matched.value;
        return;
      }
      const indicator = document.createElement("option");
      indicator.value = isMixed ? "__mixed_format__" : "__current_format__";
      indicator.textContent = display;
      indicator.disabled = true;
      indicator.dataset.currentFormat = "true";
      select.add(indicator, 0);
      select.value = indicator.value;
    };

    const isCodeSelection = elements.length > 0 && elements.every(element => element.closest("pre > code"));
    const families = uniqueValues(style => style.fontFamily.split(",")[0].replace(/[\"']/g, "").trim());
    if (isCodeSelection && families.length === 1 && /^(ui-monospace|monospace|sfmono-regular)$/i.test(families[0])) {
      setCurrentOption(fontFamilySelect, "__monospace__", "Monospace");
    } else if (families.length === 1) setCurrentOption(fontFamilySelect, families[0], families[0]);
    else if (families.length > 1) setCurrentOption(fontFamilySelect, "", "Mixed", true);

    const sizes = uniqueValues(style => Math.round(parseFloat(style.fontSize) * 10) / 10);
    if (sizes.length === 1) {
      const size = sizes[0];
      const closest = Array.from(fontSizeSelect.options).filter(option => !option.dataset.currentFormat)
        .map(option => ({ option, size: Number(option.textContent) }))
        .sort((a, b) => Math.abs(a.size - size) - Math.abs(b.size - size))[0];
      if (closest && Math.abs(closest.size - size) <= 0.25) {
        fontSizeSelect.value = closest.option.value;
      } else {
        setCurrentOption(fontSizeSelect, "", `${size.toFixed(1)} px`);
      }
    } else if (sizes.length > 1) {
      setCurrentOption(fontSizeSelect, "", "Mixed", true);
    }
  };
  const syncSelectionFormatting = () => {
    const selection = window.getSelection();
    if (selection?.rangeCount && selection.anchorNode && textarea.contains(selection.anchorNode)) {
      rememberSelection();
    }
  };
  const rememberSelection = () => {
    const selection = window.getSelection();
    if (selection?.rangeCount && selection.anchorNode && editor.contains(selection.anchorNode)) {
      savedSelection = selection.getRangeAt(0).cloneRange();
      updateLinkToggleButton();
      updateFontControls(savedSelection);
      const selectionNode = savedSelection.commonAncestorContainer;
      definitionButton.disabled = savedSelection.collapsed || !savedSelection.toString().trim() || !(selectionNode === textarea || textarea.contains(selectionNode));
      const activeCode = findCodeForRange(savedSelection);
      if (activeCode) codeLanguageSelect.value = normalizeNoteCodeLanguage(activeCode.dataset.language);
    }
  };
  document.addEventListener("selectionchange", syncSelectionFormatting);
  const originalCloseEditor = closeEditor;
  editor.closeNoteEditor = () => {
    document.removeEventListener("selectionchange", syncSelectionFormatting);
    originalCloseEditor();
  };
  const restoreSelection = () => {
    if (!savedSelection || !editor.contains(savedSelection.commonAncestorContainer)) return;
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(savedSelection);
  };
  definitionButton.addEventListener("mousedown", event => {
    rememberSelection();
    event.preventDefault();
  });
  const showDefinitionPopup = (initialValue, canRemove) => new Promise(resolve => {
    const popup = document.createElement("div");
    popup.className = "note-definition-dialog-backdrop";
    popup.innerHTML = `
      <section class="note-definition-dialog" role="dialog" aria-modal="true" aria-labelledby="noteDefinitionDialogTitle">
        <h2 id="noteDefinitionDialogTitle">Short Definition</h2>
        <textarea class="note-definition-dialog-input" maxlength="500" aria-label="Definition" placeholder="Enter definition"></textarea>
        <div class="note-definition-dialog-actions">
          ${canRemove ? '<button type="button" class="note-definition-dialog-remove">Remove</button>' : ""}
          <button type="button" class="note-definition-dialog-cancel">Cancel</button>
          <button type="button" class="note-definition-dialog-save">Save</button>
        </div>
      </section>`;
    const input = popup.querySelector(".note-definition-dialog-input");
    input.value = initialValue;
    const finish = result => {
      document.removeEventListener("keydown", onKeydown);
      popup.remove();
      resolve(result);
    };
    const onKeydown = event => {
      if (event.key === "Escape") {
        event.preventDefault();
        finish(null);
      } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        finish({ action: "save", value: input.value });
      }
    };
    popup.addEventListener("click", event => {
      if (event.target === popup) finish(null);
    });
    popup.querySelector(".note-definition-dialog-cancel").onclick = () => finish(null);
    popup.querySelector(".note-definition-dialog-save").onclick = () =>
      finish({ action: "save", value: input.value });
    popup.querySelector(".note-definition-dialog-remove")?.addEventListener("click", () =>
      finish({ action: "remove", value: "" }));
    document.addEventListener("keydown", onKeydown);
    editor.appendChild(popup);
    requestAnimationFrame(() => input.focus());
  });
  definitionButton.onclick = async () => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !selection.anchorNode || !(selection.anchorNode === textarea || textarea.contains(selection.anchorNode))) return;
    const range = selection.getRangeAt(0);
    const selectedText = range.toString();
    if (range.collapsed || !selectedText.trim()) return;
    const findDefinition = node => {
      const element = node instanceof Element ? node : node?.parentElement;
      const definitionElement = element?.closest("span.note-definition");
      return definitionElement && textarea.contains(definitionElement) ? definitionElement : null;
    };
    const startDefinition = findDefinition(range.startContainer);
    const endDefinition = findDefinition(range.endContainer);
    const existingDefinition = startDefinition && startDefinition === endDefinition ? startDefinition : null;
    const currentDefinition = existingDefinition?.dataset.noteDefinition || "";
    const result = await showDefinitionPopup(currentDefinition, Boolean(existingDefinition));
    if (!result) return;
    const definition = result.action === "remove" ? "" : result.value;
    restoreSelection();

    if (existingDefinition) {
      if (result.action === "remove" || !definition.trim()) {
        const clearDefinitionMarker = element => {
          element.classList.remove("note-definition");
          delete element.dataset.noteDefinition;
        };
        existingDefinition.querySelectorAll("span.note-definition").forEach(clearDefinitionMarker);
        clearDefinitionMarker(existingDefinition);
        let parentDefinition = existingDefinition.parentElement?.closest("span.note-definition");
        while (parentDefinition) {
          const nextParent = parentDefinition.parentElement?.closest("span.note-definition");
          clearDefinitionMarker(parentDefinition);
          parentDefinition = nextParent;
        }
        textarea.focus();
        rememberSelection();
        return;
      }
      existingDefinition.querySelectorAll("span.note-definition").forEach(nestedDefinition => {
        nestedDefinition.classList.remove("note-definition");
        delete nestedDefinition.dataset.noteDefinition;
      });
      let parentDefinition = existingDefinition.parentElement?.closest("span.note-definition");
      while (parentDefinition) {
        parentDefinition.classList.remove("note-definition");
        delete parentDefinition.dataset.noteDefinition;
        parentDefinition = parentDefinition.parentElement?.closest("span.note-definition");
      }
      existingDefinition.dataset.noteDefinition = definition.trim().slice(0, 500);
    } else if (definition.trim()) {
      const definitionSpan = document.createElement("span");
      definitionSpan.className = "note-definition";
      definitionSpan.dataset.noteDefinition = definition.trim().slice(0, 500);
      definitionSpan.appendChild(range.extractContents());
      range.insertNode(definitionSpan);
      const updatedRange = document.createRange();
      updatedRange.selectNodeContents(definitionSpan);
      selection.removeAllRanges();
      selection.addRange(updatedRange);
    }
    textarea.focus();
    rememberSelection();
  };
  const wrapSelectedText = (className, color = null, fontSize = null) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !selection.anchorNode || !textarea.contains(selection.anchorNode)) return false;

    const range = selection.getRangeAt(0).cloneRange();
    if (range.collapsed || !range.toString()) return false;

    // execCommand("foreColor") can restructure or partially style blocks when
    // the selection covers a whole paragraph. Apply color to the intersecting
    // text nodes instead, preserving their existing block and inline markup.
    const textNodes = [];
    const walker = document.createTreeWalker(textarea, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.length && range.intersectsNode(node)) textNodes.push(node);
    }

    const coloredSpans = [];
    textNodes.forEach(node => {
      if (!node.parentNode) return;
      const startOffset = range.startContainer === node ? range.startOffset : 0;
      const endOffset = range.endContainer === node ? range.endOffset : node.length;
      if (endOffset <= startOffset) return;

      let selectedNode = node;
      if (endOffset < selectedNode.length) selectedNode.splitText(endOffset);
      if (startOffset > 0) selectedNode = selectedNode.splitText(startOffset);

      const formatSpan = document.createElement("span");
      if (className) formatSpan.className = className;
      if (color) formatSpan.style.color = color;
      if (fontSize) formatSpan.style.fontSize = fontSize;
      selectedNode.parentNode.insertBefore(formatSpan, selectedNode);
      formatSpan.appendChild(selectedNode);
      coloredSpans.push(formatSpan);
    });

    if (coloredSpans.length) {
      const updatedRange = document.createRange();
      updatedRange.setStartBefore(coloredSpans[0]);
      updatedRange.setEndAfter(coloredSpans[coloredSpans.length - 1]);
      selection.removeAllRanges();
      selection.addRange(updatedRange);
    }
    textarea.focus();
    rememberSelection();
    return coloredSpans.length > 0;
  };
  const applyTextColor = (color) => {
    wrapSelectedText("", color);
  };

  codeLanguageSelect.addEventListener("pointerdown", rememberSelection);
  codeLanguageSelect.addEventListener("change", () => {
    restoreSelection();
    const activeCode = findCodeForRange(savedSelection);
    if (activeCode) {
      if (codeLanguageSelect.value === "plaintext") delete activeCode.dataset.language;
      else activeCode.dataset.language = codeLanguageSelect.value;
    }
    textarea.focus();
    rememberSelection();
  });

  const colorToggle = editor.querySelector(".note-format-color-toggle");
  const colorPopover = editor.querySelector(".note-format-popover");
  const recentColorKey = "noteRecentFontColors";
  let recentColors = [];
  try {
    const storedColors = JSON.parse(localStorage.getItem(recentColorKey) || "[]");
    if (Array.isArray(storedColors)) {
      recentColors = storedColors
        .filter(color => typeof color === "string" && /^#[\da-f]{6}$/i.test(color))
        .slice(0, 2);
    }
  } catch (error) {
    console.warn("Unable to load recent note colors.", error);
  }

  const recentContainer = editor.querySelector(".note-format-recent");
  const recentSwatchesContainer = editor.querySelector(".note-format-recent-swatches");
  const updateRecentSwatches = () => {
    recentContainer.hidden = recentColors.length === 0;
    recentSwatchesContainer.innerHTML = recentColors.map((color, index) =>
      `<button class="note-format-swatch" type="button" data-color="${color}" style="--swatch-color:${color}" title="Apply ${index === 0 ? "most recent" : "second most recent"} custom color ${color}" aria-label="Apply ${color} text color"></button>`
    ).join("");
    recentSwatchesContainer.querySelectorAll(".note-format-swatch").forEach((swatch) => {
      swatch.addEventListener("mousedown", (event) => {
        rememberSelection();
        event.preventDefault();
      });
      swatch.onclick = () => {
        applyTextColor(swatch.dataset.color);
        colorPopover.hidden = true;
        colorToggle.setAttribute("aria-expanded", "false");
      };
    });
  };
  updateRecentSwatches();

  colorToggle.addEventListener("mousedown", (event) => {
    rememberSelection();
    event.preventDefault();
  });
  colorToggle.onclick = () => {
    colorPopover.hidden = !colorPopover.hidden;
    colorToggle.setAttribute("aria-expanded", String(!colorPopover.hidden));
  };
  const defaultColorButton = editor.querySelector(".note-format-default-color");
  defaultColorButton.addEventListener("mousedown", (event) => {
    rememberSelection();
    event.preventDefault();
  });
  defaultColorButton.onclick = () => {
    wrapSelectedText("note-default-font-color");
    colorPopover.hidden = true;
    colorToggle.setAttribute("aria-expanded", "false");
  };
  editor.addEventListener("click", (event) => {
    if (!colorPopover.contains(event.target) && !colorToggle.contains(event.target)) {
      colorPopover.hidden = true;
      colorToggle.setAttribute("aria-expanded", "false");
    }
  });

  const boldButton = editor.querySelector(".note-format-bold");
  boldButton.addEventListener("mousedown", (event) => {
    rememberSelection();
    event.preventDefault();
  });
  [".note-format-link-toggle", ".note-format-code"].forEach((selector) => {
    editor.querySelector(selector).addEventListener("mousedown", (event) => {
      rememberSelection();
      event.preventDefault();
    });
  });
  const normalizeNoteLists = (selector) => {
    textarea.querySelectorAll(selector).forEach((list) => {
      const paragraph = list.parentElement;
      const onlyContainsList = paragraph?.tagName === "P" &&
        Array.from(paragraph.childNodes).every(child =>
          child === list || (child.nodeType === Node.TEXT_NODE && !child.textContent.trim())
        );
      if (onlyContainsList) paragraph.replaceWith(list);
    });
  };
  const setChecklistItem = (item, checked) => {
    let checkbox = item.querySelector(":scope > input.note-checklist-checkbox");
    let label = checkbox?.nextElementSibling?.tagName === "SPAN"
      ? checkbox.nextElementSibling
      : null;
    const nestedLists = () => Array.from(item.children).filter(child =>
      child.tagName === "UL" || child.tagName === "OL"
    );

    if (checked) {
      if (!checkbox) {
        checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "note-checklist-checkbox";
        checkbox.setAttribute("contenteditable", "false");
        label = document.createElement("span");
        const nested = new Set(nestedLists());
        Array.from(item.childNodes).forEach((child) => {
          if (child instanceof Element && nested.has(child)) return;
          label.appendChild(child);
        });
        if (!label.hasChildNodes()) label.appendChild(document.createTextNode("\u200B"));
        item.prepend(checkbox);
        item.insertBefore(label, nestedLists()[0] || null);
      }
      return;
    }

    if (checkbox) {
      checkbox.remove();
      if (label) label.replaceWith(...Array.from(label.childNodes));
    }
  };
  const transformExistingList = (list, selectedItems, format) => {
    const selected = new Set(selectedItems);
    const items = Array.from(list.children).filter(child => child.tagName === "LI");
    const chunks = [];
    items.forEach((item) => {
      const isSelected = selected.has(item);
      let chunk = chunks[chunks.length - 1];
      if (!chunk || chunk.isSelected !== isSelected) {
        chunk = { isSelected, items: [] };
        chunks.push(chunk);
      }
      chunk.items.push(item);
    });

    const fragment = document.createDocumentFragment();
    chunks.forEach((chunk) => {
      if (chunk.isSelected && format === "paragraph") {
        chunk.items.forEach((item) => {
          setChecklistItem(item, false);
          const hasNestedList = Array.from(item.children).some(child =>
            child.tagName === "UL" || child.tagName === "OL"
          );
          const paragraph = document.createElement(hasNestedList ? "div" : "p");
          while (item.firstChild) paragraph.appendChild(item.firstChild);
          fragment.appendChild(paragraph);
        });
        return;
      }

      const tagName = chunk.isSelected
        ? format === "numbered" ? "OL" : "UL"
        : list.tagName;
      const replacement = document.createElement(tagName);
      Array.from(list.attributes).forEach(attribute => {
        if (attribute.name !== "class") replacement.setAttribute(attribute.name, attribute.value);
      });
      if (chunk.isSelected && format === "checklist") {
        replacement.classList.add("note-checklist");
      } else if (!chunk.isSelected && list.classList.contains("note-checklist")) {
        replacement.classList.add("note-checklist");
      }
      chunk.items.forEach((item) => {
        setChecklistItem(item, chunk.isSelected
          ? format === "checklist"
          : list.classList.contains("note-checklist"));
        replacement.appendChild(item);
      });
      fragment.appendChild(replacement);
    });
    list.replaceWith(fragment);
  };
  const applyListFormat = (format) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !textarea.contains(selection.anchorNode)) return false;
    const range = selection.getRangeAt(0);
    const blocks = Array.from(textarea.querySelectorAll("p, li")).filter((block) => {
      if (block.tagName === "P" && block.closest("li")) return false;
      try {
        return range.intersectsNode(block);
      } catch {
        return false;
      }
    });
    if (!blocks.length) return false;

    const endMarker = document.createElement("span");
    const startMarker = document.createElement("span");
    endMarker.dataset.noteSelectionMarker = "end";
    startMarker.dataset.noteSelectionMarker = "start";
    const endRange = range.cloneRange();
    endRange.collapse(false);
    endRange.insertNode(endMarker);
    const startRange = range.cloneRange();
    startRange.collapse(true);
    startRange.insertNode(startMarker);

    const selectedListItems = new Map();
    const paragraphGroups = new Map();
    blocks.forEach((block) => {
      if (block.tagName === "LI") {
        const list = block.parentElement;
        if (!selectedListItems.has(list)) selectedListItems.set(list, []);
        selectedListItems.get(list).push(block);
      } else {
        const parent = block.parentElement;
        if (!paragraphGroups.has(parent)) paragraphGroups.set(parent, []);
        paragraphGroups.get(parent).push(block);
      }
    });

    selectedListItems.forEach((items, list) => {
      if (list?.isConnected && (list.tagName === "UL" || list.tagName === "OL")) {
        const currentFormat = list.classList.contains("note-checklist")
          ? "checklist"
          : list.tagName === "OL" ? "numbered" : "bullet";
        transformExistingList(list, items, currentFormat === format ? "paragraph" : format);
      }
    });

    paragraphGroups.forEach((paragraphs, parent) => {
      const selected = new Set(paragraphs);
      const runs = [];
      Array.from(parent.children).forEach((child) => {
        if (!selected.has(child)) {
          runs.push(null);
          return;
        }
        let run = runs[runs.length - 1];
        if (!run) {
          run = [];
          runs.push(run);
        }
        run.push(child);
      });
      runs.filter(Boolean).reverse().forEach((run) => {
        const tagName = format === "numbered" ? "OL" : "UL";
        const list = document.createElement(tagName);
        if (format === "checklist") list.classList.add("note-checklist");
        run[0].before(list);
        run.forEach((paragraph) => {
          const item = document.createElement("li");
          while (paragraph.firstChild) item.appendChild(paragraph.firstChild);
          setChecklistItem(item, format === "checklist");
          list.appendChild(item);
          paragraph.remove();
        });
      });
    });

    const restoredSelection = document.createRange();
    restoredSelection.setStartAfter(startMarker);
    restoredSelection.setEndBefore(endMarker);
    startMarker.remove();
    endMarker.remove();
    selection.removeAllRanges();
    selection.addRange(restoredSelection);
    textarea.focus();
    rememberSelection();
    return true;
  };
  const applySelectionCommand = (command, value = null) => {
    if (command === "insertUnorderedList" || command === "insertOrderedList") {
      const format = command === "insertOrderedList" ? "numbered" : "bullet";
      if (applyListFormat(format)) return;
    }
    restoreSelection();
    document.execCommand(command, false, value);
    if (command === "insertUnorderedList" || command === "insertOrderedList") {
      normalizeNoteLists("ul, ol");
    }
    textarea.focus();
    rememberSelection();
  };
  const insertEditorHtml = (html) => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !textarea.contains(selection.anchorNode)) {
      textarea.focus();
      return false;
    }

    const template = document.createElement("template");
    template.innerHTML = sanitizeNoteHtml(html);
    const fragment = template.content;
    if (!fragment.hasChildNodes()) return false;
    const lastInsertedNode = fragment.lastChild;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(fragment);
    const nextRange = document.createRange();
    nextRange.setStartAfter(lastInsertedNode);
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
    textarea.focus();
    rememberSelection();
    return true;
  };
  const readImageFile = (file) => new Promise((resolve, reject) => {
    if (!/^image\/(?:png|jpeg|gif|webp)$/.test(file.type)) {
      reject(new Error("Choose a PNG, JPEG, GIF, or WebP image."));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("Images must be 5 MB or smaller."));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("The selected image could not be read."));
        return;
      }
      resolve({ dataUrl: reader.result, name: file.name });
    };
    reader.onerror = () => reject(reader.error || new Error("The selected image could not be read."));
    reader.readAsDataURL(file);
  });
  let selectedNoteImage = null;
  let selectedTableCell = null;
  const contextTools = editor.querySelector(".note-editor-context-tools");
  const imageTools = editor.querySelector(".note-editor-image-tools");
  const tableTools = editor.querySelector(".note-editor-table-tools");
  const content = editor.querySelector(".note-editor-content");
  const resizeHandle = editor.querySelector(".note-editor-resize-handle");
  const columnResizeHandle = editor.querySelector(".note-editor-column-resize-handle");
  const ensureTableColumnGroup = (table) => {
    let colGroup = table.querySelector(":scope > colgroup");
    if (!colGroup) {
      colGroup = document.createElement("colgroup");
      table.insertBefore(colGroup, table.firstChild);
    }
    const columnCount = Math.max(0, ...Array.from(table.rows, row => row.cells.length));
    while (colGroup.children.length < columnCount) {
      colGroup.appendChild(document.createElement("col"));
    }
    while (colGroup.children.length > columnCount) {
      colGroup.lastElementChild.remove();
    }
    return colGroup;
  };
  const getResizeTarget = () => {
    if (selectedNoteImage?.isConnected && textarea.contains(selectedNoteImage)) return selectedNoteImage;
    if (selectedTableCell?.isConnected && textarea.contains(selectedTableCell)) {
      return selectedTableCell.closest("table");
    }
    return null;
  };
  const positionResizeHandle = () => {
    const target = getResizeTarget();
    if (!target) {
      resizeHandle.hidden = true;
      return;
    }
    const targetRect = target.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    const textareaRect = textarea.getBoundingClientRect();
    const tableWrap = target.tagName === "TABLE" ? target.closest(".note-table-wrap") : null;
    const wrapRect = tableWrap?.getBoundingClientRect();
    const visibleRight = wrapRect ? Math.min(textareaRect.right, wrapRect.right) : textareaRect.right;
    const visibleLeft = wrapRect ? Math.max(textareaRect.left, wrapRect.left) : textareaRect.left;
    const handleRight = wrapRect && targetRect.right > visibleRight
      ? visibleRight
      : targetRect.right;
    const isVisible = targetRect.bottom >= textareaRect.top &&
      targetRect.top <= textareaRect.bottom &&
      handleRight >= visibleLeft &&
      targetRect.left <= visibleRight;
    resizeHandle.hidden = !isVisible;
    if (isVisible) {
      resizeHandle.style.left = `${handleRight - contentRect.left}px`;
      resizeHandle.style.top = `${Math.min(targetRect.bottom, textareaRect.bottom) - contentRect.top}px`;
    }
  };
  const positionColumnResizeHandle = () => {
    const cell = selectedTableCell;
    if (!cell?.isConnected || !textarea.contains(cell)) {
      columnResizeHandle.hidden = true;
      return;
    }
    const cellRect = cell.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();
    const textareaRect = textarea.getBoundingClientRect();
    const tableWrap = cell.closest(".note-table-wrap");
    const wrapRect = tableWrap?.getBoundingClientRect();
    const visibleRight = wrapRect ? Math.min(textareaRect.right, wrapRect.right) : textareaRect.right;
    const visibleLeft = wrapRect ? Math.max(textareaRect.left, wrapRect.left) : textareaRect.left;
    const handleRight = Math.min(cellRect.right, visibleRight);
    const visibleTop = Math.max(textareaRect.top, wrapRect?.top ?? textareaRect.top);
    const visibleBottom = Math.min(textareaRect.bottom, wrapRect?.bottom ?? textareaRect.bottom);
    const isVisible = cellRect.bottom >= visibleTop &&
      cellRect.top <= visibleBottom &&
      handleRight >= visibleLeft &&
      cellRect.left <= visibleRight;
    columnResizeHandle.hidden = !isVisible;
    if (isVisible) {
      const centerY = Math.max(visibleTop + 14, Math.min(visibleBottom - 14, (cellRect.top + cellRect.bottom) / 2));
      columnResizeHandle.style.left = `${handleRight - contentRect.left}px`;
      columnResizeHandle.style.top = `${centerY - contentRect.top}px`;
    }
  };
  const updateContextTools = () => {
    const hasImage = !!selectedNoteImage?.isConnected;
    const hasTableCell = !!selectedTableCell?.isConnected && textarea.contains(selectedTableCell);
    imageTools.hidden = !hasImage;
    tableTools.hidden = !hasTableCell;
    contextTools.hidden = !hasImage && !hasTableCell;
    positionResizeHandle();
    positionColumnResizeHandle();
  };
  const removeImageButton = editor.querySelector(".note-format-image-remove");
  removeImageButton.addEventListener("mousedown", (event) => event.preventDefault());
  removeImageButton.onclick = () => {
    if (!selectedNoteImage?.isConnected) return;
    const selection = window.getSelection();
    const range = document.createRange();
    range.setStartBefore(selectedNoteImage);
    range.collapse(true);
    selectedNoteImage.remove();
    selectedNoteImage = null;
    updateContextTools();
    selection.removeAllRanges();
    selection.addRange(range);
    textarea.focus();
    rememberSelection();
  };
  const insertImageFile = async (file) => {
    try {
      const { dataUrl, name } = await readImageFile(file);
      if (!insertEditorHtml(`<img src="${dataUrl}" alt="${escapeHtml(name)}"><p><br></p>`)) {
        showFlashMessage("Place the cursor in the note before inserting an image.");
      } else {
        const images = textarea.querySelectorAll("img");
        selectedTableCell = null;
        selectedNoteImage = images[images.length - 1] || null;
        selectedNoteImage?.classList.add("note-image-selected");
        updateContextTools();
      }
    } catch (error) {
      console.error("Unable to insert note image.", error);
      showFlashMessage(error.message || "Unable to insert image.");
    }
  };
  textarea.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const image = target?.closest("img");
    const tableCell = target?.closest("td, th");
    if (tableCell && textarea.contains(tableCell)) {
      selectedNoteImage?.classList.remove("note-image-selected");
      selectedNoteImage = null;
      selectedTableCell = tableCell;
      updateContextTools();
    }
    if (image && textarea.contains(image)) {
      selectedTableCell = null;
      selectedNoteImage?.classList.remove("note-image-selected");
      selectedNoteImage = image;
      selectedNoteImage.classList.add("note-image-selected");
      updateContextTools();
    } else if (!tableCell) {
      selectedNoteImage?.classList.remove("note-image-selected");
      selectedNoteImage = null;
      selectedTableCell = null;
      updateContextTools();
    }
  });
  const positionEditorHandles = () => {
    positionResizeHandle();
    positionColumnResizeHandle();
  };
  textarea.addEventListener("scroll", positionEditorHandles, true);
  window.addEventListener("resize", positionEditorHandles);
  const getCurrentTableCell = () => {
    const selection = window.getSelection();
    const node = selection?.anchorNode;
    const element = node instanceof Element ? node : node?.parentElement;
    const cell = element?.closest("td, th");
    return cell && textarea.contains(cell) ? cell : selectedTableCell;
  };
  const updateSelectedTableCell = () => {
    const cell = getCurrentTableCell();
    if (cell) selectedTableCell = cell;
  };
  const placeCaretInTableCell = (cell) => {
    if (!cell) return;
    selectedTableCell = cell;
    selectedNoteImage?.classList.remove("note-image-selected");
    selectedNoteImage = null;
    const range = document.createRange();
    range.selectNodeContents(cell);
    range.collapse(true);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    updateContextTools();
  };
  const bindTableButton = (selector, action) => {
    const button = editor.querySelector(selector);
    button.addEventListener("mousedown", (event) => {
      rememberSelection();
      updateSelectedTableCell();
      event.preventDefault();
    });
    button.onclick = () => {
      updateSelectedTableCell();
      const cell = getCurrentTableCell();
      if (!cell) {
        showFlashMessage("Place the cursor inside a table cell first.");
        return;
      }
      action(cell);
      textarea.focus();
      rememberSelection();
    };
  };
  const insertTableRow = (cell, before) => {
    const row = cell.parentElement;
    const table = row?.closest("table");
    if (!row || !table) return;
    const columnCount = Math.max(1, row.cells.length);
    const newRow = table.insertRow(row.rowIndex + (before ? 0 : 1));
    for (let index = 0; index < columnCount; index++) {
      const sourceCell = row.cells[index];
      const newCell = document.createElement(sourceCell?.tagName === "TH" ? "th" : "td");
      newRow.appendChild(newCell);
      newCell.innerHTML = "&nbsp;";
    }
    placeCaretInTableCell(newRow.cells[Math.min(cell.cellIndex, newRow.cells.length - 1)]);
  };
  bindTableButton(".note-format-table-add-row-before", (cell) => insertTableRow(cell, true));
  bindTableButton(".note-format-table-add-row-after", (cell) => insertTableRow(cell, false));
  bindTableButton(".note-format-table-remove-row", (cell) => {
    const row = cell.parentElement;
    const table = row?.closest("table");
    if (!row || !table) return;
    if (table.rows.length <= 1) {
      showFlashMessage("A table must have at least one row.");
      return;
    }
    const rowIndex = row.rowIndex;
    const columnIndex = cell.cellIndex;
    row.remove();
    const nextRow = table.rows[Math.min(rowIndex, table.rows.length - 1)];
    placeCaretInTableCell(nextRow?.cells[Math.min(columnIndex, (nextRow?.cells.length || 1) - 1)]);
  });
  const insertTableColumn = (cell, before) => {
    const table = cell.closest("table");
    if (!table) return;
    let insertedCell = null;
    const columnIndex = cell.cellIndex + (before ? 0 : 1);
    const colGroup = ensureTableColumnGroup(table);
    Array.from(table.rows).forEach((row) => {
      const referenceCell = row.cells[Math.min(cell.cellIndex, row.cells.length - 1)];
      const newCell = document.createElement(
        row.parentElement?.tagName === "THEAD" || referenceCell?.tagName === "TH" ? "th" : "td"
      );
      newCell.innerHTML = "&nbsp;";
      const insertBeforeCell = row.cells[columnIndex];
      if (insertBeforeCell) insertBeforeCell.before(newCell);
      else row.appendChild(newCell);
      if (row === cell.parentElement) insertedCell = newCell;
    });
    const newColumn = document.createElement("col");
    colGroup.children[columnIndex] ? colGroup.children[columnIndex].before(newColumn) : colGroup.appendChild(newColumn);
    placeCaretInTableCell(insertedCell);
  };
  bindTableButton(".note-format-table-add-column-before", (cell) => insertTableColumn(cell, true));
  bindTableButton(".note-format-table-add-column-after", (cell) => insertTableColumn(cell, false));
  bindTableButton(".note-format-table-remove-column", (cell) => {
    const table = cell.closest("table");
    if (!table) return;
    const columnCount = Math.max(...Array.from(table.rows, row => row.cells.length));
    if (columnCount <= 1) {
      showFlashMessage("A table must have at least one column.");
      return;
    }
    const columnIndex = cell.cellIndex;
    const colGroup = ensureTableColumnGroup(table);
    let nextCell = null;
    Array.from(table.rows).forEach((row) => {
      const targetCell = row.cells[columnIndex];
      if (!targetCell) return;
      const fallbackCell = row.cells[columnIndex + 1] || row.cells[columnIndex - 1];
      if (row === cell.parentElement) nextCell = fallbackCell;
      targetCell.remove();
    });
    colGroup.children[columnIndex]?.remove();
    placeCaretInTableCell(nextCell);
  });
  resizeHandle.addEventListener("pointerdown", (event) => {
    const target = getResizeTarget();
    if (!target) return;
    event.preventDefault();
    resizeHandle.setPointerCapture(event.pointerId);
    const isImage = target.tagName === "IMG";
    const startRect = target.getBoundingClientRect();
    const startX = event.clientX;
    const startY = event.clientY;
    const startWidth = startRect.width;
    const startHeight = startRect.height;
    const aspectRatio = startWidth / Math.max(1, startHeight);
    const resize = (moveEvent) => {
      if (isImage) {
        const widthDelta = Math.max(
          moveEvent.clientX - startX,
          (moveEvent.clientY - startY) * aspectRatio
        );
        const width = Math.max(40, Math.min(9999, startWidth + widthDelta));
        target.style.width = `${Math.round(width)}px`;
        target.style.height = "auto";
      } else {
        const width = Math.max(120, Math.min(9999, startWidth + moveEvent.clientX - startX));
        const height = Math.max(40, Math.min(9999, startHeight + moveEvent.clientY - startY));
        target.style.width = `${Math.round(width)}px`;
        target.style.height = `${Math.round(height)}px`;
        target.style.tableLayout = "fixed";
      }
      positionEditorHandles();
    };
    const stopResize = () => {
      resizeHandle.removeEventListener("pointermove", resize);
      resizeHandle.removeEventListener("pointerup", stopResize);
      resizeHandle.removeEventListener("pointercancel", stopResize);
      textarea.focus();
      rememberSelection();
    };
    resizeHandle.addEventListener("pointermove", resize);
    resizeHandle.addEventListener("pointerup", stopResize);
    resizeHandle.addEventListener("pointercancel", stopResize);
  });
  columnResizeHandle.addEventListener("pointerdown", (event) => {
    const cell = selectedTableCell;
    if (!cell?.isConnected || !textarea.contains(cell)) return;
    const table = cell.closest("table");
    if (!table) return;
    event.preventDefault();
    const colGroup = ensureTableColumnGroup(table);
    const column = colGroup.children[cell.cellIndex];
    if (!column) return;
    columnResizeHandle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const tableWidth = table.getBoundingClientRect().width;
    const columnWidths = Array.from(colGroup.children, (_, index) => {
      const cells = Array.from(table.rows, row => row.cells[index]).filter(Boolean);
      return Math.max(44, ...cells.map(columnCell => columnCell.getBoundingClientRect().width));
    });
    columnWidths.forEach((width, index) => {
      colGroup.children[index].style.width = `${Math.round(width)}px`;
    });
    const startWidth = columnWidths[cell.cellIndex];
    table.style.tableLayout = "fixed";
    table.style.width = `${Math.round(tableWidth)}px`;
    const resize = (moveEvent) => {
      const width = Math.max(44, Math.min(1200, startWidth + moveEvent.clientX - startX));
      const delta = width - startWidth;
      column.style.width = `${Math.round(width)}px`;
      table.style.width = `${Math.max(44, Math.round(tableWidth + delta))}px`;
      positionEditorHandles();
    };
    const stopResize = () => {
      columnResizeHandle.removeEventListener("pointermove", resize);
      columnResizeHandle.removeEventListener("pointerup", stopResize);
      columnResizeHandle.removeEventListener("pointercancel", stopResize);
      textarea.focus();
      rememberSelection();
    };
    columnResizeHandle.addEventListener("pointermove", resize);
    columnResizeHandle.addEventListener("pointerup", stopResize);
    columnResizeHandle.addEventListener("pointercancel", stopResize);
  });
  boldButton.onclick = () => applySelectionCommand("bold");
  linkToggleButton.onclick = () => {
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !textarea.contains(selection.anchorNode)) {
      showFlashMessage("Select note text or place the cursor on a link.");
      return;
    }

    const range = selection.getRangeAt(0);
    const existingLink = findLinkForRange(range);
    if (existingLink) {
      if (range.collapsed) {
        range.selectNodeContents(existingLink);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      document.execCommand("unlink", false);
      textarea.focus();
      rememberSelection();
      return;
    }

    const selectedText = range.toString();
    const inputHref = window.prompt("Enter the link URL", "https://");
    if (inputHref === null) return;
    const href = normalizeNoteLinkHref(inputHref);
    if (!href) {
      showFlashMessage("Enter a valid http, https, mailto, or tel link.");
      return;
    }

    restoreSelection();
    if (selectedText.trim()) {
      document.execCommand("createLink", false, href);
    } else {
      const linkText = window.prompt("Enter the text to display", href);
      if (linkText === null || !linkText.trim()) return;
      restoreSelection();
      document.execCommand("insertHTML", false,
        `<a href="${escapeHtml(href)}">${escapeHtml(linkText.trim())}</a>`);
    }
    textarea.focus();
    rememberSelection();
  };
  editor.querySelector(".note-format-code").onclick = () => {
    restoreSelection();
    const selection = window.getSelection();
    const selectedText = selection?.rangeCount && textarea.contains(selection.anchorNode)
      ? selection.toString()
      : "";
    const codeLanguage = normalizeNoteCodeLanguage(codeLanguageSelect.value);
    const languageAttribute = codeLanguage === "plaintext" ? "" : ` data-language="${codeLanguage}"`;
    document.execCommand("insertHTML", false,
      `<pre><code${languageAttribute}>${escapeHtml(selectedText || "Paste code here")}</code></pre><p><br></p>`);
    textarea.focus();
    const insertedCode = textarea.querySelector("pre:last-of-type code");
    if (!selectedText && insertedCode && selection) {
      const range = document.createRange();
      range.selectNodeContents(insertedCode);
      selection.removeAllRanges();
      selection.addRange(range);
    }
    rememberSelection();
  };
  [".note-format-unordered-list", ".note-format-ordered-list", ".note-format-checklist"].forEach((selector) => {
    const button = editor.querySelector(selector);
    button.addEventListener("mousedown", (event) => {
      rememberSelection();
      event.preventDefault();
    });
  });
  editor.querySelector(".note-format-unordered-list").onclick = () =>
    applySelectionCommand("insertUnorderedList");
  editor.querySelector(".note-format-ordered-list").onclick = () =>
    applySelectionCommand("insertOrderedList");
  editor.querySelector(".note-format-checklist").onclick = () => {
    if (applyListFormat("checklist")) return;
    restoreSelection();
    const selection = window.getSelection();
    if (!selection?.rangeCount || !textarea.contains(selection.anchorNode)) {
      showFlashMessage("Place the cursor in the note before inserting a checklist.");
      return;
    }
    const existingLists = new Set(textarea.querySelectorAll("ul"));
    document.execCommand("insertUnorderedList");
    normalizeNoteLists("ul");
    textarea.focus();
    const activeSelection = window.getSelection();
    const anchor = activeSelection?.anchorNode instanceof Element
      ? activeSelection.anchorNode
      : activeSelection?.anchorNode?.parentElement;
    const list = anchor?.closest("ul") ||
      Array.from(textarea.querySelectorAll("ul")).find(candidate => !existingLists.has(candidate));
    if (!list || !textarea.contains(list)) {
      showFlashMessage("Select note text or place the cursor where you want the checklist.");
      return;
    }

    list.classList.add("note-checklist");
    Array.from(list.children).filter(item => item.tagName === "LI").forEach((item) => {
      if (item.querySelector(":scope > .note-checklist-checkbox")) return;
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.className = "note-checklist-checkbox";
      checkbox.setAttribute("contenteditable", "false");
      const label = document.createElement("span");
      const nestedLists = Array.from(item.children).filter(child =>
        child.tagName === "UL" || child.tagName === "OL"
      );
      Array.from(item.childNodes).forEach((child) => {
        if (child instanceof Element && (child.tagName === "UL" || child.tagName === "OL")) return;
        label.appendChild(child);
      });
      if (!label.hasChildNodes()) label.appendChild(document.createTextNode("\u200B"));
      item.prepend(checkbox);
      item.insertBefore(label, nestedLists[0] || null);
    });
    rememberSelection();
  };
  textarea.addEventListener("change", (event) => {
    const checkbox = event.target;
    if (!(checkbox instanceof HTMLInputElement) || checkbox.type !== "checkbox") return;
    checkbox.toggleAttribute("checked", checkbox.checked);
  });
  textarea.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "z") {
      event.preventDefault();
      applyNoteHistory(event.shiftKey ? 1 : -1);
      return;
    }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "y") {
      event.preventDefault();
      applyNoteHistory(1);
      return;
    }
    if (event.key !== "Enter" || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    const selection = window.getSelection();
    if (!selection?.rangeCount) return;
    const range = selection.getRangeAt(0);
    const anchor = range.startContainer instanceof Element
      ? range.startContainer
      : range.startContainer.parentElement;
    const label = anchor?.closest(".note-checklist li span");
    const item = label?.closest("li");
    const list = item?.closest("ul.note-checklist");
    if (!label || !item || !list || !textarea.contains(label)) return;

    event.preventDefault();
    if (!range.collapsed) range.deleteContents();
    const remaining = document.createRange();
    remaining.setStart(range.startContainer, range.startOffset);
    remaining.setEnd(label, label.childNodes.length);
    const remainingContent = remaining.extractContents();
    const hasRemainingContent = Boolean(remainingContent.textContent) ||
      remainingContent.querySelector("br, img, table");

    const nextItem = document.createElement("li");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "note-checklist-checkbox";
    checkbox.setAttribute("contenteditable", "false");
    const nextLabel = document.createElement("span");
    const isEmptyLabel = !hasRemainingContent;
    if (isEmptyLabel) {
      nextLabel.appendChild(document.createTextNode("\u200B"));
    } else {
      nextLabel.appendChild(remainingContent);
    }
    nextItem.append(checkbox, nextLabel);
    item.after(nextItem);

    const nextRange = document.createRange();
    const caretOffset = isEmptyLabel && nextLabel.firstChild.nodeType === Node.TEXT_NODE ? 1 : 0;
    nextRange.setStart(nextLabel.firstChild, caretOffset);
    nextRange.collapse(true);
    selection.removeAllRanges();
    selection.addRange(nextRange);
    rememberSelection();
  });
  [".note-format-table", ".note-format-image"].forEach((selector) => {
    editor.querySelector(selector).addEventListener("mousedown", (event) => {
      rememberSelection();
      event.preventDefault();
    });
  });
  editor.querySelector(".note-format-table").onclick = () => {
    const rowInput = window.prompt("Number of table rows (1-20)", "3");
    if (rowInput === null) return;
    const rowCount = Number(rowInput);
    if (!Number.isInteger(rowCount) || rowCount < 1 || rowCount > 20) {
      showFlashMessage("Enter a row count between 1 and 20.");
      return;
    }
    const columnInput = window.prompt("Number of table columns (1-20)", "3");
    if (columnInput === null) return;
    const columnCount = Number(columnInput);
    if (!Number.isInteger(columnCount) || columnCount < 1 || columnCount > 20) {
      showFlashMessage("Enter a column count between 1 and 20.");
      return;
    }

    const rows = Array.from({ length: rowCount }, (_, rowIndex) => {
      const cellTag = rowIndex === 0 ? "th" : "td";
      const cells = Array.from({ length: columnCount }, (_, columnIndex) =>
        `<${cellTag}>${rowIndex === 0 ? `Header ${columnIndex + 1}` : "&nbsp;"}</${cellTag}>`
      ).join("");
      return `<tr>${cells}</tr>`;
    }).join("");
    insertEditorHtml(`<div class="note-table-wrap"><table><tbody>${rows}</tbody></table></div><p><br></p>`);
  };
  const imageInput = editor.querySelector(".note-format-image-input");
  editor.querySelector(".note-format-image").onclick = () => imageInput.click();
  imageInput.onchange = async () => {
    const [file] = imageInput.files || [];
    imageInput.value = "";
    if (file) await insertImageFile(file);
  };
  textarea.addEventListener("paste", (event) => {
    const clipboard = event.clipboardData;
    if (!clipboard) return;
    const clipboardFiles = Array.from(clipboard.files || []);
    const itemFiles = Array.from(clipboard.items || [])
      .filter(item => item.kind === "file")
      .map(item => item.getAsFile())
      .filter(Boolean);
    const itemImageFiles = itemFiles.filter(file => file.type.startsWith("image/"));
    const imageFiles = itemImageFiles.length
      ? itemImageFiles
      : clipboardFiles.filter(file => file.type.startsWith("image/"));
    const clipboardHtml = clipboard.getData("text/html");
    let html = clipboardHtml;
    if (clipboardHtml) {
      const pastedTemplate = document.createElement("template");
      pastedTemplate.innerHTML = clipboardHtml;
      pastedTemplate.content.querySelectorAll("p, div, table, thead, tbody, tfoot, tr, td, th, li, blockquote").forEach(element => {
        ["height", "min-height", "margin", "margin-top", "margin-bottom", "line-height"].forEach(property => {
          element.style.removeProperty(property);
        });
        if (["TABLE", "TR", "TD", "TH"].includes(element.tagName)) {
          element.removeAttribute("height");
          if (["TD", "TH"].includes(element.tagName)) {
            ["padding", "padding-top", "padding-bottom"].forEach(property => element.style.removeProperty(property));
          }
        }
      });
      pastedTemplate.content.querySelectorAll("p").forEach(paragraph => {
        const hasContent = paragraph.textContent.replace(/[\s\u00a0\u200b]/g, "") || paragraph.querySelector("img, table, input, pre");
        if (!hasContent) paragraph.remove();
      });
      pastedTemplate.content.querySelectorAll("br").forEach(lineBreak => {
        if (lineBreak.previousElementSibling?.tagName === "BR") lineBreak.remove();
      });
      html = pastedTemplate.innerHTML;
    }
    if (imageFiles.length || html) {
      event.preventDefault();
      rememberSelection();

      let htmlImageCount = 0;
      if (html) {
        const sanitizedHtml = sanitizeNoteHtml(html);
        const template = document.createElement("template");
        template.innerHTML = sanitizedHtml;
        htmlImageCount = template.content.querySelectorAll("img").length;
        if (!insertEditorHtml(html) && !imageFiles.length) {
          showFlashMessage("No supported formatted content was found to paste.");
        }
      }

      imageFiles.slice(htmlImageCount).reduce(
        (pending, file) => pending.then(() => insertImageFile(file)),
        Promise.resolve()
      );
      return;
    }

    const plainText = clipboard.getData("text/plain");
    if (plainText) {
      event.preventDefault();
      rememberSelection();
      const plainTextHtml = escapeHtml(plainText).replace(/\r\n?|\n/g, "<br>");
      if (!insertEditorHtml(plainTextHtml)) {
        showFlashMessage("Place the cursor in the note before pasting text.");
      }
    }
  });

  [
    [".note-format-italic", "italic"],
    [".note-format-underline", "underline"]
  ].forEach(([selector, command]) => {
    const button = editor.querySelector(selector);
    button.addEventListener("mousedown", (event) => {
      rememberSelection();
      event.preventDefault();
    });
    button.onclick = () => applySelectionCommand(command);
  });

  fontFamilySelect.addEventListener("pointerdown", rememberSelection);
  fontFamilySelect.addEventListener("change", () =>
    { if (!fontFamilySelect.value.startsWith("__")) applySelectionCommand("fontName", fontFamilySelect.value); });

  fontSizeSelect.addEventListener("pointerdown", rememberSelection);
  fontSizeSelect.addEventListener("change", () => {
    if (fontSizeSelect.value.startsWith("__")) return;
    const exactSize = Number.parseFloat(fontSizeSelect.selectedOptions[0]?.textContent || "");
    if (Number.isFinite(exactSize)) wrapSelectedText("", null, `${exactSize}px`);
  });

  editor.querySelectorAll(".note-format-palette .note-format-swatch").forEach((swatch) => {
    swatch.addEventListener("mousedown", (event) => {
      rememberSelection();
      event.preventDefault();
    });
    swatch.onclick = () => {
      if (!swatch.dataset.color) return;
      applyTextColor(swatch.dataset.color);
      colorPopover.hidden = true;
      colorToggle.setAttribute("aria-expanded", "false");
    };
  });

  const colorInput = editor.querySelector(".note-format-color-input");
  colorInput.addEventListener("pointerdown", rememberSelection);
  colorInput.addEventListener("change", () => {
    const selectedColor = colorInput.value.toLowerCase();
    recentColors = [selectedColor, ...recentColors.filter(color => color !== selectedColor)].slice(0, 2);
    updateRecentSwatches();
    try {
      localStorage.setItem(recentColorKey, JSON.stringify(recentColors));
    } catch (error) {
      console.error("Unable to save recent note colors.", error);
      showFlashMessage("Unable to save recent colors.");
    }
    applyTextColor(selectedColor);
    colorPopover.hidden = true;
    colorToggle.setAttribute("aria-expanded", "false");
  });
  textarea.addEventListener("mouseup", rememberSelection);
  textarea.addEventListener("pointerup", rememberSelection);
  textarea.addEventListener("keyup", rememberSelection);
  textarea.addEventListener("input", rememberSelection);

  textarea.focus();
  rememberSelection();

  editor.querySelector(".cancel").onclick = () => {
    editor.closeNoteEditor?.();
    onReturnToViewer?.();
  };

  editor.querySelector(".save").onclick = async () => {
    pushHistory();
    node.noteHtml = sanitizeNoteHtml(textarea.innerHTML.replace(/\u200B/g, ""));
    node.note = noteHtmlToText(node.noteHtml);
    editor.closeNoteEditor?.();
    const renderPromise = render();
    onReturnToViewer?.();
    await renderPromise;
  };
}


function closeNoteEditors(){
  document.querySelectorAll(".note-editor-fullscreen").forEach(editor => {
    if (editor.closeNoteEditor) {
      editor.closeNoteEditor();
    } else {
      document.body.style.overflow = editor.dataset.previousBodyOverflow || "";
      editor.remove();
    }
  });
}


function positionYoutubeEditor(editor, nodeEl) {
  const controller = new AbortController();
  editor._positionController = controller;

  const updatePosition = () => {
    if (!editor.isConnected) {
      controller.abort();
      return;
    }
    if (!nodeEl.isConnected) {
      closeYoutubeEditor(editor);
      return;
    }

    const rect = nodeEl.getBoundingClientRect();
    const width = editor.offsetWidth;
    const height = editor.offsetHeight;
    let left = rect.right + 12;
    let top = rect.top;
    if (left + width > window.innerWidth - 12) left = rect.left - width - 12;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    if (top + height > window.innerHeight - 12) top = window.innerHeight - height - 12;
    top = Math.max(12, top);

    editor.style.left = `${left}px`;
    editor.style.top = `${top}px`;
  };

  window.addEventListener("scroll", updatePosition, { capture: true, passive: true, signal: controller.signal });
  window.addEventListener("resize", updatePosition, { passive: true, signal: controller.signal });
  updatePosition();
}

function closeYoutubeEditor(editor) {
  editor?._positionController?.abort();
  editor?.remove();
}

function editYoutube(id){
  const node = find(currentMap, id);
  const nodeEl = document.querySelector(`.node[data-id="${id}"]`);
  if (!nodeEl) return;

  closeYoutubeEditors(); // only one open

  const editor = document.createElement("div");
  editor.className = "youtube-editor";
  editor.dataset.id = id;

  editor.innerHTML = `
    <div class="youtube-editor-header">PDF Notes</div>

    <input type="text"
      class="youtube-input"
      placeholder="Paste PDF notes URL..."
      value="${node.youtube || ""}"
    />

    <div class="youtube-editor-actions">
      <button class="open">↗ Open PDF</button>
      <button class="remove">Remove</button>
      <button class="cancel">Cancel</button>
      <button class="save">Save</button>
    </div>
  `;

  document.body.appendChild(editor);
  positionYoutubeEditor(editor, nodeEl);

  const input = editor.querySelector(".youtube-input");
  input.focus();

  /* BUTTON ACTIONS */

  editor.querySelector(".open").onclick = () => {
    if (input.value.trim()) {
      window.open(input.value.trim(), "_blank");
    }
  };

  editor.querySelector(".remove").onclick = () => {
    if (confirm("Remove PDF notes?")) {
      pushHistory();
      node.youtube = "";
      closeYoutubeEditor(editor);
      render();
    }
  };

  editor.querySelector(".cancel").onclick = () => closeYoutubeEditor(editor);

  editor.querySelector(".save").onclick = () => {
    pushHistory();
    node.youtube = input.value.trim();
    closeYoutubeEditor(editor);
    render();
  };

}

function closeYoutubeEditors(){
  document.querySelectorAll(".youtube-editor").forEach(closeYoutubeEditor);
}

function editViewMap(id) {
  const node = find(currentMap, id);
  const nodeEl = document.querySelector(`.node[data-id="${id}"]`);
  if (!node || !nodeEl) return;

  closeYoutubeEditors(); // reuse same editor overlay style

  const editor = document.createElement("div");
  editor.className = "youtube-editor";
  editor.dataset.id = id;

  editor.innerHTML = `
    <div class="youtube-editor-header">Video Notes</div>

    <input type="text"
      class="youtube-input"
      placeholder="Paste video notes URL..."
      value="${node.viewMap || ""}"
    />

    <div class="youtube-editor-actions">
      <button class="open">▶ Open Video</button>
      ${node.viewMap ? `<button class="remove">Remove</button>` : ""}
      <button class="cancel">Cancel</button>
      <button class="save">Save</button>
    </div>
  `;

  document.body.appendChild(editor);
  positionYoutubeEditor(editor, nodeEl);

  const input = editor.querySelector(".youtube-input");
  input.focus();

  editor.querySelector(".open").onclick = () => {
    if (input.value.trim()) {
      window.open(input.value.trim(), "_blank");
    }
  };

  const removeBtn = editor.querySelector(".remove");
  if (removeBtn) {
    removeBtn.onclick = () => {
      if (confirm("Remove video notes?")) {
        pushHistory();
        node.viewMap = "";
        closeYoutubeEditor(editor);
        render();
      }
    };
  }

  editor.querySelector(".cancel").onclick = () => closeYoutubeEditor(editor);

  editor.querySelector(".save").onclick = () => {
    pushHistory();
    node.viewMap = input.value.trim();
    closeYoutubeEditor(editor);
    render();
  };
}

function openViewMap(id) {
  const node = find(currentMap, id);
  if (!node?.viewMap) return;
  window.open(node.viewMap, "_blank");
}

function toggleNode(id){
  pushHistory();
  find(currentMap, id).collapsed ^= true;
  render().then(() => {
    focusNode(id);
  });
}

function toggleQuizMode(){
  quizMode = !quizMode;

  document.getElementById("quizModeBtn")
    .classList.toggle("active", quizMode);

  document.getElementById("revealQuizBtn")
    .hidden = !quizMode;

  // 🔥 IMPORTANT FIX
  render();   // full redraw (nodes + connectors)
}

function highlightNoteCodeElement(codeElement) {
  const language = normalizeNoteCodeLanguage(codeElement.dataset.language);
  if (language === "plaintext") return;

  const source = codeElement.textContent || "";
  const javaKeywords = new Set("abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while var record sealed permits yield".split(" "));
  const cppKeywords = new Set("alignas alignof and asm auto bitand bitor bool break case catch char class compl concept const constexpr const_cast continue co_await co_return co_yield decltype default delete do double dynamic_cast else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept not nullptr operator or private protected public register reinterpret_cast requires return short signed sizeof static static_assert static_cast struct switch template this thread_local throw true try typedef typeid typename union unsigned using virtual void volatile wchar_t while".split(" "));
  const sqlKeywords = new Set("add all alter and any as asc between by case cast check column constraint create cross current_date current_time current_timestamp database default delete desc distinct drop else end escape except exists fetch from full foreign group having in index inner insert intersect into is join key left like limit not null offset on or order outer primary references right select set table then top trigger union unique update use values view when where with count sum avg min max group_concat lower upper coalesce nullif".split(" "));
  let pattern;
  if (language === "sql") {
    pattern = /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|\\.|[^'\\])*'|"(?:""|\\.|[^"\\])*"|`[^`]*`|\b(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?)(?:[eE][+-]?\d+)?\b|\b[A-Za-z_][\w$]*\b|<=|>=|<>|!=|:=|\|\||[-+*/%<>=(),.;]/g;
  } else if (language === "json") {
    pattern = /"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b|[{}\[\],:]/g;
  } else if (language === "xml") {
    pattern = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/?[A-Za-z_][\w:.-]*|\/?>|[A-Za-z_:][\w:.-]*(?=\s*=)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|&(?:#x[\da-f]+|#\d+|[a-z][\w.-]*);|=/gi;
  } else {
    pattern = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#\s*[A-Za-z_]\w*[^\n]*|@[A-Za-z_]\w*|\b[A-Za-z_$][\w$]*\b|\b(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)[fFdDlL]?\b|==|!=|<=|>=|->|::|&&|\|\||\+\+|--|[{}()[\].,;]|[=+\-*/%<>!&|^~?:]/g;
  }

  const tokens = [];
  let previousIndex = 0;
  let match;
  while ((match = pattern.exec(source))) {
    if (match.index > previousIndex) tokens.push(escapeHtml(source.slice(previousIndex, match.index)));
    const token = match[0];
    let tokenClass = "";
    if (language === "json") {
      if (token.startsWith('"')) {
        tokenClass = /^\s*:/.test(source.slice(pattern.lastIndex)) ? "code-token-key" : "code-token-string";
      } else if (/^(?:true|false|null)$/.test(token)) tokenClass = "code-token-literal";
      else if (/^-?\d/.test(token)) tokenClass = "code-token-number";
      else tokenClass = "code-token-punctuation";
    } else if (language === "xml") {
      if (token.startsWith("<!--") || token.startsWith("<![CDATA[") || token.startsWith("<!DOCTYPE")) tokenClass = "code-token-comment";
      else if (/^<\/?/.test(token) || /^\/?\u003e$/.test(token)) tokenClass = "code-token-tag";
      else if (/^[A-Za-z_:]/.test(token)) tokenClass = "code-token-attribute";
      else if (/^["']/.test(token)) tokenClass = "code-token-string";
      else if (token.startsWith("&")) tokenClass = "code-token-entity";
      else tokenClass = "code-token-punctuation";
    } else if (token.startsWith("//") || token.startsWith("/*") || (language === "sql" && token.startsWith("--"))) tokenClass = "code-token-comment";
    else if (token.startsWith('"') || token.startsWith("'") || (language === "sql" && token.startsWith("`"))) tokenClass = "code-token-string";
    else if (token.startsWith("#")) tokenClass = "code-token-preprocessor";
    else if (token.startsWith("@")) tokenClass = "code-token-annotation";
    else if (/^\d/.test(token)) tokenClass = "code-token-number";
    else if (/^(?:true|false|null|nullptr)$/.test(token)) tokenClass = "code-token-literal";
    else if ((language === "java" ? javaKeywords : language === "sql" ? sqlKeywords : cppKeywords).has(token.toLowerCase())) tokenClass = "code-token-keyword";
    else if (/^[{}()[\].,;]$/.test(token)) tokenClass = "code-token-punctuation";
    else if (/^[=+\-*/%<>!&|^~?:]|^(?:==|!=|<=|>=|->|::|&&|\|\||\+\+|--)$/.test(token)) tokenClass = "code-token-operator";

    const safeToken = escapeHtml(token);
    tokens.push(tokenClass ? `<span class="${tokenClass}">${safeToken}</span>` : safeToken);
    previousIndex = pattern.lastIndex;
  }
  if (previousIndex < source.length) tokens.push(escapeHtml(source.slice(previousIndex)));
  codeElement.innerHTML = tokens.join("");
}

function highlightNoteCodeBlocks(container) {
  container.querySelectorAll("pre > code[data-language]").forEach(highlightNoteCodeElement);
}

function addCodeBlockCopyButtons(container, onCollapseChange = null) {
  highlightNoteCodeBlocks(container);
  container.querySelectorAll("pre").forEach((pre, index) => {
    if (pre.parentElement.classList.contains("note-code-block")) return;

    const wrapper = document.createElement("div");
    wrapper.className = "note-code-block";
    const language = normalizeNoteCodeLanguage(pre.querySelector("code")?.dataset.language);
    if (language !== "plaintext") {
      wrapper.dataset.language = ({ cpp: "C++", java: "Java", sql: "SQL", json: "JSON", xml: "XML" })[language];
    }
    pre.parentNode.insertBefore(wrapper, pre);
    wrapper.appendChild(pre);

    const toggleButton = document.createElement("button");
    toggleButton.className = "note-code-toggle";
    toggleButton.type = "button";
    const startsCollapsed = pre.dataset.collapsed === "true";
    if (startsCollapsed) wrapper.classList.add("is-collapsed");
    toggleButton.textContent = startsCollapsed ? "Expand" : "Collapse";
    toggleButton.title = startsCollapsed ? "Expand code block" : "Collapse code block";
    toggleButton.setAttribute("aria-label", toggleButton.title);
    toggleButton.setAttribute("aria-expanded", String(!startsCollapsed));
    toggleButton.onclick = event => {
      event.stopPropagation();
      const isCollapsed = wrapper.classList.toggle("is-collapsed");
      if (isCollapsed) pre.dataset.collapsed = "true";
      else delete pre.dataset.collapsed;
      toggleButton.textContent = isCollapsed ? "Expand" : "Collapse";
      toggleButton.title = isCollapsed ? "Expand code block" : "Collapse code block";
      toggleButton.setAttribute("aria-label", toggleButton.title);
      toggleButton.setAttribute("aria-expanded", String(!isCollapsed));
      onCollapseChange?.(pre, index, isCollapsed);
    };

    const button = document.createElement("button");
    button.className = "note-code-copy";
    button.type = "button";
    button.textContent = "Copy";
    button.title = "Copy code";
    button.setAttribute("aria-label", "Copy code block");
    button.onclick = async event => {
      event.stopPropagation();
      const code = pre.querySelector("code")?.textContent ?? pre.textContent;
      let copied = false;

      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          copied = true;
        }
      } catch {
        // Fall back for local files and browsers that deny clipboard permissions.
      }

      if (!copied) {
        const temporaryInput = document.createElement("textarea");
        temporaryInput.value = code;
        temporaryInput.setAttribute("readonly", "");
        temporaryInput.setAttribute("aria-hidden", "true");
        temporaryInput.style.position = "fixed";
        temporaryInput.style.left = "-9999px";
        temporaryInput.style.top = "0";
        try {
          document.body.appendChild(temporaryInput);
          temporaryInput.select();
          copied = document.execCommand("copy");
        } catch (error) {
          console.error("Unable to copy code block", error);
        } finally {
          temporaryInput.remove();
        }
      }

      if (!copied) {
        console.error("Unable to copy code block", new Error("Clipboard copy command was rejected."));
        showFlashMessage("Unable to copy code.");
        return;
      }

      button.textContent = "Copied";
      button.classList.add("is-copied");
      button.setAttribute("aria-label", "Code copied");
      showFlashMessage("Code copied.");
      setTimeout(() => {
        if (!button.isConnected) return;
        button.textContent = "Copy";
        button.classList.remove("is-copied");
        button.setAttribute("aria-label", "Copy code block");
      }, 1600);
    };
    wrapper.insertBefore(toggleButton, pre);
    wrapper.insertBefore(button, pre);
  });
}

function startFlashcards(nodeId) {
  const root = find(currentMap, nodeId);
  if (!root) return;
  const cards = [];
  const collectCards = node => {
    if (typeof node.note === "string" && node.note.trim()) {
      const answer = node.note.trim();
      const answerHtml = typeof node.noteHtml === "string" && node.noteHtml
        ? sanitizeNoteHtml(node.noteHtml)
        : APP_CONFIG.features.noteFormatting
          ? renderMarkdown(answer)
          : escapeHtml(answer).replace(/\n/g, "<br>");
      cards.push({ question: node.text || "Untitled node", answerHtml });
    }
    (node.children || []).forEach(collectCards);
  };
  collectCards(root);
  if (!cards.length) {
    showFlashMessage("Add notes to nodes to create flashcards.");
    return;
  }

  const existingOverlay = document.getElementById("flashcardOverlay");
  if (existingOverlay) {
    if (existingOverlay.closeFlashcards) {
      existingOverlay.closeFlashcards();
    } else {
      document.body.style.overflow = existingOverlay.dataset.previousBodyOverflow || "";
      existingOverlay.remove();
    }
  }
  document.getElementById("flashcardModal")?.remove();
  let cardIndex = 0;
  let revealed = false;
  const overlay = document.createElement("div");
  overlay.className = "flashcard-overlay";
  overlay.id = "flashcardOverlay";
  const modal = document.createElement("section");
  modal.className = "flashcard-modal";
  modal.id = "flashcardModal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-labelledby", "flashcardTitle");
  modal.innerHTML = `
    <header class="flashcard-header">
      <div class="flashcard-heading">
        <span class="flashcard-eyebrow"><span aria-hidden="true">✦</span> Flashcard practice</span>
        <h2 id="flashcardTitle"></h2>
      </div>
      <button type="button" class="flashcard-close" data-flashcard-close aria-label="Close flashcards" title="Close (Esc)">✕</button>
    </header>
    <div class="flashcard-progress">
      <div class="flashcard-progress-meta"><span class="flashcard-count" aria-live="polite"></span><span class="flashcard-progress-percent"></span></div>
      <div class="flashcard-progress-track" role="progressbar" aria-label="Flashcard progress" aria-valuemin="0" aria-valuemax="${cards.length}" aria-valuenow="1"><span></span></div>
    </div>
    <div class="flashcard-card" role="button" tabindex="0" aria-expanded="false">
      <span class="flashcard-face-label"><span class="flashcard-face-icon" aria-hidden="true">?</span><span>Question</span></span><strong class="flashcard-question"></strong>
      <div class="flashcard-answer" hidden></div><span class="flashcard-hint">Tap or press Space to reveal the note</span>
    </div>
    <footer class="flashcard-footer">
      <nav class="flashcard-controls" aria-label="Flashcard controls">
        <button type="button" class="flashcard-nav-button" data-flashcard-prev aria-label="Previous card">← <span>Previous</span></button>
        <button type="button" class="flashcard-nav-button" data-flashcard-next aria-label="Next card"><span>Next</span> →</button>
      </nav>
    </footer>
  `;
  modal.querySelector("#flashcardTitle").textContent = root.text || "Mind map";
  overlay.dataset.previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.body.append(overlay, modal);

  const close = () => {
    document.removeEventListener("keydown", onKeyDown);
    document.body.style.overflow = overlay.dataset.previousBodyOverflow || "";
    overlay.remove();
    modal.remove();
  };
  overlay.closeFlashcards = close;
  const cardElement = modal.querySelector(".flashcard-card");
  const renderCard = () => {
    const card = cards[cardIndex];
    modal.querySelector(".flashcard-count").textContent = `Card ${cardIndex + 1} of ${cards.length}`;
    const questionElement = modal.querySelector(".flashcard-question");
    const answerElement = modal.querySelector(".flashcard-answer");
    const progress = modal.querySelector(".flashcard-progress-track");
    const progressPercent = Math.round(((cardIndex + 1) / cards.length) * 100);
    questionElement.textContent = card.question;
    questionElement.hidden = revealed;
    answerElement.innerHTML = card.answerHtml;
    makeNoteChecklistReadOnly(answerElement);
    addCodeBlockCopyButtons(answerElement);
    answerElement.hidden = !revealed;
    const faceLabel = modal.querySelector(".flashcard-face-label");
    faceLabel.querySelector("span:last-child").textContent = revealed ? "Answer" : "Question";
    faceLabel.querySelector(".flashcard-face-icon").textContent = revealed ? "✓" : "?";
    faceLabel.classList.toggle("is-answer", revealed);
    modal.querySelector(".flashcard-hint").hidden = revealed;
    modal.querySelector(".flashcard-progress-percent").textContent = `${progressPercent}%`;
    progress.setAttribute("aria-valuenow", String(cardIndex + 1));
    progress.querySelector("span").style.width = `${progressPercent}%`;
    modal.querySelector("[data-flashcard-prev]").disabled = cardIndex === 0;
    modal.querySelector("[data-flashcard-next]").disabled = cardIndex === cards.length - 1;
    cardElement.setAttribute("aria-expanded", String(revealed));
    cardElement.classList.toggle("is-revealed", revealed);
  };
  const flip = () => {
    revealed = !revealed;
    renderCard();
  };
  const onKeyDown = event => {
    if (event.key === "Escape") close();
    else if (event.code === "Space" && event.target.tagName !== "BUTTON") {
      event.preventDefault();
      flip();
    } else if (event.key === "ArrowRight" && cardIndex < cards.length - 1) {
      cardIndex++;
      revealed = false;
      renderCard();
    } else if (event.key === "ArrowLeft" && cardIndex > 0) {
      cardIndex--;
      revealed = false;
      renderCard();
    }
  };
  modal.querySelector("[data-flashcard-close]").onclick = close;
  cardElement.onclick = event => {
    if (!event.target.closest(".note-code-copy")) flip();
  };
  cardElement.onkeydown = event => {
    if (event.target === cardElement && event.key === "Enter") {
      event.preventDefault();
      flip();
    }
  };
  modal.querySelector("[data-flashcard-prev]").onclick = () => {
    if (cardIndex > 0) cardIndex--;
    revealed = false;
    renderCard();
  };
  modal.querySelector("[data-flashcard-next]").onclick = () => {
    if (cardIndex < cards.length - 1) cardIndex++;
    revealed = false;
    renderCard();
  };
  document.addEventListener("keydown", onKeyDown);
  renderCard();
  cardElement.focus();
}

function revealQuizNode(id) {
  if (!quizMode || quizRevealed.has(id)) return;

  quizRevealed.add(id);
  render().then(() => {
    focusNode(id);
  });
}

function revealAllQuizAnswers(){
  quizMode = false;

  document.getElementById("quizModeBtn").classList.remove("active");
  document.getElementById("revealQuizBtn").hidden = true;

  render();   // 🔥 redraw again
}

function expandBranch(node) {
  node.collapsed = false;
  node.children.forEach(expandBranch);
}

function expandAllChildren(id) {
  const node = find(currentMap, id);
  if (!node || !node.children.length) return;

  pushHistory();
  expandBranch(node);
  render().then(() => {
    focusNode(id);
  });
}

function focusNode(id){
  const el = [...document.querySelectorAll(".node[data-id]")].find(node => node.dataset.id === id);
  if(!el) return;

  el.scrollIntoView({
    behavior: "smooth",
    block: "center",
    inline: "center"
  });
}

function deleteNode(id){
  if(id===currentMap.id) return alert("Root cannot be deleted");
  if(!confirm("Delete node?")) return;
  pushHistory(); removeNode(currentMap,id); render();
}

/* ================= LAYOUT ================= */
const NODE_H=36, GAP_X=220, GAP_Y=24;

function computeH(n){
  const h = n._realH || 44; // fallback
  if(n.collapsed || !n.children.length){
    n._h = h;
    return n._h;
  }
  let total = 0;
  n.children.forEach(c => total += computeH(c) + GAP_Y);
  n._h = Math.max(total - GAP_Y, h);
  return n._h;
}


const MIN_GAP_X = 120;     // minimum horizontal gap
const GAP_FACTOR = 0.6;   // gap grows with node width

function layout(n, x, y) {
  n._x = x;
  n._y = y;

  if (n.collapsed) return;

  let cy = y - n._h / 2;

  const parentWidth = n._realW || 120;
  const dynamicGapX = Math.max(
    MIN_GAP_X,
    parentWidth * GAP_FACTOR
  );

  n.children.forEach(c => {
    const childX = x + parentWidth + dynamicGapX;
    layout(c, childX, cy + c._h / 2);
    cy += c._h + GAP_Y;
  });
}


function resize(n){
  const canvasEl = document.getElementById("canvas");
  const svgEl = document.getElementById("svg");
  if (!canvasEl || !svgEl || !n) return;

  let mx=0,my=0;
  (function w(n){
    const x = Number.isFinite(n._x) ? n._x : 80;
    const y = Number.isFinite(n._y) ? n._y : 40;
    mx=Math.max(mx,x+320);
    my=Math.max(my,y+160);
    (n.children || []).forEach(w);
  })(n);

  mx = Math.max(mx, canvasEl.clientWidth, window.innerWidth);
  my = Math.max(my, canvasEl.clientHeight);

  svgEl.setAttribute("width",mx);
  svgEl.setAttribute("height",my);
}

/* ================= RENDER ================= */
function renderTree() {
  document.querySelectorAll(".node, .connector-toggle").forEach(el => el.remove());
  svg.innerHTML = "";

  activeRenderTree =
    pyqFilters.size === 0
      ? currentMap
      : filterTree(currentMap);

  if (!activeRenderTree) return;

  // 🔥 STEP 1: TEMP DRAW (for measuring)
  computeH(activeRenderTree);
  layout(activeRenderTree, 80, activeRenderTree._h / 2 + 40);
  draw(activeRenderTree, 0, false);

  // 🔥 STEP 2: MEASURE REAL SIZE
  measureNodes();

  // 🔥 STEP 3: CLEAR & REDRAW CORRECTLY
  document.querySelectorAll(".node, .connector-toggle").forEach(el => el.remove());
  svg.innerHTML = "";

  computeH(activeRenderTree);
  layout(activeRenderTree, 80, activeRenderTree._h / 2 + 40);
  draw(activeRenderTree, 0);
}

async function render(){
  renderTree();
  renderDynamicFilters();

  positionToggles();
  resize(currentMap);

  await saveMap(activeId,currentMap.text,currentMap);

  const btn = document.getElementById("toggleAllBtn");
  if (btn) {
    btn.classList.toggle("expand", allCollapsed);
  }

  const quizBtn = document.getElementById("quizModeBtn");
  if (quizBtn) {
    quizBtn.style.display = APP_CONFIG.features.quizMode ? "" : "none";
    quizBtn.textContent = quizMode ? "🧠 Exit Quiz" : "🧠 Quiz Mode";
    quizBtn.classList.toggle("active", quizMode);
  }

  const revealBtn = document.getElementById("revealQuizBtn");
  if (revealBtn) {
    revealBtn.hidden = !quizMode || !APP_CONFIG.features.quizMode;
  }

  const searchBox = document.querySelector(".search-box");
  if (searchBox) {
    searchBox.style.display = APP_CONFIG.features.search ? "flex" : "none";
  }
  const flashcardsBtn = document.getElementById("flashcardsBtn");
  if (flashcardsBtn) {
    flashcardsBtn.style.display = APP_CONFIG.features.notes ? "" : "none";
  }

  const filterBtn = document.getElementById("filterBtn");
  if (filterBtn) {
    filterBtn.style.display = APP_CONFIG.features.pyq ? "" : "none";
  }
  const mobileFilterBtn = document.querySelector(".mobile-filter-toggle");
  if (mobileFilterBtn) {
    mobileFilterBtn.style.display = APP_CONFIG.features.pyq ? "" : "none";
  }

  const exportPngBtn = document.getElementById("exportPngBtn");
  if (exportPngBtn) {
    exportPngBtn.style.display = APP_CONFIG.features.exportImage ? "" : "none";
  }

  const exportPdfBtn = document.getElementById("exportPdfBtn");
  if (exportPdfBtn) {
    exportPdfBtn.style.display = APP_CONFIG.features.exportPDF ? "" : "none";
  }

  const genAiTestBtn = document.getElementById("genAiTestBtn");
  if (genAiTestBtn) {
    genAiTestBtn.style.display = isAdmin ? "inline-block" : "none";
  }

  updateSearchIndicator(); // ✅ add here
}

function renderExamBadge(node) {
if (!APP_CONFIG.features.pyq || !node.examHistory?.some(e => e.exam)) return "";
  const exams = node.examHistory;

  const format = (e) => {
    return e.year ? `${e.exam} ${e.year}` : e.exam;
  };

  // ✅ ALWAYS clickable for everyone
  const clickHandler = `onclick="event.stopPropagation(); viewExamHistory('${node.id}')"`;


  // ✅ 1 or 2 → comma
  if (exams.length <= 2) {
    const text = exams.map(format).join(", ");

    return `
      <div class="exam-badge-group">
        <div class="exam-badge" ${clickHandler}>
          ${text}
        </div>
      </div>
    `;
  }

  // ✅ >2 → count
  return `
    <div class="exam-badge-group">
      <div class="exam-badge count-badge" ${clickHandler}>
        ${exams.length} PYQ
      </div>
    </div>
  `;
}

function getNodeQuizzes(node) {
  if (!node) return [];

  const quizzes = Array.isArray(node.aiQuizzes)
    ? node.aiQuizzes.filter(quiz => quiz && Array.isArray(quiz.questions))
    : [];

  if (node.aiQuiz && Array.isArray(node.aiQuiz.questions)) {
    const legacyId = node.aiQuiz.id || "legacy";
    if (!quizzes.some(quiz => (quiz.id || "legacy") === legacyId)) {
      quizzes.unshift({ ...node.aiQuiz, id: legacyId });
    }
  }

  return quizzes;
}

function findNodeQuiz(node, quizId) {
  const quizzes = getNodeQuizzes(node);
  if (!quizzes.length) return null;
  if (!quizId) return quizzes[0];
  return quizzes.find(quiz => (quiz.id || "legacy") === quizId) || null;
}

function updateNodeQuiz(node, quizId, updater) {
  if (!node) return false;
  const targetId = quizId || "legacy";

  if (node.aiQuiz && (node.aiQuiz.id || "legacy") === targetId) {
    updater(node.aiQuiz);
    return true;
  }

  if (Array.isArray(node.aiQuizzes)) {
    const quiz = node.aiQuizzes.find(item => (item.id || "") === targetId);
    if (quiz) {
      updater(quiz);
      return true;
    }
  }

  return false;
}

function deleteNodeQuiz(node, quizId) {
  if (!node) return false;
  const targetId = quizId || "legacy";

  if (targetId === "legacy" || (node.aiQuiz && (node.aiQuiz.id || "legacy") === targetId)) {
    delete node.aiQuiz;
    return true;
  }

  if (Array.isArray(node.aiQuizzes)) {
    const originalLength = node.aiQuizzes.length;
    node.aiQuizzes = node.aiQuizzes.filter(quiz => (quiz.id || "") !== targetId);
    const deleted = node.aiQuizzes.length !== originalLength;
    if (!node.aiQuizzes.length) delete node.aiQuizzes;
    return deleted;
  }

  return false;
}

function toggleNodeQuizMenu(event, nodeId) {
  event.stopPropagation();
  document.querySelectorAll(".node-quiz-menu").forEach(menu => menu.remove());

  const node = find(currentMap, nodeId);
  const quizzes = getNodeQuizzes(node);
  if (!node || !quizzes.length) return;

  if (quizzes.length === 1) {
    startNodeQuiz(nodeId, quizzes[0].id || "legacy");
    return;
  }

  const badge = event.currentTarget;
  const canvasEl = document.getElementById("canvas");
  const rect = badge.getBoundingClientRect();
  const canvasRect = canvasEl.getBoundingClientRect();
  const menu = document.createElement("div");
  menu.className = "node-quiz-menu";
  menu.innerHTML = quizzes.map((quiz, index) => {
    const id = escapeHtml(quiz.id || (index === 0 && node.aiQuiz ? "legacy" : ""));
    const title = escapeHtml(quiz.quizName || `${node.text || "Node"} - Quiz ${index + 1}`);
    return `<button type="button" data-quiz-id="${id}">${title}</button>`;
  }).join("");

  canvasEl.appendChild(menu);
  menu.style.left = (rect.left - canvasRect.left + canvasEl.scrollLeft) + "px";
  menu.style.top = (rect.bottom - canvasRect.top + canvasEl.scrollTop + 4) + "px";

  menu.querySelectorAll("button").forEach(button => {
    button.onclick = e => {
      e.stopPropagation();
      menu.remove();
      startNodeQuiz(nodeId, button.dataset.quizId);
    };
  });
}

function renderQuizBadge(node) {
  const quizzes = getNodeQuizzes(node);
  if (!quizzes.length) return "";

  const clickHandler = quizzes.length === 1
    ? `onclick="event.stopPropagation(); startNodeQuiz('${node.id}', '${escapeHtml(quizzes[0].id || "legacy")}')"`
    : `onclick="toggleNodeQuizMenu(event, '${node.id}')"`;
  const title = quizzes.length === 1
    ? `Start quiz: ${escapeHtml(quizzes[0].quizName || (node.text ? node.text + ' - Quiz' : 'Quiz'))}`
    : `${quizzes.length} saved quizzes`;

  return `
    <div class="quiz-badge-group">
      <div class="quiz-badge" ${clickHandler} title="${title}">
        🧠 Quiz${quizzes.length > 1 ? ' <span class="quiz-badge-dropdown" aria-hidden="true">▾</span>' : ""}
      </div>
    </div>
  `;
}

function draw(n, depth, drawConnectors = true){
const el = document.createElement("div");
const studyTodoDate = studyTodoDates.get(n.id);
const hiddenInQuiz = isNodeHiddenInQuiz(n);
const nodeLabel = hiddenInQuiz ? "?" : n.text;
const masteryStatus = getNodeMastery(n.id);
const hasExplanation = Boolean(n.youtube);
const hasViewMap = Boolean(n.viewMap);

el.className =
  "node" +
  (n.important ? " important" : "") +
  (n.note ? " has-note" : "") +
  (hiddenInQuiz ? " quiz-hidden" : "") +
  (nodeMatchesSearch(n) ? " search-hit" : "") +
  (searchResults[searchIndex] === n.id ? " active-hit" : "");


if (focusedNodeId && !isInFocusedPath(n, focusedNodeId)) {
  el.classList.add("faded");
} else {
  el.classList.remove("faded");
}

  el.style.left = n._x + "px";
  el.style.top = (n._y - NODE_H / 2) + "px";
  el.style.setProperty("--node-color", nodeColor(depth));
  el.dataset.id = n.id;
  el.dataset.depth = depth;

  /* ================= DRAG ================= */
  el.draggable = n.id !== currentMap.id; // root locked

  el.ondragstart = e => {
    dragNodeId = n.id;
    el.classList.add("dragging");
    e.dataTransfer.setData("text/plain", n.id);
  };

  el.ondragend = () => {
    dragNodeId = null;
    el.classList.remove("dragging");
  };

el.ondragover = e => {
  e.preventDefault();
  const rect = el.getBoundingClientRect();
  const y = e.clientY - rect.top;

  el.classList.remove("drop-before", "drop-after", "drop-child");

  if (y < rect.height * 0.25) {
    el.classList.add("drop-before");
  } else if (y > rect.height * 0.75) {
    el.classList.add("drop-after");
  } else {
    el.classList.add("drop-child");
  }
};

  el.ondragleave = () => {
    el.classList.remove("drop-before", "drop-after");
  };

  el.ondrop = e => {
    e.preventDefault();
    el.classList.remove("drop-before", "drop-after");
    handleDrop(n.id, e.clientY);
  };
  /* ======================================== */

  const h = document.createElement("div");
  h.className = "node-header";

h.innerHTML = `
  <div class="node-body">
    <div class="node-body">
      <span class="node-text"></span>
      ${APP_CONFIG.features.mastery && masteryStatus !== "not-started" ? `<span class="node-mastery-badge mastery-${masteryStatus}" title="Mastery: ${masteryStatus === "mastered" ? "Mastered" : "Learning"}">${masteryStatus === "mastered" ? "✓ Mastered" : "◐ Learning"}</span>` : ""}
      ${renderExamBadge(n)}${renderQuizBadge(n)}
    </div>
  </div>
  <button class="menu-btn${quizMode ? " quiz-disabled" : ""}">⋮</button>
`;
h.querySelector(".node-text").textContent = nodeLabel;

  const m = document.createElement("div");
  m.className = "menu";

  m.innerHTML = `
  <button onclick="addChild('${n.id}')">➕ Add</button>
  <button onclick="editNode('${n.id}')">✏️ Edit</button>
  ${n.id !== currentMap.id ? `<button onclick="deleteNode('${n.id}')">🗑️ Delete</button>` : ""}
  ${isAdmin && n.id !== currentMap.id ? `<button onclick="copyNodeToMap('${n.id}')">📄 Copy to</button>` : ""}
  <button onclick="expandAllChildren('${n.id}')">🌿 Expand branch</button>
  ${APP_CONFIG.features.importantMarker ? `<button onclick="toggleImportant('${n.id}')">${n.important ? "⭐ Remove Important" : "⭐ Mark Important"}</button>` : ""}
  ${APP_CONFIG.features.focusMode ? `<button onclick="toggleFocus('${n.id}')">${focusedNodeId === n.id ? "🎯 Exit focus" : "🎯 Focus"}</button>` : ""}
  ${APP_CONFIG.features.notes ? `<button onclick="editNote('${n.id}')">📝 Add note</button>` : ""}
  ${APP_CONFIG.features.notes ? `<button onclick="startFlashcards('${n.id}')">🃏 Flashcards revision</button>` : ""}
  ${APP_CONFIG.features.mastery ? `<button onclick="cycleNodeMastery('${n.id}')">🎓 Mastery: ${masteryStatus === "mastered" ? "Mastered" : masteryStatus === "learning" ? "Learning" : "Not started"}</button>` : ""}
  ${APP_CONFIG.features.studyDashboard ? `<button onclick="addStudyTodo('${n.id}')">${studyTodoDate ? `✅ Todo: ${studyTodoDate}` : "📌 Add Study Todo"}</button>` : ""}
  ${isAdmin ? `<button onclick="openQuizSettingsModal('${n.id}')">🤖 Generate AI Quiz</button>` : ""}
${(isAdmin && APP_CONFIG.features.pyq) ? `
<button onclick="editExamHistory('${n.id}')">
📚 Add PYQ</button>
` : ""}
${APP_CONFIG.features.youtube ? (isAdmin 
  ? `
    <button onclick="editYoutube('${n.id}')">
      ${n.youtube ? "📄 Edit PDF Notes" : "➕ Add PDF Notes"}
    </button>
  `
  : (n.youtube 
      ? `
        <button onclick="openYoutube('${n.id}')">
          📄 PDF Notes
        </button>
      `
      : ""
    )) : ""}
  ${isAdmin 
    ? `
      <button onclick="editViewMap('${n.id}')">
        ${n.viewMap ? "🎥 Edit Video Notes" : "➕ Add Video Notes"}
      </button>
    `
    : (n.viewMap 
        ? `
          <button onclick="openViewMap('${n.id}')">
            🎥 Video Notes
          </button>
        `
        : ""
      )
  }
  `;

  const menuBtn = h.querySelector("button");
  if (quizMode) {
    menuBtn.disabled = true;
    m.remove();
  } else {
    menuBtn.onclick = e => {
      e.stopPropagation();
      closeMenus();
      if (m.style.display === "block") {
        m.style.display = "none";
      } else {
        m.style.display = "block";
        el.classList.add("menu-open");
      }
    };
  }

  el.onclick = e => {
    e.stopPropagation();
    if (hiddenInQuiz) {
      revealQuizNode(n.id);
      return;
    }
    closeMenus();
  };

  el.append(h, m);

if (hasExplanation || hasViewMap) {
  if (hasExplanation) {
    const linkIcon = document.createElement("button");
    linkIcon.className = "node-attachment-icon node-link-icon";
    if (hasViewMap) linkIcon.classList.add("node-link-icon-paired");
    linkIcon.type = "button";
    linkIcon.setAttribute("aria-label", "Open PDF notes");
    linkIcon.title = "PDF notes";
    linkIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6"></path><path d="M20 4 11 13"></path><path d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"></path></svg>';
    linkIcon.onclick = (event) => {
      event.stopPropagation();
      openYoutube(n.id);
    };
    el.appendChild(linkIcon);
  }

  if (hasViewMap) {
    const mapIcon = document.createElement("button");
    mapIcon.className = "node-attachment-icon node-map-icon";
    mapIcon.type = "button";
    mapIcon.setAttribute("aria-label", "Open video notes");
    mapIcon.title = "Video notes";
    mapIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2"></rect><path d="m16 10 5-3v10l-5-3z"></path></svg>';
    mapIcon.onclick = (event) => {
      event.stopPropagation();
      openViewMap(n.id);
    };
    el.appendChild(mapIcon);
  }
}

if (APP_CONFIG.features.notes && n.note && !hiddenInQuiz) {
  const noteIcon = document.createElement("button");
  noteIcon.className = "note-icon";
  noteIcon.type = "button";
  noteIcon.setAttribute("aria-label", `View note for ${n.text || "node"}`);
  noteIcon.title = "View note";
  noteIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"></path><path d="M14 3.75v4h4"></path><path d="M8.5 12h7M8.5 15.5h7"></path></svg>';

  noteIcon.onclick = (e) => {
    e.stopPropagation();
    openNoteViewer(n.id);
  };

  el.appendChild(noteIcon);
}

function openNoteViewer(id){
  const node = find(activeRenderTree, id);
  const nodeEl = document.querySelector(`.node[data-id="${id}"]`);
  if (!nodeEl) return;

  closeNoteViewers();

  const overlay = document.createElement("dialog");
  overlay.className = "note-viewer-backdrop";
  overlay.setAttribute("aria-label", node.text || "Note");
  overlay.style.cssText = "position:fixed;inset:0;display:flex;box-sizing:border-box;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;";

  const viewer = document.createElement("div");
  viewer.className = "note-viewer";
  viewer.tabIndex = -1;

  const noteText = node.note || "No note";
  const noteHtml = typeof node.noteHtml === "string" && node.noteHtml
    ? sanitizeNoteHtml(node.noteHtml)
    : APP_CONFIG.features.noteFormatting
      ? renderMarkdown(noteText)
      : escapeHtml(noteText).replace(/\n/g, "<br>");
  const safeTitle = escapeHtml(node.text || "");

  viewer.innerHTML = `
    <div class="note-viewer-header">
      <div class="note-viewer-heading">
        <span class="note-viewer-title">${safeTitle || "Untitled node"}</span>
      </div>
      <div class="note-viewer-actions">
        <button class="edit-note note-viewer-icon-button note-viewer-action-button" type="button" title="Edit note" aria-label="Edit note">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"></path></svg>
        </button>
        <button class="note-search-toggle note-viewer-icon-button note-viewer-action-button" type="button" title="Search this note" aria-label="Search this note">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.3"></circle><path d="m15.5 15.5 4.2 4.2"></path></svg>
        </button>
        <div class="note-viewer-search" role="search" hidden>
          <input type="search" class="note-viewer-search-input" placeholder="Find in this note…" aria-label="Search this note" minlength="3">
          <span class="note-viewer-search-status" aria-live="polite">0/0</span>
          <button class="note-viewer-search-prev" type="button" title="Previous match" aria-label="Previous match">▲</button>
          <button class="note-viewer-search-next" type="button" title="Next match" aria-label="Next match">▼</button>
        </div>
        <button class="copy note-viewer-icon-button note-viewer-action-button" type="button" title="Copy note" aria-label="Copy note">
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"></path></svg>
        </button>
        <button class="close note-viewer-icon-button note-viewer-action-button" type="button" title="Close note" aria-label="Close note">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"></path></svg>
        </button>
      </div>
    </div>
    <div class="note-viewer-body">${searchQuery ? highlightRenderedHtml(noteHtml, searchQuery) : noteHtml}</div>
  `;

  overlay.appendChild(viewer);
  overlay.dataset.previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  document.body.appendChild(overlay);
  overlay.showModal();

  const searchInput = viewer.querySelector(".note-viewer-search-input");
  const searchStatus = viewer.querySelector(".note-viewer-search-status");
  const noteBody = viewer.querySelector(".note-viewer-body");
  makeNoteChecklistReadOnly(noteBody);
  const persistCodeCollapse = async (_pre, codeIndex, collapsed) => {
    const currentNode = find(currentMap, id) || node;
    if (!currentNode) return;
    const sourceHtml = typeof currentNode.noteHtml === "string" && currentNode.noteHtml
      ? currentNode.noteHtml
      : noteHtml;
    const holder = document.createElement("div");
    holder.innerHTML = sanitizeNoteHtml(sourceHtml);
    const savedPre = holder.querySelectorAll("pre")[codeIndex];
    if (!savedPre) return;
    if (collapsed) savedPre.setAttribute("data-collapsed", "true");
    else savedPre.removeAttribute("data-collapsed");
    currentNode.noteHtml = sanitizeNoteHtml(holder.innerHTML);
    try {
      await saveMap(activeId, currentMap.text, currentMap);
    } catch (error) {
      console.error("Unable to save code block display state", error);
      showFlashMessage("Unable to save code block display state.");
    }
  };
  addCodeBlockCopyButtons(noteBody, persistCodeCollapse);
  let noteSearchMatches = [];
  let noteSearchIndex = -1;

  const updateNoteSearchIndicator = () => {
    searchStatus.textContent =
      `${noteSearchIndex >= 0 ? noteSearchIndex + 1 : 0}/${noteSearchMatches.length}`;
  };

  const selectNoteSearchMatch = (index) => {
    if (!noteSearchMatches.length) return;
    noteSearchMatches[noteSearchIndex]?.classList.remove("search-match-active");
    noteSearchIndex = (index + noteSearchMatches.length) % noteSearchMatches.length;
    const activeMatch = noteSearchMatches[noteSearchIndex];
    activeMatch.classList.add("search-match-active");
    activeMatch.scrollIntoView({ block: "nearest" });
    updateNoteSearchIndicator();
  };

  const runNoteSearch = () => {
    const query = searchInput.value.trim();
    noteBody.innerHTML = query.length >= 3
      ? highlightRenderedHtml(noteHtml, query)
      : noteHtml;
    makeNoteChecklistReadOnly(noteBody);
    addCodeBlockCopyButtons(noteBody, persistCodeCollapse);
    noteSearchMatches = Array.from(noteBody.querySelectorAll(".search-match"));
    noteSearchIndex = noteSearchMatches.length ? 0 : -1;
    if (noteSearchIndex >= 0) {
      noteSearchMatches[noteSearchIndex].classList.add("search-match-active");
      noteSearchMatches[noteSearchIndex].scrollIntoView({ block: "nearest" });
    }
    updateNoteSearchIndicator();
  };

  viewer.querySelector(".note-search-toggle").onclick = () => {
    const searchBar = viewer.querySelector(".note-viewer-search");
    searchBar.hidden = false;
    viewer.querySelector(".note-search-toggle").hidden = true;
    searchInput.value = searchQuery;
    searchInput.focus();
    runNoteSearch();
  };

  searchInput.oninput = runNoteSearch;
  searchInput.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      selectNoteSearchMatch(noteSearchIndex + (e.shiftKey ? -1 : 1));
    }
  };
  viewer.querySelector(".note-viewer-search-prev").onclick = () =>
    selectNoteSearchMatch(noteSearchIndex - 1);
  viewer.querySelector(".note-viewer-search-next").onclick = () =>
    selectNoteSearchMatch(noteSearchIndex + 1);

  viewer.querySelector(".edit-note").onclick = () => {
    closeNoteViewers();
    editNote(id, () => openNoteViewer(id));
  };

  viewer.querySelector(".close").focus();
  overlay.onclick = (event) => {
    if (event.target === overlay) closeNoteViewers();
  };
  overlay.oncancel = (event) => {
    event.preventDefault();
    closeNoteViewers();
  };
  viewer.onkeydown = (event) => {
    if (event.key === "Escape") closeNoteViewers();
  };

  viewer.querySelector(".copy").onclick = async (e) => {
    const btn = e.currentTarget;
    const noteToCopy = node.note || "";
    let copied = false;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(noteToCopy);
        copied = true;
      }
    } catch {
      // Fall back for local files and browsers that deny clipboard permissions.
    }

    if (!copied) {
      const temporaryInput = document.createElement("textarea");
      temporaryInput.value = noteToCopy;
      temporaryInput.setAttribute("readonly", "");
      temporaryInput.setAttribute("aria-hidden", "true");
      temporaryInput.style.position = "fixed";
      temporaryInput.style.left = "-9999px";
      temporaryInput.style.top = "0";
      let fallbackError;
      try {
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        copied = document.execCommand("copy");
      } catch (error) {
        fallbackError = error;
      } finally {
        temporaryInput.remove();
      }
      if (!copied) {
        console.error("Unable to copy note", fallbackError || new Error("Clipboard copy command was rejected."));
        showFlashMessage("Unable to copy note.");
        return;
      }
    }

    const icon = btn.querySelector("svg");
    const previousIcon = icon.innerHTML;
    icon.innerHTML = '<path d="m5 12 4 4L19 6"></path>';
    btn.classList.add("is-copied");
    btn.setAttribute("aria-label", "Note copied");
    btn.title = "Note copied";
    showFlashMessage("Note copied.");
    setTimeout(() => {
      if (!btn.isConnected) return;
      icon.innerHTML = previousIcon;
      btn.classList.remove("is-copied");
      btn.setAttribute("aria-label", "Copy note");
      btn.title = "Copy note";
    }, 1800);
  };

  viewer.querySelector(".close").onclick = closeNoteViewers;
}


function closeNoteViewers(){
  document.querySelectorAll(".note-viewer-backdrop").forEach(overlay => {
    document.body.style.overflow = overlay.dataset.previousBodyOverflow || "";
    if (overlay.open) overlay.close();
    overlay.remove();
  });
}


  canvas.appendChild(el);

  /* ===== Toggle ===== */
  if (n.children.length && n._realW) {
    const toggle = document.createElement("div");
    toggle.className = "connector-toggle";
    toggle.setAttribute("role", "button");
    toggle.tabIndex = 0;
    toggle.setAttribute("aria-expanded", String(!n.collapsed));
    toggle.setAttribute("aria-label", `${n.collapsed ? "Expand" : "Collapse"} ${n.children.length} child nodes`);
    toggle.title = `${n.collapsed ? "Expand" : "Collapse"} ${n.children.length} child nodes`;
    toggle.innerHTML = `<span class="connector-toggle-arrow" aria-hidden="true">${n.collapsed ? ">" : "<"}</span><span class="connector-toggle-count">${n.children.length}</span>`;

    toggle.style.left = (n._x + n._realW + 8) + "px";
    toggle.dataset.id = n.id;
    toggle.style.top = (n._y - 12) + "px";


    toggle.onclick = e => {
      e.stopPropagation();
      toggleNode(n.id);
    };
    toggle.onkeydown = e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      e.stopPropagation();
      toggleNode(n.id);
    };

    canvas.appendChild(toggle);
  }

  if (n.collapsed) return;

  n.children.forEach(c => {
    if (drawConnectors) {
      drawLine(
        n._x + n._realW,
        n._y,
        c._x,
        c._y,
        depth + 1
      );
    }
    draw(c, depth + 1, drawConnectors);
  });
}

function positionToggles() {
  document.querySelectorAll(".connector-toggle").forEach(toggle => {
    const id = toggle.dataset.id;
    const node = find(activeRenderTree, id); // 🔥 FIX

    if (!node) return;

    const GAP = 16;

    toggle.style.left =
      (node._x + (node._realW || 120) + GAP) + "px";

    toggle.style.top =
      (node._y - 12) + "px";
  });
}

function handleDrop(targetId, mouseY) {
  if (!dragNodeId || dragNodeId === targetId) return;

  const dragged = find(currentMap, dragNodeId);
  const target = find(currentMap, targetId);
  if (!dragged || !target) return;

  // ❌ Prevent circular nesting
  if (isDescendant(dragged, targetId)) {
    alert("Cannot move a node inside its own child.");
    return;
  }

  pushHistory();

  const sourceParent = findParent(currentMap, dragNodeId);
  const targetParent = findParent(currentMap, targetId);

  const sourceSiblings = sourceParent ? sourceParent.children : currentMap.children;
  const targetSiblings = targetParent ? targetParent.children : currentMap.children;

  // Remove dragged from old location
  const fromIndex = sourceSiblings.findIndex(c => c.id === dragNodeId);
  if (fromIndex === -1) return;
  sourceSiblings.splice(fromIndex, 1);

  const targetEl = document.querySelector(`[data-id="${targetId}"]`);
  const rect = targetEl.getBoundingClientRect();

  const relativeY = mouseY - rect.top;
  const height = rect.height;

  const isTop = relativeY < height * 0.25;
  const isBottom = relativeY > height * 0.75;
  const isMiddle = !isTop && !isBottom;

  // 🎯 DROP AS CHILD (MIDDLE ZONE)
  if (isMiddle) {
    target.children.push(dragged);
    target.collapsed = false; // auto-expand
    render();
    return;
  }

  // 🔁 REORDER (TOP / BOTTOM)
  const targetIndex = targetSiblings.findIndex(c => c.id === targetId);
  if (targetIndex === -1) return;

  const insertIndex = isTop ? targetIndex : targetIndex + 1;
  targetSiblings.splice(insertIndex, 0, dragged);

  render();
}

/* ================= SVG ================= */
function drawLine(x1,y1,x2,y2,level){
  const p=document.createElementNS("http://www.w3.org/2000/svg","path");
  p.setAttribute("d",`M${x1} ${y1} C ${x1+60} ${y1}, ${x2-60} ${y2}, ${x2} ${y2}`);
  p.style.stroke=connectorColor(level);
  p.setAttribute("stroke-width","1.5");
  p.setAttribute("stroke-linecap","round");
  p.dataset.level=String(level);
  p.setAttribute("fill","none");
  svg.appendChild(p);
}


function openYoutube(id){
  const node = find(activeRenderTree, id);

  if (node.youtube) {
    window.open(node.youtube, "_blank");
  }
}

/* ================= EXPORT ================= */
function exportJSON(){
  showFlashMessage("⬇️ Exporting JSON...");

  // Deep clone to ensure we serialize current state only
  const exportData = JSON.parse(JSON.stringify(currentMap));

  // Check whether any node in the map has an attached AI quiz
  function hasAnyNodeQuiz(node) {
    if (!node) return false;
    if (node.aiQuiz || (Array.isArray(node.aiQuizzes) && node.aiQuizzes.length)) return true;
    return (node.children || []).some(hasAnyNodeQuiz);
  }

  const hasQuiz = hasAnyNodeQuiz(exportData);

  const filenameBase = `${safeName(currentMap.text)}_${istFilenameTimestamp()}`;
  const filename = hasQuiz ? `${filenameBase}_with_quiz.json` : `${filenameBase}.json`;

  const b=new Blob([JSON.stringify(exportData,null,2)],{type:"application/json"});
  const a=document.createElement("a");
  a.href=URL.createObjectURL(b);
  a.download=filename;
  a.click();
}

async function exportStudyDashboard() {
  const progress = await loadStudyProgress();
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    dashboard: progress
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `mindmap-gurukul-dashboard-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  showFlashMessage("✅ Dashboard exported");
}

async function importStudyDashboard(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const raw = JSON.parse(await file.text());
    const data = raw && raw.dashboard ? raw.dashboard : raw;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("Invalid dashboard backup file.");
    }

    const progress = emptyStudyProgress();
    progress.attempts = Array.isArray(data.attempts) ? data.attempts : [];
    progress.reviewItems = data.reviewItems && typeof data.reviewItems === "object" && !Array.isArray(data.reviewItems)
      ? data.reviewItems
      : {};
    progress.todos = Array.isArray(data.todos) ? data.todos : [];
    progress.reviewHistory = Array.isArray(data.reviewHistory) ? data.reviewHistory : [];
    progress.dailyGoals = data.dailyGoals && typeof data.dailyGoals === "object" && !Array.isArray(data.dailyGoals)
      ? data.dailyGoals
      : {};
    progress.mastery = normalizeNodeMasteryData(data.mastery);

    await saveStudyProgress(progress);
    masteryByMap = progress.mastery;
    studyTodoDates.clear();
    progress.todos.forEach(todo => {
      if (todo.nodeId && todo.date) studyTodoDates.set(todo.nodeId, todo.date);
    });
    closeProgressDashboard();
    showFlashMessage("✅ Dashboard imported");
    openProgressDashboard();
  } catch (error) {
    alert(error.message || "Invalid dashboard backup file.");
  } finally {
    event.target.value = "";
  }
}

async function exportAllMaps() {
  showFlashMessage("📦 Exporting all maps...");

  const savedMaps = await listMaps();
  const maps = await Promise.all(savedMaps.map(async ({ id, name }) => {
    const data = await loadMap(id);
    return {
      id,
      name: name || (data && data.text) || 'Untitled Map',
      data: data || { id, text: name || 'Untitled Map', children: [] }
    };
  }));

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    maps,
  };

  const fileName = `mindmap-gurukul-all-maps-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const b = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = fileName;
  a.click();
  showFlashMessage("✅ All maps exported");
}

async function importAllMaps(e){
  const f = e.target.files[0];
  if(!f) return;

  const r = new FileReader();
  r.onload = async () => {
    try {
      const raw = JSON.parse(r.result);
      const bundle = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.maps) ? raw.maps : [raw]);

      if (!bundle.length) {
        throw new Error("No mind maps found in this file.");
      }

      const existingMaps = await listMaps();
      const importedIds = [];
      let created = 0;
      let skipped = 0;

      for (const item of bundle) {
        const mapData = item && item.data ? item.data : item;
        if (!mapData || !mapData.text) continue;

        const name = String(mapData.text || item?.name || "Imported Map").trim();
        const exists = existingMaps.some(m => m.name && m.name.trim().toLowerCase() === name.toLowerCase());
        if (exists) {
          skipped += 1;
          continue;
        }

        const newId = uid();
        const normalized = { ...mapData, id: newId, text: name };
        await saveMap(newId, normalized.text, normalized);
        existingMaps.push({ id: newId, name: normalized.text });
        importedIds.push(newId);
        created += 1;
      }

      if (created === 0) {
        throw new Error("No new maps were imported. All maps already exist.");
      }

      activeId = importedIds[0];
      currentMap = await loadMap(activeId);
      localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
      await refreshSelector();
      render();
      showFlashMessage(`✅ Imported ${created} map(s)${skipped ? ` (${skipped} skipped)` : ""}`);
    } catch (err) {
      alert(err.message || "Invalid all-maps backup file.");
    } finally {
      e.target.value = "";
    }
  };

  r.readAsText(f);
}

async function importJSON(e){
  const f = e.target.files[0];
  if(!f) return;

  const r = new FileReader();
  r.onload = async () => {
    try {
      const data = JSON.parse(r.result);
      await importMindMapData(data);
    } catch (err) {
      alert(err.message || "Invalid mind map file.");
    } finally {
      e.target.value = "";
    }
  };

  r.readAsText(f);
}

async function importPreImportedMap(fileName){
  if (!fileName) return;

  const loadingOverlay = showMindMapLoading();
  mapSelector.disabled = true;
  try {
    const response = await fetch(`notes/${fileName}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Unable to load pre imported mind map.");
    }

    const data = await response.json();
    await importMindMapData(data);
  } catch (err) {
    alert(err.message || "Unable to import pre imported mind map.");
  } finally {
    try {
      await refreshSelector();
    } finally {
      mapSelector.disabled = false;
      loadingOverlay.remove();
    }
  }
}

async function importMindMapData(data){
  if(!data || !data.text){
    throw new Error("Invalid mind map file.");
  }

  const rootText = data.text.trim().toLowerCase();
  const maps = await listMaps();

  const exists = maps.some(m =>
    m.name && m.name.trim().toLowerCase() === rootText
  );

  if(exists){
    throw new Error("Mind map already exists.");
  }

  activeId = uid();
  currentMap = { ...data, id: activeId };
  localStorage.setItem(LAST_ACTIVE_MAP_KEY, activeId);
  undoStack = [];
  redoStack = [];
  allCollapsed = false;
  resetQuizState();

  await saveMap(
    activeId,
    currentMap.text || "Imported Map",
    currentMap
  );

  await refreshSelector();
  render();
  showFlashMessage("✅ Mind map imported");
}

function startNodeQuiz(nodeId, quizId = null) {
  const node = find(currentMap, nodeId);
  const quiz = findNodeQuiz(node, quizId);
  if (!quiz || !Array.isArray(quiz.questions)) return;

  const quizData = JSON.parse(JSON.stringify(quiz.questions));
  const quizLanguages = Array.isArray(quiz.languages) && quiz.languages.length
    ? quiz.languages
    : ["en", "hi"];
  const defaultLang = quizLanguages.includes("hi") && !quizLanguages.includes("en") ? "hi" : "en";
  const timer = quiz.timerSeconds !== undefined ? quiz.timerSeconds : 600;
  const mode = quiz.quizMode || 'submit';
  const title = quiz.quizName || (node.text ? `${node.text} - Quiz` : 'Quiz');

  showAIQuizModal(quizData, true, null, timer, nodeId, defaultLang, title, mode, quiz.id || "legacy", quizLanguages);
}

async function importPreImportedQuiz(fileName){
  if (!fileName) return;

  try {
    const response = await fetch(`quiz/${fileName}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Unable to load pre imported quiz.");
    }

    const data = await response.json();
    await importQuizData(data, fileName);
  } catch (err) {
    alert(err.message || "Unable to import pre imported quiz.");
  }
}

async function importQuizData(data, fileName = ""){
  if(!data || !data.questions){
    throw new Error("Invalid quiz file.");
  }

  let quizName = data.quizName || (data.mapName ? `${data.mapName} - Quiz` : (fileName.replace('.json', '') || "Imported Quiz"));

  showFlashMessage("✅ Quiz loaded successfully");

  // Automatically start the imported quiz
  showAIQuizModal(JSON.parse(JSON.stringify(data.questions)), true, null, data.timerSeconds !== undefined ? data.timerSeconds : 600, null, undefined, quizName, data.quizMode || 'submit');
}

async function importTestJSON(e){
  const f = e.target.files[0];
  if(!f) return;

  const r = new FileReader();
  r.onload = async () => {
    try {
      const data = JSON.parse(r.result);
      await importTestData(data, f.name);
    } catch (err) {
      alert(err.message || "Invalid test file.");
    } finally {
      e.target.value = "";
    }
  };

  r.readAsText(f);
}

async function importTestData(data, fileName = ""){
  const examJson = normalizeExamTestJSON(data, fileName);
  validateExamTestJSON(examJson);

  const baseName = formatExamTestName(examJson.exam) || fileName.replace(/\.json$/i, "") || "Imported Test";
  const tests = await listTests();
  const existingTest = tests.find(t => t.name && t.name.trim().toLowerCase() === baseName.trim().toLowerCase());

  if (existingTest) {
    const testData = await loadTest(existingTest.id);
    const existingExam = normalizeExamTestJSON(testData, existingTest.id);
    validateExamTestJSON(existingExam);
    activeExamTest = existingExam;
    activeExamTest.savedTestId = existingTest.id;
    showFlashMessage("✅ Using existing test");
    openExamTestScreen(existingExam);
    return;
  }

  const newTestId = uid();
  await saveTest(newTestId, baseName, examJson);
  await refreshTestSelector();

  activeExamTest = examJson;
  activeExamTest.savedTestId = newTestId;
  showFlashMessage("✅ Test imported successfully");
  openExamTestScreen(examJson);
}

function exportPNG() {
  const SCALE = 2;
  const filenameBase = `${safeName(currentMap.text)}_${istFilenameTimestamp()}`;

  const fullHeight = Math.max(
    canvas.scrollHeight,
    canvas.offsetHeight
  );

  const effectiveHeight = fullHeight * SCALE;

  // 🚫 Browser GPU limit
  if (effectiveHeight > 30000) {
    alert(
      "This mind map is too large for a single PNG.\n\n" +
      "Please use Export PDF instead."
    );
    return;
  }

  html2canvas(canvas, {
    backgroundColor: "#ffffff",
    scale: SCALE,
    scrollX: 0,
    scrollY: 0
  }).then(c => {
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${filenameBase}.png`;
    a.click();
  });
}



function exportPDF() {
  const filenameBase = `${safeName(currentMap.text)}_${istFilenameTimestamp()}`;
  html2canvas(canvas, {
    backgroundColor: "#ffffff",
    scale: 1.5,        // keep reasonable
    useCORS: true
  }).then(srcCanvas => {

    const pdf = new jspdf.jsPDF("l", "pt", "a4");

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();

    const margin = 20;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;

    const scale = printableWidth / srcCanvas.width;
    const tileHeight = printableHeight / scale;
    const tileWidth = srcCanvas.width; // FULL width per tile

    let y = 0;
    let firstPage = true;

    while (y < srcCanvas.height) {

      const tileCanvas = document.createElement("canvas");
      tileCanvas.width = tileWidth;
      tileCanvas.height = Math.min(tileHeight, srcCanvas.height - y);

      const ctx = tileCanvas.getContext("2d");
      ctx.drawImage(
        srcCanvas,
        0, y,
        tileWidth, tileCanvas.height,
        0, 0,
        tileWidth, tileCanvas.height
      );

      const imgData = tileCanvas.toDataURL("image/jpeg", 0.85); // ✅ JPEG = smaller

      if (!firstPage) pdf.addPage();
      firstPage = false;

      pdf.addImage(
        imgData,
        "JPEG",
        margin,
        margin,
        printableWidth,
        tileCanvas.height * scale
      );

      y += tileHeight;
    }

    pdf.save(`${filenameBase}.pdf`);
  });
}

function measureNodes() {
  document.querySelectorAll(".node").forEach(el => {
    const id = el.dataset.id;
    const node = find(activeRenderTree, id);
    if (node) {
      node._realH = el.offsetHeight;
      node._realW = el.offsetWidth;
    }
  });
}


function closeMenus(){
  document.querySelectorAll(".menu").forEach(m=>m.style.display="none");
  document.querySelectorAll(".node.menu-open").forEach(node=>node.classList.remove("menu-open"));
  document.querySelectorAll(".node-quiz-menu").forEach(menu=>menu.remove());
}
document.body.onclick=closeMenus;

function initializeToolbarNavigation() {
  const toolbar = document.querySelector(".toolbar");
  const menuItems = document.getElementById("toolbarMenuItems");
  const menuToggle = document.getElementById("toolbarMenuToggle");
  const searchToggle = document.getElementById("toolbarSearchToggle");
  const searchClose = document.getElementById("clearSearchBtn");
  if (!toolbar || !menuItems || !menuToggle || toolbar.dataset.navigationReady) return;
  toolbar.dataset.navigationReady = "true";
  if (searchToggle && APP_CONFIG.features.search === false) searchToggle.style.display = "none";

  const isMobile = () => window.matchMedia("(max-width: 1024px)").matches;
  const closeGroups = except => {
    menuItems.querySelectorAll("[data-nav-group]").forEach(group => {
      if (group === except) return;
      if (group.contains(document.activeElement)) document.activeElement.blur();
      group.classList.remove("is-open");
      group.querySelector(".nav-menu-trigger")?.setAttribute("aria-expanded", "false");
    });
  };
  const closeMobileMenu = () => {
    menuItems.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "Open navigation menu");
    closeGroups();
  };

  menuToggle.addEventListener("click", () => {
    const open = !menuItems.classList.contains("is-open");
    menuItems.classList.toggle("is-open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    if (open && isMobile()) {
      toolbar.classList.remove("search-open");
      searchToggle?.setAttribute("aria-expanded", "false");
      searchToggle?.setAttribute("aria-label", "Show search");
    }
    if (!open) closeGroups();
  });

  searchToggle?.addEventListener("click", () => {
    const open = !toolbar.classList.contains("search-open");
    toolbar.classList.toggle("search-open", open);
    searchToggle.setAttribute("aria-expanded", String(open));
    searchToggle.setAttribute("aria-label", open ? "Hide search" : "Show search");
    if (open) {
      closeMobileMenu();
      window.requestAnimationFrame(() => document.getElementById("searchInput")?.focus({ preventScroll: true }));
    }
  });

  searchClose?.addEventListener("click", () => {
    toolbar.classList.remove("search-open");
    searchToggle?.setAttribute("aria-expanded", "false");
    searchToggle?.setAttribute("aria-label", "Show search");
  });

  menuItems.addEventListener("click", event => {
    const trigger = event.target.closest(".nav-menu-trigger");
    if (trigger) {
      const group = trigger.closest("[data-nav-group]");
      if (isMobile()) {
        const open = !group.classList.contains("is-open");
        closeGroups(group);
        group.classList.toggle("is-open", open);
        trigger.setAttribute("aria-expanded", String(open));
      } else {
        const open = !group.classList.contains("is-open");
        closeGroups(group);
        group.classList.toggle("is-open", open);
        trigger.setAttribute("aria-expanded", String(open));
      }
      return;
    }

    if (event.target.closest(".nav-menu-panel button, .nav-menu-panel .import-btn, .toolbar-utilities button, .nav-menu-panel a")) {
      window.setTimeout(() => {
        closeGroups();
        if (isMobile()) closeMobileMenu();
      }, 80);
    }
  });

  menuItems.addEventListener("change", event => {
    if (event.target.closest(".nav-menu-panel")) {
      closeGroups();
      if (isMobile()) closeMobileMenu();
    }
  });

  menuItems.querySelector(".mobile-filter-toggle")?.addEventListener("click", () => {
    window.setTimeout(() => {
      if (isMobile()) closeMobileMenu();
    }, 80);
  }, true);

  document.addEventListener("click", event => {
    if (!toolbar.contains(event.target)) {
      closeGroups();
      if (isMobile()) closeMobileMenu();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeGroups();
      if (isMobile()) closeMobileMenu();
    }
  });

  window.addEventListener("resize", () => {
    if (!isMobile()) {
      closeMobileMenu();
      toolbar.classList.remove("search-open");
      searchToggle?.setAttribute("aria-expanded", "false");
      searchToggle?.setAttribute("aria-label", "Show search");
    }
  });

  menuItems.querySelectorAll("[data-nav-group]").forEach(group => {
    group.addEventListener("pointerenter", () => {
      if (!isMobile()) {
        closeGroups(group);
        group.querySelector(".nav-menu-trigger")?.setAttribute("aria-expanded", "true");
      }
    });
    group.addEventListener("pointerleave", () => {
      if (!isMobile() && !group.classList.contains("is-open")) {
        group.querySelector(".nav-menu-trigger")?.setAttribute("aria-expanded", "false");
      }
    });
  });
}

initializeToolbarNavigation();



function fitToolbar() {
  const toolbar = document.querySelector('.toolbar');
  const inner = document.querySelector('.toolbar-inner');
  if (!toolbar || !inner) return;

  const available = toolbar.clientWidth;
  const DESIGN_WIDTH = 1400; // must match CSS

  let scale = available / DESIGN_WIDTH;
  scale = Math.min(scale, 1);     // no zoom-in
  scale = Math.max(scale, 0.65);  // readable minimum

  inner.style.transform = `scale(${scale})`;
}


function editNode(id) {
  const nodeEl = document.querySelector(`[data-id="${id}"]`);
  if (!nodeEl) return;

  const span = nodeEl.querySelector(".node-text");
  const oldText = span.textContent;

  pushHistory();

  // Enable inline editing
  span.contentEditable = "true";
  span.focus();

  // Place caret at end
  const range = document.createRange();
  range.selectNodeContents(span);
  range.collapse(false);

  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);

  function finish(save) {
    span.contentEditable = "false";
    span.removeEventListener("keydown", onKey);
    span.removeEventListener("blur", onBlur);

    if (save) {
      const n = find(currentMap, id);
      n.text = span.textContent.trim() || oldText;
    } else {
      span.textContent = oldText;
    }

    render();
  }

  function onKey(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      finish(true);
    }

    if (e.key === "Escape") {
      finish(false);
    }
  }

  function onBlur() {
    finish(true);
  }

  span.addEventListener("keydown", onKey);
  span.addEventListener("blur", onBlur);
}

document.querySelector('input[type="search"]')
  .addEventListener("keydown", function(e){

    if (e.key === "Enter") {
      e.preventDefault();
      if (globalSearchActive) return;

      if (!searchResults.length) return;

      searchIndex = (searchIndex + 1) % searchResults.length;

      const id = searchResults[searchIndex];

     expandPathToNode(currentMap, id);

render().then(() => {
  focusNode(id);
  updateSearchIndicator();
});
    }
});

document.getElementById("searchScopeBtn").onclick = event => {
  globalSearchActive = !globalSearchActive;
  const button = event.currentTarget;
  button.textContent = globalSearchActive ? "All maps" : "This map";
  button.title = globalSearchActive ? "Search all saved maps" : "Search only the current map";
  button.setAttribute("aria-pressed", String(globalSearchActive));
  crossMapSearchVersion++;
  crossMapSearchResults = [];
  renderCrossMapSearchResults();
  searchNodes(document.getElementById("searchInput").value);
};

function updateSearchIndicator() {
  const countEl = document.getElementById("searchCount");
  if (!countEl) return;

  if (globalSearchActive) {
    countEl.textContent = `${crossMapSearchResults.length}/${crossMapSearchResults.length}`;
    return;
  }
  if (!searchQuery || searchResults.length === 0) {
    countEl.textContent = "0/0";
    return;
  }

  countEl.textContent =
    `${searchIndex >= 0 ? searchIndex + 1 : 0}/${searchResults.length}`;
}

function nextSearch() {
  if (globalSearchActive) return;
  if (!searchResults.length) return;

  searchIndex = (searchIndex + 1) % searchResults.length;
  jumpToSearch();
}

function prevSearch() {
  if (globalSearchActive) return;
  if (!searchResults.length) return;

  searchIndex =
    (searchIndex - 1 + searchResults.length) % searchResults.length;

  jumpToSearch();
}

function jumpToSearch() {
  const id = searchResults[searchIndex];

  expandPathToNode(currentMap, id);

  render().then(() => {
    focusNode(id);
    updateSearchIndicator();
  });
}

function clearSearch() {
  crossMapSearchVersion++;
  crossMapSearchResults = [];
  searchQuery = "";
  searchResults = [];
  searchIndex = -1;

  document.getElementById("searchInput").value = "";
  renderCrossMapSearchResults();
  document.querySelectorAll(".note-viewer").forEach(e => e.remove());

  render();
  updateSearchIndicator();
}

function expandPathToNode(node, targetId){
  if (node.id === targetId) return true;

  for (const child of node.children) {
    if (expandPathToNode(child, targetId)) {
      node.collapsed = false;
      return true;
    }
  }
  return false;
}


function extractFiltersFromPYQ() {
  const exams = new Set();
  const years = new Set();

  function traverse(node) {
    (node.examHistory || []).forEach(e => {
      if (e.exam) {
        exams.add(e.exam.trim().toUpperCase());
      }
      if (e.year && !isNaN(e.year)) {
        years.add(e.year);
      }
    });
    node.children.forEach(traverse);
  }

  traverse(currentMap);

  return {
    exams: Array.from(exams).sort(),
    years: Array.from(years).sort((a, b) => b - a)
  };
}

function renderDynamicFilters() {
  const box = document.getElementById("pyqFilterBox");
  if (!box) return;

  const { exams, years } = extractFiltersFromPYQ();

  let html = `<div class="filter-title">Filter PYQ</div>`;

  // Exams
  if (exams.length) {
    html += `<div class="filter-group"><b>Exam</b>`;
    exams.forEach(e => {
      const checked = pyqFilters.has(`EXAM:${e}`) ? "checked" : "";
      html += `
        <label>
          <input type="checkbox" value="EXAM:${e}" ${checked}
            onchange="toggleFilter(this.value)">
          ${e}
        </label>
      `;
    });
    html += `</div>`;
  }

  // Years
  if (years.length) {
    html += `<div class="filter-group"><b>Year</b>`;
    years.forEach(y => {
      const checked = pyqFilters.has(`YEAR:${y}`) ? "checked" : "";
      html += `
        <label>
          <input type="checkbox" value="YEAR:${y}" ${checked}
            onchange="toggleFilter(this.value)">
          ${y}
        </label>
      `;
    });
    html += `</div>`;
  }

  box.innerHTML = html;
}

function toggleFilter(value){
  if (pyqFilters.has(value)) {
    pyqFilters.delete(value);
  } else {
    pyqFilters.add(value);
  }

  render();
}


function hasMatchingPYQ(node){
  if (pyqFilters.size === 0) return true;

  return node.examHistory?.some(e => {
    for (let filter of pyqFilters) {
      const [type, value] = filter.split(":");

      if (type === "EXAM" && e.exam?.toUpperCase().includes(value)) {
        return true;
      }

      if (type === "YEAR" && e.year == value) {
        return true;
      }
    }
    return false;
  });
} 


function filterTree(node) {
  // root always stays
  if (node.id === currentMap.id) {
    return {
      ...node,
      children: node.children
        .map(filterTree)
        .filter(Boolean)
    };
  }

  const match = hasMatchingPYQ(node);

  // filter children
  const filteredChildren = node.children
    .map(filterTree)
    .filter(Boolean);

  // ✅ KEEP node if:
  // 1. it matches OR
  // 2. any child matches (important for structure)
  if (match || filteredChildren.length) {
    return {
      ...node,
      children: filteredChildren
    };
  }

  return null; // ❌ remove node
}

function toggleFilterDropdown(e){
  e.stopPropagation();

  const btn = e.currentTarget?.classList.contains("filter-trigger")
    ? e.currentTarget
    : document.getElementById("filterBtn");
  const box = document.getElementById("pyqFilterBox");
  const pointer = document.getElementById("pyqFilterPointer");
  if (!box || !btn) return;

  if (!box.classList.contains("hidden")) {
    box.classList.add("hidden");
    if (pointer) pointer.hidden = true;
    return;
  }

  box.classList.remove("hidden");
  const rect = btn.getBoundingClientRect();
  const dropdownRect = box.getBoundingClientRect();
  const gutter = 8;
  const maxLeft = Math.max(gutter, window.innerWidth - dropdownRect.width - gutter);
  const left = Math.min(Math.max(gutter, rect.left), maxLeft);
  const pointerLeft = rect.left + rect.width / 2;
  let top = rect.bottom + 6;
  if (top + dropdownRect.height > window.innerHeight - gutter) {
    top = Math.max(gutter, rect.top - dropdownRect.height - 6);
  }

  box.style.left = `${left}px`;
  box.style.right = "auto";
  box.style.top = `${top}px`;
  if (pointer) {
    pointer.style.left = `${pointerLeft}px`;
    pointer.style.top = `${top - 9}px`;
    pointer.hidden = false;
  }
}

document.addEventListener("click", function(e){
  const dropdown = document.querySelector(".filter-dropdown");
  if (!dropdown) return;

  if (!dropdown.contains(e.target)) {
    document.getElementById("pyqFilterBox").classList.add("hidden");
  }
});

/* 🔥 ADD THIS RIGHT AFTER */
document.addEventListener("DOMContentLoaded", function () {
  const box = document.getElementById("pyqFilterBox");
  if (!box) return;

  box.addEventListener("click", function(e){
    e.stopPropagation();   // ✅ prevent closing when clicking inside
  });
});

document.addEventListener("click", function(e){
  const box = document.getElementById("pyqFilterBox");
  const btn = document.getElementById("filterBtn");

  if (!box.contains(e.target) && !e.target.closest(".filter-trigger")) {
    box.classList.add("hidden");
    const pointer = document.getElementById("pyqFilterPointer");
    if (pointer) pointer.hidden = true;
  }
});

/* ================= TEST RUNNER ================= */
let activeExamTest = null;

async function startSelectedTest(filePath) {
  const selector = document.getElementById("testSelector");
  if (!filePath) return;

  try {
    showFlashMessage("📝 Loading test...");
    const response = await fetch(`test/${filePath}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Unable to load test JSON.");
    }

    const data = await response.json();
    const examJson = normalizeExamTestJSON(data, filePath);
    validateExamTestJSON(examJson);
    activeExamTest = examJson;
    openExamTestScreen(examJson);
  } catch (err) {
    alert(err.message || "Unable to start test.");
  } finally {
    if (selector) selector.value = "";
  }
}

function openTestSettingsModal() {
  if (!isAdmin) return;

  const existing = document.getElementById('testSettingsModal');
  const existingOverlay = document.getElementById('testSettingsOverlay');
  if (existing) existing.remove();
  if (existingOverlay) existingOverlay.remove();

  const overlay = document.createElement('div');
  overlay.id = 'testSettingsOverlay';
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99998;";
  document.body.appendChild(overlay);

  const modal = document.createElement('div');
  modal.id = 'testSettingsModal';
  modal.className = "note-editor"; 
  modal.style.cssText = "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:90%;max-width:400px;z-index:99999;padding:0;box-sizing:border-box;cursor:default;";

  modal.innerHTML = `
    <div class="note-editor-header" style="padding:20px; border-bottom:1px solid rgba(128,128,128,0.2); font-size:18px; display:flex; justify-content:space-between; align-items:center;">
      <span>⚙️ Generate AI Test</span>
      <button class="close" id="closeTestSettingsBtn" style="background:transparent;border:none;font-size:18px;cursor:pointer;color:inherit;">✖</button>
    </div>
    <div style="padding:20px;">
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Exam Name (e.g. SSC CGL)</label>
        <input type="text" id="tsExamName" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;" placeholder="SSC CGL">
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Date (e.g. 12-09-2025)</label>
        <input type="text" id="tsDate" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;" placeholder="12-09-2025">
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Shift (e.g. Shift 1)</label>
        <input type="text" id="tsShift" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;" placeholder="Shift 1">
      </div>
      <div class="note-editor-actions" style="margin-top:0; justify-content:flex-end; display:flex;">
        <button class="save" id="startAITestBtn" style="background:#3b82f6; border-color:#2563eb; color:white; font-weight:bold; width:100%; padding:10px;">🚀 Generate & Start</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  if (document.body.classList.contains('dark-mode')) {
    modal.querySelectorAll('input').forEach(sel => {
      sel.style.backgroundColor = '#2a2a2a';
      sel.style.color = '#e0e0e0';
      sel.style.borderColor = '#444';
    });
  }

  document.getElementById('closeTestSettingsBtn').onclick = () => { modal.remove(); overlay.remove(); };
  overlay.onclick = () => { modal.remove(); overlay.remove(); };
  
  document.getElementById('startAITestBtn').onclick = () => {
    const examName = document.getElementById('tsExamName').value.trim();
    const examDate = document.getElementById('tsDate').value.trim();
    const examShift = document.getElementById('tsShift').value.trim();
    
    if(!examName || !examDate || !examShift) {
        alert("Please fill all fields");
        return;
    }

    modal.remove();
    overlay.remove();
    
    generateTestFromAI(examName, examDate, examShift);
  };
}

async function generateTestFromAI(examName, examDate, examShift) {
  const apiKey = await getApiKey();
  if (!apiKey) return;

  showFlashMessage("🤖 Generating Test from AI...");
  
  const loadingOverlay = document.createElement('div');
  loadingOverlay.id = 'aiTestLoadingOverlay';
  loadingOverlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99999;display:flex;flex-direction:column;justify-content:center;align-items:center;color:white;";
  loadingOverlay.innerHTML = `
    <style>
      @keyframes aiQuizSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    </style>
    <div style="width:50px;height:50px;border:5px solid rgba(255,255,255,0.3);border-top:5px solid #ffffff;border-radius:50%;animation:aiQuizSpin 1s linear infinite;margin-bottom:16px;"></div>
    <div style="font-size:18px;font-weight:bold;">Generating Exam Test...</div>
    <div style="font-size:14px;margin-top:8px;opacity:0.8;">Please wait while AI constructs the exact exam questions.</div>
  `;
  document.body.appendChild(loadingOverlay);

  try {
    const testData = await fetchExamTestFromAI(apiKey, examName, examDate, examShift);
    const examJson = normalizeExamTestJSON(testData, `${examName}-${examDate}-${examShift}`);
    validateExamTestJSON(examJson);

    if (loadingOverlay) loadingOverlay.remove();
    
    const baseName = formatExamTestName(examJson.exam);
    let testName = baseName || `${examName} ${examDate} ${examShift}`;
    const existingTests = await listTests();
    let counter = 1;
    while (existingTests.some(t => t.name.trim().toLowerCase() === testName.trim().toLowerCase())) {
      testName = `${baseName} (${counter})`;
      counter++;
    }

    const newTestId = uid();
    examJson.exam.name = testName;
    await saveTest(newTestId, testName, examJson);
    showFlashMessage("✅ Test automatically saved!");
    
    refreshTestSelector();
    
    activeExamTest = examJson;
    activeExamTest.savedTestId = newTestId;
    openExamTestScreen(examJson);

  } catch (err) {
    if (loadingOverlay) loadingOverlay.remove();
    if (err.message.startsWith("API_AUTH_")) {
      const status = err.message.split("_")[2];
      localStorage.removeItem('googleApiKey');
      alert(`API Error (${status}): The API key is invalid, expired, or quota-limited. Please provide a new API key.`);
      return;
    }
    alert("Error generating test: " + err.message);
  }
}

async function fetchExamTestFromAI(apiKey, examName, examDate, examShift) {
  const promptText = `You are a test JSON generator for an exam practice app.

Task:
Return the exact question paper JSON for:
- Exam name: ${examName}
- Date: ${examDate}
- Shift: ${examShift}

Rules:
- Return ONLY a valid JSON object. Do not use markdown fences.
- Include the full paper, normally 100 questions for SSC CGL Tier-I, unless the real paper has a different count.
- Preserve the exact sections, section order, question order, options, answer key, and bilingual English/Hindi text as closely as possible.
- Every question must have exactly 4 options with ids A, B, C, D.
- The answer must be A, B, C, or D.
- IMPORTANT: If a question requires a visual diagram (e.g., dice positions, embedded figures), you MUST provide a special character-based image (ASCII art) representing the diagram in the "asciiArt" field. Do not just say "as shown in the figure".
- Use this schema exactly:
{
  "exam": {
    "id": "machine-readable-id",
    "name": "${examName}",
    "heldOn": "${examDate}",
    "shift": "${examShift}",
    "durationMinutes": 60,
    "negativeMark": 0.5,
    "totalQuestions": 100,
    "languages": ["en", "hi"],
    "sections": [
      {
        "id": "part_a",
        "title": {"en": "Section Name", "hi": "सेक्शन का नाम"},
        "questionStart": 1,
        "questionEnd": 25,
        "sectionTimeMinutes": 15
      }
    ],
    "questions": [
      {
        "id": 1,
        "section": "part_a",
        "questionType": "single",
        "marks": 2,
        "question": {"en": "Question text", "hi": "प्रश्न पाठ"},
        "asciiArt": "ASCII art here if needed (use \\n for newlines), else empty string",
        "options": [
          {"id": "A", "en": "Option A", "hi": "विकल्प A"},
          {"id": "B", "en": "Option B", "hi": "विकल्प B"},
          {"id": "C", "en": "Option C", "hi": "विकल्प C"},
          {"id": "D", "en": "Option D", "hi": "विकल्प D"}
        ],
        "answer": "A",
        "explanation": {"en": "Short explanation", "hi": "संक्षिप्त व्याख्या"},
        "difficulty": "medium",
        "topic": "Topic",
        "pyq": {"exam": "${examName}", "year": "${String(examDate).slice(-4)}", "shift": "${examShift}"}
      }
    ]
  }
}`;

  const response = await fetch(getGeminiGenerateContentUrl(apiKey), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: promptText }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    if ([401, 403, 429].includes(response.status)) {
      throw new Error("API_AUTH_" + response.status);
    }
    throw new Error("API request failed with status: " + response.status);
  }

  const data = await response.json();
  const contentStr = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!contentStr) {
    throw new Error("AI returned an empty response.");
  }

  return JSON.parse(contentStr.replace(/```json/g, "").replace(/```/g, "").trim());
}

function normalizeExamTestJSON(data, filePath = "") {
  const sourceExam = data.exam || data;
  if (!sourceExam || !Array.isArray(sourceExam.questions)) {
    throw new Error("Invalid test JSON. Expected exam.questions.");
  }

  const questions = sourceExam.questions.map((q, index) => normalizeExamQuestion(q, index + 1, sourceExam));
  const sections = normalizeExamSections(sourceExam.sections, questions);

  return {
    exam: {
      id: sourceExam.id || safeName(filePath || sourceExam.name || "exam").toLowerCase(),
      name: sourceExam.name || "Imported Test",
      heldOn: sourceExam.heldOn || "",
      shift: sourceExam.shift || "",
      durationMinutes: Number(sourceExam.durationMinutes) || 60,
      negativeMark: Number(sourceExam.negativeMark) || 0,
      totalQuestions: questions.length,
      languages: Array.isArray(sourceExam.languages) ? sourceExam.languages : ["en", "hi"],
      sections,
      questions
    }
  };
}

function normalizeExamQuestion(q, id, exam) {
  const optionIds = ["A", "B", "C", "D"];
  const rawOptions = Array.isArray(q.options) ? q.options : [];
  const options = optionIds.map((letter, index) => {
    const opt = rawOptions[index] || {};
    return {
      id: opt.id || letter,
      en: typeof opt === "string" ? opt : (opt.en || ""),
      hi: typeof opt === "string" ? opt : (opt.hi || opt.en || "")
    };
  });

  const answer = typeof q.answer === "number"
    ? optionIds[q.answer] || "A"
    : String(q.answer || "A").toUpperCase();

  return {
    id: Number(q.id) || id,
    section: q.section || "part_a",
    questionType: q.questionType || "single",
    marks: Number(q.marks) || 2,
    asciiArt: q.asciiArt || "",
    question: {
      en: typeof q.question === "string" ? q.question : (q.question?.en || ""),
      hi: typeof q.question === "string" ? q.question : (q.question?.hi || q.question?.en || "")
    },
    options,
    answer: optionIds.includes(answer) ? answer : "A",
    explanation: {
      en: typeof q.explanation === "string" ? q.explanation : (q.explanation?.en || ""),
      hi: typeof q.explanation === "string" ? q.explanation : (q.explanation?.hi || q.explanation?.en || "")
    },
    difficulty: q.difficulty || "easy",
    topic: q.topic || "",
    pyq: {
      exam: q.pyq?.exam || exam.name || "",
      year: q.pyq?.year || (exam.heldOn ? String(exam.heldOn).slice(0, 4) : ""),
      shift: q.pyq?.shift || exam.shift || ""
    }
  };
}

function normalizeExamSections(sections, questions) {
  const byId = new Map();

  if (Array.isArray(sections)) {
    sections.forEach(section => {
      const id = section.id || "part_a";
      byId.set(id, {
        id,
        title: {
          en: section.title?.en || section.name || id,
          hi: section.title?.hi || section.title?.en || section.name || id
        },
        questionStart: Number(section.questionStart) || 0,
        questionEnd: Number(section.questionEnd) || 0,
        sectionTimeMinutes: Number(section.sectionTimeMinutes || section.durationMinutes) || 0
      });
    });
  }

  questions.forEach(q => {
    if (!byId.has(q.section)) {
      byId.set(q.section, {
        id: q.section,
        title: { en: q.section, hi: q.section },
        questionStart: 0,
        questionEnd: 0,
        sectionTimeMinutes: 0
      });
    }
  });

  const normalized = Array.from(byId.values());
  normalized.forEach(section => {
    const sectionQuestions = questions.filter(q => q.section === section.id);
    if (!section.questionStart && sectionQuestions.length) section.questionStart = sectionQuestions[0].id;
    if (!section.questionEnd && sectionQuestions.length) section.questionEnd = sectionQuestions[sectionQuestions.length - 1].id;
    if (!section.sectionTimeMinutes) section.sectionTimeMinutes = 15;
  });

  return normalized;
}

function validateExamTestJSON(examJson) {
  const exam = examJson?.exam;
  if (!exam || !Array.isArray(exam.sections) || !Array.isArray(exam.questions)) {
    throw new Error("Invalid test JSON schema.");
  }

  exam.questions.forEach(q => {
    if (!q.question?.en || !Array.isArray(q.options) || q.options.length !== 4 || !["A", "B", "C", "D"].includes(q.answer)) {
      throw new Error(`Invalid question format at question ${q.id}.`);
    }
  });

  return true;
}

function openExamTestScreen(examJson) {
  const exam = examJson.exam;
  const shift = String(exam.shift || "").trim();
  const shiftLabel = shift && !/^shift\b/i.test(shift) ? `Shift ${shift}` : shift;
  let questions = [];

  // Shuffle questions within each section
  exam.sections.forEach(sec => {
    let secQs = exam.questions.filter(q => q.section === sec.id);
    for (let i = secQs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [secQs[i], secQs[j]] = [secQs[j], secQs[i]];
    }
    questions.push(...secQs);
  });
  exam.questions = questions; // Save the shuffled order back

  document.getElementById("examTestOverlay")?.remove();
  document.getElementById("examTestModal")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "examTestOverlay";
  overlay.className = "test-overlay";
  document.body.appendChild(overlay);

  const modal = document.createElement("div");
  modal.id = "examTestModal";
  modal.className = "exam-test-modal";
  modal.setAttribute("data-lang", "en");

  let currentIndex = 0;
  let submitted = false;
  let currentSecIdx = 0;
  const sectionTimers = exam.sections.map(s => (s.sectionTimeMinutes || 15) * 60);
  let sectionRemainingSeconds = sectionTimers[currentSecIdx];
  let remainingSeconds = sectionTimers.reduce((a, b) => a + b, 0);

  const answers = new Map();
  const reviewFlags = new Set();
  let timerInterval = null;

  modal.innerHTML = `
    <style>
      .exam-test-modal[data-lang="en"] .lang-hi { display:none !important; }
      .exam-test-modal[data-lang="hi"] .lang-en { display:none !important; }
    </style>
    <div class="exam-test-header">
      <div>
        <h2>${escapeHtml(exam.name)}</h2>
        <div>${escapeHtml(exam.heldOn || "")}${shiftLabel ? ` · ${escapeHtml(shiftLabel)}` : ""} · ${questions.length} Questions</div>
      </div>
      <div class="exam-test-header-actions">
        <button id="examLangBtn">🌐 Translate</button>
        <button id="examSaveBtn">💾 Save Test</button>
        <button id="examExportBtn">⬇ Export JSON</button>
        <span id="examSectionTimer" style="color:#d97706; font-weight:bold; padding:4px 8px; border:1px solid #fcd34d; border-radius:6px; background:rgba(252,211,77,0.2);">Sec: ${formatExamTimer(sectionRemainingSeconds)}</span>
        <span id="examTimer" style="padding:4px 8px; border:1px solid #cbd5e1; border-radius:6px;">Total: ${formatExamTimer(remainingSeconds)}</span>
      </div>
    </div>
    <div class="exam-section-tabs">
      ${exam.sections.map((section, index) => `
        <button class="exam-section-btn ${index === 0 ? "active" : ""}" data-section="${escapeHtml(section.id)}">
          <span class="lang-en">${escapeHtml(section.title.en)}</span>
          <span class="lang-hi">${escapeHtml(section.title.hi)}</span>
        </button>
      `).join("")}
    </div>
    <div class="exam-test-body">
      <aside class="exam-question-palette">
        ${questions.map((_, i) => `<button class="exam-question-chip ${i === 0 ? "active visited" : ""}" data-index="${i}">${i + 1}</button>`).join("")}
      </aside>
      <main class="exam-question-panel" id="examQuestionPanel"></main>
    </div>
    <div class="exam-test-footer">
      <div>
        <button id="examPrevBtn">◀ Prev</button>
        <button id="examNextBtn">Next ▶</button>
        <button id="examReviewBtn">Mark Review</button>
      </div>
      <div style="display:flex; gap:8px;">
        ${activeExamTest && activeExamTest.savedTestId ? `<button id="examDeleteBtn" class="cancel" style="background:#fee2e2; color:#ef4444; border-color:#fca5a5;">🗑️ Delete</button>` : ''}
        <button id="examCloseBtn" class="cancel">Close</button>
        <button id="examSubmitBtn" class="save">Submit Test</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  function renderQuestion() {
    const q = questions[currentIndex];
    const panel = document.getElementById("examQuestionPanel");
    const selected = answers.get(q.id);
    const section = exam.sections.find(s => s.id === q.section);

    panel.innerHTML = `
      <div class="exam-question-meta">
        <span>${escapeHtml(section?.title?.en || q.section)}</span>
        <span>${escapeHtml(q.topic || "")}</span>
        <span>${escapeHtml(q.difficulty || "")}</span>
      </div>
      
      ${(() => {
        const parts = [q.pyq?.exam, q.pyq?.year, q.pyq?.shift].filter(Boolean);
        return parts.length > 0 ? `<div style="margin-bottom:8px;"><span class="quiz-pyq-tag" style="margin-left:0;">${escapeHtml(parts.join(" "))}</span></div>` : '';
      })()}

      <h3>
        Q${currentIndex + 1}. 
        <span class="lang-en">${escapeHtml(q.question.en)}</span>
        <span class="lang-hi">${escapeHtml(q.question.hi)}</span>
      </h3>
      ${q.asciiArt ? `<pre style="font-family: monospace; background: rgba(128,128,128,0.1); padding: 12px; border-radius: 6px; overflow-x: auto; line-height: 1.2; margin-bottom: 14px; white-space: pre;">${escapeHtml(q.asciiArt)}</pre>` : ""}
      <div class="exam-options">
        ${q.options.map(opt => `
          <label class="exam-option" data-option="${opt.id}">
            <input type="radio" name="examOption" value="${opt.id}" ${selected === opt.id ? "checked" : ""} ${submitted ? "disabled" : ""}>
            <span><strong>${opt.id}.</strong> <span class="lang-en">${escapeHtml(opt.en)}</span><span class="lang-hi">${escapeHtml(opt.hi)}</span></span>
          </label>
        `).join("")}
      </div>
      <div class="exam-explanation" id="examExplanation"></div>
    `;

    panel.querySelectorAll("input[name='examOption']").forEach(input => {
      input.onchange = () => {
        if (submitted) return;
        answers.set(q.id, input.value);
        updatePalette();
      };
    });

    if (submitted) {
      panel.querySelectorAll(".exam-option").forEach(label => {
        const opt = label.dataset.option;
        if (opt === q.answer) label.classList.add("correct");
        if (answers.get(q.id) === opt && opt !== q.answer) label.classList.add("wrong");
      });

      const explanation = document.getElementById("examExplanation");
      explanation.style.display = "block";
      explanation.innerHTML = `
        <strong>Answer: ${escapeHtml(q.answer)}</strong><br>
        <span class="lang-en">${escapeHtml(q.explanation.en || "No explanation available.")}</span>
        <span class="lang-hi">${escapeHtml(q.explanation.hi || q.explanation.en || "व्याख्या उपलब्ध नहीं है।")}</span>
      `;
    }

    const isFirstInSection = currentIndex === 0 || questions[currentIndex - 1].section !== q.section;
    const isLastInSection = currentIndex === questions.length - 1 || questions[currentIndex + 1].section !== q.section;

    if (submitted) {
      document.getElementById("examPrevBtn").disabled = currentIndex === 0;
      document.getElementById("examNextBtn").disabled = currentIndex === questions.length - 1;
    } else {
      document.getElementById("examPrevBtn").disabled = isFirstInSection;
      document.getElementById("examNextBtn").disabled = isLastInSection;
    }

    document.getElementById("examReviewBtn").textContent = reviewFlags.has(q.id) ? "Unmark Review" : "Mark Review";
    document.getElementById("examReviewBtn").disabled = submitted;
    updatePalette();
  }

  function updatePalette() {
    const activeSecId = exam.sections[currentSecIdx].id;

    modal.querySelectorAll(".exam-question-chip").forEach((btn, i) => {
      const q = questions[i];
      btn.classList.toggle("active", i === currentIndex);
      
      if (!submitted && q.section !== activeSecId) {
        btn.style.opacity = "0.3";
        btn.style.pointerEvents = "none";
      } else {
        btn.style.opacity = "1";
        btn.style.pointerEvents = "auto";
      }

      if (submitted) {
        btn.classList.remove("answered", "review");
        const selected = answers.get(q.id);
        if (selected === q.answer) btn.classList.add("correct");
        else if (selected) btn.classList.add("wrong");
      } else {
        btn.classList.toggle("answered", answers.has(q.id));
        btn.classList.toggle("review", reviewFlags.has(q.id));
      }
    });

    modal.querySelectorAll(".exam-section-btn").forEach((btn, i) => {
      btn.classList.toggle("active", i === currentSecIdx || (submitted && btn.dataset.section === questions[currentIndex].section));
      if (!submitted && i !== currentSecIdx) {
          btn.style.opacity = "0.6";
      } else {
          btn.style.opacity = "1";
      }
    });
  }

  function jumpToQuestion(index) {
    currentIndex = Math.max(0, Math.min(index, questions.length - 1));
    if (!submitted) {
      modal.querySelector(`.exam-question-chip[data-index="${currentIndex}"]`)?.classList.add("visited");
    }
    renderQuestion();
  }

  function submitExamTest(auto = false) {
    if (submitted) return;
    if (!auto && !confirm("Submit test?")) return;

    submitted = true;
    if (timerInterval) clearInterval(timerInterval);

    let correct = 0;
    let wrong = 0;
    let unattempted = 0;

    questions.forEach(q => {
      const selected = answers.get(q.id);
      if (!selected) unattempted++;
      else if (selected === q.answer) correct++;
      else wrong++;
    });

    const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
    const score = questions.reduce((sum, q) => {
      const selected = answers.get(q.id);
      if (!selected) return sum;
      return selected === q.answer ? sum + q.marks : sum - (exam.negativeMark || 0);
    }, 0);

    exam.resultAnalytics = {
      attempted: answers.size,
      correct,
      wrong,
      unattempted,
      score,
      totalMarks,
      reviewFlags: Array.from(reviewFlags),
      submittedAt: new Date().toISOString()
    };

    recordStudyAttempt({
      type: "test",
      title: exam.name,
      score,
      total: totalMarks,
      items: questions.map(q => ({
        id: q.id,
        subject: currentMap?.text || "General",
        question: q.question.en,
        answer: q.answer,
        userAnswer: answers.get(q.id) || null,
        correct: answers.get(q.id) === q.answer,
        explanation: q.explanation?.en || ""
      }))
    }).catch(error => console.error("Unable to save test progress", error));

    document.getElementById("examSubmitBtn").disabled = true;
    document.getElementById("examTimer").textContent = `Score ${score}/${totalMarks}`;
    const secTimer = document.getElementById("examSectionTimer");
    if (secTimer) secTimer.style.display = "none";
    
    jumpToQuestion(0);
    showFlashMessage(`✅ Score: ${score}/${totalMarks}`);
  }

  modal.querySelectorAll(".exam-question-chip").forEach(btn => {
    btn.onclick = () => jumpToQuestion(parseInt(btn.dataset.index, 10));
  });

  modal.querySelectorAll(".exam-section-btn").forEach((btn, i) => {
    btn.onclick = () => {
      if (submitted || i === currentSecIdx) {
        const index = questions.findIndex(q => q.section === btn.dataset.section);
        if (index >= 0) jumpToQuestion(index);
      } else {
        showFlashMessage("🔒 You must complete the current section first!");
      }
    };
  });

  document.getElementById("examLangBtn").onclick = () => {
    const lang = modal.getAttribute("data-lang");
    modal.setAttribute("data-lang", lang === "en" ? "hi" : "en");
  };

  document.getElementById("examSaveBtn").onclick = async () => {
    const savedId = await saveActiveExamTest();
    if (savedId) {
      activeExamTest.savedTestId = savedId;
      showFlashMessage("✅ Test saved");
    }
  };
  document.getElementById("examExportBtn").onclick = () => exportActiveExamTestJSON();
  document.getElementById("examPrevBtn").onclick = () => jumpToQuestion(currentIndex - 1);
  document.getElementById("examNextBtn").onclick = () => jumpToQuestion(currentIndex + 1);
  document.getElementById("examReviewBtn").onclick = () => {
    const id = questions[currentIndex].id;
    if (reviewFlags.has(id)) reviewFlags.delete(id);
    else reviewFlags.add(id);
    updatePalette();
    renderQuestion();
  };
  
  const deleteBtn = document.getElementById("examDeleteBtn");
  if (deleteBtn) {
    deleteBtn.onclick = async () => {
      if (confirm("Are you sure you want to delete this saved test?")) {
        await deleteTestDB(activeExamTest.savedTestId);
        if (timerInterval) clearInterval(timerInterval);
        modal.remove();
        overlay.remove();
        refreshTestSelector();
        showFlashMessage("🗑️ Test deleted successfully!");
      }
    };
  };
  document.getElementById("examCloseBtn").onclick = () => {
    if (!submitted && answers.size && !confirm("Close test without submitting?")) return;
    if (timerInterval) clearInterval(timerInterval);
    modal.remove();
    overlay.remove();
  };
  overlay.onclick = () => {
    if (!submitted && answers.size && !confirm("Close test without submitting?")) return;
    if (timerInterval) clearInterval(timerInterval);
    modal.remove();
    overlay.remove();
  };
  document.getElementById("examSubmitBtn").onclick = () => submitExamTest(false);

  if (remainingSeconds > 0) {
    timerInterval = setInterval(() => {
      if (submitted) {
          clearInterval(timerInterval);
          return;
      }
      
      remainingSeconds--;
      sectionRemainingSeconds--;
      
      document.getElementById("examTimer").textContent = `Total: ` + formatExamTimer(remainingSeconds);
      document.getElementById("examSectionTimer").textContent = `Sec: ` + formatExamTimer(sectionRemainingSeconds);
      
      if (sectionRemainingSeconds <= 0) {
        currentSecIdx++;
        if (currentSecIdx < exam.sections.length) {
          sectionRemainingSeconds = sectionTimers[currentSecIdx];
          const nextSecId = exam.sections[currentSecIdx].id;
          const nextQIdx = questions.findIndex(q => q.section === nextSecId);
          showFlashMessage(`⏱️ Time's up! Moving to ${exam.sections[currentSecIdx].title.en}`);
          jumpToQuestion(nextQIdx);
        } else {
          submitExamTest(true);
          alert("Time is up. Your test has been submitted.");
        }
      }
    }, 1000);
  }

  renderQuestion();
}

function formatExamTimer(seconds) {
  if (!seconds) return "Untimed";
  const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
  const secs = (seconds % 60).toString().padStart(2, "0");
  return `${mins}:${secs}`;
}

function formatExamTestName(exam) {
  const name = exam?.name || "Exam Test";
  const heldOn = exam?.heldOn || "";
  const shiftLabel = exam?.shift ? `Shift ${String(exam.shift).replace(/^shift\s*/i, "").trim()}` : "";
  const lowerName = name.toLowerCase();
  const parts = [name];

  if (heldOn && !lowerName.includes(String(heldOn).toLowerCase())) {
    parts.push(heldOn);
  }

  if (shiftLabel && !lowerName.includes(shiftLabel.toLowerCase())) {
    parts.push(shiftLabel);
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

async function saveActiveExamTest() {
  if (!activeExamTest) {
    alert("Start a test first.");
    return null;
  }

  const examJson = normalizeExamTestJSON(activeExamTest, activeExamTest.exam?.id || "");
  validateExamTestJSON(examJson);

  if (activeExamTest.savedTestId) {
    const name = formatExamTestName(examJson.exam);
    examJson.exam.name = name;
    await saveTest(activeExamTest.savedTestId, name, examJson);
    await refreshTestSelector();
    return activeExamTest.savedTestId;
  }

  const existingTests = await listTests();
  const baseName = formatExamTestName(examJson.exam);
  let testName = prompt("Enter Test Name:", baseName);
  if (!testName) return null;

  testName = testName.trim();
  while (existingTests.some(t => t.name.trim().toLowerCase() === testName.toLowerCase())) {
    testName = prompt("A test with this name already exists. Please enter a different name:", testName);
    if (!testName) return null;
    testName = testName.trim();
  }

  const newTestId = uid();
  examJson.exam.name = testName;
  await saveTest(newTestId, testName, examJson);
  activeExamTest = examJson;
  activeExamTest.savedTestId = newTestId;
  await refreshTestSelector();
  return newTestId;
}

function exportActiveExamTestJSON() {
  if (!activeExamTest) {
    alert("Start a test first.");
    return;
  }

  const examJson = normalizeExamTestJSON(activeExamTest, activeExamTest.exam?.id || "");
  validateExamTestJSON(examJson);

  const b = new Blob([JSON.stringify(examJson, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = `${safeName(formatExamTestName(examJson.exam) || "exam")}.json`;
  a.click();
}

/* ================= AI QUIZ ================= */
function extractTextForQuiz(node, depth = 0) {
  let indent = "  ".repeat(depth);
  let content = indent + "• " + node.text;
  
  if (node.note) {
    content += "\n" + indent + "  Note: " + node.note.replace(/\n/g, "\n" + indent + "  ");
  }
  
  // Also include PYQ (Previous Year Questions) context for the AI
  if (node.examHistory && node.examHistory.length > 0) {
    const exams = node.examHistory.map(e => `${e.exam} ${e.year || ''}`.trim()).join(", ");
    content += "\n" + indent + "  PYQ: " + exams;
  }

  node.children.forEach(c => {
    content += "\n" + extractTextForQuiz(c, depth + 1);
  });
  return depth === 0 ? content.trim() : content;
}

function promptForApiKey() {
    return new Promise((resolve) => {
        // Ensure no other modals are open
        const existingModal = document.getElementById('apiKeyModal');
        if (existingModal) existingModal.remove();
        const existingOverlay = document.getElementById('apiKeyOverlay');
        if (existingOverlay) existingOverlay.remove();

        const overlay = document.createElement('div');
        overlay.id = 'apiKeyOverlay';
        overlay.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,0.88);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);z-index:99998;";
        document.body.appendChild(overlay);

        const modal = document.createElement('div');
        modal.id = 'apiKeyModal';
        modal.className = "api-key-modal";

        modal.innerHTML = `
          <div class="api-key-content">
            <div class="api-key-header">
              <div><span class="api-key-kicker">AI quiz generator</span><h2>Connect your AI key</h2><p>A key is needed for AI quiz generation.</p></div>
              <button id="closeApiKeyBtn" class="api-key-close" type="button" aria-label="Close API key popup" title="Close">✕</button>
                </div>

            <div class="api-key-option">
              <button id="getApiKeyBtn" class="api-key-whatsapp" type="button">
                <svg width="18" height="18" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true"><path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c-.003 1.396.366 2.76 1.056 3.965L0 16l4.204-1.102a7.933 7.933 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/></svg>
                        Join WhatsApp for Free Key
                    </button>
                </div>

            <div class="api-key-divider"><span>or use an existing key</span></div>

            <div class="api-key-field">
              <label for="apiKeyInput">Google AI API key</label>
              <div class="api-key-input-wrap"><input type="password" id="apiKeyInput" autocomplete="off" placeholder="Paste your key here"><button id="toggleApiKeyBtn" type="button" aria-label="Show API key" title="Show API key">Show</button></div>
              <small>Stored locally in this browser and used only for AI quiz generation.</small>
                </div>

            <div class="api-key-actions">
              <button id="cancelApiKeyBtn" class="cancel" type="button">Cancel</button>
              <button id="saveApiKeyBtn" class="save" type="button">Save key</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        document.getElementById('getApiKeyBtn').onclick = () => {
            window.open('https://whatsapp.com/channel/0029VbBxWdc5kg77DRKNYJ0L', '_blank');
        };

        const closeModal = () => { modal.remove(); overlay.remove(); };
        const cancelApiKey = () => { closeModal(); resolve(null); };
        document.getElementById('cancelApiKeyBtn').onclick = cancelApiKey;
        document.getElementById('closeApiKeyBtn').onclick = cancelApiKey;
        document.getElementById('toggleApiKeyBtn').onclick = (event) => {
          const input = document.getElementById('apiKeyInput');
          const visible = input.type === 'text';
          input.type = visible ? 'password' : 'text';
          event.currentTarget.textContent = visible ? 'Show' : 'Hide';
          event.currentTarget.setAttribute('aria-label', visible ? 'Show API key' : 'Hide API key');
          event.currentTarget.setAttribute('title', visible ? 'Show API key' : 'Hide API key');
          input.focus();
        };
        
        const saveBtn = document.getElementById('saveApiKeyBtn');
        saveBtn.onclick = () => {
            const newApiKey = document.getElementById('apiKeyInput').value.trim();
            if (newApiKey) {
                localStorage.setItem('googleApiKey', newApiKey);
                showFlashMessage("✅ API Key saved successfully!");
                closeModal();
                resolve(newApiKey);
            } else {
                alert("Please enter an API key before saving.");
            }
        };

        // Also allow submitting with Enter key
        document.getElementById('apiKeyInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                saveBtn.click();
            }
        });
    });
}

async function getApiKey() {
  if (!APP_CONFIG.dev || !APP_CONFIG.dev.alwaysPromptApiKey) {
    let apiKey = localStorage.getItem('googleApiKey');
    if (apiKey) return apiKey;
  }

  const newApiKey = await promptForApiKey();
  return newApiKey;
}

function openQuizSettingsModal(id) {
  if (!isAdmin) return;

  const node = find(currentMap, id);
  if (!node) return;

  const content = extractTextForQuiz(node);
  if (!content || content.length < 10) {
    alert("Not enough text content in this branch to generate a quiz.");
    return;
  }

  const existing = document.getElementById('quizSettingsModal');
  const existingOverlay = document.getElementById('quizSettingsOverlay');
  if (existing) existing.remove();
  if (existingOverlay) existingOverlay.remove();

  const overlay = document.createElement('div');
  overlay.id = 'quizSettingsOverlay';
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99998;";
  document.body.appendChild(overlay);

  const modal = document.createElement('div');
  modal.id = 'quizSettingsModal';
  modal.className = "note-editor"; 
  modal.style.cssText = "position:fixed;width:90%;max-width:400px;z-index:99999;padding:0;box-sizing:border-box;cursor:default;";

  modal.innerHTML = `
    <div class="note-editor-header" style="padding:20px; border-bottom:1px solid rgba(128,128,128,0.2); font-size:18px; display:flex; justify-content:space-between; align-items:center;">
      <span>⚙️ Quiz Settings</span>
      <button class="close" id="closeQuizSettingsBtn" style="background:transparent;border:none;font-size:18px;cursor:pointer;color:inherit;">✖</button>
    </div>
    <div style="padding:20px;">
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Language</label>
        <select id="qsLang" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;">
          <option value="English" selected>English</option>
          <option value="Hindi">Hindi (हिंदी)</option>
          <option value="Both">English + Hindi</option>
        </select>
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Number of Questions</label>
        <select id="qsCount" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;">
          <option value="10">10 Questions</option>
          <option value="25" selected>25 Questions</option>
          <option value="50">50 Questions</option>
        </select>
      </div>
      <div style="margin-bottom:16px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Difficulty Level</label>
        <select id="qsDiff" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;">
          <option value="Easy">Easy</option>
          <option value="Medium" selected>Medium</option>
          <option value="Hard">Hard</option>
        </select>
      </div>
      <div style="margin-bottom:24px;">
        <label style="display:block; margin-bottom:6px; font-weight:600; font-size:14px;">Timer Settings</label>
        <select id="qsTimer" style="width:100%; padding:8px; border-radius:6px; border:1px solid #d1d5db; font-size:14px; background:transparent; color:inherit;">
          <option value="300">5 Minutes</option>
          <option value="600" selected>10 Minutes</option>
          <option value="900">15 Minutes</option>
          <option value="0">Untimed Practice Mode</option>
        </select>
      </div>
      <div class="note-editor-actions" style="margin-top:0; justify-content:flex-end; display:flex;">
        <button class="save" id="startQuizBtn" style="background:#3b82f6; border-color:#2563eb; color:white; font-weight:bold; width:100%; padding:10px;">🚀 Generate & Start</button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  const nodeEl = document.querySelector(`.node[data-id="${id}"]`);
  if (nodeEl) {
    const rect = nodeEl.getBoundingClientRect();
    let left = rect.right + 12;
    let top = rect.top;
    let arrowClass = "arrow-left";

    const boxWidth = modal.offsetWidth || 400;
    const boxHeight = modal.offsetHeight || 300;

    if (left + boxWidth > window.innerWidth) {
      left = rect.left - boxWidth - 12;
      arrowClass = "arrow-right";
    }
    if (left < 10) { left = 10; arrowClass = "arrow-left"; }
    
    if (top + boxHeight > window.innerHeight) {
      top = window.innerHeight - boxHeight - 10;
    }
    if (top < 10) { top = 10; }

    modal.classList.add(arrowClass);
    modal.style.left = left + "px";
    modal.style.top = top + "px";
  } else {
    modal.style.top = "50%";
    modal.style.left = "50%";
    modal.style.transform = "translate(-50%, -50%)";
  }

  if (document.body.classList.contains('dark-mode')) {
    modal.querySelectorAll('select').forEach(sel => {
      sel.style.backgroundColor = '#2a2a2a';
      sel.style.color = '#e0e0e0';
      sel.style.borderColor = '#444';
    });
  }

  document.getElementById('closeQuizSettingsBtn').onclick = () => { modal.remove(); overlay.remove(); };
  overlay.onclick = () => { modal.remove(); overlay.remove(); };
  
  document.getElementById('startQuizBtn').onclick = () => {
    const qsCount = parseInt(document.getElementById('qsCount').value);
    const qsDiff = document.getElementById('qsDiff').value;
    const qsTimer = parseInt(document.getElementById('qsTimer').value);
    const qsLang = document.getElementById('qsLang').value;
    
    modal.remove();
    overlay.remove();
    
    generateQuizForNode(id, content, { qsCount, qsDiff, qsTimer, qsLang });
  };
}

async function fetchQuizFromAI(content, settings = { qsCount: 25, qsDiff: "Medium", qsLang: "English" }) {
  const apiKey = await getApiKey();
  if (!apiKey) {
    return null;
  }
  const languageMode = settings.qsLang === "Hindi" || settings.qsLang === "Both"
    ? settings.qsLang
    : "English";
  const includeEnglish = languageMode !== "Hindi";
  const includeHindi = languageMode !== "English";

  if (APP_CONFIG.dev && APP_CONFIG.dev.mockAIQuizResponse) {
    return new Promise(resolve => {
      setTimeout(() => {
        const mockQuestions = [];
        for (let i = 1; i <= settings.qsCount; i++) {
          const optionText = language => language === "en"
            ? Array.from({ length: 4 }, (_, index) => includeEnglish ? `Option ${String.fromCharCode(65 + index)} for Q${i}` : "")
            : Array.from({ length: 4 }, (_, index) => includeHindi ? `प्रश्न ${i} के लिए विकल्प ${String.fromCharCode(2309 + index)}` : "");
          mockQuestions.push({
            question: {
              en: includeEnglish ? `This is mock question ${i} generated for testing.` : "",
              hi: includeHindi ? `यह परीक्षण के लिए उत्पन्न मॉक प्रश्न ${i} है।` : ""
            },
            options: { en: optionText("en"), hi: optionText("hi") },
            answer: i % 4,
            explanation: {
              en: includeEnglish ? `This is a mock explanation for question ${i}. Option ${String.fromCharCode(65 + (i % 4))} is the correct answer.` : "",
              hi: includeHindi ? `यह प्रश्न ${i} का स्पष्टीकरण है। विकल्प ${String.fromCharCode(2309 + (i % 4))} सही उत्तर है।` : ""
            },
            pyq: i % 3 === 0 ? `SSC-202${i % 10}` : ""
          });
        }
        resolve(mockQuestions);
      }, 1500); // 1.5s delay to simulate network request
    });
  }

  const promptText = `Generate a ${settings.qsCount}-question multiple choice quiz based on the following mind map structure, detailed notes, and previous year question (PYQ) tags. Prioritize generating questions for topics that have PYQ tags.
The difficulty level should be ${settings.qsDiff}.
Language selection: ${languageMode}.
${languageMode === "Both"
    ? "Provide all questions, options, and explanations in both English and Hindi."
    : `Provide all questions, options, and explanations in ${languageMode} only. Put empty strings in the unselected language fields, and keep the unselected options array the same length using empty strings.`}
If a question is based on a PYQ of an Indian govt exam (or any exam mentioned in the tags), include the exam name and year in the "pyq" field.
Return ONLY a valid JSON array of objects with this exact structure:
[{"question": {"en": "...", "hi": "..."}, "options": {"en": ["...", "...", "...", "..."], "hi": ["...", "...", "...", "..."]}, "answer": 0, "explanation": {"en": "...", "hi": "..."}, "pyq": "Exam name and year if applicable, else empty string"}] // answer is the 0-based index of the correct option. Do NOT wrap in markdown code blocks.

Mind Map Content:
${content}`;

  try {
    const response = await fetch(getGeminiGenerateContentUrl(apiKey), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: promptText }] }],
        generationConfig: { temperature: 0.7 }
      })
    });

    if (!response.ok) {
      if (response.status >= 400 && response.status < 500) {
        throw new Error("INVALID_KEY_" + response.status);
      }
      throw new Error("API request failed with status: " + response.status);
    }
    
    const data = await response.json();
    let contentStr = data.candidates[0].content.parts[0].text;
    contentStr = contentStr.replace(/```json/g, '').replace(/```/g, '').trim(); // Prevent LLM formatting issues
    return JSON.parse(contentStr);
  } catch (err) {
    if (err.message.startsWith("INVALID_KEY_")) {
      const status = err.message.split("_")[2];
      localStorage.removeItem('googleApiKey');
      const loadingOverlay = document.getElementById('aiQuizLoadingOverlay');
      if (loadingOverlay) loadingOverlay.style.display = 'none';

      let errorMessage = `API Error (${status}): `;
      if (status === '429') {
        errorMessage += 'API quota exceeded. ';
      } else {
        errorMessage += 'The API key is invalid or expired. ';
      }
      errorMessage += 'Please provide a new API key.';
      alert(errorMessage);

      const newKey = await promptForApiKey();
      if (loadingOverlay && newKey) loadingOverlay.style.display = 'flex';
      
      if (newKey) {
        return await fetchQuizFromAI(content, settings);
      }
      return null;
    }
    alert("Error generating quiz: " + err.message);
    return null;
  }
}

async function generateQuizForNode(id, content, settings = { qsCount: 25, qsDiff: "Medium", qsTimer: 600, qsLang: "English", quizMode: "submit" }) {
  if (!content) {
    const node = find(currentMap, id);
    if (!node) return;
    content = extractTextForQuiz(node);
    if (!content || content.length < 10) {
      alert("Not enough text content in this branch to generate a quiz.");
      return;
    }
  }

  showFlashMessage("🤖 Generating Quiz from AI...");
  
  const loadingOverlay = document.createElement('div');
  loadingOverlay.id = 'aiQuizLoadingOverlay';
  loadingOverlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:99999;display:flex;flex-direction:column;justify-content:center;align-items:center;color:white;";
  loadingOverlay.innerHTML = `
    <style>
      @keyframes aiQuizSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
    </style>
    <div style="width:50px;height:50px;border:5px solid rgba(255,255,255,0.3);border-top:5px solid #ffffff;border-radius:50%;animation:aiQuizSpin 1s linear infinite;margin-bottom:16px;"></div>
    <div style="font-size:18px;font-weight:bold;">Generating Quiz...</div>
    <div style="font-size:14px;margin-top:8px;opacity:0.8;">Please wait while AI analyzes your notes.</div>
  `;
  document.body.appendChild(loadingOverlay);

  const quizData = await fetchQuizFromAI(content, settings);
  
  if (loadingOverlay) loadingOverlay.remove();
  
  if (quizData && Array.isArray(quizData)) {
    const quizLanguages = settings.qsLang === "Hindi" ? ["hi"] : settings.qsLang === "Both" ? ["en", "hi"] : ["en"];
    const defaultLang = quizLanguages.includes("en") ? "en" : "hi";
    
    // Save generated quiz on the node (do not add to global saved quizzes list)
    const node = find(currentMap, id);
    const existingQuizzes = getNodeQuizzes(node);
    const baseName = `${currentMap.text} - ${node ? node.text : 'Quiz'}`;
    let quizName = baseName;
    let suffix = 2;
    const existingNames = existingQuizzes.map(quiz => String(quiz.quizName || "").trim().toLowerCase());
    while (existingNames.includes(quizName.trim().toLowerCase())) {
      quizName = `${baseName} (${suffix})`;
      suffix++;
    }

    const quizExport = {
      id: uid(),
      quizName: quizName,
      mapName: currentMap.text,
      score: `0/${quizData.length}`,
      timerSeconds: settings.qsTimer,
      quizMode: settings.quizMode || 'submit',
      languages: quizLanguages,
      questions: quizData
    };

    pushHistory();
    if (node) {
      node.aiQuizzes = Array.isArray(node.aiQuizzes) ? node.aiQuizzes : [];
      node.aiQuizzes.push(quizExport);
    }
    await saveMap(activeId, currentMap.text, currentMap);
    await render();
    showFlashMessage("✅ Quiz saved to node!");

    showAIQuizModal(JSON.parse(JSON.stringify(quizData)), true, null, settings.qsTimer, id, defaultLang, quizName, settings.quizMode || 'submit', quizExport.id, quizLanguages);
  }
}

function editNodeQuiz(nodeId, quizId, quizRecord) {
  if (!isAdmin || !nodeId || !quizRecord) return;
  const node = find(currentMap, nodeId);
  if (!node || !findNodeQuiz(node, quizId)) return;
  let quizLanguages = Array.isArray(quizRecord.languages) && quizRecord.languages.length
    ? quizRecord.languages.filter(language => language === "en" || language === "hi")
    : ["en"];

  const asBilingual = value => typeof value === "string"
    ? { en: value, hi: value }
    : { en: value?.en || "", hi: value?.hi || "" };
  const getOptions = options => {
    if (Array.isArray(options)) return options.map(option => ({ en: option || "", hi: option || "" }));
    const count = Math.max(options?.en?.length || 0, options?.hi?.length || 0, 2);
    return Array.from({ length: count }, (_, index) => ({
      en: options?.en?.[index] || "",
      hi: options?.hi?.[index] || ""
    }));
  };

  const questions = (quizRecord.questions || []).map(question => ({
    ...clone(question),
    question: asBilingual(question.question),
    options: getOptions(question.options),
    explanation: asBilingual(question.explanation),
    answer: Number.isInteger(Number(question.answer)) ? Number(question.answer) : 0,
    pyq: question.pyq || ""
  }));
  const hasHindiQuizContent = questions.some(question =>
    question.question.hi.trim() ||
    question.explanation.hi.trim() ||
    question.options.some(option => option.hi.trim())
  );

  const overlay = document.createElement("div");
  overlay.id = "nodeQuizEditorOverlay";
  overlay.className = "quiz-editor-overlay";
  const modal = document.createElement("div");
  modal.id = "nodeQuizEditor";
  modal.className = "quiz-editor-modal";

  const syncForm = () => {
    questions.forEach((question, questionIndex) => {
      const getValue = (field, language) => modal.querySelector(`[data-question="${questionIndex}"][data-field="${field}"][data-language="${language}"]`)?.value ?? "";
      question.question = { en: getValue("question", "en"), hi: getValue("question", "hi") };
      question.explanation = { en: getValue("explanation", "en"), hi: getValue("explanation", "hi") };
      question.pyq = getValue("pyq").trim();
      question.answer = Number(modal.querySelector(`[data-question="${questionIndex}"][data-field="answer"]`)?.value || 0);
      question.options = question.options.map((option, optionIndex) => ({
        en: modal.querySelector(`[data-question="${questionIndex}"][data-option="${optionIndex}"][data-language="en"]`)?.value ?? "",
        hi: modal.querySelector(`[data-question="${questionIndex}"][data-option="${optionIndex}"][data-language="hi"]`)?.value ?? ""
      }));
    });
  };

  const renderQuestions = () => {
    const host = modal.querySelector("#quizQuestionEditorList");
    host.innerHTML = questions.map((question, questionIndex) => `
      <fieldset class="quiz-editor-question">
        <legend><span>${String(questionIndex + 1).padStart(2, "0")}</span> Question</legend>
        <div class="quiz-editor-bilingual">
          <label>English
            <textarea data-question="${questionIndex}" data-field="question" data-language="en" placeholder="Write the question in English" rows="3"></textarea>
          </label>
          <label>Hindi
            <textarea data-question="${questionIndex}" data-field="question" data-language="hi" placeholder="हिंदी अनुवाद उपलब्ध नहीं है" rows="3"></textarea>
          </label>
        </div>
        <div class="quiz-editor-section-title">Answer options <span>${question.options.length} options</span></div>
        <div class="quiz-editor-option-languages" aria-hidden="true"><span></span><span>English</span><span>Hindi</span><span></span></div>
        ${question.options.map((option, optionIndex) => `
          <div class="quiz-editor-option-row">
            <span class="quiz-editor-option-index">${String.fromCharCode(65 + optionIndex)}</span>
            <textarea data-question="${questionIndex}" data-option="${optionIndex}" data-language="en" aria-label="Question ${questionIndex + 1}, option ${optionIndex + 1}, English" placeholder="English option" rows="2"></textarea>
            <textarea data-question="${questionIndex}" data-option="${optionIndex}" data-language="hi" aria-label="Question ${questionIndex + 1}, option ${optionIndex + 1}, Hindi" placeholder="हिंदी अनुवाद उपलब्ध नहीं है" rows="2"></textarea>
            <button class="quiz-editor-icon-button" type="button" data-action="remove-option" data-question="${questionIndex}" data-option="${optionIndex}" title="Remove option" aria-label="Remove option ${optionIndex + 1}" ${question.options.length <= 2 ? "disabled" : ""}>×</button>
          </div>
        `).join("")}
        <div class="quiz-editor-question-tools">
          <button class="quiz-editor-text-button" type="button" data-action="add-option" data-question="${questionIndex}">＋ Add option</button>
          <label class="quiz-editor-correct-answer">Correct answer
            <select data-question="${questionIndex}" data-field="answer">
              ${question.options.map((_, optionIndex) => `<option value="${optionIndex}" ${question.answer === optionIndex ? "selected" : ""}>Option ${optionIndex + 1}</option>`).join("")}
            </select>
          </label>
          <label class="quiz-editor-pyq">PYQ tag
            <input data-question="${questionIndex}" data-field="pyq" value="${escapeHtml(question.pyq)}" placeholder="Exam and year (optional)">
          </label>
        </div>
        <details class="quiz-editor-explanation">
          <summary>Explanation <span>Optional</span></summary>
          <div class="quiz-editor-bilingual">
            <label>English
              <textarea data-question="${questionIndex}" data-field="explanation" data-language="en" placeholder="Explain the correct answer" rows="2"></textarea>
            </label>
            <label>Hindi
              <textarea data-question="${questionIndex}" data-field="explanation" data-language="hi" placeholder="हिंदी में व्याख्या उपलब्ध नहीं है" rows="2"></textarea>
            </label>
          </div>
        </details>
        <div class="quiz-editor-question-footer">
          <span>Question ${questionIndex + 1} of ${questions.length}</span>
          <button class="quiz-editor-text-button quiz-editor-danger-button" type="button" data-action="remove-question" data-question="${questionIndex}" ${questions.length <= 1 ? "disabled" : ""}>Remove question</button>
        </div>
      </fieldset>
    `).join("");

    questions.forEach((question, questionIndex) => {
      const setValue = (selector, value) => {
        const field = host.querySelector(selector);
        if (field) field.value = value;
      };
      setValue(`[data-question="${questionIndex}"][data-field="question"][data-language="en"]`, question.question.en);
      setValue(`[data-question="${questionIndex}"][data-field="question"][data-language="hi"]`, question.question.hi);
      setValue(`[data-question="${questionIndex}"][data-field="explanation"][data-language="en"]`, question.explanation.en);
      setValue(`[data-question="${questionIndex}"][data-field="explanation"][data-language="hi"]`, question.explanation.hi);
      question.options.forEach((option, optionIndex) => {
        setValue(`[data-question="${questionIndex}"][data-option="${optionIndex}"][data-language="en"]`, option.en);
        setValue(`[data-question="${questionIndex}"][data-option="${optionIndex}"][data-language="hi"]`, option.hi);
      });
    });
  };

  modal.innerHTML = `
    <header class="quiz-editor-header">
      <div class="quiz-editor-heading">
        <span class="quiz-editor-kicker">QUIZ BUILDER</span>
        <h2>Edit generated quiz</h2>
        <p class="quiz-editor-subtitle">Refine each question, answer, and explanation.</p>
      </div>
      <div class="quiz-editor-settings">
        <label class="quiz-editor-name-field">Quiz name
          <input id="nodeQuizName" value="${escapeHtml(quizRecord.quizName || "")}" placeholder="Name this quiz">
        </label>
        <label class="quiz-editor-time-field">Time limit
          <span class="quiz-editor-input-suffix"><input id="nodeQuizTimer" type="number" min="0" step="30" value="${Math.max(0, Number(quizRecord.timerSeconds) || 0)}"><span>sec</span></span>
          <small>Set to 0 for untimed</small>
        </label>
        <label class="quiz-editor-mode-field">Quiz mode
          <select id="nodeQuizMode"><option value="submit">Submit at end</option><option value="instant">Instant feedback</option></select>
        </label>
      </div>
      <button class="quiz-editor-close" id="cancelQuizEdit" type="button" aria-label="Close quiz editor" title="Close">×</button>
    </header>
    <div id="quizQuestionEditorList" class="quiz-editor-question-list"></div>
    <footer class="quiz-editor-footer">
      <button class="quiz-editor-text-button quiz-editor-danger-button" id="removeHindiQuiz" type="button" ${hasHindiQuizContent ? "" : "hidden"}>Remove Hindi content</button>
      <button class="quiz-editor-add-question" id="addQuizQuestion" type="button">＋ Add question</button>
      <div><button class="quiz-editor-cancel" id="cancelQuizEditFooter" type="button">Cancel</button><button class="quiz-editor-save" id="saveQuizEdit" type="button">Save changes</button></div>
    </footer>
  `;
  document.body.append(overlay, modal);
  document.getElementById("nodeQuizMode").value = quizRecord.quizMode === "instant" ? "instant" : "submit";
  renderQuestions();

  modal.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    syncForm();
    const questionIndex = Number(button.dataset.question);
    const question = questions[questionIndex];
    if (!question) return;

    if (button.dataset.action === "add-option") {
      question.options.push({ en: "", hi: "" });
    } else if (button.dataset.action === "remove-option" && question.options.length > 2) {
      const optionIndex = Number(button.dataset.option);
      question.options.splice(optionIndex, 1);
      if (question.answer === optionIndex) question.answer = Math.min(optionIndex, question.options.length - 1);
      else if (question.answer > optionIndex) question.answer--;
    } else if (button.dataset.action === "remove-question" && questions.length > 1) {
      questions.splice(questionIndex, 1);
    }
    renderQuestions();
  });

  const closeEditor = () => {
    overlay.remove();
    modal.remove();
  };
  document.getElementById("cancelQuizEdit").onclick = closeEditor;
  document.getElementById("cancelQuizEditFooter").onclick = closeEditor;
  overlay.onclick = closeEditor;
  document.getElementById("addQuizQuestion").onclick = () => {
    syncForm();
    questions.push({
      question: { en: "", hi: "" },
      options: Array.from({ length: 4 }, () => ({ en: "", hi: "" })),
      answer: 0,
      explanation: { en: "", hi: "" },
      pyq: ""
    });
    renderQuestions();
    modal.querySelector("#quizQuestionEditorList").lastElementChild?.scrollIntoView({ behavior: "smooth", block: "end" });
  };

  document.getElementById("removeHindiQuiz").onclick = () => {
    syncForm();
    questions.forEach(question => {
      question.question.hi = "";
      question.explanation.hi = "";
      question.options.forEach(option => { option.hi = ""; });
    });
    quizLanguages = quizLanguages.filter(language => language !== "hi");
    document.getElementById("removeHindiQuiz").hidden = true;
    renderQuestions();
  };

  document.getElementById("saveQuizEdit").onclick = async () => {
    syncForm();
    const quizName = document.getElementById("nodeQuizName").value.trim();
    const timerSeconds = Math.max(0, Number.parseInt(document.getElementById("nodeQuizTimer").value, 10) || 0);
    const quizMode = document.getElementById("nodeQuizMode").value === "instant" ? "instant" : "submit";
    const invalidQuestion = questions.findIndex(question =>
      quizLanguages.some(language =>
        !question.question[language].trim() || question.options.some(option => !option[language].trim())
      ) || question.options.length < 2 ||
      question.answer < 0 || question.answer >= question.options.length
    );
    if (!quizName) {
      alert("Enter a quiz name.");
      return;
    }
    if (invalidQuestion >= 0) {
      const requiredLanguageNames = quizLanguages.map(language => language === "hi" ? "Hindi" : "English").join(" and ");
      alert(`Question ${invalidQuestion + 1} needs ${requiredLanguageNames} question text and at least two answer options.`);
      return;
    }

    pushHistory();
    updateNodeQuiz(node, quizId, savedQuiz => {
      savedQuiz.quizName = quizName;
      savedQuiz.timerSeconds = timerSeconds;
      savedQuiz.quizMode = quizMode;
      savedQuiz.languages = quizLanguages;
      savedQuiz.questions = questions.map(question => ({
        ...question,
        options: {
          en: question.options.map(option => option.en),
          hi: question.options.map(option => option.hi)
        }
      }));
      savedQuiz.score = `0/${questions.length}`;
    });
    await saveMap(activeId, currentMap.text, currentMap);
    closeEditor();
    await render();
    showFlashMessage("Quiz changes saved.");
  };
}

async function showAIQuizModal(quizData, isRetake = false, savedQuizId = null, timerSeconds = 600, nodeId = null, defaultLang = 'en', quizTitle = null, quizMode = 'submit', nodeQuizId = null, availableLanguages = ["en", "hi"]) {
  availableLanguages = Array.isArray(availableLanguages) && availableLanguages.length
    ? availableLanguages.filter(language => language === "en" || language === "hi")
    : ["en", "hi"];
  const hasTranslationContent = Array.isArray(quizData) && quizData.some(question => {
    const hasEnglishAndHindi = value => {
      if (!value || typeof value !== "object") return false;
      if (Array.isArray(value)) return false;
      if (typeof value.en === "string" && value.en.trim() && typeof value.hi === "string" && value.hi.trim() && value.hi.trim() !== value.en.trim()) return true;
      if (Array.isArray(value.en) && Array.isArray(value.hi)) {
        return value.en.some((english, index) => {
          const englishText = String(english || "").trim();
          const hindiText = String(value.hi[index] || "").trim();
          return englishText && hindiText && hindiText !== englishText;
        });
      }
      return false;
    };
    return [question?.question, question?.options, question?.explanation].some(hasEnglishAndHindi);
  });
  const existing = document.getElementById('aiQuizModal');
  const existingOverlay = document.getElementById('aiQuizOverlay');
  if (existing) existing.remove();
  if (existingOverlay) {
    if (existingOverlay.open) existingOverlay.close();
    document.body.style.overflow = existingOverlay.dataset.previousBodyOverflow || "";
    existingOverlay.remove();
  }

  // Shuffle for retakes
  if (isRetake) {
    showFlashMessage("🔄 Shuffling questions for a new attempt!");
    const originalQuestionOrder = quizData.slice();
    // Shuffle questions
    for (let i = quizData.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [quizData[i], quizData[j]] = [quizData[j], quizData[i]];
    }
    if (quizData.length > 1 && quizData.every((question, index) => question === originalQuestionOrder[index])) {
      [quizData[0], quizData[1]] = [quizData[1], quizData[0]];
    }
    // Shuffle options
    quizData.forEach(q => {
        if (Array.isArray(q.options)) {
            const correctAnswerText = q.options[q.answer];
            for (let i = q.options.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [q.options[i], q.options[j]] = [q.options[j], q.options[i]];
            }
            q.answer = q.options.findIndex(opt => opt === correctAnswerText);
        } else if (q.options && q.options.en && q.options.hi) {
            const correctAnswerText = q.options.en[q.answer];
            for (let i = q.options.en.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [q.options.en[i], q.options.en[j]] = [q.options.en[j], q.options.en[i]];
                [q.options.hi[i], q.options.hi[j]] = [q.options.hi[j], q.options.hi[i]];
            }
            q.answer = q.options.en.findIndex(opt => opt === correctAnswerText);
        }
    });
  }

  const overlay = document.createElement('dialog');
  overlay.id = 'aiQuizOverlay';
  overlay.setAttribute("aria-label", "Quiz");
  overlay.style.cssText = "position:fixed;inset:0;display:flex;box-sizing:border-box;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:rgba(15,23,42,.48);";
  overlay.dataset.previousBodyOverflow = document.body.style.overflow;
  document.body.appendChild(overlay);
  document.body.style.overflow = "hidden";

  const modal = document.createElement('div');
  modal.id = 'aiQuizModal';
  modal.className = "note-editor ai-quiz-wrapper"; 
  modal.setAttribute("data-lang", defaultLang);
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.style.cssText = "position:relative;inset:auto;width:100%;max-width:none;min-width:0;height:100%;min-height:0;max-height:none;flex:1 1 auto;display:flex;flex-direction:column;margin:0;padding:0;box-sizing:border-box;cursor:default;overflow:hidden;resize:none;border:0;border-radius:0;";

  let currentQuestionIndex = 0;
  let isSubmitted = false;
  let skipSubmitConfirm = false;
  let quizModeState = quizMode === 'instant' ? 'instant' : 'submit';

  const renderDualLang = (obj, field) => {
    if (typeof obj[field] === 'string' || Array.isArray(obj[field])) {
      return `<span class="lang-en">${escapeHtml(obj[field])}</span><span class="lang-hi">${escapeHtml(obj[field])}</span>`;
    }
    if (obj[field] && typeof obj[field] === 'object') {
      const englishText = obj[field].en || obj[field].hi || '';
      const hindiText = obj[field].hi || obj[field].en || '';
      return `<span class="lang-en">${escapeHtml(englishText)}</span><span class="lang-hi">${escapeHtml(hindiText)}</span>`;
    }
    return '';
  };

  const renderDualLangOpt = (q, j) => {
    if (Array.isArray(q.options)) {
      return `<span class="lang-en">${escapeHtml(q.options[j])}</span><span class="lang-hi">${escapeHtml(q.options[j])}</span>`;
    }
    if (q.options && q.options.en && q.options.hi) {
      const englishText = q.options.en[j] || q.options.hi[j] || '';
      const hindiText = q.options.hi[j] || q.options.en[j] || '';
      return `<span class="lang-en">${escapeHtml(englishText)}</span><span class="lang-hi">${escapeHtml(hindiText)}</span>`;
    }
    return '';
  };

  const getCorrectOptHtml = (q) => {
    if (Array.isArray(q.options)) {
      const answer = escapeHtml(q.options[q.answer] || "");
      return `<span class="lang-en">${answer}</span><span class="lang-hi">${answer}</span>`;
    }
    return `<span class="lang-en">${escapeHtml(q.options.en[q.answer])}</span><span class="lang-hi">${escapeHtml(q.options.hi[q.answer])}</span>`;
  };

  let displayTitle = quizTitle || (quizData && quizData.quizName) || '';
  if (!displayTitle && savedQuizId) {
    try {
      const loaded = await loadQuiz(savedQuizId);
      if (loaded) displayTitle = loaded.quizName || loaded.mapName || `${currentMap ? currentMap.text : 'Quiz'}`;
    } catch (e) {
      displayTitle = displayTitle || `${currentMap ? currentMap.text : 'Quiz'}`;
    }
  }
  displayTitle = displayTitle || '🤖 AI Generated Quiz';

  const showDeleteBtn = isAdmin && Boolean(savedQuizId || (nodeId && getNodeQuizzes(find(currentMap, nodeId)).length));

  let html = `
  <style>
    .ai-quiz-wrapper[data-lang="en"] .lang-hi { display: none !important; }
    .ai-quiz-wrapper[data-lang="hi"] .lang-en { display: none !important; }
    .ai-quiz-wrapper .lang-en,
    .ai-quiz-wrapper .lang-hi { white-space: pre-wrap; }
  </style>
  <div class="note-editor-header" style="padding:20px; border-bottom:1px solid rgba(128,128,128,0.2); font-size:18px; display:flex; justify-content:space-between; align-items:center; flex-shrink:0;">
    <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
      <span id="aiQuizTitle">${escapeHtml(displayTitle)}</span>
      <button id="toggleQuizLangBtn" style="background:transparent; border:1px solid #d1d5db; border-radius:4px; padding:4px 8px; font-size:12px; cursor:pointer; color:inherit;">
        🌐 Translate
      </button>
      <select id="quizModeSelect" style="padding:4px 8px; border-radius:6px; border:1px solid #d1d5db; font-size:12px; background:transparent; color:inherit;">
        <option value="submit" ${quizModeState === 'submit' ? 'selected' : ''}>📝 Submit at End</option>
        <option value="instant" ${quizModeState === 'instant' ? 'selected' : ''}>⚡ Instant Feedback</option>
      </select>
    </div>
    <span id="aiQuizTimer" style="color:#ef4444; font-weight:bold; font-size:16px;">
      ${timerSeconds > 0 ? Math.floor(timerSeconds/60).toString().padStart(2,'0') + ':' + (timerSeconds%60).toString().padStart(2,'0') : 'Untimed'}
    </span>
  </div>
  <div style="padding:12px 20px; border-bottom:1px solid rgba(128,128,128,0.15); display:flex; flex-wrap:wrap; gap:6px; max-height:120px; overflow-y:auto; flex-shrink:0;" id="quizNavGrid">
    ${quizData.map((_, i) => `<button class="quiz-nav-btn ${i === 0 ? 'active visited' : ''}" data-index="${i}">${i + 1}</button>`).join('')}
  </div>
  <div style="padding:20px; overflow-y:auto; flex:1; min-height:0;">`;

  quizData.forEach((q, i) => {
    const pyqSuffix = q.pyq ? ` <span class="quiz-pyq-tag">(${escapeHtml(q.pyq)})</span>` : '';
    const numOptions = Array.isArray(q.options) ? q.options.length : (q.options?.en?.length || 4);
    html += `<div class="quiz-question-container" id="quiz-q-container-${i}" style="display: ${i === 0 ? 'block' : 'none'}; margin-bottom:10px;">
      <p style="margin-top:0; margin-bottom:14px; font-weight:600; font-size:15px; line-height:1.5;">Q${i+1}: ${renderDualLang(q, 'question')}${pyqSuffix}</p>
      ${Array.from({ length: numOptions }).map((_, j) => `
        <label style="display:flex; align-items:flex-start; gap:8px; margin-bottom:10px; cursor:pointer; padding:6px; border-radius:6px; transition:background 0.2s;" class="quiz-opt-label">
          <input type="radio" name="q${i}" value="${j}" style="margin-top:2px;"> <span style="font-size:14px; line-height:1.4;">${renderDualLangOpt(q, j)}</span>
        </label>
      `).join('')}
      <div class="feedback" id="feedback-q${i}" style="display:none; font-size:13px; font-weight:bold; margin-top:8px;"></div>
      <div class="explanation" id="explanation-q${i}" style="display:none; font-size:13px; margin-top:8px; padding: 10px; background: #f0fdf4; border-left: 4px solid #22c55e; color: #15803d; border-radius: 4px; line-height:1.5;"></div>
    </div>`;
  });

  html += `</div>
  <div class="note-editor-actions" style="margin-top:0; padding:16px 20px; border-top:1px solid rgba(128,128,128,0.2); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; flex-shrink:0;">
    <div style="display:flex; gap:8px;">
      <button class="cancel" id="prevQuizBtn" disabled>◀ Prev</button>
      <button class="cancel" id="nextQuizBtn" ${quizData.length <= 1 ? 'disabled' : ''}>Next ▶</button>
    </div>
    <div id="quizActionButtons" style="display:flex; gap:8px; flex-wrap:wrap; justify-content:flex-end;">
      ${isAdmin && nodeId && nodeQuizId ? `<button class="cancel" id="editAiQuizBtn">✏️ Edit quiz</button>` : ''}
      ${showDeleteBtn ? `<button class="cancel" id="deleteAiQuizBtn" style="background:#fee2e2; color:#ef4444; border-color:#fca5a5;">🗑️ Delete</button>` : ''}
      ${isAdmin ? `<button class="cancel" id="exportAiQuizBtn" style="background:#10b981; border-color:#059669; color:white;">⬇️ Export</button>` : ''}
      <button class="cancel" id="closeAiQuizBtn">Close</button>
      <button class="save" id="submitAiQuizBtn">Submit</button>
    </div>
  </div>
  `;

  modal.innerHTML = html;
  overlay.appendChild(modal);
  overlay.showModal();
  
  const toggleQuizLangBtn = document.getElementById('toggleQuizLangBtn');
  if (toggleQuizLangBtn) {
    toggleQuizLangBtn.hidden = !hasTranslationContent;
    toggleQuizLangBtn.onclick = () => {
      if (toggleQuizLangBtn.hidden) return;
      const current = modal.getAttribute("data-lang");
      modal.setAttribute("data-lang", current === "en" ? "hi" : "en");
    };
  }

  const persistQuizMode = async () => {
    if (!isAdmin) return;
    try {
      if (savedQuizId) {
        const existing = await loadQuiz(savedQuizId);
        if (!existing) return;
        const updated = { ...existing, quizMode: quizModeState, questions: quizData };
        await saveQuiz(savedQuizId, existing.quizName || existing.mapName || existing.name || 'Quiz', updated);
      } else if (nodeId) {
        const node = find(currentMap, nodeId);
        if (!node) return;
        updateNodeQuiz(node, nodeQuizId, quiz => {
          quiz.quizMode = quizModeState;
          quiz.questions = quizData;
        });
        await saveMap(activeId, currentMap.text, currentMap);
      }
    } catch (e) {
      console.error('Unable to persist quiz mode', e);
    }
  };

  const showQuestionFeedback = (qIndex, selectedValue, { autoAdvance = false, showResult = false } = {}) => {
    const q = quizData[qIndex];
    const feedback = document.getElementById(`feedback-q${qIndex}`);
    const explanationDiv = document.getElementById(`explanation-q${qIndex}`);
    const navBtn = modal.querySelector(`.quiz-nav-btn[data-index="${qIndex}"]`);
    const optionInputs = modal.querySelectorAll(`input[name="q${qIndex}"]`);
    const selectedRadio = selectedValue === null ? null : modal.querySelector(`input[name="q${qIndex}"][value="${selectedValue}"]`);
    const correctRadio = modal.querySelector(`input[name="q${qIndex}"][value="${q.answer}"]`);

    if (!feedback || !explanationDiv || !navBtn) return;

    q.userAnswer = selectedValue === null ? null : parseInt(selectedValue, 10);
    navBtn.classList.remove('answered', 'correct', 'wrong', 'unattempted');
    if (quizModeState === 'instant' || showResult) {
      optionInputs.forEach(r => r.disabled = true);
    }

    if (!showResult) {
      navBtn.classList.add('answered');
      navBtn.classList.add('visited');
      return;
    }

    if (selectedValue === null) {
      feedback.style.display = 'block';
      feedback.innerHTML = `⚠️ <span class="lang-en">Please select an answer.</span><span class="lang-hi">कृपया एक उत्तर चुनें।</span> (Correct: ${getCorrectOptHtml(q)})`;
      feedback.style.color = '#f59e0b';
      navBtn.classList.add('unattempted');
    } else if (parseInt(selectedValue, 10) === q.answer) {
      feedback.style.display = 'none';
      navBtn.classList.add('correct');
    } else {
      feedback.style.display = 'none';
      if (selectedRadio && selectedRadio.parentElement) {
        selectedRadio.parentElement.style.color = '#ef4444';
        selectedRadio.parentElement.style.textDecoration = 'line-through';
      }
      navBtn.classList.add('wrong');
    }

    if (correctRadio && correctRadio.parentElement) {
      correctRadio.parentElement.style.background = '#d1fae5';
      correctRadio.parentElement.style.color = '#065f46';
      correctRadio.parentElement.style.fontWeight = 'bold';
    }

    if (q.explanation) {
      const explanationText = renderDualLang(q, 'explanation');
      if (explanationText) {
        explanationDiv.innerHTML = `💡 <strong><span class="lang-en">Explanation</span><span class="lang-hi">व्याख्या</span>:</strong> ${explanationText}`;
        explanationDiv.style.display = 'block';
      }
    }

    if (autoAdvance && quizModeState === 'instant') {
      window.setTimeout(() => {
        if (isSubmitted || !document.getElementById('aiQuizModal')) return;
        if (currentQuestionIndex < quizData.length - 1) {
          currentQuestionIndex++;
          updateQuizView();
        } else {
          skipSubmitConfirm = true;
          document.getElementById('submitAiQuizBtn').click();
          skipSubmitConfirm = false;
        }
      }, 900);
    }
  };

  // Pagination Update Logic
  function updateQuizView() {
    modal.querySelectorAll('.quiz-question-container').forEach((el, i) => {
      el.style.display = i === currentQuestionIndex ? 'block' : 'none';
    });
    modal.querySelectorAll('.quiz-nav-btn').forEach((btn, i) => {
      btn.classList.toggle('active', i === currentQuestionIndex);
      if (!isSubmitted && i === currentQuestionIndex) {
        btn.classList.add('visited');
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    });
    document.getElementById('prevQuizBtn').disabled = currentQuestionIndex === 0;
    document.getElementById('nextQuizBtn').disabled = currentQuestionIndex === quizData.length - 1;
  }

  // Bind Navigation Events
  document.getElementById('prevQuizBtn').onclick = () => {
    if (currentQuestionIndex > 0) {
      currentQuestionIndex--;
      updateQuizView();
    }
  };
  document.getElementById('nextQuizBtn').onclick = () => {
    if (currentQuestionIndex < quizData.length - 1) {
      currentQuestionIndex++;
      updateQuizView();
    }
  };
  modal.querySelectorAll('.quiz-nav-btn').forEach(btn => {
    btn.onclick = () => {
      currentQuestionIndex = parseInt(btn.dataset.index);
      updateQuizView();
    };
  });

  const modeSelect = document.getElementById('quizModeSelect');
  if (modeSelect) {
    modeSelect.onchange = async () => {
      quizModeState = modeSelect.value === 'instant' ? 'instant' : 'submit';
      await persistQuizMode();
      showFlashMessage(`✅ Quiz mode set to ${quizModeState === 'instant' ? 'Instant Feedback' : 'Submit at End'}`);
    };
  }

  let pendingReviewSave = Promise.resolve();
  const quizProgressTitle = nodeId && find(currentMap, nodeId)?.text
    ? find(currentMap, nodeId).text
    : displayTitle;
  const buildQuizProgressItem = (q, index, selectedValue) => {
    const options = Array.isArray(q.options) ? q.options : q.options?.en || [];
    const hasAnswer = selectedValue !== null && selectedValue !== undefined;
    return {
      id: index + 1,
      subject: currentMap?.text || "General",
      question: typeof q.question === "string" ? q.question : q.question?.en || q.question?.hi || "",
      answer: options[q.answer] || "",
      userAnswer: hasAnswer ? options[parseInt(selectedValue, 10)] || selectedValue : null,
      correct: hasAnswer && parseInt(selectedValue, 10) === q.answer,
      nodeId,
      explanation: typeof q.explanation === "string" ? q.explanation : q.explanation?.en || q.explanation?.hi || ""
    };
  };

  // Mark as Answered on Click
  modal.querySelectorAll('input[type="radio"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      if (isSubmitted) return;
      const qIndex = parseInt(e.target.name.substring(1));
      showQuestionFeedback(qIndex, e.target.value, { autoAdvance: false, showResult: quizModeState === 'instant' });
      const question = quizData[qIndex];
      if (quizModeState === 'instant' && parseInt(e.target.value, 10) !== question.answer) {
        const item = buildQuizProgressItem(question, qIndex, e.target.value);
        pendingReviewSave = pendingReviewSave
          .then(() => recordStudyReviewItems({ type: "quiz", title: quizProgressTitle, items: [item] }))
          .catch(error => console.error("Unable to save quiz review progress", error));
      }
    });
  });

  const bindExport = (scoreText) => {
    const exportBtn = document.getElementById('exportAiQuizBtn');
    if (isAdmin && exportBtn) {
      exportBtn.onclick = async () => {
        if (!isAdmin) return;
        showFlashMessage("⬇️ Exporting Quiz JSON...");
        
        let exportName = currentMap.text ? safeName(currentMap.text) + "_quiz" : "quiz";
        let actualQuizName = currentMap.text ? `${currentMap.text} - Quiz` : "Quiz";
        
        if (savedQuizId) {
          const existingQuizzes = await listQuizzes();
          const existing = existingQuizzes.find(q => q.id === savedQuizId);
          if (existing && existing.name) {
            exportName = safeName(existing.name);
            actualQuizName = existing.name;
          }
        } else if (nodeId) {
          const node = find(currentMap, nodeId);
          const quiz = findNodeQuiz(node, nodeQuizId);
          if (quiz && quiz.quizName) {
            exportName = safeName(quiz.quizName);
            actualQuizName = quiz.quizName;
          }
        }

        const quizExport = {
          quizName: actualQuizName,
          mapName: currentMap.text,
          score: scoreText,
          timerSeconds: timerSeconds,
          quizMode: quizModeState,
          questions: quizData
        };
        const b = new Blob([JSON.stringify(quizExport, null, 2)], {type: "application/json"});
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `${exportName}.json`;
        a.click();
      };
    }
  };
  bindExport("Not submitted");

  let timeLeft = timerSeconds;
  let timerInterval = null;
  let isTimeUp = false;
  const closeQuizModal = () => {
    if (timerInterval) clearInterval(timerInterval);
    document.removeEventListener("keydown", handleQuizEscape);
    document.body.style.overflow = overlay.dataset.previousBodyOverflow || "";
    if (overlay.open) overlay.close();
    overlay.remove();
  };
  const requestQuizClose = () => {
    if (!isSubmitted && !confirm("Are you sure you want to close this quiz? Your answers will be lost.")) return;
    closeQuizModal();
  };
  overlay.oncancel = event => {
    event.preventDefault();
    requestQuizClose();
  };
  const handleQuizEscape = event => {
    if (event.key === "Escape") {
      event.preventDefault();
      requestQuizClose();
    }
  };
  document.addEventListener("keydown", handleQuizEscape);
  
  if (timeLeft > 0) {
    timerInterval = setInterval(() => {
      timeLeft--;
      const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
      const s = (timeLeft % 60).toString().padStart(2, '0');
      const timerEl = document.getElementById('aiQuizTimer');
      if (timerEl) timerEl.textContent = `${m}:${s}`;
      
      if (timeLeft <= 0) {
        clearInterval(timerInterval);
        isTimeUp = true;
        document.getElementById('submitAiQuizBtn').click();
        alert("Time is up! Your answers have been automatically submitted.");
      }
    }, 1000);
  }

  modal.addEventListener("click", event => {
    if (event.target.id !== "editAiQuizBtn" || !isAdmin || !nodeId || !nodeQuizId) return;
    const node = find(currentMap, nodeId);
    const quiz = findNodeQuiz(node, nodeQuizId);
    if (!quiz) return;
    closeQuizModal();
    editNodeQuiz(nodeId, nodeQuizId, clone(quiz));
  });

  document.getElementById('closeAiQuizBtn').onclick = () => {
    requestQuizClose();
  };

  if (savedQuizId || nodeId) {
    const delBtn = document.getElementById('deleteAiQuizBtn');
    if (isAdmin && delBtn) {
      delBtn.onclick = async () => {
        if (!isAdmin) return;
        if (!confirm("Are you sure you want to delete this saved quiz?")) return;
        if (savedQuizId) {
          await deleteQuizDB(savedQuizId);
          closeQuizModal();
          showFlashMessage("🗑️ Quiz deleted successfully!");
        } else if (nodeId) {
          pushHistory();
          const node = find(currentMap, nodeId);
          deleteNodeQuiz(node, nodeQuizId);
          await saveMap(activeId, currentMap.text, currentMap);
          closeQuizModal();
          render();
          showFlashMessage("🗑️ Quiz removed from node.");
        }
      };
    }
  }
  
  document.getElementById('submitAiQuizBtn').onclick = async () => {
    if (!skipSubmitConfirm && !isTimeUp && !confirm("Are you sure you want to submit your answers?")) return;
    
    if (timerInterval) clearInterval(timerInterval);
    isSubmitted = true;
    let score = 0;
    
    quizData.forEach((q, i) => {
      const selected = document.querySelector(`input[name="q${i}"]:checked`);
      const navBtn = modal.querySelector(`.quiz-nav-btn[data-index="${i}"]`);
      
      navBtn.classList.remove('answered', 'correct', 'wrong', 'unattempted');
      
      if (!selected) {
        showQuestionFeedback(i, null, { showResult: true });
      } else if (parseInt(selected.value) === q.answer) {
        showQuestionFeedback(i, selected.value, { showResult: true });
        score++;
      } else {
        showQuestionFeedback(i, selected.value, { showResult: true });
      }
    });

    await pendingReviewSave;
    await recordStudyAttempt({
      type: "quiz",
      title: quizProgressTitle,
      score,
      total: quizData.length,
      items: quizData.map((q, i) => {
        const selected = document.querySelector(`input[name="q${i}"]:checked`);
        return buildQuizProgressItem(q, i, selected ? selected.value : null);
      })
    }).catch(error => console.error("Unable to save quiz progress", error));
    
    const header = modal.querySelector('.note-editor-header');
    header.innerHTML = `<div style="display:flex; align-items:center; gap:12px;">
      <span>Quiz Results (Score: ${score}/${quizData.length})</span>
      <button id="toggleQuizLangBtn" ${hasTranslationContent ? "" : "hidden"} style="background:transparent; border:1px solid #d1d5db; border-radius:4px; padding:4px 8px; font-size:12px; cursor:pointer; color:inherit;">
        🌐 Translate
      </button>
    </div>
    <span id="aiQuizTimer" style="color:#6b7280; font-weight:normal; font-size:16px;">Finished</span>`;
    
    document.getElementById('toggleQuizLangBtn').onclick = () => {
      const current = modal.getAttribute("data-lang");
      modal.setAttribute("data-lang", current === "en" ? "hi" : "en");
    };

    // Jump to the first incorrectly answered question or back to start
    currentQuestionIndex = 0;
    updateQuizView();

    const actionsDiv = document.getElementById('quizActionButtons');
    actionsDiv.innerHTML = `
      ${isAdmin && nodeId && nodeQuizId ? `<button class="cancel" id="editAiQuizBtn">✏️ Edit quiz</button>` : ''}
      ${showDeleteBtn ? `<button class="cancel" id="deleteAiQuizBtn" style="background:#fee2e2; color:#ef4444; border-color:#fca5a5;">🗑️ Delete</button>` : ''}
      ${isAdmin ? `<button class="cancel" id="exportAiQuizBtn" style="background:#10b981; border-color:#059669; color:white;">⬇️ Export</button>` : ''}
      <button class="cancel" id="closeAiQuizBtn">Close</button>
      <button class="save" id="retakeAiQuizBtn">🔄 Retake</button>
    `;

    bindExport(`${score}/${quizData.length}`);

    if (savedQuizId || nodeId) {
      const delBtn2 = document.getElementById('deleteAiQuizBtn');
      if (isAdmin && delBtn2) {
        delBtn2.onclick = async () => {
          if (!isAdmin) return;
          if (!confirm("Are you sure you want to delete this saved quiz?")) return;
          if (savedQuizId) {
            await deleteQuizDB(savedQuizId);
            closeQuizModal();
            showFlashMessage("🗑️ Quiz deleted successfully!");
          } else if (nodeId) {
            pushHistory();
            const node = find(currentMap, nodeId);
            deleteNodeQuiz(node, nodeQuizId);
            await saveMap(activeId, currentMap.text, currentMap);
            closeQuizModal();
            render();
            showFlashMessage("🗑️ Quiz removed from node.");
          }
        };
      }
    }

    document.getElementById('closeAiQuizBtn').onclick = () => {
      closeQuizModal();
    };
    document.getElementById('retakeAiQuizBtn').onclick = async () => {
      const currentLang = modal.getAttribute("data-lang") || 'en';
      closeQuizModal();
      let title = null;
      let retakeQuizData = quizData;
      if (savedQuizId) {
        try {
          const existing = await loadQuiz(savedQuizId);
          if (existing) {
            retakeQuizData = JSON.parse(JSON.stringify(existing.questions));
            title = existing.quizName || existing.mapName || (currentMap ? `${currentMap.text} - Quiz` : 'Quiz');
          }
        } catch (e) {
          // ignore
        }
      } else if (nodeId) {
        const node = find(currentMap, nodeId);
        const quiz = findNodeQuiz(node, nodeQuizId);
        if (quiz) {
          retakeQuizData = JSON.parse(JSON.stringify(quiz.questions));
          title = quiz.quizName || (node.text ? `${node.text} - Quiz` : (currentMap ? `${currentMap.text} - Quiz` : 'Quiz'));
        }
      }
      showAIQuizModal(JSON.parse(JSON.stringify(retakeQuizData)), true, savedQuizId, timerSeconds, nodeId, currentLang, title, quizModeState, nodeQuizId, availableLanguages);
    };

  };
}

function studyStreak(attempts) {
  const days = new Set(attempts
    .filter(attempt => attempt?.date)
    .map(attempt => localDateKey(attempt.date)));
  let streak = 0;
  const cursor = new Date();
  while (days.has(localDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function closeProgressDashboard() {
  const overlay = document.getElementById("studyDashboardOverlay");
  if (overlay) {
    document.removeEventListener("keydown", overlay.closeDashboardOnEscape);
    document.body.style.overflow = overlay.dataset.previousBodyOverflow || "";
    overlay.remove();
  }
  document.getElementById("studyDashboardModal")?.remove();
}

async function openProgressDashboard(filterState = {}, options = {}) {
  if (!APP_CONFIG.features.studyDashboard) return;
  const existingOverlay = document.getElementById("studyDashboardOverlay");
  const existingModal = document.getElementById("studyDashboardModal");
  const progress = await loadStudyProgress();
  const selectedDate = filterState.date || localDateKey();
  const items = Object.values(progress.reviewItems);
  const hasUserAnswer = item => item.userAnswer !== null && item.userAnswer !== undefined && item.userAnswer !== "";
  const dueItems = items
    .filter(item => !item.correct && hasUserAnswer(item) && new Date(item.nextReviewAt) <= new Date())
    .sort((a, b) => new Date(a.nextReviewAt) - new Date(b.nextReviewAt));
  const subjects = [...new Set(items.map(item => item.subject).filter(Boolean))].sort();
  const titles = [...new Set(items.map(item => item.title).filter(Boolean))].sort();
  const isDue = item => new Date(item.nextReviewAt) <= new Date();
  const matchesFilter = item => {
    if (filterState.subject && item.subject !== filterState.subject) return false;
    if (filterState.source && item.type !== filterState.source) return false;
    if (filterState.title && item.title !== filterState.title) return false;
    if (filterState.reviewed === "reviewed" && !isReviewItemReviewed(item)) return false;
    if (filterState.reviewed === "unreviewed" && isReviewItemReviewed(item)) return false;
    return true;
  };
  const filteredItems = items.filter(item => !item.correct && hasUserAnswer(item)).filter(matchesFilter);
  const dayTodos = progress.todos.filter(todo => todo.date === selectedDate);
  const completedTodos = dayTodos.filter(todo => todo.completed).length;
  const todoProgress = dayTodos.length ? Math.round((completedTodos / dayTodos.length) * 100) : 0;
  const attempted = progress.attempts.reduce((sum, attempt) => sum + attempt.attempted, 0);
  const correct = progress.attempts.reduce((sum, attempt) => sum + attempt.correct, 0);
  const accuracy = attempted ? Math.round((correct / attempted) * 100) : 0;
  const historyAttempts = progress.attempts.filter(attempt => localDateKey(new Date(attempt.date)) === selectedDate);
  const historyAttempted = historyAttempts.reduce((sum, attempt) => sum + Number(attempt.attempted || 0), 0);
  const historyCorrect = historyAttempts.reduce((sum, attempt) => sum + Number(attempt.correct || 0), 0);
  const historyIncorrect = Math.max(historyAttempted - historyCorrect, 0);
  const historyTotal = historyAttempts.reduce((sum, attempt) => sum + Number(attempt.total || 0), 0);
  const historyNotAttempted = Math.max(historyTotal - historyAttempted, 0);
  const historyByTopic = Object.entries(historyAttempts.reduce((acc, attempt) => {
    const topic = attempt.title || "Untitled";
    const row = acc[topic] || { title: topic, attempted: 0, correct: 0, total: 0 };
    row.attempted += Number(attempt.attempted || 0);
    row.correct += Number(attempt.correct || 0);
    row.total += Number(attempt.total || 0);
    acc[topic] = row;
    return acc;
  }, {}))
    .sort(([, a], [, b]) => (b.total || 0) - (a.total || 0))
    .map(([title, row]) => ({
      title,
      attempted: row.attempted,
      correct: row.correct,
      incorrect: Math.max(row.attempted - row.correct, 0),
      notAttempted: Math.max(row.total - row.attempted, 0)
    }));
  const weakSubjects = {};
  filteredItems.forEach(item => {
    weakSubjects[item.subject] = (weakSubjects[item.subject] || 0) + 1;
  });
  const weakSubjectRows = Object.entries(weakSubjects)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([subject, count]) => `<div class="study-list-row"><span>${escapeHtml(subject)}</span><strong>${count} weak</strong></div>`)
    .join("") || `<div class="study-empty">Complete a quiz or test to identify weak subjects.</div>`;
  const weakAreas = new Map();
  items.forEach(item => {
    const attempts = Math.max(Number(item.attempts) || 0, 1);
    const wrongAttempts = Math.max(Number(item.wrongAttempts) || (!item.correct ? 1 : 0), 0);
    if (!wrongAttempts) return;
    const title = item.title || "Untitled";
    const area = weakAreas.get(title) || { attempts: 0, wrongAttempts: 0, questions: 0 };
    area.attempts += attempts;
    area.wrongAttempts += wrongAttempts;
    area.questions++;
    weakAreas.set(title, area);
  });
  const weakAreaRows = [...weakAreas.entries()]
    .sort(([, a], [, b]) => b.wrongAttempts - a.wrongAttempts || b.wrongAttempts / b.attempts - a.wrongAttempts / a.attempts)
    .slice(0, 5)
    .map(([title, area]) => `
      <button type="button" class="study-weak-area-row" data-weak-title="${escapeHtml(title)}">
        <span>${escapeHtml(title)}</span><strong>${area.questions} questions · ${area.wrongAttempts} missed · ${Math.max(0, Math.round((1 - area.wrongAttempts / area.attempts) * 100))}% accuracy</strong>
      </button>
    `).join("") || `<div class="study-empty">Submit quizzes to see topics that need more practice.</div>`;
  const mapNodes = [];
  const collectMapNodes = (node, depth = 0) => {
    mapNodes.push({ node, depth });
    (node.children || []).forEach(child => collectMapNodes(child, depth + 1));
  };
  collectMapNodes(currentMap);
  const currentMapMastery = progress.mastery?.[activeId] || {};
  const masteryStatusFor = nodeId => Object.hasOwn(currentMapMastery, nodeId)
    ? currentMapMastery[nodeId]
    : "not-started";
  const masteryCounts = mapNodes.reduce((counts, { node }) => {
    const status = masteryStatusFor(node.id);
    counts[status] = (counts[status] || 0) + 1;
    return counts;
  }, { "not-started": 0, learning: 0, mastered: 0 });
  const trackedMasteryRows = mapNodes
    .filter(({ node }) => masteryStatusFor(node.id) === "learning" || masteryStatusFor(node.id) === "mastered")
    .slice(0, 50)
    .map(({ node, depth }) => `
      <label class="study-mastery-row"><span>${"· ".repeat(Math.min(depth, 4))}${escapeHtml(node.text || "Untitled node")}</span>
        <select data-mastery-node="${escapeHtml(node.id)}" aria-label="Mastery for ${escapeHtml(node.text || "node")}">
          <option value="not-started">Not started</option>
          <option value="learning" ${masteryStatusFor(node.id) === "learning" ? "selected" : ""}>Learning</option>
          <option value="mastered" ${masteryStatusFor(node.id) === "mastered" ? "selected" : ""}>Mastered</option>
        </select>
      </label>
    `).join("") || `<div class="study-empty">Set a node to Learning or Mastered from its menu to track progress.</div>`;
  const optionMarkup = (options, selected, placeholder) => `<option value="">${placeholder}</option>${options.map(option => {
    const labels = {
      quiz: "Quiz",
      test: "Test",
      reviewed: "Reviewed",
      unreviewed: "Not reviewed"
    };
    return `<option value="${escapeHtml(option)}" ${selected === option ? "selected" : ""}>${escapeHtml(labels[option] || option)}</option>`;
  }).join("")}`;
  const reviewRows = filteredItems.map(item => `
    <div class="study-review-row" data-review-row-id="${escapeHtml(item.id)}">
      <label class="study-review-select" title="Select question">
        <input type="checkbox" data-review-select data-review-id="${escapeHtml(item.id)}" aria-label="Select question">
      </label>
      <div>
        <strong>${escapeHtml(item.question || "Question")}</strong>
        <small>${escapeHtml(item.title)} · ${item.type === "test" ? "Test" : "Quiz"} · ${item.correct ? "Needs reinforcement" : "Incorrect"} · Next: ${new Date(item.nextReviewAt).toLocaleDateString()}</small>
      </div>
      <div class="study-review-actions">
        <button class="${isReviewItemReviewed(item) ? "reviewed" : ""}" data-action="review" data-id="${escapeHtml(item.id)}">${isReviewItemReviewed(item) ? "Reviewed" : "Review"}</button>
      </div>
    </div>
  `).join("") || `<div class="study-empty">Your mistake notebook is empty.</div>`;

  const overlay = existingOverlay || document.createElement("div");
  if (!existingOverlay) {
    overlay.id = "studyDashboardOverlay";
    overlay.className = "study-dashboard-overlay";
    overlay.dataset.previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    overlay.closeDashboardOnEscape = event => {
      if (event.key === "Escape" && !document.getElementById("studyReviewModal")) {
        closeProgressDashboard();
      }
    };
    document.addEventListener("keydown", overlay.closeDashboardOnEscape);
    document.body.appendChild(overlay);
  }

  const modal = existingModal || document.createElement("div");
  if (!existingModal) {
    modal.id = "studyDashboardModal";
    modal.className = `study-dashboard-modal study-dashboard-fullscreen${options.skipAnimation ? " no-animation" : ""}`;
  }
  const dashboardContentMarkup = `
    <div class="study-stat-grid">
      <div><strong>${progress.attempts.length}</strong><span>Attempts</span></div>
      <div><strong>${accuracy}%</strong><span>Accuracy</span></div>
      <div><strong>${attempted}</strong><span>Questions attempted</span></div>
      <div><strong>${studyStreak(progress.attempts)}</strong><span>Day streak</span></div>
      <button type="button" class="study-due-stat" data-action="focus-due" ${dueItems.length ? "" : "disabled"} aria-label="${dueItems.length} questions due for review"><strong>${dueItems.length}</strong><span>Due for review</span></button>
    </div>
    <div class="study-dashboard-columns">
      <section><h3>Weak Subjects</h3>${weakSubjectRows}</section>
      <section><h3>Quiz Weak Areas</h3><div class="study-weak-area-list">${weakAreaRows}</div></section>
      <section>
        <h3>Previous Progress</h3>
        <div class="study-history-card">
          <div class="study-history-grid">
            <div><strong>${historyAttempted}</strong><span>Attempted</span></div>
            <div><strong>${historyCorrect}</strong><span>Correct</span></div>
            <div><strong>${historyIncorrect}</strong><span>Incorrect</span></div>
            <div><strong>${historyNotAttempted}</strong><span>Not attempted</span></div>
          </div>
          <div class="study-history-list">
            ${historyByTopic.length ? historyByTopic.map(item => `
              <div class="study-history-topic">
                <div>
                  <strong>${escapeHtml(item.title)}</strong>
                  <small>${item.attempted} attempted · ${item.correct} correct</small>
                </div>
                <div class="study-history-metrics">
                  <span>✓ ${item.correct}</span>
                  <span>✕ ${item.incorrect}</span>
                  <span>○ ${item.notAttempted}</span>
                </div>
              </div>
            `).join("") : `<div class="study-empty">No quiz or test attempts recorded for this date.</div>`}
          </div>
        </div>
      </section>
      <section class="study-day-panel">
        <div class="study-day-header"><div><span class="study-section-kicker">Daily plan</span><h3>Daily Study Tasks</h3><p class="study-muted">Organize and monitor node-based study tasks by date.</p></div><div class="study-day-controls"><button data-day-shift="-1" title="Previous day">◀</button><input type="date" data-day-picker value="${selectedDate}"><button data-day-shift="1" title="Next day">▶</button></div></div>
        <div class="study-todo-header"><h4>Todos for ${selectedDate === localDateKey() ? "Today" : selectedDate}</h4><span>${completedTodos}/${dayTodos.length} complete</span></div>
        <div class="study-progress-track"><span style="width:${todoProgress}%"></span></div>
        <div class="study-todo-list">${dayTodos.map(todo => `<div class="study-todo-row"><label><input type="checkbox" data-todo-id="${escapeHtml(todo.id)}" ${todo.completed ? "checked" : ""}><span class="${todo.completed ? "completed" : ""}">${escapeHtml(todo.nodeText)}</span></label><span class="study-todo-actions"><button type="button" data-todo-action="remove" data-todo-id="${escapeHtml(todo.id)}" title="Remove task">🗑</button></span></div>`).join("") || `<div class="study-empty">No study tasks are scheduled for this date. Add one from a node menu.</div>`}</div>
      </section>
    </div>
    ${APP_CONFIG.features.mastery ? `<section class="study-mastery-panel">
      <div class="study-mastery-header"><div><span class="study-section-kicker">Current map</span><h3>Node Mastery</h3></div><strong>${masteryCounts.mastered}/${mapNodes.length} mastered</strong></div>
      <div class="study-mastery-summary"><span>${masteryCounts["not-started"]} Not started</span><span>${masteryCounts.learning} Learning</span><span>${masteryCounts.mastered} Mastered</span></div>
      <div class="study-mastery-list">${trackedMasteryRows}${mapNodes.filter(({ node }) => masteryStatusFor(node.id) === "learning" || masteryStatusFor(node.id) === "mastered").length > 50 ? `<div class="study-empty">Showing first 50 tracked nodes.</div>` : ""}</div>
    </section>` : ""}
    <section class="study-mistakes">
      <div class="study-mistakes-header"><div><h3>Mistake Notebook</h3><span>${filteredItems.length} shown</span></div><div class="study-mistakes-actions"><label><input type="checkbox" data-review-select-all> Select all shown</label><button type="button" data-action="remove-selected" disabled>Remove selected</button></div></div>
      <div class="study-filter-grid">
        <label>Subject<select data-filter="subject">${optionMarkup(subjects, filterState.subject, "All subjects")}</select></label>
        <label>Quiz/Test<select data-filter="source">${optionMarkup(["quiz", "test"], filterState.source, "Quiz and tests")}</select></label>
        <label>Quiz or test<select data-filter="title">${optionMarkup(titles, filterState.title, "All quizzes/tests")}</select></label>
        <label>Review status<select data-filter="reviewed">${optionMarkup(["reviewed", "unreviewed"], filterState.reviewed, "All review status")}</select></label>
      </div>
      ${reviewRows}
    </section>
  `;
  if (existingModal) {
    const content = modal.querySelector(".study-dashboard-content");
    const scrollTop = content.scrollTop;
    content.innerHTML = dashboardContentMarkup;
    content.scrollTop = scrollTop;
  } else {
    modal.innerHTML = `
      <div class="study-dashboard-header">
        <div><span class="study-section-kicker">Learning analytics</span><h2>Progress Dashboard</h2><p>Track performance, weak subjects, and scheduled revision.</p></div>
        <div class="study-dashboard-actions">
          <button type="button" data-dashboard-export title="Export dashboard data">📤 Export JSON</button>
          <label class="import-btn" title="Import dashboard data">📥 Import JSON<input type="file" accept=".json,application/json" data-dashboard-import hidden></label>
          <button class="study-close-btn" data-action="close" title="Close">✖</button>
        </div>
      </div>
      <div class="study-dashboard-content">${dashboardContentMarkup}</div>
    `;
    document.body.appendChild(modal);
  }
  modal.onclick = async event => {
    const button = event.target.closest("[data-action]");
    const todoButton = event.target.closest("[data-todo-action]");
    const weakAreaButton = event.target.closest("[data-weak-title]");
    if (todoButton) {
      const todoId = todoButton.dataset.todoId;
      if (todoButton.dataset.todoAction === "remove") {
        if (!confirm("Remove this todo?")) return;
        await removeStudyTodo(todoId);
      }
      return openProgressDashboard({ ...filterState, date: selectedDate });
    }
    if (weakAreaButton) {
      return openProgressDashboard({ ...filterState, title: weakAreaButton.dataset.weakTitle, date: selectedDate });
    }
    if (!button) return;
    const action = button.dataset.action;
    if (action === "close") return closeProgressDashboard();
    if (action === "remove-selected") {
      const selectedIds = [...modal.querySelectorAll("[data-review-select]:checked")]
        .map(input => input.dataset.reviewId);
      if (!selectedIds.length) return;
      if (!confirm(`Remove ${selectedIds.length} question${selectedIds.length === 1 ? "" : "s"} from the Mistake Notebook?`)) return;
      await removeReviewItems(selectedIds);
      return openProgressDashboard({ ...filterState, date: selectedDate });
    }
    if (action === "focus-due") {
      const target = dueItems[0];
      if (target) return openReviewItem(target);
      return openProgressDashboard({ ...filterState });
    }
    if (action === "focus-weak") {
      const weakItems = Object.values(progress.reviewItems)
        .filter(item => !item.correct && hasUserAnswer(item))
        .sort((a, b) => (b.mistakeCount || 0) - (a.mistakeCount || 0));
      const target = weakItems[0];
      if (target) {
        if (target.subject && filterState.subject !== target.subject) {
          return openProgressDashboard({ ...filterState, subject: target.subject });
        }
        return openReviewItem(target);
      }
      return openProgressDashboard({ ...filterState });
    }
    const item = progress.reviewItems[button.dataset.id];
    if (!item) return;
    if (action === "review") return openReviewItem(item);
    if (action === "remove" || action === "remove-reviewed") {
      if (!confirm("Remove this question from the Mistake Notebook?")) return;
      await removeReviewItem(item.id);
    }
    openProgressDashboard();
  };
  modal.querySelectorAll("select[data-mastery-node]").forEach(select => {
    select.onchange = async () => {
      try {
        await setNodeMastery(select.dataset.masteryNode, select.value);
        await openProgressDashboard({ ...filterState, date: selectedDate }, { skipAnimation: true });
      } catch (error) {
        console.error("Unable to update mastery from the progress dashboard", error);
        alert("Unable to save this node's mastery status.");
      }
    };
  });
  modal.querySelector("[data-dashboard-export]").onclick = exportStudyDashboard;
  modal.querySelector("[data-dashboard-import]").onchange = importStudyDashboard;
  const selectAll = modal.querySelector("[data-review-select-all]");
  const removeSelected = modal.querySelector("[data-action='remove-selected']");
  const reviewSelects = [...modal.querySelectorAll("[data-review-select]")];
  const updateSelection = () => {
    const selectedCount = reviewSelects.filter(input => input.checked).length;
    removeSelected.disabled = selectedCount === 0;
    selectAll.checked = reviewSelects.length > 0 && selectedCount === reviewSelects.length;
    selectAll.indeterminate = selectedCount > 0 && selectedCount < reviewSelects.length;
  };
  selectAll.onchange = () => {
    reviewSelects.forEach(input => { input.checked = selectAll.checked; });
    updateSelection();
  };
  reviewSelects.forEach(input => { input.onchange = updateSelection; });
  modal.querySelectorAll("select[data-filter]").forEach(select => {
    select.onchange = () => openProgressDashboard({
      ...filterState,
      [select.dataset.filter]: select.value
    });
  });
  modal.querySelector("[data-day-picker]").onchange = event => openProgressDashboard({ ...filterState, date: event.target.value });
  modal.querySelectorAll("[data-day-shift]").forEach(button => {
    button.onclick = () => openProgressDashboard({ ...filterState, date: shiftDateKey(selectedDate, Number(button.dataset.dayShift)) });
  });
  modal.querySelectorAll("[data-todo-id]").forEach(input => {
    input.onchange = () => toggleStudyTodo(input.dataset.todoId).then(() => openProgressDashboard({ ...filterState, date: selectedDate }));
  });
}

function openReviewItem(item) {
  const existing = document.getElementById("studyReviewModal");
  const existingOverlay = document.getElementById("studyReviewOverlay");
  const dashboard = document.getElementById("studyDashboardModal");
  const dashboardContent = dashboard?.querySelector(".study-dashboard-content");
  const dashboardFilterState = Object.fromEntries(
    [...(dashboard?.querySelectorAll("select[data-filter]") || [])]
      .map(select => [select.dataset.filter, select.value])
      .filter(([, value]) => value)
  );
  const dashboardScrollTop = dashboardContent?.scrollTop || 0;
  const dashboardRows = dashboardContent ? [...dashboardContent.querySelectorAll("[data-review-row-id]")] : [];
  const reviewRow = dashboardRows.find(row => row.dataset.reviewRowId === item.id);
  const reviewRowIndex = reviewRow ? dashboardRows.indexOf(reviewRow) : -1;
  const dashboardContentTop = dashboardContent?.getBoundingClientRect().top || 0;
  const reviewRowTop = reviewRow ? reviewRow.getBoundingClientRect().top - dashboardContentTop : null;
  existing?.remove();
  existingOverlay?.remove();
  const overlay = document.createElement("div");
  overlay.id = "studyReviewOverlay";
  overlay.className = "study-dashboard-overlay study-review-overlay";
  const modal = document.createElement("div");
  modal.id = "studyReviewModal";
  modal.className = "study-review-modal no-animation";
  modal.innerHTML = `
    <div class="study-review-header">
      <div>
        <span class="study-section-kicker">Mistake Notebook</span>
        <h2>Review Question</h2>
        <p>${escapeHtml(item.title)}</p>
      </div>
      <div class="study-review-header-side">
        <span class="study-review-status">${isReviewItemReviewed(item) ? "Reviewed" : "Needs review"}</span>
        <button class="study-close-btn" data-close aria-label="Close review question" title="Close">✖</button>
      </div>
    </div>
    <section class="study-review-question-block">
      <span class="study-review-label">Question</span>
      <p class="study-review-question">${escapeHtml(item.question || "Question")}</p>
    </section>
    <div class="study-answer-grid">
      <div class="study-answer wrong-answer"><span class="study-review-label">Your answer</span><strong>${escapeHtml(item.userAnswer || "Not attempted")}</strong></div>
      <div class="study-answer right-answer"><span class="study-review-label">Correct answer</span><strong>${escapeHtml(item.answer || "Not available")}</strong></div>
    </div>
    ${item.explanation ? `<div class="study-explanation"><span class="study-review-label">Why this is correct</span><p>${escapeHtml(item.explanation)}</p></div>` : ""}
    <div class="study-review-actions">
      <button data-remove-reviewed>Remove from notebook</button><button class="save" data-done>Mark review done</button>
    </div>
  `;
  const close = () => { overlay.remove(); modal.remove(); };
  const restoreDashboardPosition = () => {
    const refreshedContent = document.querySelector("#studyDashboardModal .study-dashboard-content");
    if (!refreshedContent) return;
    const refreshedRows = [...refreshedContent.querySelectorAll("[data-review-row-id]")];
    const refreshedRow = refreshedRows.find(row => row.dataset.reviewRowId === item.id)
      || (reviewRowIndex >= 0 ? refreshedRows[Math.min(reviewRowIndex, refreshedRows.length - 1)] : null);
    if (!refreshedRow || reviewRowTop === null) {
      refreshedContent.scrollTop = dashboardScrollTop;
      return;
    }
    const refreshedTop = refreshedRow.getBoundingClientRect().top - refreshedContent.getBoundingClientRect().top;
    refreshedContent.scrollTop += refreshedTop - reviewRowTop;
  };
  modal.onclick = async event => {
    if (event.target.closest("[data-close]")) return close();
    if (event.target.closest("[data-done]")) {
      await markReviewItemComplete(item.id);
      close();
      await openProgressDashboard(dashboardFilterState, { skipAnimation: true });
      restoreDashboardPosition();
    }
    if (event.target.closest("[data-remove-reviewed]")) {
      if (!confirm("Remove this question from the Mistake Notebook?")) return;
      await removeReviewItem(item.id);
      close();
      await openProgressDashboard(dashboardFilterState, { skipAnimation: true });
      restoreDashboardPosition();
    }
  };
  document.body.append(overlay, modal);
}

/* ================= PREVENT ACCIDENTAL REFRESH ================= */
window.addEventListener('beforeunload', function (e) {
  e.preventDefault();
  e.returnValue = '';
});
