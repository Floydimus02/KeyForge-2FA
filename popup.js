// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// popup.js: KeyForge 2FA controller (encrypted vault, toolbar popup).
"use strict";

const api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;
const storageLocal = ((typeof browser !== "undefined" && browser.storage) ? browser : chrome).storage.local;

const GITHUB_URL = "https://github.com/Floydimus02/KeyForge-2FA";
const LICENCE_URL = "https://www.gnu.org/licenses/agpl-3.0.html";
const AUTHOR_URL = "https://butwhy.wtf/";
const LOW_SECONDS = 7;          // the timer turns amber in the last seconds
const SHARED_PERIOD = 30;       // the vault timer follows the standard 30 s step
const NEXT_WINDOW = 15;         // the next code shows in the last 15 seconds

// The popup cannot hold a system file dialog open: Firefox closes it as soon
// as the dialog takes focus. Anything that picks a file (import, QR upload)
// therefore runs in a full tab: the same page, opened with ?tab=1.
const PARAMS = new URLSearchParams(location.search);
const IS_TAB = PARAMS.has("tab");
const START_VIEW = PARAMS.get("view") || "";
const START_ID = PARAMS.get("id") || "";

// ---- Preferences (not secret, kept in storage.local) ----
const DEFAULT_PREFS = { sort: "az", autoLock: 15, matchSite: true, hideOnOpen: false, showNext: false, submit: true, clickFill: false };
const LEGACY_SORT = { "issuer-asc": "az", "issuer-desc": "za", "added-desc": "new", "added-asc": "old" };
let prefs = Object.assign({}, DEFAULT_PREFS);

const $ = (id) => document.getElementById(id);

const els = {
  // Views
  authView: $("auth-view"), vaultView: $("vault-view"), settingsView: $("settings-view"),
  backupView: $("backup-view"), qrView: $("qr-view"),
  // Auth
  authTitle: $("auth-title"), authSub: $("auth-sub"), authPw: $("auth-pw"), authPw2: $("auth-pw2"),
  authPw2Wrap: $("auth-pw2-wrap"), authNote: $("auth-note"), authError: $("auth-error"), authSubmit: $("auth-submit"),
  // Vault
  btnHide: $("btn-hide"), btnAdd: $("btn-add"), btnSettings: $("btn-settings"), btnLock: $("btn-lock"),
  vaultTimer: $("vault-timer"), vaultBar: $("vault-bar"), vaultTimerText: $("vault-timer-text"),
  siteSection: $("site-section"), sitePill: $("site-pill"), siteList: $("site-list"),
  listSection: $("list-section"), listTitle: $("list-title"), allList: $("all-list"),
  sort: $("sort"), customHint: $("custom-hint"), noResults: $("no-results"),
  empty: $("empty"), emptyAdd: $("empty-add"), emptyImport: $("empty-import"),
  search: $("search"), lockLine: $("lock-line"), rowTemplate: $("row-template"), brandSub: $("brand-sub"),
  // Settings
  settingsBack: $("settings-back"), lockOpts: $("lock-opts"), openChangePw: $("open-change-pw"),
  toggleMatch: $("toggle-match"), toggleHide: $("toggle-hide"), toggleNext: $("toggle-next"),
  toggleSubmit: $("toggle-submit"), toggleClickFill: $("toggle-click-fill"), openBackup: $("open-backup"),
  shortcutKeys: $("shortcut-keys"), shortcutChange: $("shortcut-change"),
  aboutVersion: $("about-version"), aboutGithub: $("about-github"), aboutAuthor: $("about-author"), aboutLicense: $("about-license"),
  // Export and import
  backupBack: $("backup-back"), exportFormat: $("export-format"), exportTag: $("export-tag"),
  exportDesc: $("export-desc"), exportGo: $("export-go"), exportQrPreview: $("export-qr-preview"),
  importFile: $("import-file"), importDrop: $("import-drop"),
  importUri: $("import-uri"), importUriBtn: $("import-uri-btn"),
  // QR viewer
  qrBack: $("qr-back"), qrCanvas: $("qr-canvas"), qrCaption: $("qr-caption"), qrCounter: $("qr-counter"),
  qrPrev: $("qr-prev"), qrNext: $("qr-next"), qrDownload: $("qr-download"), qrDownloadText: $("qr-download-text"),
  // Toast
  toast: $("toast"), toastText: $("toast-text"),
  // Detail sheet
  detailSheet: $("detail-sheet"), dInitials: $("d-initials"), dIssuer: $("d-issuer"), dLabel: $("d-label"),
  dCode: $("d-code"), dTimer: $("d-timer"), dBar: $("d-bar"), dTimerText: $("d-timer-text"), dNext: $("d-next"),
  dActions: $("d-actions"), dCopy: $("d-copy"), dFill: $("d-fill"),
  dConfirm: $("d-confirm"), dConfirmText: $("d-confirm-text"), dConfirmNo: $("d-confirm-no"), dConfirmYes: $("d-confirm-yes"),
  dSite: $("d-site"), dQr: $("d-qr"), dEdit: $("d-edit"), dDelete: $("d-delete"),
  // Form sheet
  formSheet: $("form-sheet"), formTitle: $("form-title"), qrOptions: $("qr-options"), fQr: $("f-qr"),
  fScan: $("f-scan"), fUpload: $("f-upload"), fQrHint: $("f-qr-hint"),
  fIssuer: $("f-issuer"), fLabel: $("f-label"), fSecret: $("f-secret"), fWebsite: $("f-website"),
  fAdvToggle: $("f-adv-toggle"), fAdv: $("f-adv"), fAdvSummary: $("f-adv-summary"),
  fAlgorithm: $("f-algorithm"), fDigits: $("f-digits"), fPeriod: $("f-period"),
  fUseSite: $("f-use-site"), formError: $("form-error"), formSecondary: $("form-secondary"), formSave: $("form-save"),
  // Change password sheet
  pwSheet: $("pw-sheet"), cpOld: $("cp-old"), cpNew: $("cp-new"), cpNew2: $("cp-new2"),
  cpError: $("cp-error"), cpSubmit: $("cp-submit"),
  // Backup password prompt
  promptSheet: $("prompt-sheet"), promptInput: $("prompt-input"), promptOk: $("prompt-ok"), promptCancel: $("prompt-cancel")
};

// ---- State ----
let masterKey = null;       // CryptoKey, popup memory only
let accounts = [];          // decrypted list, popup memory only
let authMode = "unlock";    // "setup" | "unlock"
let pendingLegacy = [];     // plaintext accounts awaiting migration
let filter = "";
let masked = false;         // codes hidden behind dots
let currentHost = "";       // hostname of the active tab, without "www."
let detailId = null;
let editingId = null;
let qrList = [];
let qrIndex = 0;
let qrReturn = "backup";
let tickHandle = null;
let pendingFill = null;     // set when the shortcut opened the popup
let fillMode = false;       // every row offers Fill (shortcut found no single match)
let ticking = false;
let filling = false;        // a fill is under way: ignore further clicks
const rows = new Map();     // account id -> row elements
const codes = new Map();    // account id -> { counter, code, error }
const nextCodes = new Map(); // account id -> the code after the current one

// ---- Small helpers ----
function displayTitle(acc) { return acc.issuer || acc.label || "Account"; }
function initials(acc) {
  const t = displayTitle(acc).replace(/[^\p{L}\p{N}]/gu, "");
  return t ? t.charAt(0).toUpperCase() + t.charAt(1) : "?";
}
function groupDigits(code) {
  if (code.length === 6) return code.slice(0, 3) + " " + code.slice(3);
  if (code.length === 8) return code.slice(0, 4) + " " + code.slice(4);
  return code;
}
function maskFor(digits) { return digits === 8 ? "•••• ••••" : "••• •••"; }
function stamp() { return new Date().toISOString().slice(0, 10); }
function minutesLabel(min) {
  if (!min) return "";
  return min === 60 ? "1 hour" : min + " min";
}
function autoLockMs() { return (Number(prefs.autoLock) || 0) * 60 * 1000; }
function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

