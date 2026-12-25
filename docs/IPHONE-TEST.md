# iPhone acceptance test (two-shortcut version)

**Sample data only.** Never type a real password, card or account. Test master passwords: `violet harbor gentle anchor`,
later `copper meadow silent lantern`. Do the steps in order.

**Stop rule:** at the first **Fail**, stop. No real data goes in until every step below is Pass on this iPhone.

Before you start: install both shortcuts as in `SHORTCUTS.md` (ready-made, or by hand with `ivault-app.txt` in iCloud Drive > Shortcuts).
There must be no `ivault-vault.txt` and no `ivault-copy` file there yet.

| # | Do | Pass when | Pass / Fail |
|---|---|---|---|
| 1 | Run "iVault". | Safari shows iVault with "If you already have a vault, stop." | |
| 2 | Set up iVault with the first test password. Add a note titled `Test one`. | The list shows it, with "Not saved to your iPhone yet". | |
| 3 | Tap **Save**. Read the alert, return to the same tab, tap **Yes**. | The alert says "Saved" and the bar goes away. The question about another tab is not asked. | |
| 4 | Open Files > iCloud Drive > Shortcuts. | `ivault-vault.txt` and one `ivault-copy-DATE-TIME.txt` exist. | |
| 5 | Close the Safari tab. Run "iVault". Enter a wrong password. | "That password didn't open the vault." Nothing opens. | |
| 6 | Enter the right password. Time it with a watch. | `Test one` is listed, within about 3 seconds. Write the seconds down. | |
| 7 | Add `Test two`, **Save**, **Yes**. Close the tab, run "iVault", unlock. | Both notes are there, and Files has **two** dated copies. | |
| 8 | Open a note, then open the app switcher. | The iVault card shows only the nameplate, no titles or contents. | |
| 9 | Add a login `Test login` with a made-up password. Tap its copy button and paste into Notes. | The made-up password is pasted. | |
| 10 | Tap **Save**, **Yes**, then add `Test three`, **Save**, **Yes**. | Each alert says "Saved"; two more dated copies appear. No question about another tab (if step 9 kept you away over half a minute it may ask once: **No, save**). | |
| 11 | Settings > **Copy encrypted backup**, paste into Notes. Then **Paste a backup**, paste it, enter the password, choose Merge. | "Nothing new to import". The pasted text is unreadable letters starting `IVAULT1.` or `{"format":"ivault"`. | |
| 12 | Copy any ordinary sentence, then run "iVault Save" yourself from Shortcuts. | Alert "Not saved". The dates and number of files in Files are unchanged. | |
| 13 | Reload the Safari tab. | "Run the iVault shortcut again". | |
| 14 | **Built by hand only** (ready-made: mark Pass, there is no app file). On the PC, copy `dist/ivault-app.txt`, add one letter at the end of the copy, and put the copy in iCloud Drive > Shortcuts under the name `ivault-app.txt` (replacing the good one). Wait for it to sync, run "iVault". | Alert "iVault app file changed", and no page opens. Then copy the good `dist/ivault-app.txt` back; "iVault" opens again. | |
| 15 | In Files, rename `ivault-vault.txt` to `ivault-aside.txt`. Run "iVault". Choose **Restore from a backup**, pick the newest `ivault-copy` file, enter the password, **Save**, **Yes**. | The first screen told you to stop and check the file. After restoring, all notes are back and `ivault-vault.txt` exists again. | |
| 16 | Close the tab, run "iVault", unlock. Settings > **Change master password** to the second test password, **OK**, **Save**, **Yes**. Close the tab, run "iVault". | The notice mentions older copies. The old password is refused; the new one opens the vault. | |
| 17 | Leave the tab, do something else for one minute, return, add `Test four`, tap **Save**. | It first asks whether you changed your vault in another tab. **No, save** then saves. | |

If step 1, 6 or 7 fails because the page never gets your vault, see "Fallback" in `SHORTCUTS.md`, then start again at step 1.

After all passes: delete `ivault-vault.txt` and every `ivault-copy` file, choose a new master password you have never used, and start again.
