// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2026 Floydimus — KeyForge 2FA

// popup.js — KeyForge 2FA controller (encrypted vault, toolbar panel).
"use strict";

const api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;
const storageLocal = ((typeof browser !== "undefined" && browser.storage) ? browser : chrome).storage.local;
const AUTO_LOCK_MS = 15 * 60 * 1000; // 15 minutes of session-key caching

// Replace this with your repository URL before publishing.
const GITHUB_URL = "https://github.com/Floydimus02/KeyForge-2FA";

let uiPrefs = { sort: "issuer-asc" };

// ---- Element references ----
const els = {
  mainView: document.getElementById("main-view"),
  list: document.getElementById("list"),
  empty: document.getElementById("empty"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  toast: document.getElementById("toast"),
  rowTemplate: document.getElementById("row-template"),

  btnAdd: document.getElementById("btn-add"),
  btnIO: document.getElementById("btn-import-export"),
  btnLock: document.getElementById("btn-lock"),

  // Auth gate
  authView: document.getElementById("auth-view"),
  authTitle: document.getElementById("auth-title"),
  authSub: document.getElementById("auth-sub"),
  authPw: document.getElementById("auth-pw"),
  authPw2: document.getElementById("auth-pw2"),
  authNote: document.getElementById("auth-note"),
  authError: document.getElementById("auth-error"),
  authSubmit: document.getElementById("auth-submit"),

  // Form
  formView: document.getElementById("form-view"),
  formTitle: document.getElementById("form-title"),
  formBack: document.getElementById("form-back"),
  formSave: document.getElementById("form-save"),
  formError: document.getElementById("form-error"),
  fIssuer: document.getElementById("f-issuer"),
  fLabel: document.getElementById("f-label"),
  fSecret: document.getElementById("f-secret"),
  fAlgorithm: document.getElementById("f-algorithm"),
  fDigits: document.getElementById("f-digits"),
  fPeriod: document.getElementById("f-period"),
  fUri: document.getElementById("f-uri"),
  fParseUri: document.getElementById("f-parse-uri"),

  // Settings / import / export
  ioView: document.getElementById("io-view"),
  ioBack: document.getElementById("io-back"),
  ioStatus: document.getElementById("io-status"),
  tabExport: document.getElementById("tab-export"),
  tabImport: document.getElementById("tab-import"),
  paneExport: document.getElementById("pane-export"),
  paneImport: document.getElementById("pane-import"),
  exportEnc: document.getElementById("export-enc"),
  exportJson: document.getElementById("export-json"),
  exportText: document.getElementById("export-text"),
  exportHtml: document.getElementById("export-html"),
  exportQr: document.getElementById("export-qr"),
  importEnc: document.getElementById("import-enc"),
  importJson: document.getElementById("import-json"),
  importText: document.getElementById("import-text"),
  importHtml: document.getElementById("import-html"),
  importQr: document.getElementById("import-qr"),
  importUri: document.getElementById("import-uri"),
  importUriBtn: document.getElementById("import-uri-btn"),
  // QR viewer
  qrView: document.getElementById("qr-view"),
  qrBack: document.getElementById("qr-back"),
  qrCanvas: document.getElementById("qr-canvas"),
  qrCaption: document.getElementById("qr-caption"),
  qrCounter: document.getElementById("qr-counter"),
  qrPrev: document.getElementById("qr-prev"),
  qrNext: document.getElementById("qr-next"),
  qrDownload: document.getElementById("qr-download"),
  qrDownloadAll: document.getElementById("qr-download-all"),
  // Password modal
  pwModal: document.getElementById("pw-modal"),
  pwModalTitle: document.getElementById("pw-modal-title"),
  pwModalInput: document.getElementById("pw-modal-input"),
  pwModalError: document.getElementById("pw-modal-error"),
  pwModalOk: document.getElementById("pw-modal-ok"),
  pwModalCancel: document.getElementById("pw-modal-cancel"),
  cpOld: document.getElementById("cp-old"),
  cpNew: document.getElementById("cp-new"),
  cpNew2: document.getElementById("cp-new2"),
  cpSubmit: document.getElementById("cp-submit"),

  // About
  aboutVersion: document.getElementById("about-version"),
  aboutGithub: document.getElementById("about-github"),
  aboutLicense: document.getElementById("about-license")
};

// ---- State ----
let masterKey = null;       // CryptoKey held only in popup memory
let accounts = [];          // decrypted list, popup memory only
let editingId = null;
let filter = "";
let authMode = "unlock";    // "setup" | "unlock"
let pendingLegacy = [];     // plaintext accounts awaiting migration
const rows = new Map();
let tickHandle = null;

// ---- View switching (one view in flow at a time, so the panel auto-fits it) ----
function showView(name) {
  els.mainView.classList.toggle("hidden", name !== "main");
  els.authView.classList.toggle("hidden", name !== "auth");
  els.formView.classList.toggle("hidden", name !== "form");
  els.ioView.classList.toggle("hidden", name !== "io");
  els.qrView.classList.toggle("hidden", name !== "qr");
}

// ---- About panel ----
function fillAbout() {
  try {
    const m = api.runtime.getManifest();
    if (els.aboutVersion) els.aboutVersion.textContent = "v" + m.version;
  } catch (e) { /* ignore */ }
  if (els.aboutGithub) els.aboutGithub.href = GITHUB_URL;
  if (els.aboutLicense) els.aboutLicense.href = "https://www.gnu.org/licenses/gpl-3.0.html";
}

// ---- Preferences (sort) ----
async function loadPrefs() {
  try {
    const r = await storageLocal.get("uiPrefs");
    if (r.uiPrefs) uiPrefs = Object.assign(uiPrefs, r.uiPrefs);
  } catch (e) { /* ignore */ }
  if (els.sort) els.sort.value = uiPrefs.sort;
}

async function setSort(value) {
  uiPrefs.sort = value;
  try { await storageLocal.set({ uiPrefs }); } catch (e) { /* ignore */ }
  renderList();
}

// ---- Helpers ----
function showToast(message, isError) {
  els.toast.textContent = message;
  els.toast.classList.toggle("err", Boolean(isError));
  els.toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 1800);
}

