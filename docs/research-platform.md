# iVault platform research (iPhone, checked 2026-12-25)

Current release seen: iOS / Safari 27.3 (2026-12-14). Tags: **Certain** = primary source read; **Likely** = indirect or secondary evidence; **Guessing** = inference.
"[search]" = seen only in a search-result summary, page not opened. Nothing here was tested on a device.

## 1. Encryption and locking in Shortcuts

- No built-in encrypt action found. The iOS 27 new-action list has none, and searches surfaced only third-party apps. **Likely** (the full action catalogue was not audited).
  https://9to5mac.com/2026/09/29/ios-27s-shortcuts-app-adds-35-new-improved-actions-heres-whats-new/
- The Shortcuts app itself **cannot** be locked with Face ID. Apple lists it among built-in apps that can't be locked. **Certain**
  https://support.apple.com/guide/personal-safety/lock-or-hide-apps-on-your-iphone-ipsd0be4c185/web
- No per-shortcut password or Face ID lock found. **Likely** (absence of evidence).

## 2. Launching the web app

- "Open URLs" opens links in Safari (or another app via URL scheme), per Apple. **Certain**
  https://support.apple.com/en-gb/guide/shortcuts/apdaf74d75a5/ios
- Home Screen web app storage is isolated from Safari, "by design" (Apple engineer, 2022). Data saved in one is invisible in the other. Only cookies are copied once, at install (iOS 17.2+). **Certain** for isolation.
  https://bugs.webkit.org/show_bug.cgi?id=181849 · https://webkit.org/tracking-prevention/ · https://openpwa.net/reference/storage/home-screen-storage-isolation/
- A Shortcut opening the app's URL therefore reaches the Safari copy, not the installed app's data. **Likely** (older forum report agrees; not tested on iOS 27).
  https://talk.automators.fm/t/launching-pwas-from-a-shortcut/4327
- Whether "Open App" lists installed web apps on iOS 27: **not verified**; nothing found saying it does. Check on the device.
- "Show Web Page" shows the page inside Shortcuts. Its storage behaviour is **not verified**. Apple says an app's SFSafariViewController gives the host no access to website data, and secondary sources say its storage is separate from Safari's since iOS 11. Treat it as possibly a third, separate store. **Guessing**
  https://developer.apple.com/documentation/safariservices/sfsafariviewcontroller
- Since iOS 26, any site added to the Home Screen opens as a web app by default ("Open as Web App" switch). **Likely** (secondary)
  https://openpwa.net/reference/storage/home-screen-storage-isolation/
- Recommended launcher: the Home Screen web app icon itself. No Shortcut is reliably known to open it. **Likely**

## 3. Storage eviction

- Safari deletes all script-writable storage (IndexedDB, localStorage, service worker and caches) after 7 days of Safari use without interaction with the site. **Certain**
  https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/
- Home Screen web apps are exempt from that cap for their own first-party domain. **Certain**
  https://webkit.org/tracking-prevention/
- Eviction can still occur under quota or storage pressure; persistent-mode origins may be excluded. `navigator.storage.persist()` exists; WebKit grants it by heuristics, such as running as a Home Screen web app. Not guaranteed. **Certain**
  https://webkit.org/blog/14403/updates-to-storage-policy/ · https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist
- A 2024 bug reported persist() always false on Safari 17; current state unknown [search]. https://bugs.webkit.org/show_bug.cgi?id=271401
- Deleting the icon, or clearing website data, loses the vault. **Guessing** (not verified); assume it does.

## 4. crypto.subtle, file://, data:, http

- Plain http on a remote host is not a secure context, so no crypto.subtle, service worker or async clipboard. **Certain**
  https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- By spec, file: and data: count as potentially trustworthy. iOS Safari behaviour with them was **not verified**. A data: page has an opaque origin, so assume no durable storage. **Likely**
- An .html file in Files: Quick Look does not run JavaScript, and Safari generally can't be handed the local file. Not a viable home for the app. **Likely** (secondary sources, incl. a tester on iOS 26.3) [search]
  https://convika.com/guides/open-html-file-on-iphone/
