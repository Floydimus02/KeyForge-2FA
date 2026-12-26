<img src="Screenshots/01_hero.png" alt="KeyForge 2FA: your codes, one click away">

<p>
  <a href="https://addons.mozilla.org/firefox/addon/keyforge-2fa/"><img src="https://img.shields.io/badge/Firefox-Add%20to%20Firefox%20%E2%86%92-2F80FF?style=flat&logo=firefox" alt="Add KeyForge 2FA to Firefox"></a>
  <a href="https://github.com/Floydimus02/KeyForge-2FA/stargazers"><img src="https://img.shields.io/github/stars/Floydimus02/KeyForge-2FA?style=social" alt="GitHub stars"></a>
  <a href="https://github.com/Floydimus02/KeyForge-2FA/forks"><img src="https://img.shields.io/github/forks/Floydimus02/KeyForge-2FA?style=social" alt="GitHub forks"></a>
</p>

<p>
  <a href="https://addons.mozilla.org/firefox/addon/keyforge-2fa/"><img src="https://img.shields.io/amo/v/%7B149ca564-fca6-45bf-832d-ec77c34bdcf4%7D?label=Add-on&logo=firefoxbrowser&color=FF7139" alt="Version on Firefox Add-ons"></a>
  <a href="https://github.com/Floydimus02/KeyForge-2FA/blob/main/manifest.json"><img src="https://img.shields.io/github/manifest-json/v/Floydimus02/KeyForge-2FA?label=Version&color=2F80FF" alt="Version"></a>
  <a href="https://www.mozilla.org/firefox/"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FFloydimus02%2FKeyForge-2FA%2Fmain%2Fmanifest.json&query=%24.browser_specific_settings.gecko.strict_min_version&label=Firefox&suffix=%20and%20later&logo=firefoxbrowser&logoColor=white&color=FF7139" alt="Firefox version"></a>
  <a href="https://www.gnu.org/licenses/agpl-3.0.html"><img src="https://img.shields.io/badge/Licence-AGPL--3.0-blue.svg" alt="Licence: AGPL-3.0"></a>
  <a href="https://github.com/Floydimus02/KeyForge-2FA"><img src="https://img.shields.io/badge/Free-Open%20source-0B7A5C" alt="Free and open source"></a>
</p>

## Where is your code?

A site asks for a six-digit code. Your phone is in the other room.

You fetch it. Unlock it. Open the app. Scroll past forty accounts. Squint. Type. The code rolls over on the fifth digit.

Dozens of times a day.

Meanwhile the number you need is a few lines of maths your computer could do in a millisecond.

## I'm KeyForge.

I live in your Firefox toolbar. I know which site you're on, I put its code first, and I type it in when you say so.

Your secrets never leave this computer. I have no server, no account and no tracker. Lock me and I'm a sealed box: without your master password, a copy of your browser is useless to anyone.

You press Fill. I type the code, press Enter and step aside.

<p align="center">
  <img src="Screenshots/02_codes.png" alt="The vault, with the code for the current site at the top">
</p>

## Everything I do

| Element | What you get |
|---|---|
| On this site | The code for the site in your current tab, at the top, with a Fill button |
| Fill | The code typed into the page's code box (or split across one-digit boxes), Enter pressed, and the popup closed. Only the main page and same-origin frames, never a third-party frame |
| Fill on click | Optional: click an account and I fill its code straight away. The arrow beside it opens the details. Turn it on in Settings, under Fill |
| Keyboard shortcut | **Alt+Shift+K** fills the code for the site you're on without opening the popup, and a tick on my icon confirms it. If I'm locked, I open, and fill as soon as you unlock |
| Codes | Every account's live code, with one shared bar for when they change |
| Next code | Optional: in a code's last 15 seconds, the next one shows underneath, on the main page and in the details |
| Account details | The code, its countdown and the website, with Fill, Copy, QR code, Edit and Delete in one row |
| Add | Scan the QR code on the page you're on, upload or paste a QR image, type the details, or paste a whole `otpauth://` link |
| Two logins, one service | Each row shows its account name, so personal and work stay apart |
| Search | By service, account or website |
| Sort | A to Z, Z to A, Newest first, Oldest first, Most used first, Custom order with drag to reorder |
| Hide codes | A setting hides every code in the list. Open an account to see its code |
| Master password | Encrypts every secret; change it whenever you know the current one |
| Auto-lock | 5 min, 15 min, 30 min, 1 hour, or Off. I also lock whenever Firefox restarts, whichever you pick |
| Export | JSON, encrypted JSON, HTML, TXT, or one QR code that carries every account |
| Import | One upload button for any file or QR image: I work out the format |

