// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// background.js
// 1. Auto-lock. The popup arms an alarm at unlock time and on every open;
//    when it fires, the cached session key is wiped from in-memory session
//    storage, forcing a fresh master-password unlock. A lockAt of 0 means
//    auto-lock is off: the alarm is cleared and the key lives until Firefox
//    closes.
// 2. The keyboard shortcut (Alt+Shift+K by default). It fills the code for
//    the site in the active tab without opening the popup. It works only
//    while the vault is unlocked; otherwise, or when the site matches no
//    account or several, it opens the popup so you can unlock or choose.

const api = (typeof browser !== "undefined") ? browser : chrome;
const ALARM = "keyforge-autolock";
const DEFAULT_PREFS = { autoLock: 15, matchSite: true, submit: true };

api.runtime.onMessage.addListener((message) => {
  if (!message) return;
  if (message.type === "ARM_LOCK") {
    if (message.lockAt > 0) {
      api.alarms.create(ALARM, { when: message.lockAt });
    } else {
      api.alarms.clear(ALARM);
    }
  } else if (message.type === "DISARM_LOCK") {
    api.alarms.clear(ALARM);
  }
});

api.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM && api.storage.session) {
    api.storage.session.remove(["sessionKey", "lockAt"]);
  }
});

// ---- Keyboard shortcut ----

// A short mark on the toolbar icon, so the shortcut gives feedback without
// opening anything.
async function flash(text, colour) {
  try {
    await api.action.setBadgeBackgroundColor({ color: colour });
    await api.action.setBadgeText({ text });
    setTimeout(() => api.action.setBadgeText({ text: "" }), 2500);
  } catch (e) { /* badge not available */ }
}

// Open the popup so the user can unlock or pick an account. The popup reads
// pendingFill and finishes the job: after unlocking it fills a single match
// on its own; with several matches or none it asks which account to fill.
// Firefox allows openPopup from a keyboard shortcut; if it refuses, the
// badge explains.
async function openPopup(fallbackText, tab, host, reason) {
  try {
    if (tab && api.storage.session) {
      await api.storage.session.set({ pendingFill: { tabId: tab.id, host, reason, at: Date.now() } });
    }
    await api.action.openPopup();
  } catch (e) {
    flash(fallbackText, "#8A5800");
  }
}

async function loadPrefs() {
  try {
    const r = await api.storage.local.get("uiPrefs");
    return Object.assign({}, DEFAULT_PREFS, r.uiPrefs || {});
  } catch (e) {
    return Object.assign({}, DEFAULT_PREFS);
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fillFromShortcut() {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  const host = Store.hostOf(tab && tab.url);
  if (!tab || !host) {
    flash("!", "#C42020");
    return;
  }

  // Locked: open the popup to unlock.
  const session = await Store.loadSession();
  if (!session) {
    await openPopup("Lock", tab, host, "locked");
    return;
  }

  let accounts;
  try {
    accounts = (await Store.unlockWithKey(session.key)).accounts.map(Store.normalise);
  } catch (e) {
    await openPopup("Lock", tab, host, "locked");
    return;
  }

  // Using the shortcut counts as activity: restart the idle timer.
  const prefs = await loadPrefs();
  const lockMs = (Number(prefs.autoLock) || 0) * 60 * 1000;
  const lockAt = await Store.refreshSession(lockMs);
  if (lockAt > 0) api.alarms.create(ALARM, { when: lockAt });

  const matches = accounts.filter((a) => Store.matchHost(a, host));
  if (matches.length !== 1) {
    // None or several: let the user choose in the popup.
    await openPopup(matches.length ? String(matches.length) : "0", tab, host, matches.length ? "multiple" : "none");
    return;
  }

  const acc = matches[0];
  // A code with a second or two left would expire before the site checks it:
  // wait for the fresh one.
  if (TOTP.secondsRemaining(acc.period) <= 2) {
    await wait(TOTP.secondsRemaining(acc.period) * 1000 + 150);
  }
  let code;
  try {
    code = await TOTP.generate(acc.secret, { algorithm: acc.algorithm, digits: acc.digits, period: acc.period });
  } catch (e) {
    flash("!", "#C42020");
    return;
  }

  let response = null;
  try {
    response = await sendFill(tab.id, { type: "KEYFORGE_FILL", code, submit: prefs.submit });
  } catch (e) { /* page not ready */ }

  if (response && response.ok) {
    flash("\u2713", "#0B7A5C");
    acc.uses = (acc.uses || 0) + 1;
    try { await Store.persist(accounts, session.key); } catch (e) { /* vault locked meanwhile */ }
  } else {
    flash("!", "#C42020");
  }
}

if (api.commands && api.commands.onCommand) {
  api.commands.onCommand.addListener((command) => {
    if (command === "fill-code") fillFromShortcut();
  });
}