// ---- Toast ----
function showToast(message, isError) {
  els.toastText.textContent = message;
  els.toast.classList.toggle("err", Boolean(isError));
  els.toast.classList.toggle("top", Boolean(topSheet()));
  els.toast.querySelector("use").setAttribute("href", isError ? "#i-alert" : "#i-check");
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add("hidden"), isError ? 3200 : 2000);
}

// ---- Views and sheets ----
function showView(name) {
  els.authView.classList.toggle("hidden", name !== "auth");
  els.vaultView.classList.toggle("hidden", name !== "vault");
  els.settingsView.classList.toggle("hidden", name !== "settings");
  els.backupView.classList.toggle("hidden", name !== "backup");
  els.qrView.classList.toggle("hidden", name !== "qr");
}
const SHEETS = () => [els.detailSheet, els.formSheet, els.pwSheet, els.promptSheet];
function openSheet(sheet) { sheet.classList.remove("hidden"); }
function closeSheet(sheet) {
  sheet.classList.add("hidden");
  if (sheet === els.detailSheet) detailId = null;
  if (sheet === els.promptSheet && promptResolve) { const r = promptResolve; promptResolve = null; r(null); }
}
function topSheet() { return SHEETS().filter((s) => !s.classList.contains("hidden")).pop(); }

// ---- Preferences ----
async function loadPrefs() {
  try {
    const r = await storageLocal.get("uiPrefs");
    if (r.uiPrefs) prefs = Object.assign({}, DEFAULT_PREFS, r.uiPrefs);
  } catch (e) { /* ignore */ }
  if (LEGACY_SORT[prefs.sort]) prefs.sort = LEGACY_SORT[prefs.sort];
  els.sort.value = prefs.sort;
}
async function savePrefs() {
  try { await storageLocal.set({ uiPrefs: prefs }); } catch (e) { /* ignore */ }
}

// ---- Auto-lock ----
async function armSession() {
  const lockAt = await Store.saveSession(masterKey, autoLockMs());
  if (lockAt !== null) {
    try { await api.runtime.sendMessage({ type: "ARM_LOCK", lockAt }); } catch (e) { /* background idle */ }
  }
}
async function refreshSession() {
  const lockAt = await Store.refreshSession(autoLockMs());
  if (lockAt !== null) {
    try { await api.runtime.sendMessage({ type: "ARM_LOCK", lockAt }); } catch (e) { /* ignore */ }
  }
}
function updateLockLine() {
  els.lockLine.textContent = prefs.autoLock
    ? "Locks after " + minutesLabel(prefs.autoLock) + " idle"
    : "Auto-lock is off. The vault locks when Firefox closes.";
}

// ---- Auth flow ----
async function routeAuth() {
  if (!(await Store.hasVault())) {
    pendingLegacy = await Store.getLegacyAccounts();
    showSetup(pendingLegacy.length);
    return;
  }
  const session = await Store.loadSession();
  if (session) {
    try {
      masterKey = session.key;
      const { accounts: list } = await Store.unlockWithKey(masterKey);
      await refreshSession();
      await enterApp(list);
      return;
    } catch (e) {
      await Store.clearSession();
      masterKey = null;
    }
  }
  showUnlock();
}

function showSetup(legacyCount) {
  authMode = "setup";
  els.authTitle.textContent = "Create your vault";
  els.authSub.textContent = "Choose a master password. It encrypts every secret on this computer.";
  els.authPw.value = "";
  els.authPw2.value = "";
  els.authPw2Wrap.classList.remove("hidden");
  els.authSubmit.textContent = "Create vault";
  els.authError.classList.add("hidden");
  if (legacyCount > 0) {
    els.authNote.textContent = "Your " + plural(legacyCount, "existing account", "existing accounts") + " will be encrypted into the new vault.";
    els.authNote.classList.remove("hidden");
  } else {
    els.authNote.classList.add("hidden");
  }
  showView("auth");
  els.authPw.focus();
}

function showUnlock() {
  authMode = "unlock";
  els.authTitle.textContent = "Unlock your vault";
  els.authSub.textContent = pendingFill
    ? "Unlock to fill the code for " + pendingFill.host + "."
    : "Enter your master password to see your codes.";
  els.authPw.value = "";
  els.authPw2.value = "";
  els.authPw2Wrap.classList.add("hidden");
  els.authNote.classList.add("hidden");
  els.authSubmit.textContent = "Unlock";
  els.authError.classList.add("hidden");
  showView("auth");
  els.authPw.focus();
}

function showAuthError(message) {
  els.authError.textContent = message;
  els.authError.classList.remove("hidden");
}

async function handleAuthSubmit() {
  const pw = els.authPw.value;
  els.authError.classList.add("hidden");
  if (!pw) { showAuthError("Enter your master password."); return; }

  els.authSubmit.disabled = true;
  els.authSubmit.textContent = authMode === "setup" ? "Encrypting…" : "Unlocking…";
  try {
    let result;
    if (authMode === "setup") {
      if (pw !== els.authPw2.value) throw new Error("The two passwords do not match.");
      result = await Store.createVault(pw, pendingLegacy);
      if (pendingLegacy.length > 0) { await Store.clearLegacy(); pendingLegacy = []; }
    } else {
      result = await Store.unlock(pw);
    }
    masterKey = result.key;
    await armSession();
    await enterApp(result.accounts);
  } catch (e) {
    showAuthError(e.message === "Incorrect master password." ? "That password is not right. Try again." : e.message);
    els.authPw.value = "";
    els.authPw2.value = "";
    els.authPw.focus();
  } finally {
    els.authSubmit.disabled = false;
    els.authSubmit.textContent = authMode === "setup" ? "Create vault" : "Unlock";
  }
}

async function enterApp(list) {
  accounts = list.map(Store.normalise);
  masked = Boolean(prefs.hideOnOpen);
  updateHideButton();
  updateLockLine();
  await detectHost();
  showView("vault");
  renderList();
  startTicking();
  if (!enterApp.routed) { enterApp.routed = true; routeTab(); }
  await finishShortcut();
}

// ---- Keyboard shortcut hand-off ----
// The shortcut opens the popup when it cannot fill on its own. It leaves a
// note in session storage saying why; it is used once and only if fresh.
async function readPendingFill() {
  if (IS_TAB || !api.storage.session) return null;
  try {
    const r = await api.storage.session.get("pendingFill");
    await api.storage.session.remove("pendingFill");
    const p = r.pendingFill;
    return p && Date.now() - p.at < 60000 ? p : null;
  } catch (e) {
    return null;
  }
}
async function finishShortcut() {
  if (!pendingFill || pendingFill.host !== currentHost) { pendingFill = null; return; }
  const matches = accounts.filter(matchesSite);
  pendingFill = null;
  if (matches.length === 1) {
    await fillCode(matches[0].id);
    return;
  }
  fillMode = true;
  renderList();
  showToast(matches.length
    ? plural(matches.length, "account matches", "accounts match") + " this site. Choose one to fill."
    : "No saved account matches " + currentHost + ". Choose one to fill.");
}

async function lockVault() {
  stopTicking();
  SHEETS().forEach((s) => s.classList.add("hidden"));
  els.toast.classList.add("hidden");
  await Store.clearSession();
  try { await api.runtime.sendMessage({ type: "DISARM_LOCK" }); } catch (e) { /* ignore */ }
  masterKey = null;
  accounts = [];
  codes.clear();
  rows.clear();
  els.siteList.textContent = "";
  els.allList.textContent = "";
  showUnlock();
}

