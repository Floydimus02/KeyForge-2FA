// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// totp.js
// Time-based One-Time Password core (RFC 6238 / RFC 4226).
// No external dependencies. Uses the browser Web Crypto API.

const TOTP = (() => {
  "use strict";

  const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

  // Map the otpauth standard algorithm names to Web Crypto hash names.
  const HASH_MAP = {
    SHA1: "SHA-1",
    SHA256: "SHA-256",
    SHA512: "SHA-512"
  };

  // Decode an RFC 4648 base32 string into bytes.
  function base32Decode(input) {
    const cleaned = String(input)
      .replace(/=+$/g, "")
      .replace(/\s+/g, "")
      .toUpperCase();

    if (cleaned.length === 0) {
      throw new Error("Empty secret.");
    }

    let bits = 0;
    let value = 0;
    const output = [];

    for (let i = 0; i < cleaned.length; i++) {
      const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
      if (idx === -1) {
        throw new Error("Secret contains characters that are not valid base32.");
      }
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        output.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }
    return new Uint8Array(output);
  }

  // Convert an 8-byte big-endian counter into a Uint8Array.
  function counterToBytes(counter) {
    const bytes = new Uint8Array(8);
    let remaining = counter;
    for (let i = 7; i >= 0; i--) {
      bytes[i] = remaining & 0xff;
      remaining = Math.floor(remaining / 256);
    }
    return bytes;
  }

  // Generate the current TOTP code for one account.
  // options: { algorithm, digits, period, timestamp }
  async function generate(secret, options = {}) {
    const algorithm = (options.algorithm || "SHA1").toUpperCase();
    const digits = Number(options.digits) || 6;
    const period = Number(options.period) || 30;
    const timestamp = options.timestamp || Date.now();

    const hash = HASH_MAP[algorithm];
    if (!hash) {
      throw new Error("Unsupported algorithm: " + algorithm);
    }

    const keyBytes = base32Decode(secret);
    const counter = Math.floor(timestamp / 1000 / period);
    const counterBytes = counterToBytes(counter);

    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyBytes,
      { name: "HMAC", hash: { name: hash } },
      false,
      ["sign"]
    );

    const signature = await crypto.subtle.sign("HMAC", cryptoKey, counterBytes);
    const hmac = new Uint8Array(signature);

    // Dynamic truncation (RFC 4226 section 5.3).
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);

    const otp = binary % Math.pow(10, digits);
    return otp.toString().padStart(digits, "0");
  }

  // Seconds remaining until the current code expires.
  function secondsRemaining(period, timestamp) {
    const p = Number(period) || 30;
    const t = timestamp || Date.now();
    return p - (Math.floor(t / 1000) % p);
  }

  // Validate a secret by attempting a generation. Returns true or throws.
  async function validateSecret(secret, options = {}) {
    await generate(secret, options);
    return true;
  }

  // Parse an otpauth://totp/... URI into an account object.
  function parseOtpAuthUri(uri) {
    let url;
    try {
      url = new URL(uri.trim());
    } catch (e) {
      throw new Error("Not a valid URI.");
    }

    if (url.protocol !== "otpauth:") {
      throw new Error("URI must start with otpauth://");
    }
    if (url.host.toLowerCase() !== "totp") {
      throw new Error("Only the totp type is supported (not hotp).");
    }

    const params = url.searchParams;
    const secret = params.get("secret");
    if (!secret) {
      throw new Error("URI is missing the secret parameter.");
    }

    // The path is "/Issuer:label" or "/label". Strip the leading slash.
    let rawLabel = decodeURIComponent(url.pathname.replace(/^\//, ""));
    let issuer = params.get("issuer") || "";
    let label = rawLabel;

    if (rawLabel.includes(":")) {
      const parts = rawLabel.split(":");
      const pathIssuer = parts.shift().trim();
      label = parts.join(":").trim();
      if (!issuer) {
        issuer = pathIssuer;
      }
    }

    return {
      issuer: issuer.trim(),
      label: label.trim(),
      secret: secret.replace(/\s+/g, "").toUpperCase(),
      algorithm: (params.get("algorithm") || "SHA1").toUpperCase(),
      digits: Number(params.get("digits")) || 6,
      period: Number(params.get("period")) || 30
    };
  }

  // Build an otpauth://totp URI from an account object.
  function buildOtpAuthUri(account) {
    const issuer = account.issuer || "";
    const label = account.label || "Account";
    const path = issuer
      ? encodeURIComponent(issuer) + ":" + encodeURIComponent(label)
      : encodeURIComponent(label);

    const params = new URLSearchParams();
    params.set("secret", account.secret);
    if (issuer) {
      params.set("issuer", issuer);
    }
    params.set("algorithm", (account.algorithm || "SHA1").toUpperCase());
    params.set("digits", String(account.digits || 6));
    params.set("period", String(account.period || 30));

    return "otpauth://totp/" + path + "?" + params.toString();
  }

  return {
    base32Decode,
    generate,
    secondsRemaining,
    validateSecret,
    parseOtpAuthUri,
    buildOtpAuthUri
  };
})();

// Expose for popup.js (classic script include, shared scope on window).
window.TOTP = TOTP;
