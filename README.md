<img src="Screenshots/01_hero.png" alt="KeyForge 2FA: your codes, one click away">

<a href="https://addons.mozilla.org/firefox/addon/keyforge-2fa/"><img src="https://img.shields.io/badge/Firefox-Add%20to%20Firefox%20%E2%86%92-2F80FF?style=flat&logo=firefox" alt="Add KeyForge 2FA to Firefox"></a>
<a href="https://github.com/Floydimus02/KeyForge-2FA/stargazers"><img src="https://img.shields.io/github/stars/Floydimus02/KeyForge-2FA?style=social" alt="GitHub stars"></a><br>
Version 1.2.0 · Firefox 142 and later · Free and open source

## Where is your code?

A site asks for a six-digit code. Your phone is in the other room.

You fetch it. Unlock it. Open the app. Scroll past forty accounts. Squint. Type. The code rolls over on the fifth digit.

Dozens of times a day.

Meanwhile the number you need is a few lines of maths your computer could do in a millisecond.

## I'm KeyForge.

I live in your Firefox toolbar. I know which site you're on, I put its code first, and I type it in when you say so.

Your secrets never leave this computer. I have no server, no account and no tracker. Lock me and I'm a sealed box: without your master password, a copy of your browser is useless to anyone.

You press Fill. I do the rest.

<p align="center">
  <img src="Screenshots/02_codes.png" alt="The vault, with the code for the current site at the top">
</p>

## Everything I do

| Element | What you get |
|---|---|
| On this site | The code for the site in your current tab, at the top, with a Fill button |
| Fill | The code typed into the page's one-time-code field. Only the main page and same-origin frames, never a third-party frame |
| Codes | Every account's live code, with one shared bar for when they change |
| Account details | The full code, Copy, Fill, the website, the QR code, Edit and Delete |
| Add | Upload a QR image, type the details, or paste a whole `otpauth://` link |
| Two logins, one service | Each row shows its account name, so personal and work stay apart |
| Search | By service, account or website |
| Sort | A to Z, Z to A, Newest first, Oldest first, Most used first, Custom order with drag to reorder |
| Hide codes | One tap hides every code; a setting hides them each time I open |
| Master password | Encrypts every secret; change it whenever you know the current one |
| Auto-lock | 5 min, 15 min, 30 min, 1 hour, or Off |
| Backups | Encrypted backup, plain backup, QR codes and a printable QR sheet |
| Import | Encrypted backups, `otpauth://` text files, KeyForge 1.1 JSON, QR images and pasted links |

SHA1, SHA256 and SHA512. 6 or 8 digits. A period of 10 to 120 seconds. Codes follow RFC 6238 and pass its published test vectors.

## Function

- **Main frame only.** When you press Fill, I type the code into the page you're on, or into a frame from that same site. A third-party frame inside the page (an advert, a widget, a hostile embed) never receives it, even if it shows a code box. It doesn't even get a reply.
- **The right code, first.** I match your current tab to each account's website. No website saved? I match by service name, so Google finds accounts.google.com.
- **Encrypted at rest.** AES-256-GCM, with a key made from your master password by PBKDF2 over 600,000 rounds. On disk there is only ciphertext.
- **Locked when you leave.** Pick the idle time and I wipe my key from memory when it runs out. Turn auto-lock off and I still lock when Firefox closes.
- **Offline, always.** No network calls, no servers, no analytics. Even the typeface ships inside me. My manifest declares that I collect no data.
- **Touch only when asked.** My page script sits idle until you press Fill. It looks at input fields to find the code box, writes the code, and sends nothing anywhere.
- **Yours to move.** Standard `otpauth://` links and QR codes take your accounts to almost any authenticator app.
- **Readable in an afternoon.** Plain JavaScript, no build step, no frameworks. Two small, vendored QR libraries.

## Form

- **One glance, one answer.** The code you need sits on top. Everything else waits below.
- **One timer.** A single bar shows when every code changes, in place of a ring on every row. It turns amber in the last seven seconds.
- **Colour that means something.** Blue is the action. Green means encrypted. Orange means plain text, handle with care. Red deletes.
- **Made for one hand.** Details, forms and confirmations rise as sheets. Escape closes them. Nothing jumps under your cursor.
- **Private in a tap.** The eye hides every code: on a shared screen, in a meeting, on a call.
- **Calm to look at.** White space, one typeface (Inter), one accent. Nothing else competes for your attention.
- **Accessible.** Real buttons and labels throughout, readable contrast, every icon named for screen readers, and motion that stops when your system asks for less.

<p align="center">
  <img src="Screenshots/04_autofill.png" alt="KeyForge filling a code into a verification page">
</p>

## I stay yours

| Layer | How |
|---|---|
| Key derivation | PBKDF2-HMAC-SHA256, 600,000 iterations, 16-byte random salt |
| Encryption | AES-256-GCM, a fresh 12-byte random IV on every write |
| Integrity | GCM's authentication tag catches tampering and wrong passwords |
| On disk | Only the encrypted vault, plus display settings (sort, auto-lock time, switches). Secrets, names, websites and usage counts are all inside the encryption |
| In memory | My key sits in Firefox's session storage, held in memory and cleared when Firefox closes. Decrypted codes exist only while my popup is open |
| Filling | Main page and same-origin frames only |
| Network | None |

**There is no password recovery.** Forget the master password and the vault cannot be opened. That is deliberate. Keep an encrypted backup and remember its password.

Two honest limits:

- **PBKDF2, not Argon2.** Firefox's Web Crypto has no Argon2, and I ship no crypto libraries. 600,000 rounds is a sound floor, but a long passphrase is still your best defence.
- **Plain exports are plain text.** The plain backup, QR codes and QR sheet hold raw secrets. Use them to move, then delete them.