async function saveAccounts() {
  if (!masterKey) throw new Error("The vault is locked.");
  accounts = await Store.persist(accounts, masterKey);
}

// ---- Current website ----
async function detectHost() {
  currentHost = "";
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    currentHost = Store.hostOf(tabs[0] && tabs[0].url);
  } catch (e) { /* no tab or no URL */ }
}

// An account matches the current site through its saved website, or, when it
// has none, when the service name is one of the host's labels
// (GitHub -> github.com, Google -> accounts.google.com).
function matchesSite(acc) { return Store.matchHost(acc, currentHost); }

// ---- Sorting and filtering ----
function matchesFilter(acc) {
  if (!filter) return true;
  return (acc.issuer + " " + acc.label + " " + acc.website).toLowerCase().includes(filter);
}
function nameKey(a) { return (displayTitle(a) + " " + (a.label || "")).toLowerCase(); }
function sortedAccounts(list) {
  const arr = list.slice();
  switch (prefs.sort) {
    case "za": arr.sort((a, b) => nameKey(b).localeCompare(nameKey(a))); break;
    case "new": arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); break;
    case "old": arr.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); break;
    case "used": arr.sort((a, b) => (b.uses || 0) - (a.uses || 0) || nameKey(a).localeCompare(nameKey(b))); break;
    case "custom":
      arr.sort((a, b) => {
        const ao = a.order === null ? Infinity : a.order;
        const bo = b.order === null ? Infinity : b.order;
        return ao - bo || (a.createdAt || 0) - (b.createdAt || 0);
      });
      break;
    case "az":
    default: arr.sort((a, b) => nameKey(a).localeCompare(nameKey(b)));
  }
  return arr;
}

// ---- Rendering ----
function renderList() {
  rows.clear();
  els.siteList.textContent = "";
  els.allList.textContent = "";

  const none = accounts.length === 0;
  els.brandSub.textContent = none ? "Two-factor codes" : plural(accounts.length, "account", "accounts") + (currentHost ? " · " + currentHost : "");
  els.empty.classList.toggle("hidden", !none);
  els.vaultTimer.classList.toggle("hidden", none);
  els.listSection.classList.toggle("hidden", none);
  els.siteSection.classList.add("hidden");
  if (none) return;

  const visible = sortedAccounts(accounts.filter(matchesFilter));
  const onSite = prefs.matchSite ? visible.filter(matchesSite) : [];
  const rest = visible.filter((a) => !onSite.includes(a));
  const draggable = prefs.sort === "custom" && !filter;

  if (onSite.length) {
    els.siteSection.classList.remove("hidden");
    els.sitePill.textContent = currentHost;
    onSite.forEach((acc) => els.siteList.appendChild(buildRow(acc, true, false)));
  }
  rest.forEach((acc) => els.allList.appendChild(buildRow(acc, false, draggable)));

  els.listTitle.textContent = onSite.length ? "Other accounts" : "All accounts";
  els.listSection.classList.toggle("hidden", onSite.length > 0 && rest.length === 0 && !filter);
  els.customHint.classList.toggle("hidden", !draggable || rest.length < 2);
  els.noResults.classList.toggle("hidden", visible.length !== 0);
  tick();
}

function buildRow(acc, isMatch, draggable) {
  const node = els.rowTemplate.content.firstElementChild.cloneNode(true);
  node.dataset.id = acc.id;
  node.querySelector(".initials").textContent = initials(acc);
  node.querySelector(".issuer").textContent = displayTitle(acc);
  node.querySelector(".label-line").textContent = acc.issuer ? acc.label : "";
  const main = node.querySelector(".acct-main");
  const spokenName = displayTitle(acc) + (acc.label && acc.issuer ? ", " + acc.label : "");
  // With "Fill when I click an account" on, the row itself fills the code and
  // a separate button opens the details. In a tab there is no page to fill.
  const clickFills = prefs.clickFill && !IS_TAB;
  main.setAttribute("aria-label", (clickFills ? "Fill code for " : "Open ") + spokenName);
  main.addEventListener("click", () => { if (clickFills) fillCode(acc.id); else openDetail(acc.id); });
  if (clickFills) {
    node.classList.add("click-fill");
    main.title = "Fill on page";
    const moreBtn = node.querySelector(".act-more");
    moreBtn.classList.remove("hidden");
    moreBtn.setAttribute("aria-label", "Details for " + spokenName);
    moreBtn.addEventListener("click", () => openDetail(acc.id));
  }

  const copyBtn = node.querySelector(".act-copy");
  const fillBtn = node.querySelector(".act-fill");
  copyBtn.setAttribute("aria-label", "Copy " + displayTitle(acc) + " code");
  copyBtn.addEventListener("click", () => copyCode(acc.id));
  fillBtn.addEventListener("click", () => fillCode(acc.id));
  if ((isMatch || fillMode) && !clickFills) {
    copyBtn.classList.add("hidden");
    fillBtn.classList.remove("hidden");
    fillBtn.setAttribute("aria-label", "Fill " + displayTitle(acc) + " code on this page");
  }

  const chip = node.querySelector(".period-chip");
  if (acc.period !== SHARED_PERIOD) chip.classList.remove("hidden");

  if (draggable) {
    node.draggable = true;
    node.querySelector(".grip").classList.remove("hidden");
    bindDrag(node);
  }
  rows.set(acc.id, { codeEl: node.querySelector(".code"), nextEl: node.querySelector(".next"), chip, acc });
  return node;
}

async function codeAt(acc, timestamp, cache) {
  const counter = Math.floor(timestamp / 1000 / acc.period);
  const cached = cache.get(acc.id);
  if (cached && cached.counter === counter && cached.secret === acc.secret) return cached;
  let entry;
  try {
    const code = await TOTP.generate(acc.secret, { algorithm: acc.algorithm, digits: acc.digits, period: acc.period, timestamp });
    entry = { counter, code, error: false, secret: acc.secret };
  } catch (e) {
    entry = { counter, code: null, error: true, secret: acc.secret };
  }
  cache.set(acc.id, entry);
  return entry;
}
function ensureCode(acc, now) { return codeAt(acc, now, codes); }
function ensureNext(acc, now) { return codeAt(acc, now + acc.period * 1000, nextCodes); }

function paintTimer(barEl, textEl, wrapEl, remaining, period) {
  barEl.style.width = ((remaining / period) * 100).toFixed(1) + "%";
  textEl.textContent = "New codes in " + remaining + " s";
  wrapEl.setAttribute("aria-label", "New codes in " + remaining + " seconds");
  wrapEl.classList.toggle("low", remaining <= LOW_SECONDS);
}

async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    const now = Date.now();
    paintTimer(els.vaultBar, els.vaultTimerText, els.vaultTimer, TOTP.secondsRemaining(SHARED_PERIOD, now), SHARED_PERIOD);

    for (const [, row] of rows) {
      const acc = row.acc;
      const entry = await ensureCode(acc, now);
      row.codeEl.classList.toggle("invalid", entry.error);
      row.codeEl.textContent = entry.error ? "Invalid key" : (masked ? maskFor(acc.digits) : groupDigits(entry.code));
      const rem = TOTP.secondsRemaining(acc.period, now);
      if (acc.period !== SHARED_PERIOD) {
        row.chip.textContent = rem + " s";
        row.chip.classList.toggle("low", rem <= LOW_SECONDS);
      }
      const showNext = prefs.showNext && !entry.error && rem <= NEXT_WINDOW;
      row.nextEl.classList.toggle("hidden", !showNext);
      if (showNext) {
        const next = await ensureNext(acc, now);
        const nextText = masked ? maskFor(acc.digits) : groupDigits(next.code || "");
        row.nextEl.textContent = nextText;
        row.nextEl.setAttribute("aria-label", "Next code " + nextText);
        row.nextEl.title = "Next code";
      }
    }

    if (detailId) {
      const acc = accounts.find((a) => a.id === detailId);
      if (acc) {
        const entry = await ensureCode(acc, now);
        els.dCode.classList.toggle("invalid", entry.error);
        els.dCode.textContent = entry.error ? "This secret key is not valid." : groupDigits(entry.code);
        const rem = TOTP.secondsRemaining(acc.period, now);
        paintTimer(els.dBar, els.dTimerText, els.dTimer, rem, acc.period);
        const showNext = prefs.showNext && !entry.error && rem <= NEXT_WINDOW;
        els.dNext.classList.toggle("hidden", !showNext);
        if (showNext) els.dNext.textContent = "Next code " + groupDigits((await ensureNext(acc, now)).code || "");
      }
    }
  } finally {
    ticking = false;
  }
}
function startTicking() { if (!tickHandle) tickHandle = setInterval(tick, 1000); }
function stopTicking() { clearInterval(tickHandle); tickHandle = null; }

