// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// migration.js: the otpauth-migration:// format, the one QR code that holds
// several accounts. Google Authenticator uses it to move accounts between
// phones, and Aegis, 2FAS and others read it too. The payload is a small
// protocol buffer, base64-encoded and placed in the link's data parameter.
//
// MigrationPayload { repeated OtpParameters otp_parameters = 1; int32 version = 2;
//   int32 batch_size = 3; int32 batch_index = 4; int32 batch_id = 5; }
// OtpParameters { bytes secret = 1; string name = 2; string issuer = 3;
//   Algorithm algorithm = 4; DigitCount digits = 5; OtpType type = 6; int64 counter = 7; }
// The format has no period field: every account is read as 30 seconds.

const Migration = (() => {
  "use strict";

  const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const ALG_TO = { SHA1: 1, SHA256: 2, SHA512: 3 };
  const ALG_FROM = { 0: "SHA1", 1: "SHA1", 2: "SHA256", 3: "SHA512" };
  const TOTP_TYPE = 2;
  const BATCH = 10;   // accounts per QR code, as Google Authenticator does

  // ---- base32 ----
  function base32Encode(bytes) {
    let bits = 0, value = 0, out = "";
    for (const b of bytes) {
      value = (value << 8) | b;
      bits += 8;
      while (bits >= 5) {
        out += B32[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) out += B32[(value << (5 - bits)) & 31];
    return out;
  }
  function base32Decode(str) {
    const clean = String(str).replace(/=+$/, "").replace(/\s+/g, "").toUpperCase();
    let bits = 0, value = 0;
    const out = [];
    for (const ch of clean) {
      const idx = B32.indexOf(ch);
      if (idx < 0) throw new Error("Invalid base32 character.");
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        out.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return new Uint8Array(out);
  }

  // ---- protobuf writing ----
  function varint(n) {
    const out = [];
    let v = n >>> 0;
    while (v > 127) { out.push((v & 127) | 128); v >>>= 7; }
    out.push(v);
    return out;
  }
  function fieldVarint(no, n) { return [...varint((no << 3) | 0), ...varint(n)]; }
  function fieldBytes(no, bytes) { return [...varint((no << 3) | 2), ...varint(bytes.length), ...bytes]; }
  const utf8 = (s) => Array.from(new TextEncoder().encode(s || ""));

  function encodeAccount(acc) {
    return [
      ...fieldBytes(1, Array.from(base32Decode(acc.secret))),
      ...fieldBytes(2, utf8(acc.label || acc.issuer || "Account")),
      ...fieldBytes(3, utf8(acc.issuer || "")),
      ...fieldVarint(4, ALG_TO[acc.algorithm] || 1),
      ...fieldVarint(5, Number(acc.digits) === 8 ? 2 : 1),
      ...fieldVarint(6, TOTP_TYPE)
    ];
  }

  function toBase64(bytes) {
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  // Accounts the format can carry: TOTP with a 30-second period.
  function canCarry(acc) { return Number(acc.period) === 30; }

  // Build one or more otpauth-migration:// links, BATCH accounts each.
  function buildLinks(accounts) {
    const list = accounts.filter(canCarry);
    const batches = [];
    for (let i = 0; i < list.length; i += BATCH) batches.push(list.slice(i, i + BATCH));
    const batchId = Math.floor(Math.random() * 0x7fffffff);
    return batches.map((batch, index) => {
      const bytes = [];
      batch.forEach((acc) => bytes.push(...fieldBytes(1, encodeAccount(acc))));
      bytes.push(...fieldVarint(2, 1), ...fieldVarint(3, batches.length), ...fieldVarint(4, index), ...fieldVarint(5, batchId));
      return {
        link: "otpauth-migration://offline?data=" + encodeURIComponent(toBase64(bytes)),
        accounts: batch
      };
    });
  }

  // ---- protobuf reading ----
  function reader(bytes) {
    let pos = 0;
    function readVarint() {
      let result = 0, shift = 0, b;
      do {
        if (pos >= bytes.length) throw new Error("Truncated data.");
        b = bytes[pos++];
        if (shift < 32) result |= (b & 127) << shift;
        shift += 7;
      } while (b & 128);
      return result >>> 0;
    }
    function next() {
      if (pos >= bytes.length) return null;
      const tag = readVarint();
      const no = tag >>> 3, wire = tag & 7;
      if (wire === 0) return { no, value: readVarint() };
      if (wire === 2) {
        const len = readVarint();
        const value = bytes.slice(pos, pos + len);
        pos += len;
        return { no, value };
      }
      if (wire === 1) { pos += 8; return { no, value: null }; }
      if (wire === 5) { pos += 4; return { no, value: null }; }
      throw new Error("Unsupported data.");
    }
    return { next };
  }

  function parseLink(link) {
    const m = String(link).match(/^otpauth-migration:\/\/offline\?(?:.*&)?data=([^&\s]+)/i);
    if (!m) throw new Error("Not a migration link.");
    const b64 = decodeURIComponent(m[1]).replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    const dec = new TextDecoder();
    const out = [];
    let skipped = 0;
    const r = reader(bytes);
    let f;
    while ((f = r.next())) {
      if (f.no !== 1 || !(f.value instanceof Uint8Array)) continue;
      const p = { secret: null, name: "", issuer: "", algorithm: 1, digits: 1, type: TOTP_TYPE };
      const pr = reader(f.value);
      let g;
      while ((g = pr.next())) {
        if (g.no === 1) p.secret = g.value;
        else if (g.no === 2) p.name = dec.decode(g.value);
        else if (g.no === 3) p.issuer = dec.decode(g.value);
        else if (g.no === 4) p.algorithm = g.value;
        else if (g.no === 5) p.digits = g.value;
        else if (g.no === 6) p.type = g.value;
      }
      if (!p.secret || (p.type !== TOTP_TYPE && p.type !== 0)) { skipped++; continue; }
      let label = p.name;
      let issuer = p.issuer;
      if (label.includes(":")) {
        const [a, ...rest] = label.split(":");
        if (!issuer) issuer = a.trim();
        label = rest.join(":").trim();
      }
      out.push({
        issuer, label,
        secret: base32Encode(p.secret),
        algorithm: ALG_FROM[p.algorithm] || "SHA1",
        digits: p.digits === 2 ? 8 : 6,
        period: 30
      });
    }
    return { accounts: out, skipped };
  }

  return { buildLinks, parseLink, canCarry, base32Encode, BATCH };
})();

window.Migration = Migration;