function groupDigits(code) {
  if (code.length === 6) return code.slice(0, 3) + " " + code.slice(3);
  if (code.length === 8) return code.slice(0, 4) + " " + code.slice(4);
  return code;
}

function displayTitle(acc) {
  return acc.issuer || acc.label || "Account";
}

function matchesFilter(acc) {
  if (!filter) return true;
  return (acc.issuer + " " + acc.label).toLowerCase().includes(filter);
}

function sortedAccounts(list) {
  const arr = list.slice();
  const key = (a) => (a.issuer || a.label || "").toLowerCase();
  switch (uiPrefs.sort) {
    case "issuer-desc":
      arr.sort((a, b) => key(b).localeCompare(key(a)));
      break;
    case "added-desc":
      arr.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      break;
    case "added-asc":
      arr.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      break;
    case "issuer-asc":
    default:
      arr.sort((a, b) => key(a).localeCompare(key(b)));
      break;
  }
  return arr;
}

function stamp() {
  return new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
}

// ---- Auto-lock plumbing ----
async function armSession() {
  const lockAt = await Store.saveSession(masterKey, AUTO_LOCK_MS);
  if (lockAt) {
    try { await api.runtime.sendMessage({ type: "ARM_LOCK", lockAt }); } catch (e) { /* background idle */ }
  }
}

async function refreshSession() {
  const lockAt = await Store.refreshSession(AUTO_LOCK_MS);
  if (lockAt) {
    try { await api.runtime.sendMessage({ type: "ARM_LOCK", lockAt }); } catch (e) { /* ignore */ }
  }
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
      enterApp(list);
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
  els.authTitle.textContent = "Create master password";
  els.authSub.textContent = "This password encrypts every secret. There is no recovery if you forget it.";
  els.authPw.value = "";
  els.authPw2.value = "";
  els.authPw2.classList.remove("hidden");
  els.authSubmit.textContent = "Create vault";
  els.authError.classList.add("hidden");
  if (legacyCount > 0) {
    els.authNote.textContent = "Your " + legacyCount + " existing account(s) will be encrypted into the new vault.";
    els.authNote.classList.remove("hidden");
  } else {
    els.authNote.classList.add("hidden");
  }
  showView("auth");
  els.authPw.focus();
}