// ---- Privacy ----
function updateHideButton() {
  els.btnHide.setAttribute("aria-pressed", masked ? "true" : "false");
  els.btnHide.setAttribute("aria-label", masked ? "Show codes" : "Hide codes");
  els.btnHide.querySelector("use").setAttribute("href", masked ? "#i-eye-off" : "#i-eye");
}
function toggleMasked() {
  masked = !masked;
  updateHideButton();
  tick();
}

// ---- Custom order (drag and drop) ----
let dragId = null;
function bindDrag(node) {
  node.addEventListener("dragstart", (e) => {
    dragId = node.dataset.id;
    node.classList.add("dragging");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", dragId);
  });
  node.addEventListener("dragend", () => {
    dragId = null;
    node.classList.remove("dragging");
    document.querySelectorAll(".drop-before, .drop-after").forEach((n) => n.classList.remove("drop-before", "drop-after"));
  });
  node.addEventListener("dragover", (e) => {
    if (!dragId || dragId === node.dataset.id) return;
    e.preventDefault();
    const r = node.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    node.classList.toggle("drop-after", after);
    node.classList.toggle("drop-before", !after);
  });
  node.addEventListener("dragleave", () => node.classList.remove("drop-before", "drop-after"));
  node.addEventListener("drop", async (e) => {
    e.preventDefault();
    const after = node.classList.contains("drop-after");
    node.classList.remove("drop-before", "drop-after");
    if (!dragId || dragId === node.dataset.id) return;
    const ordered = sortedAccounts(accounts).map((a) => a.id).filter((id) => id !== dragId);
    let at = ordered.indexOf(node.dataset.id);
    if (after) at += 1;
    ordered.splice(at, 0, dragId);
    ordered.forEach((id, i) => { accounts.find((a) => a.id === id).order = i; });
    await saveAccounts();
    renderList();
  });
}

// ---- Copy and fill ----
async function currentCode(id) {
  const acc = accounts.find((a) => a.id === id);
  if (!acc) return { acc: null, code: null };
  const entry = await ensureCode(acc, Date.now());
  return { acc, code: entry.code };
}
async function bumpUse(acc) {
  acc.uses = (acc.uses || 0) + 1;
  try { await saveAccounts(); } catch (e) { /* locked meanwhile */ }
}
async function copyCode(id) {
  const { acc, code } = await currentCode(id);
  if (!code) { showToast("There is no valid code to copy.", true); return; }
  try {
    await navigator.clipboard.writeText(code);
    showToast(displayTitle(acc) + " code copied");
    bumpUse(acc);
  } catch (e) {
    showToast("Firefox blocked the clipboard.", true);
  }
}
async function fillCode(id) {
  // A double click must not type and submit the code twice.
  if (filling) return;
  filling = true;
  try { await fillCodeOnce(id); } finally { filling = false; }
}
async function fillCodeOnce(id) {
  const { acc, code } = await currentCode(id);
  if (!code) { showToast("There is no valid code to fill.", true); return; }
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || !/^https?:/.test(tab.url || "")) { showToast("Codes can only be filled on websites.", true); return; }
    const response = await sendFill(tab.id, { type: "KEYFORGE_FILL", code, submit: prefs.submit });
    if (response && response.ok) {
      await bumpUse(acc);
      if (!IS_TAB) { window.close(); return; }
      showToast("Code filled on " + (currentHost || "this page"));
    } else {
      showToast("No code field found on this page. Copy the code instead.", true);
    }
  } catch (e) {
    showToast("This page is not ready. Reload it and try again.", true);
  }
}

// Send the fill message to the tab. A tab opened before KeyForge was
// installed or updated has no page script yet: inject it, then try again.
async function sendFill(tabId, message) {
  try {
    return await api.tabs.sendMessage(tabId, message);
  } catch (e) {
    if (!api.scripting) throw e;
    await api.scripting.executeScript({ target: { tabId, allFrames: true }, files: ["content.js"] });
    return await api.tabs.sendMessage(tabId, message);
  }
}

// ---- Account detail sheet ----
function openDetail(id) {
  const acc = accounts.find((a) => a.id === id);
  if (!acc) return;
  detailId = id;
  els.dInitials.textContent = initials(acc);
  els.dIssuer.textContent = displayTitle(acc);
  els.dLabel.textContent = acc.issuer ? acc.label : "";
  els.dSite.textContent = acc.website || (matchesSite(acc) ? currentHost + " (by name)" : "Not set");
  els.dConfirm.classList.add("hidden");
  els.dActions.classList.remove("hidden");
  els.dCode.textContent = "";
  openSheet(els.detailSheet);
  tick();
}
function askDelete() {
  const acc = accounts.find((a) => a.id === detailId);
  if (!acc) return;
  els.dConfirmText.textContent = "Delete " + displayTitle(acc) + (acc.label && acc.issuer ? " (" + acc.label + ")" : "") +
    "? You lose its codes unless you have a backup.";
  els.dActions.classList.add("hidden");
  els.dConfirm.classList.remove("hidden");
  els.dConfirmNo.focus();
}
async function confirmDelete() {
  const id = detailId;
  accounts = accounts.filter((a) => a.id !== id);
  codes.delete(id);
  await saveAccounts();
  closeSheet(els.detailSheet);
  renderList();
  showToast("Account deleted");
}