SHA1, SHA256 and SHA512. 6 or 8 digits. A period of 10 to 120 seconds. Codes follow RFC 6238 and pass its published test vectors.

<p align="center">
  <img src="Screenshots/07_details.png" alt="The account sheet: code, countdown, and Fill, Copy, QR code, Edit and Delete">
</p>

## Function

- **Main frame only.** When you press Fill, I type the code into the page you're on, or into a frame from that same site. A third-party frame inside the page (an advert, a widget, a hostile embed) never receives it, even if it shows a code box. It doesn't even get a reply.
- **Fill, Enter, gone.** I type the code, press Enter for you and close. Six separate digit boxes? I fill each one. Prefer to press Enter yourself? Turn it off in Settings.
- **The whole row is a button.** Turn on **Fill when I click an account** and one click anywhere on the account fills its code. The arrow beside it opens the details. A double click still fills only once.
- **One key, no clicks.** Press **Alt+Shift+K** on a sign-in page and I fill the matching code, press Enter and show a tick on my icon. Locked? I open, you type your password, and I fill the code the moment you unlock. Two accounts for the site, or none saved for it? I open with a Fill button on every account so you choose. A code with under two seconds left? I wait for the fresh one.
- **Scan without a camera.** Setting up 2FA? Press **Scan this page** and I read the QR code straight off the site. Or paste a screenshot.
- **The right code, first.** I match your current tab to each account's website. No website saved? I match by service name, so Google finds accounts.google.com.
- **Encrypted at rest.** AES-256-GCM, with a key made from your master password by PBKDF2 over 600,000 rounds. On disk there is only ciphertext.
- **Locked when you leave.** Pick the idle time and I wipe my key from memory when it runs out. Whatever you pick, even Off, I lock when Firefox closes and ask for your password when it starts again.
- **Offline, always.** No network calls, no servers, no analytics. Even the typeface ships inside me. My manifest declares that I collect no data.
- **Touch only when asked.** My page script sits idle until you ask me to fill. It reads input fields, their labels and the words next to them ("External TOTP", "Verification code") to find the code box, writes the code, and sends nothing anywhere. A tab opened before I was installed gets the script the moment you ask me to fill.
- **Yours to move.** One QR code in Google's migration format moves every account to Google Authenticator, Aegis or 2FAS in a single scan. Standard `otpauth://` links cover the rest.
- **File dialogs that work.** Firefox closes a popup the moment a file dialog opens, so export, import and QR upload open in a tab of their own.
- **Readable in an afternoon.** Plain JavaScript, no build step, no frameworks. Two small, vendored QR libraries.

## Form

- **One glance, one answer.** The code you need sits on top. Everything else waits below.
- **One timer.** A single bar shows when every code changes, in place of a ring on every row. It turns amber in the last seven seconds.
- **Light to read.** Inter at regular and medium weights, thin line icons, soft grey cards on white, a rule under each card's title. The same quiet style as Vault.
- **Colour that means something.** Blue is the action. Green means encrypted. Orange means plain text, handle with care. Red deletes.
- **Made for one hand.** Details, forms and confirmations rise as sheets. Escape closes them. Nothing jumps under your cursor.
- **Private when you need it.** One switch in Settings hides every code in the list: on a shared screen, in a meeting, on a call.
- **Calm to look at.** Settings and lock at the top, search and add at the bottom, codes in between. White space, one typeface, one accent. Nothing else competes for your attention.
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
| Filling | Main page and same-origin frames only, and only when you press Fill, use the shortcut, or click an account with fill on click turned on |
| Network | None |

**There is no password recovery.** Forget the master password and the vault cannot be opened. That is deliberate. Keep an encrypted backup and remember its password.

Two honest limits:

- **PBKDF2, not Argon2.** Firefox's Web Crypto has no Argon2, and I ship no crypto libraries. 600,000 rounds is a sound floor, but a long passphrase is still your best defence.
- **Plain exports are plain text.** JSON, HTML, TXT and the single QR hold raw secrets. Use them to move, then delete them.

## Take your codes anywhere

Settings › **Export and import** opens in a tab. Pick a format from the menu and press Export.