function showUnlock() {
  authMode = "unlock";
  els.authTitle.textContent = "Unlock vault";
  els.authSub.textContent = "Enter your master password.";
  els.authPw.value = "";
  els.authPw2.value = "";
  els.authPw2.classList.add("hidden");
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

  if (!pw) {
    showAuthError("Enter a password.");
    return;
  }

  els.authSubmit.disabled = true;
  els.authSubmit.textContent = authMode === "setup" ? "Encrypting…" : "Unlocking…";

  try {
    if (authMode === "setup") {
      if (pw !== els.authPw2.value) {
        throw new Error("The two passwords do not match.");
      }
      const result = await Store.createVault(pw, pendingLegacy);
      if (pendingLegacy.length > 0) {
        await Store.clearLegacy();
        pendingLegacy = [];
      }
      masterKey = result.key;
      await armSession();
      enterApp(result.accounts);
    } else {
      const result = await Store.unlock(pw);
      masterKey = result.key;
      await armSession();
      enterApp(result.accounts);
    }
  } catch (e) {
    showAuthError(e.message);
    // Clear the password fields on failure so the user starts fresh.
    els.authPw.value = "";
    els.authPw2.value = "";
    els.authPw.focus();
  } finally {
    els.authSubmit.disabled = false;
    els.authSubmit.textContent = authMode === "setup" ? "Create vault" : "Unlock";
  }
}

function enterApp(list) {
  accounts = list;
  showView("main");
  renderList();
  startTicking();
}

async function lockVault() {
  stopTicking();
  await Store.clearSession();
  try { await api.runtime.sendMessage({ type: "DISARM_LOCK" }); } catch (e) { /* ignore */ }
  masterKey = null;
  accounts = [];
  rows.clear();
  els.list.innerHTML = "";
  showUnlock();
}

// Persist the current in-memory list back into the encrypted vault.
async function saveAccounts() {
  if (!masterKey) {
    throw new Error("Vault is locked.");
  }
  await Store.persist(accounts, masterKey);
}

// ---- Rendering ----
function renderList() {
  els.list.innerHTML = "";
  rows.clear();

  const visible = sortedAccounts(accounts.filter(matchesFilter));
  els.empty.classList.toggle("hidden", accounts.length !== 0);

  for (const acc of visible) {
    const node = els.rowTemplate.content.firstElementChild.cloneNode(true);
    const codeEl = node.querySelector(".card-code");
    const ringEl = node.querySelector(".ring");
    const ringCount = node.querySelector(".ring-count");

    node.querySelector(".card-issuer").textContent = displayTitle(acc);
    node.querySelector(".card-label").textContent = acc.label && acc.issuer ? acc.label : "";

    node.querySelector(".act-copy").addEventListener("click", () => copyCode(acc.id));
    node.querySelector(".act-fill").addEventListener("click", () => fillCode(acc.id));
    node.querySelector(".act-edit").addEventListener("click", () => openForm(acc.id));
    node.querySelector(".act-delete").addEventListener("click", () => deleteAccount(acc.id));
    codeEl.addEventListener("click", () => copyCode(acc.id));

    els.list.appendChild(node);
    rows.set(acc.id, { el: node, codeEl, ringEl, ringCount, account: acc, lastCounter: -1, code: null });
  }
  tick();
}