// ---- Add / edit sheet ----
function resetForm() {
  els.fIssuer.value = "";
  els.fLabel.value = "";
  els.fSecret.value = "";
  els.fWebsite.value = "";
  els.fAlgorithm.value = "SHA1";
  els.fDigits.value = "6";
  els.fPeriod.value = "30";
  els.formError.classList.add("hidden");
  setAdvanced(false);
  updateAdvSummary();
  els.fUseSite.textContent = "Use " + currentHost;
  els.fUseSite.classList.toggle("hidden", !currentHost);
}
function openForm(id) {
  editingId = id || null;
  resetForm();
  if (editingId) {
    const acc = accounts.find((a) => a.id === editingId);
    els.formTitle.textContent = "Edit account";
    els.fIssuer.value = acc.issuer;
    els.fLabel.value = acc.label;
    els.fSecret.value = acc.secret;
    els.fWebsite.value = acc.website || "";
    els.fAlgorithm.value = acc.algorithm;
    els.fDigits.value = String(acc.digits);
    els.fPeriod.value = String(acc.period);
    els.qrOptions.classList.add("hidden");
    els.formSecondary.textContent = "Cancel";
    updateAdvSummary();
  } else {
    els.formTitle.textContent = "Add account";
    els.qrOptions.classList.remove("hidden");
    els.fScan.classList.toggle("hidden", IS_TAB);
    els.fQrHint.textContent = IS_TAB
      ? "Upload an image of the QR code, or paste a screenshot (Ctrl+V)."
      : "Scan the QR code on the page you're on, upload an image, or paste a screenshot (Ctrl+V).";
    els.formSecondary.textContent = "Save, add another";
  }
  openSheet(els.formSheet);
  els.fIssuer.focus();
}
function setAdvanced(open) {
  els.fAdv.classList.toggle("hidden", !open);
  els.fAdvToggle.setAttribute("aria-expanded", open ? "true" : "false");
}
function updateAdvSummary() {
  els.fAdvSummary.textContent = "· " + els.fAlgorithm.value + " · " + els.fDigits.value + " digits · " + (els.fPeriod.value || "30") + " s";
}
function showFormError(message) {
  els.formError.textContent = message;
  els.formError.classList.remove("hidden");
}
function fillFormFromUri(uri) {
  const parsed = TOTP.parseOtpAuthUri(uri);
  els.fIssuer.value = parsed.issuer;
  els.fLabel.value = parsed.label;
  els.fSecret.value = parsed.secret;
  els.fAlgorithm.value = parsed.algorithm;
  els.fDigits.value = String(parsed.digits);
  els.fPeriod.value = String(parsed.period);
  if (parsed.algorithm !== "SHA1" || parsed.digits !== 6 || parsed.period !== 30) setAdvanced(true);
  updateAdvSummary();
  els.formError.classList.add("hidden");
}
function onSecretInput() {
  const v = els.fSecret.value.trim();
  if (/^otpauth:\/\//i.test(v)) {
    try { fillFormFromUri(v); showToast("Details filled from the link"); }
    catch (e) { showFormError(e.message); }
  }
}
// A QR read for the add form: one account fills the form; a migration QR
// with several accounts is imported straight away.
async function useQrText(text) {
  if (/^otpauth-migration:/i.test(text)) {
    const res = Migration.parseLink(text);
    if (res.accounts.length === 1) { fillFormFromAccount(res.accounts[0]); showToast("QR code read"); return; }
    closeSheet(els.formSheet);
    await applyImport(res.accounts, res.skipped);
    return;
  }
  fillFormFromUri(text);
  showToast("QR code read");
}
function fillFormFromAccount(a) {
  els.fIssuer.value = a.issuer || "";
  els.fLabel.value = a.label || "";
  els.fSecret.value = a.secret;
  els.fAlgorithm.value = a.algorithm;
  els.fDigits.value = String(a.digits);
  els.fPeriod.value = String(a.period);
  updateAdvSummary();
  els.formError.classList.add("hidden");
}
async function onFormQr(file) {
  try { await useQrText(await decodeQrFile(file)); }
  catch (e) { showFormError("That image has no readable account QR code."); }
}
// Scan the QR code shown on the current page, from a screenshot of the tab.
async function scanPage() {
  try {
    const dataUrl = await api.tabs.captureVisibleTab(null, { format: "png" });
    const text = await decodeQrUrl(dataUrl);
    await useQrText(text);
  } catch (e) {
    showFormError("No account QR code found on this page. Make sure the whole code is visible.");
  }
}
async function onFormPaste(e) {
  if (els.formSheet.classList.contains("hidden")) return;
  const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
  const img = items.find((it) => it.type.startsWith("image/"));
  if (!img) return;
  e.preventDefault();
  await onFormQr(img.getAsFile());
}

async function saveForm(addAnother) {
  const websiteRaw = els.fWebsite.value.trim();
  const data = {
    issuer: els.fIssuer.value.trim(),
    label: els.fLabel.value.trim(),
    secret: els.fSecret.value.replace(/\s+/g, "").toUpperCase(),
    website: Store.cleanWebsite(websiteRaw),
    algorithm: els.fAlgorithm.value,
    digits: Number(els.fDigits.value),
    period: Number(els.fPeriod.value)
  };
  if (!data.secret) { showFormError("Enter the secret key, or upload a QR image."); return; }
  if (!data.issuer && !data.label) { showFormError("Add a service or account name so you can recognise it."); return; }
  if (websiteRaw && !data.website) { showFormError("Enter a website like github.com, or leave it empty."); return; }
  if (!(data.period >= 10 && data.period <= 120)) { showFormError("The period must be between 10 and 120 seconds."); return; }
  try { await TOTP.validateSecret(data.secret, data); }
  catch (e) { showFormError("That secret key is not valid. Check it and try again."); return; }

  if (editingId) {
    const index = accounts.findIndex((a) => a.id === editingId);
    accounts[index] = Store.normalise(Object.assign({}, accounts[index], data, { id: editingId }));
    codes.delete(editingId);
  } else {
    accounts.push(Store.normalise(data));
  }
  await saveAccounts();
  renderList();

  if (addAnother && !editingId) {
    resetForm();
    showToast("Saved. Add the next one.");
    els.fIssuer.focus();
  } else {
    showToast(editingId ? "Account updated" : "Account added");
    editingId = null;
    closeSheet(els.formSheet);
  }
}

// ---- Settings ----
function openSettings() {
  paintSettings();
  paintShortcut();
  showView("settings");
}
function paintSettings() {
  els.lockOpts.querySelectorAll(".chip").forEach((chip) => {
    chip.setAttribute("aria-pressed", Number(chip.dataset.min) === Number(prefs.autoLock) ? "true" : "false");
  });
  els.toggleMatch.setAttribute("aria-pressed", prefs.matchSite ? "true" : "false");
  els.toggleHide.setAttribute("aria-pressed", prefs.hideOnOpen ? "true" : "false");
  els.toggleNext.setAttribute("aria-pressed", prefs.showNext ? "true" : "false");
  els.toggleSubmit.setAttribute("aria-pressed", prefs.submit ? "true" : "false");
  els.toggleClickFill.setAttribute("aria-pressed", prefs.clickFill ? "true" : "false");
}
async function togglePref(name) {
  prefs[name] = !prefs[name];
  await savePrefs();
  paintSettings();
  tick();
}
async function setAutoLock(min) {
  prefs.autoLock = min;
  await savePrefs();
  await refreshSession();
  paintSettings();
  updateLockLine();
  showToast(min ? "The vault locks after " + minutesLabel(min) + " idle" : "Auto-lock is off");
}
async function toggleMatchSite() {
  prefs.matchSite = !prefs.matchSite;
  await savePrefs();
  paintSettings();
  renderList();
}
async function toggleHideOnOpen() {
  prefs.hideOnOpen = !prefs.hideOnOpen;
  masked = prefs.hideOnOpen;
  await savePrefs();
  paintSettings();
  updateHideButton();
  tick();
}
// The keyboard shortcut that fills the matched code, as Firefox has it now.
async function paintShortcut() {
  try {
    const all = await api.commands.getAll();
    const cmd = all.find((c) => c.name === "fill-code");
    els.shortcutKeys.textContent = (cmd && cmd.shortcut) ? cmd.shortcut.replace(/\+/g, " + ") : "Not set";
  } catch (e) {
    els.shortcutKeys.textContent = "Not set";
  }
}
async function changeShortcut() {
  if (api.commands && typeof api.commands.openShortcutSettings === "function") {
    try { await api.commands.openShortcutSettings(); if (!IS_TAB) window.close(); return; } catch (e) { /* fall through */ }
  }
  showToast("In Firefox: Add-ons and themes, the gear icon, Manage Extension Shortcuts.");
}

function fillAbout() {
  try { els.aboutVersion.textContent = api.runtime.getManifest().version; } catch (e) { /* ignore */ }
  els.aboutGithub.href = GITHUB_URL;
  els.aboutLicense.href = LICENCE_URL;
  els.aboutAuthor.href = AUTHOR_URL;
}

