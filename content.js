// content.js
// Runs on every page and frame, idle until the popup asks it to fill a code.
// It sends nothing anywhere. When asked, it looks at input fields' attributes
// to find the most likely one-time-code field and writes the value, firing
// the events that modern web frameworks listen for. Only the main page and
// frames from the same origin fill.

(() => {
  "use strict";

  const api = (typeof browser !== "undefined" && browser.runtime) ? browser : chrome;

  // Patterns that commonly mark a 2FA / OTP input field.
  const HINT_PATTERN = /(one.?time|otp|2fa|two.?factor|mfa|auth(enticat)?|verif|security.?code|token|passcode|^code$|_code|code_)/i;
  const ALLOWED_TYPES = ["text", "tel", "number", "password", ""];

  function score(input) {
    // A higher score means a more likely OTP field.
    let value = 0;
    const autocomplete = (input.getAttribute("autocomplete") || "").toLowerCase();
    if (autocomplete === "one-time-code") {
      value += 100;
    }

    const haystack = [
      input.name,
      input.id,
      input.getAttribute("placeholder"),
      input.getAttribute("aria-label"),
      input.getAttribute("inputmode")
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (HINT_PATTERN.test(haystack)) {
      value += 40;
    }
    if (input.maxLength === 6 || input.maxLength === 8) {
      value += 10;
    }
    if (input.getAttribute("inputmode") === "numeric") {
      value += 5;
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
    let bestScore = 0;
    for (const input of inputs) {
      const s = score(input);
      if (s > bestScore) {
        bestScore = s;
        best = input;
      }
    }
    return bestScore >= 40 ? best : null;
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
      target.focus();
      setValue(target, String(message.code));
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