async function tick() {
  const now = Date.now();
  for (const [, row] of rows) {
    const acc = row.account;
    const remaining = TOTP.secondsRemaining(acc.period, now);
    const counter = Math.floor(now / 1000 / acc.period);

    if (counter !== row.lastCounter) {
      row.lastCounter = counter;
      try {
        const code = await TOTP.generate(acc.secret, {
          algorithm: acc.algorithm,
          digits: acc.digits,
          period: acc.period,
          timestamp: now
        });
        row.code = code;
        row.codeEl.textContent = groupDigits(code);
        row.codeEl.classList.remove("invalid");
      } catch (e) {
        row.code = null;
        row.codeEl.textContent = "Invalid secret";
        row.codeEl.classList.add("invalid");
      }
    }

    const pct = (remaining / acc.period) * 100;
    row.ringEl.style.setProperty("--pct", pct + "%");
    row.ringEl.classList.toggle("low", remaining <= 5);
    row.ringCount.textContent = remaining;
  }
}

function startTicking() {
  if (!tickHandle) tickHandle = setInterval(tick, 1000);
}
function stopTicking() {
  clearInterval(tickHandle);
  tickHandle = null;
}

// ---- Actions ----
async function copyCode(id) {
  const row = rows.get(id);
  if (!row || !row.code) {
    showToast("No valid code to copy", true);
    return;
  }
  try {
    await navigator.clipboard.writeText(row.code);
    showToast("Code copied");
  } catch (e) {
    showToast("Clipboard blocked", true);
  }
}

async function fillCode(id) {
  const row = rows.get(id);
  if (!row || !row.code) {
    showToast("No valid code to fill", true);
    return;
  }
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (!tab || /^(about:|moz-extension:|chrome:|view-source:)/.test(tab.url || "")) {
      showToast("Cannot fill on this page", true);
      return;
    }
    const response = await api.tabs.sendMessage(tab.id, { type: "KEYFORGE_FILL", code: row.code });
    if (response && response.ok) showToast("Code filled");
    else showToast((response && response.reason) || "No field found", true);
  } catch (e) {
    showToast("Page not ready for auto-fill", true);
  }
}

async function deleteAccount(id) {
  const acc = accounts.find((a) => a.id === id);
  const name = acc ? displayTitle(acc) : "this account";
  if (!window.confirm("Delete " + name + "? This cannot be undone.")) {
    return;
  }
  accounts = accounts.filter((a) => a.id !== id);
  await saveAccounts();
  renderList();
  showToast("Account deleted");
}

// ---- Form view ----
function openForm(id) {
  editingId = id || null;
  els.formError.classList.add("hidden");
  els.fUri.value = "";

  if (editingId) {
    const acc = accounts.find((a) => a.id === editingId);
    els.formTitle.textContent = "Edit account";
    els.fIssuer.value = acc.issuer;
    els.fLabel.value = acc.label;
    els.fSecret.value = acc.secret;
    els.fAlgorithm.value = acc.algorithm;
    els.fDigits.value = String(acc.digits);
    els.fPeriod.value = String(acc.period);
  } else {
    els.formTitle.textContent = "Add account";
    els.fIssuer.value = "";
    els.fLabel.value = "";
    els.fSecret.value = "";
    els.fAlgorithm.value = "SHA1";
    els.fDigits.value = "6";
    els.fPeriod.value = "30";
  }
  showView("form");
  els.fIssuer.focus();
}

function closeForm() {
  editingId = null;
  showView("main");
}

function parseUriIntoForm() {
  const raw = els.fUri.value.trim();
  if (!raw) return;
  try {
    const parsed = TOTP.parseOtpAuthUri(raw);
    els.fIssuer.value = parsed.issuer;
    els.fLabel.value = parsed.label;
    els.fSecret.value = parsed.secret;
    els.fAlgorithm.value = parsed.algorithm;
    els.fDigits.value = String(parsed.digits);
    els.fPeriod.value = String(parsed.period);
    els.formError.classList.add("hidden");
  } catch (e) {
    showFormError(e.message);
  }
}

function showFormError(message) {
  els.formError.textContent = message;
  els.formError.classList.remove("hidden");
}