// ---- Change master password ----
function openChangePassword() {
  els.cpOld.value = "";
  els.cpNew.value = "";
  els.cpNew2.value = "";
  els.cpError.classList.add("hidden");
  openSheet(els.pwSheet);
  els.cpOld.focus();
}
function showCpError(message) {
  els.cpError.textContent = message;
  els.cpError.classList.remove("hidden");
}
async function changePassword() {
  const oldPw = els.cpOld.value;
  const newPw = els.cpNew.value;
  if (!oldPw || !newPw) { showCpError("Fill in every field."); return; }
  if (newPw !== els.cpNew2.value) { showCpError("The new passwords do not match."); return; }
  els.cpSubmit.disabled = true;
  els.cpSubmit.textContent = "Updating…";
  try {
    // Save any unsaved in-memory changes first, then re-key.
    await saveAccounts();
    const result = await Store.changePassword(oldPw, newPw);
    masterKey = result.key;
    accounts = result.accounts;
    await armSession();
    closeSheet(els.pwSheet);
    showToast("Master password updated");
  } catch (e) {
    showCpError(e.message === "Incorrect master password." ? "The current password is not right." : e.message);
  } finally {
    els.cpSubmit.disabled = false;
    els.cpSubmit.textContent = "Update password";
  }
}

// ---- Export and import view ----
async function openInTab(view, id) {
  const url = api.runtime.getURL("popup.html?tab=1&view=" + view + (id ? "&id=" + encodeURIComponent(id) : ""));
  try { await api.tabs.create({ url }); } catch (e) { showToast("Could not open a tab.", true); return; }
  if (!IS_TAB) window.close();
}
async function closeThisTab() {
  try { const t = await api.tabs.getCurrent(); if (t) { await api.tabs.remove(t.id); return; } } catch (e) { /* not a tab */ }
  window.close();
}
function openBackup() {
  if (!IS_TAB) { openInTab("backup"); return; }
  els.importUri.value = "";
  els.exportQrPreview.classList.add("hidden");
  paintExportFormat();
  showView("backup");
}

const EXPORTS = {
  enc: { tag: "Encrypted", cls: "pos", desc: "Your whole vault, locked with your master password. The safe way to keep or move it. Restores in KeyForge." },
  json: { tag: "Plain text", cls: "soon", desc: "Every account with its secret and settings, readable by people and programs. Restores in KeyForge." },
  html: { tag: "Plain text", cls: "soon", desc: "A printable page with a QR code, secret and settings for every account." },
  txt: { tag: "Plain text", cls: "soon", desc: "One otpauth:// link per line, the standard many authenticator apps import." },
  qr: { tag: "Plain text", cls: "soon", desc: "One QR code that carries all your accounts. Google Authenticator, Aegis, 2FAS and KeyForge scan it. Holds 10 accounts per code; more make a short series." }
};
function paintExportFormat() {
  const f = EXPORTS[els.exportFormat.value];
  els.exportTag.textContent = f.tag;
  els.exportTag.className = "tag " + f.cls;
  els.exportDesc.textContent = f.desc;
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function downloadText(filename, text, mime) { downloadBlob(filename, new Blob([text], { type: mime })); }
function safeName(a) { return (displayTitle(a)).replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "account"; }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function needAccounts() {
  if (accounts.length) return true;
  showToast("There are no accounts to export yet.", true);
  return false;
}
function plainAccount(a) {
  return { issuer: a.issuer, label: a.label, secret: a.secret, algorithm: a.algorithm, digits: a.digits, period: a.period, website: a.website, uri: TOTP.buildOtpAuthUri(a) };
}

async function runExport() {
  if (!needAccounts()) return;
  const list = sortedAccounts(accounts);
  const fmt = els.exportFormat.value;
  try {
    if (fmt === "enc") {
      await saveAccounts();
      const vault = await Store.getVault();
      downloadText("keyforge-encrypted-" + stamp() + ".json", JSON.stringify(vault, null, 2), "application/json");
      showToast("Encrypted backup saved. It opens with your master password.");
    } else if (fmt === "json") {
      const payload = { app: "KeyForge 2FA", format: 2, exportedAt: new Date().toISOString(), accounts: list.map(plainAccount) };
      downloadText("keyforge-" + stamp() + ".json", JSON.stringify(payload, null, 2), "application/json");
      showToast("JSON saved. It holds your secrets in plain text.");
    } else if (fmt === "html") {
      downloadText("keyforge-" + stamp() + ".html", buildHtml(list), "text/html");
      showToast("HTML sheet saved. Print it, then delete the file.");
    } else if (fmt === "txt") {
      downloadText("keyforge-" + stamp() + ".txt", list.map((a) => TOTP.buildOtpAuthUri(a)).join("\n") + "\n", "text/plain");
      showToast("TXT saved. It holds your secrets in plain text.");
    } else if (fmt === "qr") {
      await exportMigrationQr(list);
    }
  } catch (e) {
    showToast("Export failed: " + e.message, true);
  }
}

function buildHtml(list) {
  const cards = list.map((a) => {
    const uri = TOTP.buildOtpAuthUri(a);
    return '<article><img src="' + qrDataUrl(uri, 4) + '" width="164" height="164" alt="QR code for ' + esc(displayTitle(a)) + '">' +
      "<div><h2>" + esc(displayTitle(a)) + "</h2><p>" + esc(a.issuer ? a.label : "") + "</p>" +
      "<code>" + esc(a.secret.replace(/(.{4})/g, "$1 ").trim()) + "</code>" +
      "<small>" + esc(a.algorithm) + " · " + a.digits + " digits · " + a.period + " s" + (a.website ? " · " + esc(a.website) : "") + "</small>" +
      '<small class="u">' + esc(uri) + "</small></div></article>";
  }).join("");
  return '<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><title>KeyForge 2FA backup</title><style>' +
    "body{margin:0;padding:40px;font-family:Inter,-apple-system,system-ui,sans-serif;color:#050A1A;background:#fff}" +
    "h1{font-size:26px;font-weight:600;margin:0 0 4px}p.meta{color:#56637D;margin:0 0 16px}" +
    ".warn{background:#FFEBD8;color:#8A3D00;padding:12px 14px;border-radius:12px;font-size:14px;margin-bottom:20px}" +
    "article{display:flex;gap:20px;align-items:center;background:#F0F3F8;border-radius:14px;padding:16px;margin:0 0 12px;break-inside:avoid}" +
    "article img{background:#fff;border-radius:10px;padding:6px;flex:none}article div{min-width:0}" +
    "h2{font-size:18px;font-weight:500;margin:0}article p{margin:2px 0 8px;color:#56637D}" +
    "code{display:block;font-size:15px;word-break:break-all;margin-bottom:6px}small{display:block;color:#56637D;font-size:12px}" +
    "small.u{word-break:break-all;margin-top:4px}@media print{body{padding:0}}</style></head><body>" +
    "<h1>KeyForge 2FA backup</h1><p class=\"meta\">" + plural(list.length, "account", "accounts") + " · made " + esc(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })) + "</p>" +
    '<p class="warn">Anyone who reads or scans this page can sign in as you. Print it, store it somewhere safe, and delete the file.</p>' +
    cards + "</body></html>";
}