- **HTTPS hosting is required in practice.** **Likely**

## 5. Offline and Face ID unlock

- Service workers require HTTPS and can serve the app from cache offline. **Certain**
  https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
- They work in Safari and Home Screen web apps since iOS 11.3 [search]. https://webkit.org/blog/8090/workers-at-your-service/
- The first load needs the network, and Safari's cache is not the installed app's cache, so open the installed app once online. **Likely**
- WebAuthn PRF (derive a symmetric key from a passkey) is supported since Safari 18.0. **Certain**
  https://webkit.org/blog/15865/webkit-features-in-safari-18-0/
- PRF inside a Home Screen web app on iOS 27: **not verified**. Vendor reports mention data-loss bugs on iOS 18.0-18.3 [search]. Passkeys are bound to the domain, so a domain change breaks unlock. **Likely**

## 6. Clipboard and AutoFill

- `writeText` / `write` need HTTPS and a user gesture; calls outside one are rejected. **Certain**
  https://webkit.org/blog/10855/async-clipboard-api/ · https://developer.mozilla.org/en-US/docs/Web/API/Clipboard_API
- So a `setTimeout` auto-clear should be expected to fail, and a backgrounded or closed web app cannot be relied on to run it. No web expiry option exists in these docs. **Likely**
- Native Shortcuts "Copy to Clipboard" has Local Only and Expire At options [search]. A web app can't set these; passing a secret to a shortcut by URL is not advisable.
  https://matthewcassinelli.com/actions/copy-to-clipboard/
- A web app cannot act as an iOS AutoFill provider: providers are native app extensions. **Likely**
  https://developer.apple.com/documentation/authenticationservices/ascredentialproviderviewcontroller

## 7. PBKDF2

- OWASP: PBKDF2-HMAC-SHA256 with **600,000** iterations. Argon2id is preferred (min 19 MiB, t=2, p=1) but WebCrypto use would need added code. The sheet is about password storage, not encryption-key derivation; treat 600,000 as a floor. **Certain** for the figure.
  https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html

## 8. Making a .shortcut on Windows

- iOS 15+ rejects unsigned .shortcut files. Signing uses `shortcuts sign` on macOS, or Apple does it when you share from a device. A file built on Windows won't import. **Likely** [search]
  https://github.com/ZhiYongRuan66/shortcut-signer
- Apple's supported routes: iCloud link, or a file exported from the Shortcuts app ("Anyone" sends Apple a copy for validation). **Certain**
  https://support.apple.com/guide/shortcuts/share-shortcuts-apdf01f8c054/ios
- Practical choice: build it by hand on the iPhone from written steps. **Likely**

## Consequences for the design

1. **The planned launch path breaks.** "Shortcut opens the web app" lands in Safari, which has its own storage and the 7-day deletion rule. Do not let the vault live in two places. Make the Home Screen icon the launcher.
2. If a Shortcut is mandatory, first test on the device whether "Open App" lists the installed web app. Otherwise choose Safari-only storage knowingly: it risks deletion after 7 days of Safari use without visiting the vault.
3. Host on HTTPS with a stable, dedicated origin (projects sharing one origin share storage). Only code is hosted; ciphertext stays on the phone. The host can ship altered code, so control it and keep updates deliberate.
4. Detect non-installed mode (`navigator.standalone`) and refuse to create a vault there; show install steps.
5. Ship encrypted export/import from day one. Call persist(), but treat it as best effort.
6. Use PBKDF2-SHA256 at 600,000 or more, store salt and iteration count with the vault, use a fresh AES-GCM IV per encryption.
7. Master password stays the root unlock; Face ID via PRF is an optional extra that needs a device test.
8. Clipboard: copy on tap only; offer a "clear clipboard" button; do not promise auto-clear. No AutoFill.
9. No Face ID lock can be relied on from Shortcuts; locking must be done inside the app (auto-lock on hide, idle timeout).
10. Device checks before building: Open App listing, offline cold start in airplane mode, persist() result, PRF, data survival after reboot.