| Export | Encrypted | What it is | Works with |
|---|---|---|---|
| Encrypted JSON | Yes | Your whole vault, locked with your master password | KeyForge |
| JSON | No | Every account with its secret, settings and `otpauth://` link | KeyForge, and any tool that reads JSON |
| HTML | No | A printable page: QR code, secret and settings for each account | Any app that scans QR codes |
| TXT | No | One `otpauth://` link per line | KeyForge, and apps that import `otpauth://` lists |
| Single QR | No | One QR code carrying every account, in Google's `otpauth-migration://` format. Ten accounts per code; more make a numbered series | Google Authenticator, Aegis, 2FAS, KeyForge |

The single QR has no room for a period, so accounts that don't use 30 seconds are left out and named on screen. Export those as TXT or HTML.

**Import** is one button. Upload any of the files above, a QR image (even one holding several codes), an Aegis plain JSON export, or a KeyForge 1.1 file. I work out the format; encrypted files ask for their password. You can also drag files onto the box or paste `otpauth://` links. Exact duplicates are skipped.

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

**Coming from 1.1?** Your vault carries over untouched and your sort order maps across. Your accounts have no website yet, so I match them by name until you add one: open the account and press **Edit**.

**What's inside**

```
KeyForge-2FA/
├── manifest.json     Extension definition (Manifest V3, Firefox)
├── popup.html        Every screen and sheet
├── popup.css         The design system: tokens, components, layout
├── popup.js          The controller: vault, codes, website match, backups
├── totp.js           Base32, HMAC codes, otpauth:// parse and build
├── crypto.js         PBKDF2 and AES-256-GCM
├── storage.js        Vault lifecycle, session key, migration from 1.1
├── migration.js      The one-QR-for-all-accounts format (otpauth-migration://)
├── content.js        Fills the code box (or digit boxes) and presses Enter, main frame and same-origin only
├── background.js     Auto-lock alarm and the fill shortcut
├── fonts/            Inter (latin, variable weight) and its licence
├── vendor/           QR generator and QR reader (MIT and Apache 2.0)
├── icons/            Toolbar icon
├── Screenshots/      Images for this page and the store
├── LICENSES/         Licences of the third-party parts
├── NOTICE.md         Who made it, how to credit it and what is covered
└── LICENSE
```

## Day to day

| To | Do |
|---|---|
| Add an account | Click **+**, beside the search box. On the site's 2FA setup page, press **Scan this page**. Or press **Upload QR** (opens a tab), paste a screenshot with Ctrl+V, or type the secret key. A whole `otpauth://` link fills every field |
| Link it to a site | Type the website, or press the **Use** shortcut under the field to take the current site |
| Sign in | Press **Alt+Shift+K** on the site. Or open me and press **Fill** under "On this site", or click the account itself if you turned on **Fill when I click an account**. I fill, press Enter and close |
| Fill with one click | Settings, **Fill when I click an account**. The arrow beside each account opens its details |
| Change the shortcut | Settings, **Change shortcut** under the shortcut keys, or in Firefox: Add-ons and themes, the gear icon, **Manage Extension Shortcuts** |
| Copy a code | Press the copy icon, or open the account and press **Copy** |
| See the next code | Settings, **Show the next code** |
| Hide codes | Settings, **Hide codes on open**. It takes effect at once. Open an account to see its code |
| Reorder | Sort menu, **Custom order**, then drag the handle on each row |
| Change auto-lock | Settings, **Auto-lock** |
| Back up | Settings, **Export and import**, choose **Encrypted JSON**, press Export |
| Restore | Settings, **Export and import**, **Upload a file or QR image**, then the password in use when you made it |
| Move to another app | Export **Single QR** and scan it with the other app |
| Change the master password | Settings, **Change master password**. You need the current one |

## Permissions

| Permission | Why I need it |
|---|---|
| `storage` | Keep the encrypted vault and your display settings |
| `tabs` | Read the current tab's address for "On this site", send the code to that tab when you ask me to fill, and open export and import in a tab |
| `scripting` | Add the fill script to a tab that was open before KeyForge was installed or updated, only when you ask me to fill |
| `activeTab` | Read the QR code on the current page when you press **Scan this page**. Only at that moment, only that tab |
| `clipboardWrite` | Copy a code when you ask |
| `alarms` | Run auto-lock |
| Page script on all sites | Wait idle until you ask me to fill, then type the code and press Enter. Main frame and same-origin frames only |

## Make it yours