// One QR for all accounts, in the otpauth-migration format. Ten accounts fit
// in one code; more make a numbered series on the same image.
async function exportMigrationQr(list) {
  const batches = Migration.buildLinks(list);
  const left = list.filter((a) => !Migration.canCarry(a));
  if (!batches.length) { showToast("None of your accounts use the 30-second period this format needs.", true); return; }
  try { await document.fonts.load("600 40px Inter"); } catch (e) { /* system font */ }

  const QR = 900, PAD = 70, GAP = 50, HEAD = 230, CAP = 90;
  const W = QR + PAD * 2;
  const H = HEAD + batches.length * (QR + CAP + GAP) + PAD;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#FFFFFF"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#050A1A"; ctx.font = "600 46px Inter, sans-serif";
  ctx.fillText("KeyForge 2FA · all accounts", PAD, PAD + 40);
  ctx.fillStyle = "#56637D"; ctx.font = "400 28px Inter, sans-serif";
  ctx.fillText(plural(list.length - left.length, "account", "accounts") + " in " + plural(batches.length, "code", "codes") + ". Scan in order.", PAD, PAD + 88);
  ctx.fillStyle = "#8A3D00"; ctx.font = "500 26px Inter, sans-serif";
  ctx.fillText("Anyone who scans these can sign in as you.", PAD, PAD + 132);

  els.exportQrPreview.textContent = "";
  batches.forEach((b, i) => {
    const y = HEAD + i * (QR + CAP + GAP);
    drawQrAt(ctx, b.link, PAD, y, QR);
    ctx.fillStyle = "#050A1A"; ctx.font = "500 30px Inter, sans-serif";
    ctx.fillText("Code " + (i + 1) + " of " + batches.length + " · " + plural(b.accounts.length, "account", "accounts"), PAD, y + QR + 50);
    const pv = document.createElement("canvas");
    drawQr(pv, b.link, 4);
    pv.setAttribute("aria-label", "Migration QR code " + (i + 1) + " of " + batches.length);
    const cap = document.createElement("p");
    cap.textContent = "Code " + (i + 1) + " of " + batches.length + " · " + plural(b.accounts.length, "account", "accounts");
    els.exportQrPreview.append(pv, cap);
  });
  if (left.length) {
    const p = document.createElement("p");
    p.textContent = "Not included (period is not 30 seconds): " + left.map(displayTitle).join(", ") + ". Export these as TXT or HTML.";
    els.exportQrPreview.append(p);
  }
  els.exportQrPreview.classList.remove("hidden");
  c.toBlob((blob) => downloadBlob("keyforge-all-accounts-qr-" + stamp() + ".png", blob), "image/png");
  showToast("QR saved. You can also scan it from this screen.");
}

// ---- QR helpers ----
function qrMatrix(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr;
}
function drawQrAt(ctx, text, x, y, size) {
  const qr = qrMatrix(text);
  const n = qr.getModuleCount();
  const margin = 4;
  const scale = Math.floor(size / (n + margin * 2));
  const total = scale * (n + margin * 2);
  const ox = x + Math.floor((size - total) / 2);
  const oy = y + Math.floor((size - total) / 2);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(ox, oy, total, total);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect(ox + (c + margin) * scale, oy + (r + margin) * scale, scale, scale);
    }
  }
}
function drawQr(canvas, text, scale) {
  const n = qrMatrix(text).getModuleCount();
  const px = (n + 8) * scale;
  canvas.width = px;
  canvas.height = px;
  drawQrAt(canvas.getContext("2d"), text, 0, 0, px);
}

function qrDataUrl(text, scale) {
  const c = document.createElement("canvas");
  drawQr(c, text, scale);
  return c.toDataURL("image/png");
}

function openQrViewer(startId, returnTo) {
  if (!needAccounts()) return;
  qrList = sortedAccounts(accounts);
  qrIndex = Math.max(0, qrList.findIndex((a) => a.id === startId));
  qrReturn = returnTo || "backup";
  SHEETS().forEach((s) => closeSheet(s));
  showView("qr");
  renderQr();
}
function renderQr() {
  const a = qrList[qrIndex];
  drawQr(els.qrCanvas, TOTP.buildOtpAuthUri(a), 6);
  els.qrCaption.textContent = displayTitle(a) + (a.label && a.issuer ? " · " + a.label : "");
  els.qrCounter.textContent = (qrIndex + 1) + " of " + qrList.length;
  const single = qrList.length < 2;
  els.qrPrev.disabled = single;
  els.qrNext.disabled = single;
  els.qrDownloadText.textContent = IS_TAB ? "Download PNG" : "Open in a tab to download";
}
function qrStep(d) {
  qrIndex = (qrIndex + d + qrList.length) % qrList.length;
  renderQr();
}
function qrDownload() {
  const a = qrList[qrIndex];
  if (!IS_TAB) { openInTab("qr", a.id); return; }
  const c = document.createElement("canvas");
  drawQr(c, TOTP.buildOtpAuthUri(a), 16);
  c.toBlob((blob) => downloadBlob("keyforge-qr-" + safeName(a) + ".png", blob), "image/png");
}

// ---- Imports ----
function readText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsText(file);
  });
}
// Find every otpauth:// and otpauth-migration:// link in a piece of text.
function extractUris(text) {
  const src = String(text).replace(/&amp;/g, "&");
  const out = [];
  let errors = 0;
  for (const raw of src.match(/otpauth-migration:\/\/[^\s"'<>\\]+/gi) || []) {
    try { const r = Migration.parseLink(raw); out.push(...r.accounts); errors += r.skipped; } catch (e) { errors++; }
  }
  for (const raw of src.match(/otpauth:\/\/[^\s"'<>\\]+/gi) || []) {
    try { out.push(TOTP.parseOtpAuthUri(raw)); } catch (e) { errors++; }
  }
  return { accounts: out, errors };
}
async function applyImport(incoming, errors) {
  if (!incoming.length) {
    showToast("No accounts found there.", true);
    return;
  }
  const merged = Store.mergeLists(accounts, incoming);
  accounts = merged.list;
  await saveAccounts();
  renderList();
  const parts = [];
  parts.push(merged.added ? "Added " + plural(merged.added, "account", "accounts") : "No new accounts");
  if (merged.skipped) parts.push("skipped " + plural(merged.skipped, "duplicate", "duplicates"));
  if (errors) parts.push(errors + " unreadable");
  showToast(parts.join(", ") + ".");
}

// Read one file's text and return the accounts in it, whatever the format:
// encrypted KeyForge backup, KeyForge JSON (1.1 or 1.2), Aegis plain JSON,
// or any text or HTML holding otpauth:// or otpauth-migration:// links.
async function accountsFromText(text) {
  let obj = null;
  try { obj = JSON.parse(text); } catch (e) { /* not JSON */ }
  if (obj && obj.salt && obj.iv && obj.ciphertext) {
    const pw = await promptPassword();
    if (pw === null) return { accounts: [], errors: 0, cancelled: true };
    return { accounts: await Store.decryptBackup(obj, pw), errors: 0 };
  }
  if (obj && (Array.isArray(obj) || Array.isArray(obj.accounts))) {
    return { accounts: (Array.isArray(obj) ? obj : obj.accounts).filter((a) => a && a.secret), errors: 0 };
  }
  if (obj && obj.db && Array.isArray(obj.db.entries)) {
    const list = obj.db.entries.filter((e) => e.type === "totp" && e.info && e.info.secret).map((e) => ({
      issuer: e.issuer || "", label: e.name || "", secret: e.info.secret,
      algorithm: (e.info.algo || "SHA1").toUpperCase(), digits: e.info.digits || 6, period: e.info.period || 30
    }));
    return { accounts: list, errors: obj.db.entries.length - list.length };
  }
  return extractUris(text);
}

async function importFiles(files) {
  const found = [];
  let errors = 0;
  for (const file of Array.from(files)) {
    try {
      if (file.type.startsWith("image/")) {
        const res = extractUris((await decodeAllQrFile(file)).join("\n"));
        found.push(...res.accounts);
        errors += res.errors || (res.accounts.length ? 0 : 1);
      } else {
        const res = await accountsFromText(await readText(file));
        if (res.cancelled) continue;
        found.push(...res.accounts);
        errors += res.errors;
      }
    } catch (e) {
      if (e.message === "Incorrect backup password.") { showToast("That backup password is not right.", true); return; }
      errors++;
    }
  }
  if (!found.length) { showToast(errors ? "Nothing in that file could be read." : "No accounts found there.", true); return; }
  await applyImport(found, errors);
}

// Read every QR code in an image. jsQR finds one code at a time, so each one
// found is painted over and the image is read again, until none is left.
function decodeAllQrUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const found = [];
        for (let i = 0; i < 24; i++) {
          const data = ctx.getImageData(0, 0, c.width, c.height);
          const res = jsQR(data.data, data.width, data.height);
          if (!res || !res.data) break;
          found.push(res.data);
          const l = res.location;
          const xs = [l.topLeftCorner.x, l.topRightCorner.x, l.bottomLeftCorner.x, l.bottomRightCorner.x];
          const ys = [l.topLeftCorner.y, l.topRightCorner.y, l.bottomLeftCorner.y, l.bottomRightCorner.y];
          const pad = (Math.max(...xs) - Math.min(...xs)) * 0.12;
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2);
        }
        if (found.length) resolve(found); else reject(new Error("No QR code found."));
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error("Not an image."));
    img.src = url;
  });
}
async function decodeQrUrl(url) { return (await decodeAllQrUrl(url))[0]; }
async function decodeAllQrFile(file) {
  const url = URL.createObjectURL(file);
  try { return await decodeAllQrUrl(url); } finally { URL.revokeObjectURL(url); }
}
async function decodeQrFile(file) { return (await decodeAllQrFile(file))[0]; }
async function importPasted() {
  const res = extractUris(els.importUri.value);
  if (!res.accounts.length) { showToast("Paste at least one otpauth:// link.", true); return; }
  await applyImport(res.accounts, res.errors);
  els.importUri.value = "";
}

