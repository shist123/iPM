# iPhone password managers: design research for iVault

Scope: Apple Passwords, 1Password, Bitwarden, Dashlane, Keeper, Strongbox. Proton Pass and KeePassium were not researched.
Legend: **V** = verified by opening the cited page. **S** = seen only in search-result text, not opened. **NV** = not verified.
Prices are as shown on the cited pages when accessed (2026-12-25); they change often.

## Comparison table

| Manager | Item types | Encryption | KDF (algorithm, cost) | Audit features | iOS autofill | Auto-lock / clipboard | Master-password recovery | Price (as seen) |
|---|---|---|---|---|---|---|---|---|
| Apple Passwords | Passwords, passkeys, verification codes (V, Apple guide TOC) | "End-to-end encryption" (S, Engadget); iCloud Keychain syncs encrypted (S) | NV | Breach alerts (V, App Store); "Change weak or compromised passwords" topic exists (V, TOC); method NV | Saved logins and 2FA codes (V, TOC) | NV / NV | NV | Free (V, App Store); iOS 18+ (V) |
| 1Password | Login, Secure Note, Credit Card, Identity, Password, Document, plus about 17 more (e.g. API Credential, SSH Key, Passport) (V, item-categories) | Secret Key + account password (V, support page) | PBKDF2, 650,000 iterations (V, pbkdf2) | Watchtower: breached, weak, reused, duplicate, expiring items, http URLs, missing passkey/2FA; breach data updated online (V, watchtower). Run location NV | AutoFill Passwords and Passkeys, enable 1Password as provider in Settings > General > AutoFill & Passwords (V, ios-autofill) | NV / NV (iOS pages 404) | Emergency Kit holds sign-in address, email, Secret Key, Setup Code (V, emergency-kit). No forgotten-password reset described (V) | Individual $2.99/mo billed yearly; Families $4.49/mo; 14-day trial; no free tier (V, pricing) |
| Bitwarden | Login, Card, Identity, Secure note, SSH key (V, managing-items) | AES-256-CBC with HMAC-SHA256, "AES256-CBC-HMAC-SHA256" (V, what-encryption-is-used). Key wrapping NV | PBKDF2-SHA256, default and minimum 600,000; Argon2id 32 MiB, 6 iterations, 4 parallelism (V, kdf-algorithms) | Vault health reports NV (help pages 404); exposed-password check NV | Keyboard AutoFill in Settings > General > AutoFill & Passwords; optional Share-menu browser extension (V, auto-fill-ios) | Mobile timeout: immediately, time passed, app restart, never; default action Lock; "Never" stores key unencrypted (V, vault-timeout). Clipboard NV | Cannot recover: "Bitwarden has no way to access, retrieve, or reset your master password." Options: hint, emergency access (Premium), known device or PRF passkey; otherwise a new account (V, forgot-master-password) | Free; Premium $19.80/yr (V, pricing) |
| Dashlane | NV | AES-256-CBC-HMAC (V, dashlane.com/security) | Argon2d, 3 iterations, 32 MB, 2 threads (V, security) | "Credential Risk Detection" and "Dark Web Insights" are nav labels only; contents NV | NV (download pages do not mention it) | Auto-lock NV; clipboard NV | Per-device key needing user verification (V, security); recovery NV | Business only on pricing page; personal NV |
| Keeper | Records (V, enterprise docs) | Per-record 256-bit AES-GCM; Data Key AES-256-GCM (V, encryption-model) | PBKDF2-HMAC-SHA256, 1,000,000 iterations for master-password key (V). Older PBKDF2-SHA512 100,000 figure in search text only (S): docs conflict | BreachWatch; password-strength audit (V, encryption-model) | KeeperFill in iOS app (V, features/autofill) | Browser extension locks after inactivity timer (V). Clipboard NV | Recovery phrase: 24-word BIP39 (V); forgotten-password flow NV | Personal price NV; free trial only (V) |
| Strongbox (iOS) | Password Safe v3; KeePass 1/2 (KDB, KDBX 3.1/4) (V, GitHub README) | Lists TwoFish, Argon2d, ChaCha20, AES, Salsa20; crypto from TomCrypt and libsodium (V, README) | Argon2d named only in algorithm list; per-format KDF NV | Diceware and TOTP generation (S, App Store) | Safari save (V, App Store). Autofill fill path NV | "Timed Auto Clear Clipboard" (V, App Store). Auto-lock NV | NV (KeePass file, no account) | Free base; Pro via IAP, $2.99/mo to $99.99 lifetime; regions unlabelled (V, App Store) |