async function saveForm() {
  const data = {
    issuer: els.fIssuer.value.trim(),
    label: els.fLabel.value.trim(),
    secret: els.fSecret.value.replace(/\s+/g, "").toUpperCase(),
    algorithm: els.fAlgorithm.value,
    digits: Number(els.fDigits.value),
    period: Number(els.fPeriod.value)
  };

  if (!data.secret) {
    showFormError("A secret key is required.");
    return;
  }
  if (!data.issuer && !data.label) {
    showFormError("Add an issuer or a label so you can recognise this account.");
    return;
  }
  if (data.period < 10 || data.period > 120) {
    showFormError("Period must be between 10 and 120 seconds.");
    return;
  }
  try {
    await TOTP.validateSecret(data.secret, data);
  } catch (e) {
    showFormError(e.message);
    return;
  }

  if (editingId) {
    const index = accounts.findIndex((a) => a.id === editingId);
    accounts[index] = Store.normalise(Object.assign({}, accounts[index], data, { id: editingId }));
    showToast("Account updated");
  } else {
    accounts.push(Store.normalise(data));
    showToast("Account added");
  }

  await saveAccounts();
  closeForm();
  renderList();
}

// ---- Settings / import / export ----
function openIO() {
  els.ioStatus.classList.add("hidden");
  switchIoTab("export");
  els.importUri.value = "";
  els.cpOld.value = "";
  els.cpNew.value = "";
  els.cpNew2.value = "";
  showView("io");
}
function closeIO() {
  showView("main");
}
function switchIoTab(which) {
  const exp = which === "export";
  els.tabExport.classList.toggle("active", exp);
  els.tabImport.classList.toggle("active", !exp);
  els.paneExport.classList.toggle("hidden", !exp);
  els.paneImport.classList.toggle("hidden", exp);
}
function showIOStatus(message, isError) {
  els.ioStatus.textContent = message;
  els.ioStatus.classList.toggle("err", Boolean(isError));
  els.ioStatus.classList.remove("hidden");
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function downloadDataUrl(filename, dataUrl) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function bindFile(input, handler) {
  input.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) handler(file);
    e.target.value = "";
  });
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function safeName(a) {
  return (a.issuer || a.label || "account").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
}

// ---- QR drawing (black on white, for scanner contrast) ----
function drawQr(canvas, text, scale) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const margin = 4;
  const px = (n + margin * 2) * scale;
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
    }
  }
}
function qrDataUrl(text, scale) {
  const c = document.createElement("canvas");
  drawQr(c, text, scale);
  return c.toDataURL("image/png");
}

