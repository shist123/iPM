# iVault: the two shortcuts
Tried on the owner's iPhone: Open URLs runs a `data:` page in Safari, and Get Clipboard then Save File wrote 100,000 characters.
Everything else here, including most action and setting names, is **unconfirmed**: pick the nearest the app offers.

Files in **iCloud Drive > Shortcuts**: `ivault-vault.txt` (your encrypted vault), `ivault-copy-DATE-TIME.txt` (one per save).

## Ready-made install
On the iPhone, in Safari:
1. Tap [iVault](../dist/shortcuts/iVault.shortcut?raw=true), open the download, tap **Add Shortcut**.
2. Do the same with [iVault Save](../dist/shortcuts/iVault%20Save.shortcut?raw=true). It must be named exactly `iVault Save`.
3. Run "iVault" and allow what it asks. Make a test vault, tap **Save**, and allow what "iVault Save" asks.

If a link says Not Found, the files are not signed yet: build by hand (below). Install only from your own repository.

## What the ready-made "iVault" holds
The whole app is inside it, so there is no app file or hash. Its "iVault Save" is the nine actions further down.
1. **Text**: the whole of `ivault-app.txt`. Name the result **AppFile**.
2. **Get File**: Folder Shortcuts, Path `ivault-vault.txt`, Show Document Picker **off**, Error If Not Found **off**. Name the result **VaultFile**.
3. **Text**: insert **AppFile**, type `#`, insert **VaultFile**. No spaces or new lines. Name the result **Address**.
4. **Open URLs**: **Address**.

## Build by hand (fallback)
- Copy `dist/ivault-app.txt` from the PC into **iCloud Drive > Shortcuts**. Do not open and re-save it.
- Get the 64 characters in `dist/app-hash.txt` onto the iPhone (they change with every rebuild).
- Type file names exactly, with **no folder, no slash, no backslash**.
- Where a bold name such as **AppFile** appears, rename that action's result to it, and pick it by that name later.

## Shortcut "iVault"
1. **Get File**: Folder Shortcuts, Path `ivault-app.txt`, Show Document Picker **off**, Error If Not Found **on**. Name the result **AppFile**.
2. **Generate Hash**: **SHA256** of **AppFile**. Name the result **AppHash**.
3. **If**: **AppHash** *is* `<64-character hash>` (type the characters from `app-hash.txt` straight into the box).
4. **Get File**: Folder Shortcuts, Path `ivault-vault.txt`, Show Document Picker **off**, Error If Not Found **off**. Name the result **VaultFile**.
5. **Text**: insert **AppFile**, type `#`, insert **VaultFile**. No spaces or new lines. Name the result **Address**.
6. **Open URLs**: **Address**.
7. **Otherwise**
8. **Show Alert**: `iVault app file changed`. Show Cancel Button **off**.
9. **End If**

## Shortcut "iVault Save" (exactly this name)
1. **Get Clipboard**. Name the result **CopiedText**.
2. **If**: **CopiedText** *begins with* `IVAULT1.` (if "begins with" is not offered, set the variable's type to Text).
3. **Format Date**: **Current Date**, Date Format **Custom**, Format String `yyyy-MM-dd-HHmmss`. Name the result **SaveStamp**.
4. **Save File**: **CopiedText**. Ask Where To Save **off**, Folder Shortcuts, Path `ivault-copy-`**SaveStamp**`.txt`, Overwrite If File Exists **off**.
5. **Save File**: **CopiedText**. Ask Where To Save **off**, Folder Shortcuts, Path `ivault-vault.txt`, Overwrite If File Exists **on**.
6. **Show Alert**: `Saved`. Show Cancel Button **off**.
7. **Otherwise**
8. **Show Alert**: `Not saved`. Show Cancel Button **off**.
9. **End If**

The dated copy is written first, and nothing here overwrites or deletes a copy.

## Using it
Run "iVault". After a change tap **Save** in the page, read the alert, go back to the same Safari tab and answer "Did Shortcuts say Saved?".

## Messages
| You see | What it means and what to do |
|---|---|
| Saved | The dated copy and `ivault-vault.txt` were written. Tap **Yes** in iVault. |
| Not saved | The clipboard did not hold your vault. Nothing was written. Tap **Try again**. |
| iVault app file changed | The app file or the typed hash is not from your last build. **Type no password.** Copy the file again and retype the hash. If it still fails, compare what Generate Hash gives with `app-hash.txt`. |
| An error from Shortcuts | A file name, folder or setting differs from the list. The save did not finish: tap **Try again**. |
| If you already have a vault, stop | iVault got no vault. Check `ivault-vault.txt` is in iCloud Drive > Shortcuts (and downloaded), or restore the newest `ivault-copy` file. |
| Run the iVault shortcut again | The tab was reloaded. Do that; your files are unchanged. |
| The vault text is damaged | Restore the newest `ivault-copy` file that opens. |
| Did you change your vault in another iVault tab? | Asked for an old or long-hidden tab. If yes or unsure, follow the steps it shows. |

## Risks
- Old copies pile up. You may delete old ones in Files, but keep a few recent ones. They open with the password they were saved with.
- Saving from an old tab replaces `ivault-vault.txt` with older contents. The newer version is still a dated copy: restore it.
- A malicious shortcut you download can read, replace or delete these files, or show a page that imitates iVault. Remove ones you do not trust, and export a backup to somewhere else now and then.
- An altered or older vault file may show only as **wrong password**, or open normally. Check "Vault last saved", and try a dated copy.
- A stolen copy of your vault is only as safe as your master password. Safari history may keep the whole address (app and encrypted vault).
- A changed or replaced shortcut can do anything. Built by hand, the hash check protects the app file only while the shortcut is untouched.

## Fallback, only if the vault never arrives (the `#` part is lost)
Set `HANDOFF = 'append'` in `scripts/build.mjs`, rebuild, copy the file and hash again. A changed vault file can then add page content.
In "iVault" action 5, leave out the `#`. In "iVault Save", add after action 3 the two below, then save **Block64** instead of **CopiedText** in 4 and 5.
3a. **Text**: type `<script type="application/json">`, insert **CopiedText**, type `</script>`. No spaces or new lines. Name the result **Block**.
3b. **Base64 Encode**: **Block**, Line Breaks **None**. Name the result **Block64**.