## Interface patterns

- 1Password: NV. Listing URL returned 404; no help page on layout was opened.
- Bitwarden (App Store release notes, V): items grouped by the five types; moving items between vaults and an Archive were added in 2026.2.0; the generator tab can create a login directly (2026.11.0); TOTP countdown changes colour as time runs low (2026.5.1); SSN hidden by default on identity items; confirmation toasts on view/edit screens.
- Apple Passwords: navigation and item detail NV. Only the TOC was opened.
- Password masking and show/hide behaviour: NV for all six.

## Patterns to borrow

1. Show KDF settings in plain language and enforce a floor. Bitwarden shows default and minimum iterations (V). iVault should show the chosen KDF and its cost, and reject values below a floor.
2. Use a two-part secret for unlock. 1Password combines the account password with a device-held Secret Key (V). For an offline vault, a device-bound key next to the master password limits damage from a stolen file.
3. Offer timeout choices per context, and warn on "never." Bitwarden does this (V). iVault should default to locking.
4. Clear the clipboard on a timer. Strongbox offers this (V). Copy-then-clear should be the default for passwords and codes.
5. Put weak and reused checks in one security view. Weak and reused checks can run locally (design assumption; vendor run location NV). Breach checks need network, and 1Password's breach data is updated online (V, watchtower). iVault leaves the breach check out.
6. Encrypt each record with its own key and an authenticated mode. Keeper uses per-record AES-256-GCM (V). iVault should use AES-GCM with a fresh random nonce per write.
7. Lock on inactivity, not only on app close. Keeper's extension does this (V).
8. Support a KeePass-compatible import/export path. Strongbox reads KDBX 3.1 and 4 (V). This gives users an exit route.
9. Be honest about recovery. Bitwarden states it cannot reset a master password (V). iVault should say the same and offer a printable recovery sheet, modelled on 1Password's Emergency Kit (V).
10. Hide sensitive fields by default. Bitwarden hides SSN by default (V). Apply the same to card numbers and secure notes. This is a design suggestion, not sourced.

## Sources

Opened and verified (V):
- https://bitwarden.com/help/kdf-algorithms/
- https://bitwarden.com/help/vault-timeout/
- https://bitwarden.com/help/managing-items/
- https://bitwarden.com/help/what-encryption-is-used/
- https://bitwarden.com/help/forgot-master-password/
- https://bitwarden.com/help/auto-fill-ios/
- https://bitwarden.com/pricing/
- https://bitwarden.com/help/emergency-access/ (no recovery statement; used for Premium limit)
- https://apps.apple.com/app/bitwarden-password-manager/id1137397744 (release notes)
- https://support.1password.com/pbkdf2/
- https://support.1password.com/item-categories/
- https://support.1password.com/watchtower/
- https://support.1password.com/emergency-kit/
- https://support.1password.com/ios-autofill/
- https://1password.com/pricing/password-manager
- https://docs.keeper.io/enterprise-guide/keeper-encryption-model
- https://www.keepersecurity.com/features/autofill/
- https://www.keepersecurity.com/pricing.html (no personal prices shown)
- https://dashlane.com/security
- https://www.dashlane.com/pricing (business only)
- https://www.dashlane.com/download (no AutoFill mention)
- https://github.com/strongbox-password-safe/strongbox
- https://apps.apple.com/app/passwords/id6473799789
- https://apps.apple.com/app/id897283731
- https://support.apple.com/guide/iphone/manage-passwords-iphb4b0f1e6e/ios (TOC only)

Seen in search results only (S):
- https://engadget.com/apps/how-to-use-the-apple-passwords-app-120026715.html
- https://agilebits.github.io/security-design/1Password_Security_Design.pdf (not opened)
- https://www.keepersecurity.com/llms.txt (not opened)

Failed to open (404 or no content), so the related claims are NV:
- https://bitwarden.com/help/vault-health-reports/, https://bitwarden.com/help/vault-health/
- https://support.1password.com/ios-lock/, https://support.1password.com/auto-lock/ (no content)
- https://apps.apple.com/app/1password-password-manager/id1511601980
- https://www.dashlane.com/download/ios
- https://support.apple.com/guide/iphone/change-weak-or-compromised-passwords-iphd5d8daf4f/ios (body beyond the menu not returned)

Not verified (NV): Dashlane item types, iOS autofill, personal pricing and password-health detail; Keeper personal pricing, clipboard, forgotten-password flow; 1Password and Apple auto-lock, clipboard and UI; Bitwarden vault health and key-wrapping; Strongbox per-format KDF and auto-lock.