// ---- Shared import helper ----
async function mergeApply(incoming) {
  const merged = Store.mergeLists(accounts, incoming);
  accounts = merged.list;
  await saveAccounts();
  renderList();
  return merged;
}
function extractUris(text) {
  const matches = String(text).match(/otpauth:\/\/[^\s"'<>\\]+/gi) || [];
  const out = [];
  let errors = 0;
  for (const u of matches) {
    try { out.push(TOTP.parseOtpAuthUri(u)); } catch (e) { errors++; }
  }
  return { accounts: out, errors };
}

// ---- Password modal (replaces window.prompt, which popups suppress) ----
function promptPassword(title) {
  return new Promise((resolve) => {
    els.pwModalTitle.textContent = title || "Password";
    els.pwModalInput.value = "";
    els.pwModalError.classList.add("hidden");
    els.pwModal.classList.remove("hidden");
    els.pwModalInput.focus();
    function cleanup() {
      els.pwModal.classList.add("hidden");
      els.pwModalOk.removeEventListener("click", ok);
      els.pwModalCancel.removeEventListener("click", cancel);
      els.pwModalInput.removeEventListener("keydown", key);
    }
    function ok() { const v = els.pwModalInput.value; cleanup(); resolve(v); }
    function cancel() { cleanup(); resolve(null); }
    function key(e) {
      if (e.key === "Enter") { e.preventDefault(); ok(); }
      else if (e.key === "Escape") { e.preventDefault(); cancel(); }
    }
    els.pwModalOk.addEventListener("click", ok);
    els.pwModalCancel.addEventListener("click", cancel);
    els.pwModalInput.addEventListener("keydown", key);
  });
}

// ---- Exports ----
async function exportEncrypted() {
  try {
    const vault = await Store.getVault();
    downloadFile("keyforge-vault-" + stamp() + ".json", JSON.stringify(vault, null, 2), "application/json");
    showIOStatus("Encrypted backup exported. It needs your master password to restore.");
  } catch (e) {
    showIOStatus("Export failed: " + e.message, true);
  }
}

function exportJson() {
  if (accounts.length === 0) { showIOStatus("Nothing to export.", true); return; }
  const payload = {
    app: "KeyForge 2FA",
    version: 1,
    exportedAt: new Date().toISOString(),
    accounts: accounts.map((a) => ({
      issuer: a.issuer, label: a.label, secret: a.secret,
      algorithm: a.algorithm, digits: a.digits, period: a.period
    }))
  };
  downloadFile("keyforge-2fa-" + stamp() + ".json", JSON.stringify(payload, null, 2), "application/json");
  showIOStatus("Exported " + accounts.length + " account(s) as plain JSON.");
}

function exportText() {
  if (accounts.length === 0) { showIOStatus("Nothing to export.", true); return; }
  const lines = [
    "KeyForge 2FA export — " + new Date().toISOString(),
    "WARNING: plain-text secrets. Keep this file private and delete when done.",
    ""
  ];
  accounts.forEach((a) => {
    lines.push("# " + displayTitle(a) + (a.label && a.issuer ? " (" + a.label + ")" : ""));
    lines.push("  secret:   " + a.secret);
    lines.push("  settings: " + a.algorithm + ", " + a.digits + " digits, " + a.period + "s");
    lines.push("  otpauth:  " + TOTP.buildOtpAuthUri(a));
    lines.push("");
  });
  downloadFile("keyforge-2fa-" + stamp() + ".txt", lines.join("\n"), "text/plain");
  showIOStatus("Exported " + accounts.length + " account(s) as text.");
}

function exportHtml() {
  if (accounts.length === 0) { showIOStatus("Nothing to export.", true); return; }
  const rows = accounts.map((a) => {
    const uri = TOTP.buildOtpAuthUri(a);
    const img = qrDataUrl(uri, 4);
    return '<div class="acct"><img src="' + img + '" width="150" height="150" alt="QR code" />' +
      '<div class="meta"><h2>' + esc(displayTitle(a)) + "</h2>" +
      "<p>" + esc(a.label || "") + "</p>" +
      "<code>" + esc(a.secret) + "</code>" +
      "<small>" + esc(a.algorithm) + " &middot; " + a.digits + " digits &middot; " + a.period + "s</small>" +
      '<small class="u">' + esc(uri) + "</small></div></div>";
  }).join("");
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\" />" +
    "<title>KeyForge 2FA backup</title><style>" +
    "body{background:#14110e;color:#f3ead9;font-family:ui-monospace,Menlo,Consolas,monospace;margin:0;padding:28px}" +
    "h1{color:#e0a14a;margin:0 0 6px}.warn{color:#d9694e}" +
    ".acct{display:flex;gap:18px;align-items:center;border:1px solid #38301f;border-radius:14px;padding:16px;margin:14px 0;background:#211c16}" +
    ".acct img{background:#fff;border-radius:8px;padding:6px;flex-shrink:0}" +
    ".meta{min-width:0}.meta h2{margin:0 0 4px;color:#f3ead9;font-size:18px}.meta p{margin:0 0 8px;color:#7c715b}" +
    "code{display:block;color:#f6bd6a;word-break:break-all;margin:4px 0;font-size:15px}" +
    "small{display:block;color:#b6a98f}small.u{color:#7c715b;word-break:break-all;margin-top:6px}</style></head>" +
    "<body><h1>KeyForge 2FA backup</h1>" +
    '<p class="warn">Plain-text secrets. Anyone who reads or scans this owns these accounts. Store it offline and delete when done.</p>' +
    "<p>Exported " + esc(new Date().toISOString()) + " &middot; " + accounts.length + " account(s)</p>" +
    rows + "</body></html>";
  downloadFile("keyforge-2fa-" + stamp() + ".html", html, "text/html");
  showIOStatus("Exported " + accounts.length + " account(s) as HTML.");
}

// ---- Imports ----
function importStructured(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const obj = JSON.parse(reader.result);
      if (obj && obj.salt && obj.iv && obj.ciphertext) {
        const pw = await promptPassword("Backup password");
        if (pw === null) return;
        const imported = await Store.decryptBackup(obj, pw);
        const m = await mergeApply(imported);
        showIOStatus("Imported " + m.added + ", skipped " + m.skipped + " duplicate(s).");
      } else {
        const list = Array.isArray(obj) ? obj : obj.accounts;
        if (!Array.isArray(list)) throw new Error("No accounts found in file.");
        const m = await mergeApply(list);
        showIOStatus("Imported " + m.added + ", skipped " + m.skipped + " duplicate(s).");
      }
    } catch (e) {
      showIOStatus("Import failed: " + e.message, true);
    }
  };
  reader.onerror = () => showIOStatus("Could not read the file.", true);
  reader.readAsText(file);
}