1. **Change the look.** Every colour, radius and shadow is a token under `:root` at the top of `popup.css`. Change `--accent` and the whole interface follows.
2. **Change the timer warning.** `LOW_SECONDS` at the top of `popup.js` sets when the bar turns amber.
3. **Change the fill rules.** `isTrustedFrame()` in `content.js` decides which frames may fill; `HINT_PATTERN` and `score()` decide what counts as a code box; `pressEnter()` decides how a code is submitted.
4. **Change the default shortcut.** `commands` in `manifest.json` (`Alt+Shift+K`). Users can override it in Firefox.
5. **Change the next-code window.** `NEXT_WINDOW` at the top of `popup.js` (15 seconds).
6. **Test it.** Load it from `about:debugging` as above. Every change shows the next time you open the popup.

## Changelog

| Version | Date | What changed |
|---|---|---|
| 1.3.0 | December 2026 | A leaner popup. Add moves beside the search box, and Settings gets a gear. The account sheet puts the code, its countdown and five labelled actions on one compact screen. Squarer corners throughout. Change shortcut sits under the shortcut keys. Settings now says that KeyForge locks when Firefox restarts, whichever auto-lock time you pick. The eye button is gone: use Hide codes on open in Settings |
| 1.2.5 | December 2026 | New setting, Fill when I click an account: one click on an account fills its code, and the arrow beside it opens the details. A double click fills only once |
| 1.2.4 | December 2026 | Licence changed from GPL-3.0 to AGPL-3.0, with a credit line in Settings. The QR reader is now correctly listed as Apache 2.0. Nothing else changes |
| 1.2.3 | December 2026 | Finds code boxes by their labels and nearby text, so sites such as Kite by Zerodha fill. A page with one empty number box counts as a code page. Tabs opened before an install or update get the fill script on demand |
| 1.2.2 | December 2026 | The shortcut finishes the job when it has to open the popup: after unlocking it fills the code by itself, and with several matching accounts or none it puts a Fill button on every account |
| 1.2.1 | December 2026 | Keyboard shortcut (Alt+Shift+K) to fill the matched code. Fill presses Enter, fills one-digit boxes and closes the popup. Next code in the last 15 seconds. Scan the QR code on the current page, or paste a screenshot. One export page with JSON, encrypted JSON, HTML, TXT and a single QR for all accounts. One import button that detects the format, including Google migration QR codes and Aegis JSON. Export, import and QR upload open in a tab so file dialogs work. Lighter type in the Vault style |
| 1.2.0 | December 2026 | New design. Website match. Fill restricted to the main page and same-origin frames. One shared timer. Account detail sheet. Adjustable auto-lock. Hide codes. Six sort orders with drag to reorder. New add-on ID |
| 1.1.0 | 2026 | Encrypted backup, multi-format import and export, QR codes, sort |
| 1.0.0 | June 2026 | First release |

## Credits

### People

| Who | What they did | Licence of their work |
|---|---|---|
| [Floydimus](https://butwhy.wtf/) | Idea, design, code, writing and images | [AGPL-3.0](https://www.gnu.org/licenses/agpl-3.0.html) |

### Built with

| What | Made by | Licence |
|---|---|---|
| [Inter](https://github.com/rsms/inter) | The Inter Project Authors | [SIL Open Font License 1.1](https://openfontlicense.org), see [fonts/OFL.txt](fonts/OFL.txt) |
| [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator) | Kazuhiko Arase | [MIT](https://opensource.org/license/mit), see [LICENSES/MIT.txt](LICENSES/MIT.txt) |
| [jsQR](https://github.com/cozmo/jsQR) | Cosmo Wolfe | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0), see [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt) |

### References

| Source | Used for | Licence |
|---|---|---|
| [RFC 6238](https://www.rfc-editor.org/rfc/rfc6238) and [RFC 4226](https://www.rfc-editor.org/rfc/rfc4226) | How the codes are calculated | Open standards |
| [RFC 4648](https://www.rfc-editor.org/rfc/rfc4648) | Reading Base32 secret keys | Open standard |

Every name and code in these screenshots is made up.

## Licence

[![Licence: AGPL-3.0](https://img.shields.io/badge/Licence-AGPL--3.0-9BF6FF)](https://www.gnu.org/licenses/agpl-3.0.html)

Copyright (C) 2026 [Floydimus](https://butwhy.wtf/).

**You can** use, study, change, share and sell KeyForge 2FA.

**You must**, if you share it or host a modified version for others:

- offer the full source under the same licence
- keep the credit to [Floydimus](https://butwhy.wtf/) in the code and the app
- say what you changed

**Third-party parts** keep their own licences, listed under [Credits](#credits).

**Contributions** are welcome, and are accepted under the same licence.

**No warranty.** See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for the full terms.
