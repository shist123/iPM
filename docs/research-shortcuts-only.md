# iVault with Apple Shortcuts only: feasibility (researched 2026-12-25, iOS 27)

Tags: **Certain** = primary source or measured; **Likely** = secondary source; **Guessing** = inference;
**Not confirmed** = nothing found. Nothing here was tested on an iPhone.

## Verdict
Probably feasible, not proven. The Shortcut must open a `data:` URL in **Safari** (not Show Web Page), the app's
WebCrypto must be replaced by pure JavaScript, and saving goes back through the clipboard. Unproven on iOS 27:
opening a ~350 KB `data:` URL from Shortcuts, and getting ciphertext back out.

## 1. Ways to run local HTML with JavaScript
| Way | Runs JS | Person can interact | Network | Tag |
|---|---|---|---|---|
| Open URLs, `data:text/html;base64` (Safari) | yes | yes | yes unless CSP blocks it | Likely |
| Show Web Page | probably refuses `data:` | n/a | yes | Guessing |
| Get Contents of Web Page / Make Rich Text from HTML, fed a `data:` URL | yes, while rendering | no | yes (XHR) | Likely |
| Quick Look of .html | no | no | n/a | Likely |
| Run JavaScript on Web Page | only on a Safari page via share sheet | no | yes | Certain |
| Use Model (iOS 26/27) | not an HTML runner; never give it secrets | no | yes (cloud, web) | Likely |

- A current (Oct 2026) three-action shortcut opens local HTML with JS this way:
  https://romaevt.com/blog/open-html-files-with-javascript-on-iphone-and-ipad/