function importUriText(file) {
  const reader = new FileReader();
  reader.onload = async () => {
    const res = extractUris(reader.result);
    if (res.accounts.length === 0) {
      showIOStatus("No otpauth:// URIs found in that file.", true);
      return;
    }
    const m = await mergeApply(res.accounts);
    let msg = "Imported " + m.added + ", skipped " + m.skipped + " duplicate(s).";
    if (res.errors) msg += " " + res.errors + " ignored.";
    showIOStatus(msg);
  };
  reader.onerror = () => showIOStatus("Could not read the file.", true);
  reader.readAsText(file);
}

function importQrImages(files) {
  const arr = Array.prototype.slice.call(files);
  const collected = [];
  let pending = arr.length;
  let errs = 0;
  if (!pending) return;
  arr.forEach((file) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        const res = jsQR(data.data, data.width, data.height);
        if (res && res.data) {
          try { collected.push(TOTP.parseOtpAuthUri(res.data)); } catch (e) { errs++; }
        } else { errs++; }
      } catch (e) { errs++; }
      URL.revokeObjectURL(url);
      done();
    };
    img.onerror = () => { URL.revokeObjectURL(url); errs++; done(); };
    img.src = url;
  });
  function done() {
    pending--;
    if (pending > 0) return;
    if (collected.length === 0) {
      showIOStatus("No QR codes could be read" + (errs ? " (" + errs + " failed)" : "") + ".", true);
      return;
    }
    mergeApply(collected).then((m) => {
      let msg = "Imported " + m.added + ", skipped " + m.skipped + " duplicate(s).";
      if (errs) msg += " " + errs + " image(s) unreadable.";
      showIOStatus(msg);
    });
  }
}

async function importFromUris() {
  const raw = els.importUri.value.trim();
  if (!raw) { showIOStatus("Paste at least one otpauth:// URI.", true); return; }
  const res = extractUris(raw);
  if (res.accounts.length === 0) { showIOStatus("No valid otpauth:// URIs found.", true); return; }
  const m = await mergeApply(res.accounts);
  els.importUri.value = "";
  let msg = "Imported " + m.added + ", skipped " + m.skipped + " duplicate(s).";
  if (res.errors) msg += " " + res.errors + " line(s) ignored.";
  showIOStatus(msg);
}

// ---- QR viewer ----
let qrIndex = 0;
function openQrViewer() {
  if (accounts.length === 0) { showIOStatus("Nothing to show.", true); return; }
  qrIndex = 0;
  showView("qr");
  renderQrViewer();
}
function renderQrViewer() {
  const a = accounts[qrIndex];
  drawQr(els.qrCanvas, TOTP.buildOtpAuthUri(a), 5);
  els.qrCaption.textContent = displayTitle(a) + (a.label && a.issuer ? " — " + a.label : "");
  els.qrCounter.textContent = (qrIndex + 1) + " / " + accounts.length;
}
function qrStep(d) {
  qrIndex = (qrIndex + d + accounts.length) % accounts.length;
  renderQrViewer();
}
function qrDownloadCurrent() {
  const a = accounts[qrIndex];
  downloadDataUrl("keyforge-qr-" + safeName(a) + ".png", qrDataUrl(TOTP.buildOtpAuthUri(a), 8));
}

