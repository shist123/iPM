# iVault

A password vault for iPhone that runs from Apple Shortcuts. It keeps logins, bank accounts, cards, safe codes, notes and contacts in one encrypted file in your own iCloud Drive. There is no account and no server.

> **Test version.** Use made-up data only until every step in [the iPhone test](docs/IPHONE-TEST.md) passes on your phone. No outside security expert has reviewed it.

<img src="docs/images/vault.png" width="230" alt="Vault list"> <img src="docs/images/login.png" width="230" alt="Login details"> <img src="docs/images/code-dark.png" width="230" alt="Safe code in dark mode">

## Install on iPhone

On the iPhone, open this page in Safari.

1. Tap [iVault](dist/shortcuts/iVault.shortcut?raw=true), open the download, tap **Add Shortcut**.
2. Do the same with [iVault Save](dist/shortcuts/iVault%20Save.shortcut?raw=true). Keep its name exactly `iVault Save`.
3. Run **iVault** and allow what it asks. Make a test vault, tap **Save**, and allow what **iVault Save** asks.
4. Run the [iPhone test](docs/IPHONE-TEST.md) with sample data.

These files are signed by a GitHub Mac from the sources here. **If a link says Not Found, signing has not succeeded** (Apple's signing tool asks for an iCloud sign-in, which GitHub's Macs may not have). Then build the shortcuts by hand.

### By hand

Put [ivault-app.txt](dist/ivault-app.txt) in **Files > iCloud Drive > Shortcuts**, then follow [the exact steps](docs/SHORTCUTS.md#build-by-hand-fallback): 9 actions each. The app file's fingerprint (SHA-256), which `iVault` checks:

```text
dd42a5f3d7baaed51d063fb74ac6c36e6297ced1599f29b0ed4f2027a8872c57
```

## Good to know

- Forgetting the master password means losing the vault. Nobody can recover it.
- Tap **Save** after each change. Closing the page first loses unsaved changes.
- There is no autofill, Face ID, syncing or breach check.
- Never upload `ivault-vault.txt`, an `ivault-copy` file or a backup here.

## How it protects data

AES-256-GCM, with a key made from the master password by PBKDF2-HMAC-SHA256 (1,600,000 rounds). AES-GCM, SHA-256 and HMAC come from [@noble](src/vendor/noble). Known risks are listed in [SHORTCUTS.md](docs/SHORTCUTS.md#risks).

## Build and test

Needs Node 24, and Chrome for the browser tests.

```sh
node scripts/build.mjs
node scripts/shortcuts.mjs
node --test tests/
```

A rebuild that changes the app changes the fingerprint and the unsigned shortcuts too. Pushing `dist/unsigned` runs the signing workflow.
