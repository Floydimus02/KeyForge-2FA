// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// storage.js
// Vault-aware persistence. The decrypted account list lives only in popup
// memory. On disk (storage.local) only the encrypted vault is kept. The derived
// key may be cached in storage.session (in-memory, cleared on browser close) so
// the user unlocks once per browser session rather than once per popup.

const Store = (() => {
  "use strict";

  const api = (typeof browser !== "undefined" && browser.storage) ? browser : chrome;

  const VAULT_KEY = "vault";       // storage.local: encrypted blob
  const LEGACY_KEY = "accounts";   // storage.local: pre-encryption plaintext (migrated then removed)
  const SESS_KEY = "sessionKey";   // storage.session: cached raw key (base64)
  const SESS_LOCKAT = "lockAt";    // storage.session: epoch ms when the cache expires

  function newId() {
    return "acc_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  // Reduce "https://www.GitHub.com/login" to "github.com".
  function cleanWebsite(value) {
    let v = String(value || "").trim().toLowerCase();
    if (!v) return "";
    v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
    v = v.split(/[/?#:]/)[0];
    v = v.replace(/^www\./, "");
    return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(v) ? v : "";
  }

  function normalise(account) {
    return {
      id: account.id || newId(),
      issuer: (account.issuer || "").trim(),
      label: (account.label || "").trim(),
      secret: (account.secret || "").replace(/\s+/g, "").toUpperCase(),
      algorithm: (account.algorithm || "SHA1").toUpperCase(),
      digits: Number(account.digits) || 6,
      period: Number(account.period) || 30,
      createdAt: account.createdAt || Date.now(),
      website: cleanWebsite(account.website),
      uses: Number(account.uses) || 0,
      order: Number.isFinite(account.order) ? account.order : null
    };
  }

  // ---- Vault presence / legacy migration ----
  async function hasVault() {
    const r = await api.storage.local.get(VAULT_KEY);
    return Boolean(r[VAULT_KEY]);
  }

  async function getVault() {
    const r = await api.storage.local.get(VAULT_KEY);
    if (!r[VAULT_KEY]) {
      throw new Error("No vault found.");
    }
    return r[VAULT_KEY];
  }

  async function getLegacyAccounts() {
    const r = await api.storage.local.get(LEGACY_KEY);
    return Array.isArray(r[LEGACY_KEY]) ? r[LEGACY_KEY] : [];
  }

  async function clearLegacy() {
    await api.storage.local.remove(LEGACY_KEY);
  }

  // ---- Vault lifecycle ----
  // Create (or overwrite) the vault with a fresh salt and the given accounts.
  async function createVault(password, initialAccounts) {
    const salt = VaultCrypto.newSalt();
    const key = await VaultCrypto.deriveKey(password, salt, VaultCrypto.ITERATIONS);
    const list = (initialAccounts || []).map(normalise);
    const { iv, ciphertext } = await VaultCrypto.encrypt(JSON.stringify(list), key);
    const vault = {
      version: 1,
      salt: VaultCrypto.b64encode(salt),
      iterations: VaultCrypto.ITERATIONS,
      iv,
      ciphertext
    };
    await api.storage.local.set({ [VAULT_KEY]: vault });
    return { key, accounts: list };
  }

  // Unlock with a password. Throws "Incorrect master password." on failure.
  async function unlock(password) {
    const vault = await getVault();
    const salt = VaultCrypto.b64decode(vault.salt);
    const key = await VaultCrypto.deriveKey(password, salt, vault.iterations || VaultCrypto.ITERATIONS);
    let json;
    try {
      json = await VaultCrypto.decrypt(vault.iv, vault.ciphertext, key);
    } catch (e) {
      throw new Error("Incorrect master password.");
    }
    return { key, accounts: JSON.parse(json) };
  }

  // Decrypt the current vault using an already-derived key (session resume).
  async function unlockWithKey(key) {
    const vault = await getVault();
    const json = await VaultCrypto.decrypt(vault.iv, vault.ciphertext, key);
    return { accounts: JSON.parse(json) };
  }

  // Re-encrypt the account list with the active key.
  async function persist(accounts, key) {
    const vault = await getVault();
    const list = accounts.map(normalise);
    const { iv, ciphertext } = await VaultCrypto.encrypt(JSON.stringify(list), key);
    vault.iv = iv;
    vault.ciphertext = ciphertext;
    await api.storage.local.set({ [VAULT_KEY]: vault });
    return list;
  }

  // Change the master password: verify the old one, re-key with a new salt.
  async function changePassword(oldPassword, newPassword) {
    const { accounts } = await unlock(oldPassword);
    return createVault(newPassword, accounts);
  }

  // Decrypt an external encrypted-backup object with its own password.
  async function decryptBackup(backup, password) {
    if (!backup || !backup.salt || !backup.iv || !backup.ciphertext) {
      throw new Error("Not a valid encrypted backup.");
    }
    const salt = VaultCrypto.b64decode(backup.salt);
    const key = await VaultCrypto.deriveKey(password, salt, backup.iterations || VaultCrypto.ITERATIONS);
    let json;
    try {
      json = await VaultCrypto.decrypt(backup.iv, backup.ciphertext, key);
    } catch (e) {
      throw new Error("Incorrect backup password.");
    }
    return JSON.parse(json);
  }

  // ---- Pure merge helper (no storage side effects) ----
  function mergeLists(existing, incoming) {
    const list = existing.slice();
    const seen = new Set(
      list.map((a) => (a.secret + "|" + a.issuer + "|" + a.label).toLowerCase())
    );
    let added = 0;
    let skipped = 0;
    for (const raw of incoming) {
      const record = normalise(raw);
      const fingerprint = (record.secret + "|" + record.issuer + "|" + record.label).toLowerCase();
      if (seen.has(fingerprint)) {
        skipped++;
        continue;
      }
      record.id = newId();
      list.push(record);
      seen.add(fingerprint);
      added++;
    }
    return { list, added, skipped };
  }

  // ---- Session key cache (in-memory) ----
  function sessionAvailable() {
    return Boolean(api.storage && api.storage.session);
  }

  // timeoutMs of 0 means "no auto-lock": the key stays cached until the
  // browser closes, which clears storage.session. lockAt is then 0.
  async function saveSession(key, timeoutMs) {
    if (!sessionAvailable()) return null;
    const raw = await VaultCrypto.exportKeyRaw(key);
    const lockAt = timeoutMs > 0 ? Date.now() + timeoutMs : 0;
    await api.storage.session.set({ [SESS_KEY]: raw, [SESS_LOCKAT]: lockAt });
    return lockAt;
  }

  async function loadSession() {
    if (!sessionAvailable()) return null;
    const r = await api.storage.session.get([SESS_KEY, SESS_LOCKAT]);
    if (!r[SESS_KEY]) return null;
    if (r[SESS_LOCKAT] && Date.now() > r[SESS_LOCKAT]) {
      await clearSession();
      return null;
    }
    const key = await VaultCrypto.importKeyRaw(r[SESS_KEY]);
    return { key };
  }

  async function refreshSession(timeoutMs) {
    if (!sessionAvailable()) return null;
    const r = await api.storage.session.get([SESS_KEY]);
    if (!r[SESS_KEY]) return null;
    const lockAt = timeoutMs > 0 ? Date.now() + timeoutMs : 0;
    await api.storage.session.set({ [SESS_LOCKAT]: lockAt });
    return lockAt;
  }

  async function clearSession() {
    if (!sessionAvailable()) return;
    await api.storage.session.remove([SESS_KEY, SESS_LOCKAT]);
  }

  // Does this account belong to the site at this hostname? Through its saved
  // website, or, when it has none, when the service name is one of the
  // host's labels (GitHub -> github.com, Google -> accounts.google.com).
  function matchHost(acc, host) {
    if (!host) return false;
    if (acc.website) return host === acc.website || host.endsWith("." + acc.website);
    const token = (acc.issuer || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (token.length < 3) return false;
    return host.split(".").slice(0, -1).includes(token);
  }

  // The hostname of a page URL, without "www.", or "" for non-web pages.
  function hostOf(url) {
    try {
      const u = new URL(url || "");
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      return u.hostname.toLowerCase().replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  }

  return {
    normalise,
    cleanWebsite,
    matchHost,
    hostOf,
    hasVault,
    getVault,
    getLegacyAccounts,
    clearLegacy,
    createVault,
    unlock,
    unlockWithKey,
    persist,
    changePassword,
    decryptBackup,
    mergeLists,
    saveSession,
    loadSession,
    refreshSession,
    clearSession
  };
})();

window.Store = Store;