## Take your codes anywhere

| Export | Format | Encrypted | Works with |
|---|---|---|---|
| Encrypted backup | KeyForge vault file (`.json`) | Yes | KeyForge |
| Plain backup | One `otpauth://` link per line (`.txt`) | No | KeyForge, and apps that import `otpauth://` text lists |
| QR codes | One per account, on screen or as PNG | No | Almost every authenticator app, Google Authenticator and Aegis included |
| Printable QR sheet | One high-resolution PNG, A4 width at 300 dpi | No | Any app that scans QR codes |

Google Authenticator can't import files, so scan the QR codes into it. Other apps differ in what they import; check yours before you rely on the plain backup.

<p align="center">
  <img src="Screenshots/05_private.png" alt="Settings and the export screen">
</p>

## Get started

**From Firefox Add-ons**
1. Open the [KeyForge 2FA listing](https://addons.mozilla.org/firefox/addon/keyforge-2fa/) in Firefox.
2. Click **Add to Firefox** and approve the permissions.
3. Click my icon in the toolbar and create your master password.

Firefox installs my updates on its own.

**From source**
1. Download or clone this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…** and choose `manifest.json`.

Firefox removes a temporary add-on when it restarts.

**Coming from 1.1?** Your vault carries over untouched and your sort order maps across. Your accounts have no website yet, so I match them by name until you add one under **Edit details**.

**What's inside**

```
KeyForge-2FA/
├── manifest.json     Extension definition (Manifest V3, Firefox)
├── popup.html        Every screen and sheet
├── popup.css         The design system: tokens, components, layout
├── popup.js          The controller: vault, codes, website match, backups
├── totp.js           Base32, HMAC codes, otpauth:// parse and build
├── crypto.js         PBKDF2 and AES-256-GCM
├── storage.js        Vault lifecycle, session key, migration
├── content.js        Finds and fills the code box, main frame and same-origin only
├── background.js     Auto-lock alarm
├── fonts/            Inter (latin, variable weight) and its licence
├── vendor/           QR generator and QR reader (both MIT)
├── icons/            Toolbar icon
├── Screenshots/      Images for this page and the store
└── LICENSE
```

## Day to day

| To | Do |
|---|---|
| Add an account | Click **+**. Upload the QR image from the site's 2FA setup page, or reveal its secret key with "can't scan" and paste it. A whole `otpauth://` link fills every field |
| Link it to a site | Type the website, or press the **Use** shortcut under the field to take the current site |
| Sign in | On the site, press **Fill** under "On this site" |
| Copy a code | Press the copy icon, or open the account and press **Copy code** |
| Hide codes | Press the eye. For every time I open: Settings, **Hide codes on open** |
| Reorder | Sort menu, **Custom order**, then drag the handle on each row |
| Change auto-lock | Settings, **Auto-lock** |
| Back up | Settings, **Export and import**, **Encrypted backup** |
| Restore | Settings, **Export and import**, Import, **Encrypted backup**, then the password in use when you made it |
| Move to another app | Export **QR codes** and scan them, or print the **Printable QR sheet** |
| Change the master password | Settings, **Change master password**. You need the current one |

## Permissions

| Permission | Why I need it |
|---|---|
| `storage` | Keep the encrypted vault and your display settings |
| `tabs` | Read the current tab's address for "On this site", and send the code to that tab when you press Fill |
| `clipboardWrite` | Copy a code when you ask |
| `alarms` | Run auto-lock |
| Page script on all sites | Wait idle until you press Fill, then type the code. Main frame and same-origin frames only |

## Make it yours

1. **Change the look.** Every colour, radius and shadow is a token under `:root` at the top of `popup.css`. Change `--accent` and the whole interface follows.
2. **Change the timer warning.** `LOW_SECONDS` at the top of `popup.js` sets when the bar turns amber.
3. **Change the fill rules.** `isTrustedFrame()` in `content.js` decides which frames may fill; `HINT_PATTERN` and `score()` decide what counts as a code box.
4. **Test it.** Load it from `about:debugging` as above. Every change shows the next time you open the popup.

## Changelog

| Version | Date | What changed |
|---|---|---|
| 1.2.0 | December 2026 | New design. Website match with one-click fill. Fill restricted to the main page and same-origin frames. One shared timer. Account detail sheet. Adjustable auto-lock. Hide codes. Six sort orders with drag to reorder. Standard-format exports and a printable QR sheet. Delete confirmation inside the sheet |
| 1.1.0 | 2026 | Encrypted backup, multi-format import and export, QR codes, sort |
| 1.0.0 | June 2026 | First release |

## Built with

| Component | Licence |
|---|---|
| [Inter](https://github.com/rsms/inter) typeface | SIL Open Font License 1.1, see [fonts/OFL.txt](fonts/OFL.txt) |
| [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) by Kazuhiko Arase | MIT |
| [jsQR](https://github.com/cozmo/jsQR) by Cosmo Wolfe | MIT |

Every name and code in these screenshots is made up.

## Licence

[![Licence: GPL-3.0](https://img.shields.io/badge/Licence-GPL--3.0-blue.svg)](https://www.gnu.org/licenses/gpl-3.0.html)

Copyright (C) 2026 Floydimus.

KeyForge 2FA is free software under the [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.html). Any distributed version, modified or not, must remain open under the same licence; it can never be made closed-source or proprietary. Issues and pull requests are welcome, and by contributing you agree your work is licensed the same way. It is distributed without any warranty. See [LICENSE](LICENSE) for the full text.