- Show Web Page is described as a Safari View Controller (https://matthewcassinelli.com/actions/show-web-page/),
  whose header says it takes only http/https:
  https://raw.githubusercontent.com/xybp888/iOS-SDKs/master/iPhoneOS13.0.sdk/System/Library/Frameworks/SafariServices.framework/Headers/SFSafariViewController.h
- Headless rendering: async work does not finish (over 0.2 s); limits about 200 MB memory, 50 MB output.
  https://talk.automators.fm/t/tip-running-javascript-in-shortcuts-ios-macos/16575
- Quick Look / share-sheet JS: https://convika.com/guides/open-html-file-on-iphone/ ·
  https://support.apple.com/guide/shortcuts/intro-to-the-run-javascript-on-webpage-action-apd218e2187d/ios
- iOS 27's new actions include no HTML viewer or encryption:
  https://9to5mac.com/2026/09/29/ios-27s-shortcuts-app-adds-35-new-improved-actions-heres-whats-new/
- Size: app 198 KB, about 265 KB as base64 (measured). No documented Safari or Shortcuts URL limit:
  **Not confirmed**; megabytes are likely fine (**Guessing**).

## 2. Crypto
- A top-level `data:` page is **not** a secure context: no `crypto.subtle`. **Certain**
  https://github.com/WebKit/WebKit/commit/eb81743bc761c7d5b6f1219339f4229daf8d6a57 ·
  https://github.com/WebKit/WebKit/pull/77381
  (This corrects research-platform.md section 4.) The app as built stops with its NO_CRYPTO screen.
- `file:` counts as secure per MDN, but no built-in action opens a `file:` page with JS. **Likely**
  https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts
- `crypto.getRandomValues` works in insecure contexts. **Certain**
  https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues
- Pure-JS PBKDF2-SHA256, 600,000 iterations, measured on the Windows PC (Node 24, output checked against
  native): **212 ms** with JIT, **11.6 s** without JIT, native 55 ms. **Certain** for the PC.
  iPhone Safari: about 0.2 to 0.6 s (**Guessing**). Without JIT (Lockdown Mode): 10 s or more (**Guessing**).
- Keep PBKDF2: same file format, same iteration count. Argon2 is slow in JS; its authors suggest scrypt,
  which is memory-hard and stronger against GPUs but would change the format. **Likely**
  https://github.com/paulmillr/noble-hashes
- Cost of the change: the pure code (PBKDF2, SHA-256, AES-256-GCM) must be vendored or written and
  checked against test vectors; keys sit in JS memory instead of non-extractable CryptoKeys.

## 3. Getting data back
- `shortcuts://run-shortcut?name=...&input=text&text=...` and `input=clipboard` are documented. **Certain**
  https://support.apple.com/guide/shortcuts/run-a-shortcut-from-a-url-apd624386f42/ios
- From a `data:` page: whether it works, whether it prompts (expect "Open in Shortcuts?"), and the `text`
  length limit: all **Not confirmed**. x-callback-url adds nothing needed here.
- Best route: tap "Save" in the page, which copies ciphertext (`execCommand('copy')`, since the async
  clipboard needs a secure context) and links to `...&input=clipboard`. **Guessing** until tested.
- Ciphertext on the clipboard can reach nearby devices through Universal Clipboard; a URL with `text=` may
  be kept in logs or history (**Not confirmed**). Never put plaintext or the password in either.

## 4. Where the files live
- Shortcuts folder in iCloud Drive: `ivault.html` and `vault.ivault`. Get File and Save File with "Ask Where
  to Save" off and "Overwrite If File Exists" on run without a picker. **Likely**
  https://matthewcassinelli.com/actions/get-file-from-folder/
- "On My iPhone" keeps the vault off iCloud; choosing it for silent saves is **Not confirmed**.
- Atomic overwrite is **Not confirmed**. Save a dated copy first, then overwrite. Refuse a save whose
  revision number is not newer than the file's: an old Safari tab could otherwise overwrite newer data.
- Backup: copy the encrypted file to the PC via iCloud.com.

## 5. Leaks and risks
- Safari history or restored tabs may hold the whole `data:` URL (app plus ciphertext, not the password),
  and sync it. **Not confirmed**. Old URLs keep old ciphertext, openable with an old password.
- A decrypted tab left open: the app already locks on hide; check it still fires here. **Not confirmed**
- App-switcher snapshot may show decrypted items unless the page blanks in time. **Guessing**
- Safari extensions with page access could read the page. **Guessing**
- Shortcuts sync (iCloud) copies the shortcuts themselves; they are stored encrypted. **Certain**
  https://support.apple.com/guide/security/secure-features-in-the-shortcuts-app-secec043bdae/web
- A run log holding inputs: **Not confirmed**. Do not use iOS 27 "Store Content"; it syncs via iCloud.
  https://www.macstories.net/stories/ios-and-ipados-27-review/12/
- No server, but the page is only offline-safe because its CSP sets `connect-src 'none'`; keep it.

## 6. Without a page
- Shortcuts has no encrypt action. **Likely** https://sindresorhus.com/guides/encrypt-text-shortcuts
- A cipher built from Generate Hash needs byte-level XOR and raw concatenation, which actions lack; slow,
  unaudited, easy to get wrong. Do not do it. **Guessing**
- Ask for Input types are Text, Number, URL, Date, Time: **no masked password**. **Likely**
  https://matthewcassinelli.com/actions/ask-for-input/
- Make Archive: no password (**Likely**). A password option for PDF actions: **Not confirmed**.
- Shortcuts cannot be locked with Face ID (**Certain**, research-platform.md section 1).
- Locked Apple Notes is the one built-in real vault: AES-GCM, PBKDF2, Face ID. **Certain**
  https://support.apple.com/guide/security/secure-features-in-the-notes-app-sec1782bcab1/web
  An "Add or Remove Note Lock" action exists (**Likely**, https://www.shortcutactions.com/actions/app/notes);
  reading a locked note's text from a shortcut is **Not confirmed**.

## 7. Building it
- The real app, by hand on the phone: about 12 actions in two shortcuts (**Guessing**). The HTML is never typed:
  copy `ivault.html` into iCloud Drive from Windows, then move it into the Shortcuts folder in Files.
  https://support.apple.com/guide/icloud-windows/icwddbc813bd
- Open: Get File (app), Get File (vault), Text (app plus vault data block), Base64 Encode, Text, Open URLs.
- Save: Get Clipboard, check it is an iVault file and newer, save a dated copy, overwrite.
- The test below needs one paste and five actions. Action names: **Likely**
  https://matthewcassinelli.com/actions/text/ · /open-urls/ · /get-clipboard/ · /count/ · /show-result/

## Designs, ranked
1. **App in Safari via `data:` URL, pure-JS crypto, clipboard return.** Keeps the UI, model and file format;
   replaces crypto and storage. Most likely killer: "a `data:` page can hand ciphertext back to a shortcut
   from one tap" is false (copy or `shortcuts://` link blocked).
2. **Shortcuts menus + hidden JS crypto** (Ask for Input, then headless rendering of a `data:` URL; no Safari
   tab). Keeps the file format only. Killer assumption: the hidden renderer finishes 600,000 synchronous
   iterations. Also the password is visible while typed, and editing through menus is crude.
3. **Locked Apple Notes, no code.** Real encryption and Face ID, but it is not iVault. Killer: the owner
   wants an app, not a note.

## The 5-minute phone experiment (design 1, dummy data only)
Files are in `probe/`; `node probe/make.mjs` rebuilds the links from `probe.html`.

1. On the PC, copy `probe-link.txt` and `probe-big-link.txt` into iCloud Drive.
2. New shortcut **iVault Save**: Get Clipboard > Count (set to Characters) > Show Result.
3. In Files, open `probe-link.txt`, Select All, Copy. If Files will not select it, paste the line into a note
   at icloud.com and copy it on the phone (**Not confirmed** either way).
4. New shortcut **iVault Probe**: Text (paste the link) > Open URLs. Run it.
5. Tap **Test speed**, then **Test save**. Allow any prompt.
6. Size test: replace the Text with `probe-big-link.txt` (about 350 KB) and run again.
7. Look in Safari history for the `data:` page.

| What you see | Meaning |
|---|---|
| Page runs: YES, built-in encryption: NO, random: YES | Pass: as expected; pure-JS crypto is needed |
| Built-in encryption: YES | Better than expected: the app's current crypto may work |
| Blank page, error, or Page runs: NO | Fail: design 1 is dead as built; go to design 2 |
| Self-check: PASS with a time | Under 2 s good; 2 to 10 s usable but slow; over 10 s reconsider |
| Copied: YES and iVault Save shows 100000 | Pass: saving works |
| Copied: YES but Shortcuts does not open | Tap Open Shortcut; if 100000, saving works with one more tap |
| Copied: NO, or a different number | Fail: saving does not work this way |
| Big link shows Page size about 262 KB | Pass: the real 200 KB app should load this way |
| History lists the `data:` page | Not fatal; clear history or use a Private tab |

Checked on the PC in headless Chrome 2026-12-25 (not Safari): both links load, the self-check passes and
matches node:crypto, 0.20 s, 100,000 characters selected for copy, `shortcuts://` attempted, no CSP errors.