async function changePassword() {
  const oldPw = els.cpOld.value;
  const newPw = els.cpNew.value;
  const newPw2 = els.cpNew2.value;

  if (!oldPw || !newPw) {
    showIOStatus("Fill in every password field.", true);
    return;
  }
  if (newPw !== newPw2) {
    showIOStatus("New passwords do not match.", true);
    return;
  }

  els.cpSubmit.disabled = true;
  els.cpSubmit.textContent = "Updating…";
  try {
    const result = await Store.changePassword(oldPw, newPw);
    masterKey = result.key;
    accounts = result.accounts;
    await armSession();
    els.cpOld.value = "";
    els.cpNew.value = "";
    els.cpNew2.value = "";
    showIOStatus("Master password updated.");
  } catch (e) {
    showIOStatus(e.message, true);
  } finally {
    els.cpSubmit.disabled = false;
    els.cpSubmit.textContent = "Update password";
  }
}

// ---- Wiring ----
function bindEvents() {
  els.authSubmit.addEventListener("click", handleAuthSubmit);
  els.authView.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); handleAuthSubmit(); }
  });

  els.btnAdd.addEventListener("click", () => openForm(null));
  els.btnIO.addEventListener("click", openIO);
  els.btnLock.addEventListener("click", lockVault);

  els.formBack.addEventListener("click", closeForm);
  els.formSave.addEventListener("click", saveForm);
  els.fParseUri.addEventListener("click", parseUriIntoForm);

  els.ioBack.addEventListener("click", closeIO);
  els.tabExport.addEventListener("click", () => switchIoTab("export"));
  els.tabImport.addEventListener("click", () => switchIoTab("import"));
  els.exportEnc.addEventListener("click", exportEncrypted);
  els.exportJson.addEventListener("click", exportJson);
  els.exportText.addEventListener("click", exportText);
  els.exportHtml.addEventListener("click", exportHtml);
  els.exportQr.addEventListener("click", openQrViewer);
  bindFile(els.importEnc, importStructured);
  bindFile(els.importJson, importStructured);
  bindFile(els.importText, importUriText);
  bindFile(els.importHtml, importUriText);
  els.importQr.addEventListener("change", (e) => {
    if (e.target.files.length) importQrImages(e.target.files);
    e.target.value = "";
  });
  els.importUriBtn.addEventListener("click", importFromUris);
  els.qrBack.addEventListener("click", () => showView("io"));
  els.qrPrev.addEventListener("click", () => qrStep(-1));
  els.qrNext.addEventListener("click", () => qrStep(1));
  els.qrDownload.addEventListener("click", qrDownloadCurrent);
  els.qrDownloadAll.addEventListener("click", exportHtml);
  els.cpSubmit.addEventListener("click", changePassword);

  els.search.addEventListener("input", (e) => {
    filter = e.target.value.trim().toLowerCase();
    renderList();
  });
  if (els.sort) {
    els.sort.addEventListener("change", (e) => setSort(e.target.value));
  }

  els.formView.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.tagName !== "TEXTAREA") {
      e.preventDefault();
      saveForm();
    }
    if (e.key === "Escape") closeForm();
  });
  els.ioView.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeIO();
    if (e.key === "Enter" && (e.target === els.cpOld || e.target === els.cpNew || e.target === els.cpNew2)) {
      e.preventDefault();
      changePassword();
    }
  });
}

// ---- Boot ----
async function init() {
  bindEvents();
  fillAbout();
  await loadPrefs();
  await routeAuth();
}

document.addEventListener("DOMContentLoaded", init);
