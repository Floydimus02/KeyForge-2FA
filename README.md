# KeyForge 2FA

A private, offline, open-source two-factor (TOTP) authenticator that lives
in your Firefox toolbar.

[![Licence: GPL-3.0](https://img.shields.io/badge/Licence-GPL--3.0-blue.svg)](https://www.gnu.org/licenses/gpl-3.0.html)
![Version](https://img.shields.io/badge/version-1.1.0-blue.svg)
![Firefox](https://img.shields.io/badge/Firefox-142%2B-orange.svg)

[![Download](https://img.shields.io/badge/Download-Firefox_Add--on-blue?logo=firefox)](https://addons.mozilla.org/firefox/addon/keyforge-2fa/)

> Your codes, your machine, your keys.

---

![KeyForge 2FA — vault](Screenshots/01_hero.png)

## Why this exists

Reaching for your phone every single time a website asks for a six-digit code
is a small, relentless friction. Unlock the phone, find the authenticator app,
scroll to the right account, squint at the number, type it before it rolls
over. Dozens of times a day.

KeyForge moves that ritual to where you already are — the browser. Your
two-factor codes sit one click from the login form, generated locally, with no
phone in the loop. It was built to scratch exactly that itch: stop context-
switching to a handset for a number a computer can produce itself.

## What it does

KeyForge generates **TOTP** codes (the rotating six- or eight-digit codes used
by GitHub, Google, AWS, and most services) entirely inside Firefox. Every
secret is encrypted at rest behind a master password. Nothing is ever sent
anywhere — there are no servers, no accounts, no telemetry.

The code engine implements RFC 6238 and is verified against that standard's
published reference test vectors.

## Features

| Feature | Detail |
|---|---|
| Generate codes | Live TOTP codes with a per-account countdown ring |
| Add | Manual entry (issuer, label, base32 secret) or paste an `otpauth://` URI |
| Edit / Delete | Change any field; delete with confirmation |
| Copy | One click copies the current code to the clipboard |
| Auto-fill | Detects the one-time-code field on the active tab and fills it |
| Sort | Issuer A–Z / Z–A, or by date added (newest / oldest) |
| Filter | Type to narrow the list |
| Encrypted backup | Export and import a password-protected vault file (recommended) |
| Multi-format I/O | Symmetric export **and** import: encrypted JSON, plain JSON, text, HTML, and QR |
| QR codes | Display and download a QR per account; import by uploading QR images |
| Master password | Required to unlock; change it any time you know the current one |
| Auto-lock | The key is cached in memory for 15 minutes, then wiped |

Supports SHA1 / SHA256 / SHA512, 6 or 8 digits, and a 10–120 second period.

## Security mechanism

KeyForge is built so that a copy of your browser profile is not enough to read
your secrets.

| Layer | Choice |
|---|---|
| Key derivation | PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt |
| Encryption | AES-256-GCM, fresh 12-byte random IV per write |
| Integrity | GCM's authentication tag detects tampering and wrong passwords |
| On disk | `storage.local` holds only `{ salt, iterations, iv, ciphertext }` — never the secrets or the password |
| In memory | The derived key is cached in `storage.session` (in-memory, cleared on browser close); decrypted codes exist only while the popup is open |
| Network | None. No servers, no sync, no analytics |

**There is no password recovery.** Forgetting the master password means the
vault is unrecoverable, by design. Keep an encrypted backup and remember the
password.

Two honest limits worth stating plainly:

- **PBKDF2, not Argon2.** The Web Crypto API has no native Argon2, and KeyForge
  ships zero dependencies. 600,000 PBKDF2 iterations is a sound 2026 floor, but
  a weak master password is still the weakest link — choose a long passphrase.
- **Plain-text export is plain text.** The JSON and URI exports contain raw
  secrets and exist only for migration. Prefer the encrypted backup.

## Install

### From Firefox Add-ons (recommended)

1. Open the [KeyForge 2FA listing](https://addons.mozilla.org/firefox/addon/keyforge-2fa/) on addons.mozilla.org in Firefox.
2. Click **Add to Firefox** and approve the permissions.
3. KeyForge appears in the toolbar.

Firefox delivers updates automatically — no manual steps.

[![Download](https://img.shields.io/badge/Download-Firefox_Add--on-blue?logo=firefox)](https://addons.mozilla.org/firefox/addon/keyforge-2fa/)

### From source (for development)

1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and select `manifest.json`.
4. On first open, set a master password (no minimum length, but short is weak).

A temporary add-on is removed when Firefox restarts.

## Screenshots

| | |
|---|---|
| ![Vault](Screenshots/02_codes.png) | ![Master password](Screenshots/03_encrypted.png) |
| ![Autofill](Screenshots/04_autofill.png) | ![Private](Screenshots/05_private.png) |

[![Download](https://img.shields.io/badge/Download-Firefox_Add--on-blue?logo=firefox)](https://addons.mozilla.org/firefox/addon/keyforge-2fa/)

## Usage

- **Add an account:** click **+**. On a service's 2FA setup screen, use the
  "can't scan / manual entry" link to reveal the base32 secret, then paste it.
  Or paste the full `otpauth://totp/...` URI.
- **Use a code:** click the code to copy it, or use the auto-fill button (▸) to
  write it into the one-time-code field on the current tab.
- **Back up:** Settings → Export encrypted. Restore with Import encrypted.
- **Change the master password:** Settings → Change master password (requires
  the current password).

## Project layout

| File | Role |
|---|---|
| `manifest.json` | Extension definition (Manifest V3, Firefox) |
| `popup.html` / `popup.css` / `popup.js` | The toolbar interface and all controls |
| `totp.js` | Base32 decode, HMAC code generation, `otpauth://` parse/build |
| `crypto.js` | PBKDF2 derivation and AES-256-GCM encrypt/decrypt |
| `storage.js` | Vault lifecycle, session-key cache, plaintext migration |
| `content.js` | Locates and fills the one-time-code field on a page |
| `background.js` | Alarm-driven auto-lock |
| `icons/icon.svg` | Toolbar icon |

[![Download](https://img.shields.io/badge/Download-Firefox_Add--on-blue?logo=firefox)](https://addons.mozilla.org/firefox/addon/keyforge-2fa/)

## Open source

KeyForge's source is public so anyone can audit it: offline-first, no telemetry,
no network calls, readable in an afternoon. It is licensed under the **GNU
General Public License v3.0** — free to use, study, modify, and redistribute.
Any distributed version, modified or not, must remain under GPL-3.0 with source
available; it can never be made closed-source or proprietary.

Issues and pull requests are welcome; by contributing you agree your
contribution is licensed under GPL-3.0.

- **Repository:** https://github.com/Floydimus02/KeyForge-2FA
- **Licence:** [GPL-3.0](https://www.gnu.org/licenses/gpl-3.0.html) — see [LICENSE](LICENSE)

## Licence

Copyright (C) 2026 Floydimus.

KeyForge 2FA is free software: you can redistribute it and/or modify it under
the terms of the GNU General Public License as published by the Free Software
Foundation, version 3. This program is distributed in the hope that it will be
useful, but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the [LICENSE](LICENSE)
file for the full text, or <https://www.gnu.org/licenses/gpl-3.0.html>.

---

KeyForge 2FA · version 1.0.0 · released June 2026
