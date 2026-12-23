// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// crypto.js
// Vault encryption primitives. PBKDF2-SHA256 derives an AES-GCM key from the
// master password; AES-GCM (authenticated) encrypts the account list. A wrong
// password fails the GCM authentication tag, so decryption simply throws — no
// separate password verifier is stored.

const VaultCrypto = (() => {
  "use strict";

  const subtle = crypto.subtle;
  const ITERATIONS = 600000;   // OWASP 2023+ floor for PBKDF2-HMAC-SHA256
  const SALT_BYTES = 16;
  const IV_BYTES = 12;

  function b64encode(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function b64decode(str) {
    const binary = atob(str);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function newSalt() {
    return crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  }

  // Derive an AES-GCM key from the password and salt. Extractable so the raw
  // key can be cached in in-memory session storage for the unlock session.
  async function deriveKey(password, saltBytes, iterations) {
    const baseKey = await subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveKey"]
    );
    return subtle.deriveKey(
      { name: "PBKDF2", salt: saltBytes, iterations: iterations || ITERATIONS, hash: "SHA-256" },
      baseKey,
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
  }

  async function exportKeyRaw(key) {
    return b64encode(await subtle.exportKey("raw", key));
  }

  async function importKeyRaw(b64) {
    return subtle.importKey(
      "raw",
      b64decode(b64),
      { name: "AES-GCM", length: 256 },
      true,
      ["encrypt", "decrypt"]
    );
  }

  // Encrypt a string. Returns base64 iv + ciphertext (ciphertext includes the
  // GCM auth tag appended by Web Crypto).
  async function encrypt(plaintext, key) {
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const ct = await subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      new TextEncoder().encode(plaintext)
    );
    return { iv: b64encode(iv), ciphertext: b64encode(ct) };
  }

  // Decrypt. Throws if the key is wrong or the data was tampered with.
  async function decrypt(ivB64, ciphertextB64, key) {
    const plaintext = await subtle.decrypt(
      { name: "AES-GCM", iv: b64decode(ivB64) },
      key,
      b64decode(ciphertextB64)
    );
    return new TextDecoder().decode(plaintext);
  }

  return {
    ITERATIONS,
    newSalt,
    deriveKey,
    exportKeyRaw,
    importKeyRaw,
    encrypt,
    decrypt,
    b64encode,
    b64decode
  };
})();

if (typeof window !== "undefined") {
  window.VaultCrypto = VaultCrypto;
}