// ---- Backup password prompt ----
let promptResolve = null;
function promptPassword() {
  return new Promise((resolve) => {
    promptResolve = resolve;
    els.promptInput.value = "";
    openSheet(els.promptSheet);
    els.promptInput.focus();
  });
}
function finishPrompt(value) {
  const r = promptResolve;
  promptResolve = null;
  els.promptSheet.classList.add("hidden");
  if (r) r(value);
}

// ---- Wiring ----
function bindFile(input, handler) {
  input.addEventListener("change", (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length) handler(input.multiple ? files : files[0]);
  });
}

function bindEvents() {
  // Auth
  els.authSubmit.addEventListener("click", handleAuthSubmit);
  els.authView.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); handleAuthSubmit(); } });

  // Vault
  els.btnHide.addEventListener("click", toggleMasked);
  els.btnAdd.addEventListener("click", () => openForm(null));
  els.btnSettings.addEventListener("click", openSettings);
  els.btnLock.addEventListener("click", lockVault);
  els.emptyAdd.addEventListener("click", () => openForm(null));
  els.emptyImport.addEventListener("click", openBackup);
  els.search.addEventListener("input", (e) => { filter = e.target.value.trim().toLowerCase(); renderList(); });
  els.sort.addEventListener("change", async (e) => { prefs.sort = e.target.value; await savePrefs(); renderList(); });

  // Sheets: every [data-close] closes its own sheet
  SHEETS().forEach((sheet) => {
    sheet.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => closeSheet(sheet)));
  });

  // Detail
  els.dCode.addEventListener("click", () => copyCode(detailId));
  els.dCopy.addEventListener("click", () => copyCode(detailId));
  els.dFill.addEventListener("click", () => fillCode(detailId));
  els.dQr.addEventListener("click", () => openQrViewer(detailId, "vault"));
  els.dEdit.addEventListener("click", () => { const id = detailId; closeSheet(els.detailSheet); openForm(id); });
  els.dDelete.addEventListener("click", askDelete);
  els.dConfirmNo.addEventListener("click", () => { els.dConfirm.classList.add("hidden"); els.dActions.classList.remove("hidden"); });
  els.dConfirmYes.addEventListener("click", confirmDelete);

  // Form
  els.formSave.addEventListener("click", () => saveForm(false));
  els.formSecondary.addEventListener("click", () => { if (editingId) closeSheet(els.formSheet); else saveForm(true); });
  els.fSecret.addEventListener("input", onSecretInput);
  els.fUseSite.addEventListener("click", () => { els.fWebsite.value = currentHost; els.fWebsite.focus(); });
  els.fAdvToggle.addEventListener("click", () => setAdvanced(els.fAdv.classList.contains("hidden")));
  [els.fAlgorithm, els.fDigits, els.fPeriod].forEach((el) => el.addEventListener("input", updateAdvSummary));
  bindFile(els.fQr, onFormQr);
  els.fUpload.addEventListener("click", () => { if (IS_TAB) els.fQr.click(); else openInTab("add"); });
  els.fScan.addEventListener("click", scanPage);
  document.addEventListener("paste", onFormPaste);
  els.formSheet.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); saveForm(false); }
  });

  // Settings
  els.settingsBack.addEventListener("click", () => { showView("vault"); renderList(); });
  els.lockOpts.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("click", () => setAutoLock(Number(chip.dataset.min))));
  els.toggleMatch.addEventListener("click", toggleMatchSite);
  els.toggleHide.addEventListener("click", toggleHideOnOpen);
  els.toggleNext.addEventListener("click", () => togglePref("showNext"));
  els.toggleSubmit.addEventListener("click", () => togglePref("submit"));
  els.toggleClickFill.addEventListener("click", () => togglePref("clickFill"));
  els.shortcutChange.addEventListener("click", changeShortcut);
  els.openChangePw.addEventListener("click", openChangePassword);
  els.openBackup.addEventListener("click", openBackup);
  els.cpSubmit.addEventListener("click", changePassword);
  els.pwSheet.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); changePassword(); } });

  // Export and import
  els.backupBack.addEventListener("click", () => { if (IS_TAB && START_VIEW === "backup") closeThisTab(); else openSettings(); });
  els.exportFormat.addEventListener("change", paintExportFormat);
  els.exportGo.addEventListener("click", runExport);
  bindFile(els.importFile, importFiles);
  els.importDrop.addEventListener("dragover", (e) => { e.preventDefault(); els.importDrop.classList.add("over"); });
  els.importDrop.addEventListener("dragleave", () => els.importDrop.classList.remove("over"));
  els.importDrop.addEventListener("drop", (e) => {
    e.preventDefault();
    els.importDrop.classList.remove("over");
    if (e.dataTransfer.files.length) importFiles(e.dataTransfer.files);
  });
  els.importUriBtn.addEventListener("click", importPasted);

  // QR viewer
  els.qrBack.addEventListener("click", () => {
    if (qrReturn === "vault") { showView("vault"); renderList(); } else showView("backup");
  });
  els.qrPrev.addEventListener("click", () => qrStep(-1));
  els.qrNext.addEventListener("click", () => qrStep(1));
  els.qrDownload.addEventListener("click", qrDownload);

  // Backup password prompt
  els.promptOk.addEventListener("click", () => finishPrompt(els.promptInput.value));
  els.promptCancel.addEventListener("click", () => finishPrompt(null));
  els.promptInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); finishPrompt(els.promptInput.value); } });

  // Escape closes the top sheet
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const top = topSheet();
    if (top) { e.preventDefault(); closeSheet(top); }
  });
}

// ---- Boot ----
// In a tab, go straight to the screen the popup asked for.
function routeTab() {
  if (!IS_TAB) return;
  if (START_VIEW === "backup") {
    els.backupBack.setAttribute("aria-label", "Close tab");
    openBackup();
  } else if (START_VIEW === "add") {
    openForm(null);
  } else if (START_VIEW === "qr" && accounts.some((a) => a.id === START_ID)) {
    openQrViewer(START_ID, "vault");
  }
}

async function init() {
  pendingFill = await readPendingFill();
  if (IS_TAB) {
    document.body.classList.add("tab");
    document.title = "KeyForge 2FA";
  }
  bindEvents();
  fillAbout();
  await loadPrefs();
  updateLockLine();
  await routeAuth();
}

document.addEventListener("DOMContentLoaded", init);
