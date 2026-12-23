// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Floydimus. Credit term: see NOTICE.md

// content.js
// Runs on every page and frame, idle until the popup asks it to fill a code.
// It sends nothing anywhere. When asked, it looks at input fields' attributes
// to find the most likely one-time-code field and writes the value, firing
// the events that modern web frameworks listen for. Only the main page and
// frames from the same origin fill. After filling it can press Enter.

(() => {
  "use strict";

  // Loaded once per frame, even if KeyForge injects it again on demand.
  if (window.__keyforgeFill) {
    return;
  }
  window.__keyforgeFill = true;

  const api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;

  // Words that commonly mark a 2FA field: in its attributes, its label, or
  // the text right around it ("External TOTP", "App code", "Verification").
  const HINT_PATTERN = /(one.?time|otp|2fa|two.?factor|2.?step|mfa|auth(enticat)?|verif|security.?code|token|passcode|\bpin\b|app.?code|^code$|_code|code_|\bcode\b)/i;
  const ALLOWED_TYPES = ["text", "tel", "number", "password", ""];

  // Text that describes the field: linked labels, aria-labelledby, and the
  // short text of its parent (labels are often siblings, not linked).
  function describe(input) {
    const parts = [
      input.name, input.id,
      input.getAttribute("placeholder"),
      input.getAttribute("aria-label"),
      input.getAttribute("title")
    ];
    if (input.labels) {
      for (const l of input.labels) parts.push(l.textContent);
    }
    const ids = (input.getAttribute("aria-labelledby") || "").split(/\s+/).filter(Boolean);
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) parts.push(el.textContent);
    }
    const parent = input.parentElement;
    if (parent) {
      const near = (parent.textContent || "").trim();
      if (near.length <= 80) parts.push(near);
    }
    return parts.filter(Boolean).join(" ").toLowerCase();
  }

  function looksNumeric(input) {
    const type = (input.getAttribute("type") || "").toLowerCase();
    const mode = (input.getAttribute("inputmode") || "").toLowerCase();
    const pattern = input.getAttribute("pattern") || "";
    return type === "number" || type === "tel" || mode === "numeric" || /\\d|0-9/.test(pattern);
  }

  function score(input) {
    // A higher score means a more likely OTP field.
    let value = 0;
    const autocomplete = (input.getAttribute("autocomplete") || "").toLowerCase();
    if (autocomplete === "one-time-code") {
      value += 100;
    }
    if (HINT_PATTERN.test(describe(input))) {
      value += 40;
    }
    const max = Number(input.getAttribute("maxlength")) || input.maxLength;
    if (max === 6 || max === 8) {
      value += 15;
    }
    if (looksNumeric(input)) {
      value += 10;
    }
    if ((input.getAttribute("type") || "").toLowerCase() === "password") {
      value -= 30;
    }
    return value;
  }

  function isFillable(el) {
    if (!el || el.tagName !== "INPUT") {
      return false;
    }
    const type = (el.getAttribute("type") || "").toLowerCase();
    if (!ALLOWED_TYPES.includes(type)) {
      return false;
    }
    if (el.disabled || el.readOnly) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0; // visible
  }

  function findTarget() {
    // 1. If the user has already focused a fillable input, use it.
    const active = document.activeElement;
    if (isFillable(active)) {
      return active;
    }

    // 2. Otherwise score every visible input and pick the best candidate.
    const inputs = Array.from(document.querySelectorAll("input")).filter(isFillable);
    let best = null;
    let bestScore = -Infinity;
    for (const input of inputs) {
      const s = score(input);
      if (s > bestScore) {
        bestScore = s;
        best = input;
      }
    }
    if (best && bestScore >= 40) {
      return best;
    }

    // 3. A page with a single empty number-like box is a code page.
    const plain = inputs.filter((el) => (el.getAttribute("type") || "").toLowerCase() !== "password" && !el.value);
    if (plain.length === 1 && score(plain[0]) >= 10) {
      return plain[0];
    }
    return null;
  }

  function setValue(input, value) {
    // Use the native setter so React / Vue controlled inputs register the change.
    const proto = Object.getPrototypeOf(input);
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) {
      descriptor.set.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // Some sites split the code into one box per digit. When the chosen field
  // holds a single character, collect its sibling one-character boxes.
  function digitBoxes(target, length) {
    if (target.maxLength !== 1) {
      return null;
    }
    let scope = target.parentElement;
    for (let depth = 0; scope && depth < 4; depth++) {
      const boxes = Array.from(scope.querySelectorAll("input")).filter((el) => isFillable(el) && el.maxLength === 1);
      if (boxes.length >= length) {
        return boxes.slice(boxes.indexOf(target) >= 0 ? boxes.indexOf(target) : 0).slice(0, length);
      }
      scope = scope.parentElement;
    }
    return null;
  }

  function key(el, type) {
    const ev = new KeyboardEvent(type, {
      key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true
    });
    el.dispatchEvent(ev);
    return ev;
  }

  // Press Enter for the user: send the Enter key events, and if no script
  // handled them, submit the field's form the way a real Enter would.
  function pressEnter(el) {
    const down = key(el, "keydown");
    key(el, "keypress");
    key(el, "keyup");
    if (down.defaultPrevented || !el.form) {
      return;
    }
    try {
      if (typeof el.form.requestSubmit === "function") {
        el.form.requestSubmit();
      } else {
        el.form.submit();
      }
    } catch (e) {
      /* the page blocked submission */
    }
  }

  function fill(target, code, submit) {
    const boxes = digitBoxes(target, code.length);
    let last = target;
    if (boxes) {
      boxes.forEach((box, i) => {
        box.focus();
        setValue(box, code.charAt(i));
      });
      last = boxes[boxes.length - 1];
    } else {
      target.focus();
      setValue(target, code);
    }
    if (submit) {
      setTimeout(() => pressEnter(last), 80);
    }
  }

  // Security: KeyForge fills only the main page and frames from the same
  // origin as the main page. A third-party frame (an advert, a widget, a
  // hostile embed) never receives a code, even if it shows a code-like field.
  function isTrustedFrame() {
    if (window.top === window) {
      return true;
    }
    try {
      // Reading the top frame's origin throws when it is cross-origin.
      return self.origin !== "null" && window.top.location.origin === window.location.origin;
    } catch (e) {
      return false;
    }
  }

  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.type !== "KEYFORGE_FILL") {
      return false;
    }

    // Untrusted frames stay silent: no fill, no reply.
    if (!isTrustedFrame()) {
      return false;
    }

    const target = findTarget();
    if (target) {
      fill(target, String(message.code), message.submit !== false);
      sendResponse({ ok: true });
      return true;
    }

    // Only the main page reports "no field", and it waits briefly so a
    // same-origin frame that did fill can answer first.
    if (window.top === window) {
      setTimeout(() => sendResponse({ ok: false, reason: "No one-time-code field found on this page." }), 250);
      return true;
    }
    return false;
  });
})();
