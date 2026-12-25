# iVault design direction

## 1. Concept
iVault is your own safe-deposit box: cool enamelled steel, quiet and exact, with one piece of brass.
The memorable idea is the **nameplate**, the screwed-on brass label holder on a box door, which names the vault, the open item and the app icon.
Everything else is plain native iOS, so secrets are the most legible thing on any screen.

Nameplate: fill `plate`, radius 6, 1px `plate-line` border, a second 1px `plate-line` rect inset 3px, one 6px screw circle with a 45° slot at each end (10px from the edge). Text `plate-text`, 600, centred, one line with ellipsis, 36px side padding. No gradient, texture or bevel. Used **only** on: setup welcome, lock screen, item detail header, app icon. Never on rows, buttons or tabs.
App icon: 180x180 PNG, background #23272A, centred 132x60 nameplate (#E6D3A3, lines #8C6D24) with a keyhole (#2E2204) between the screws. No text.

## 2. Colour tokens
CSS variables on `:root`; dark via `prefers-color-scheme` and `[data-theme=dark|light]` override. Ratios are WCAG, computed with node, listed as on bg / surface / surface-2 / pressed.

| Token | Light | Ratios | Dark | Ratios |
|---|---|---|---|---|
| bg | #F1F2F1 | | #0F1011 | |
| surface (groups, sheets) | #FFFFFF | | #1A1C1D | |
| surface-2 (fields, chips) | #E7E9E8 | | #252829 | |
| pressed | #DCDFDE | | #303435 | |
| text | #17191A | 15.72 / 17.64 / 14.46 / 13.15 | #F0F1F0 | 16.82 / 15.11 / 13.11 / 11.12 |
| text-2 | #484E51 | 7.53 / 8.45 / 6.93 / 6.30 | #BFC4C5 | 10.81 / 9.71 / 8.43 / 7.14 |
| text-3 (placeholder, meta) | #5B6265 | 5.54 / 6.21 / 5.09 / 4.63 | #9BA2A4 | 7.34 / 6.60 / 5.73 / 4.85 |
| accent (brass) | #735410 | 6.23 / 6.99 / 5.73 / 5.21 | #D8B465 | 9.65 / 8.66 / 7.52 / 6.38 |
| danger | #B3261E | 5.82 / 6.54 / 5.36 / 4.87 | #FF8F85 | 8.63 / 7.75 / 6.73 / 5.71 |
| success | #1C6B43 | 5.79 / 6.49 / 5.33 / 4.84 | #74CF9B | 10.11 / 9.07 / 7.88 / 6.68 |
| warning | #8A4B00 | 6.06 / 6.80 / 5.58 / 5.07 | #F0B45C | 10.33 / 9.28 / 8.05 / 6.83 |
| digit | #1A5A9C | 6.27 / 7.03 / 5.77 / 5.24 | #8CBCF5 | 9.64 / 8.66 / 7.51 / 6.37 |
| symbol | #A23B12 | 5.90 / 6.62 / 5.43 / 4.94 | #F5A077 | 9.23 / 8.29 / 7.20 / 6.10 |

| Token | Light | Dark | Ratio light / dark |
|---|---|---|---|
| accent-fill, on-accent | #735410, #FFFFFF | #D8B465, #1F1700 | 6.99 / 9.01 |
| accent-press | #5C430C | #C29F52 | on-accent 9.28 / 7.09 |
| on-danger (on danger fill) | #FFFFFF | #2B0502 | 6.54 / 8.46 |
| danger-tint | #FBEAE8 | #35191A | text 15.15 / 14.21, danger 5.61 / 7.29 |
| warning-tint | #FBEFDD | #322512 | text 15.53 / 13.16, warning 5.99 / 8.08 |
| plate, plate-text | #E6D3A3, #2E2204 | #4A3D1C, #F6E7BC | 10.55 / 8.64 |
| plate-line (decor) | #8C6D24 | #B8964A | n/a |
| hairline (decor) | #D8DBDA | #2E3233 | n/a |
| control-line (input borders) | #7C8386 | #72797C | min 3.16 / 3.35 (non-text, needs 3:1) |

Scrim: rgba(0,0,0,.40) light, rgba(0,0,0,.60) dark. Brass means "you can act" (links, primary button, active tab, filled star). Never use it for decoration outside the nameplate. Item types get no colours. No gradients, glows or blur.

## 3. Type
`font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif`. Mono: `ui-monospace, "SF Mono", Menlo, monospace`. Sizes in rem (16px root). Sentence case only. No letter-spacing changes.

| Role | Size/line | Weight | Use |
|---|---|---|---|
| Large title | 34/41 | 700 | tab screen titles |
| Title | 22/28 | 700 | sheet and setup headings, plate text on lock |
| Headline | 17/22 | 600 | nav bar title, buttons, plate text on detail |
| Body | 17/22 | 400 | rows, inputs, values |
| Secret | 19/26 | 500 mono | passwords, numbers, PINs |
| Sub | 15/20 | 400 | row subtitle, chips |
| Foot | 13/18 | 400 | field labels, help, errors, section headers (600) |
| Tab | 11/13 | 500 | tab labels only |

Inputs are never under 16px (stops iOS zoom). `font-variant-numeric: tabular-nums` on all counts and dates.

## 4. Space, shape, elevation
- 4px grid: 4, 8, 12, 16, 20, 24, 32, 48. Screen side margin 16. Between groups 24. Group header to group 8.
- Radius: plate 6, icon tile 8, inputs and buttons 12, list group 12, sheet top 16, chips 18 (36px tall).
- Targets at least 44x44. Rows min 56 (two lines 60). Buttons 50 tall, full width. Adjacent targets 8 apart.
- Elevation: none on cards (surface on bg is enough; dividers 1px hairline inset to the text column). Sheets: `0 -4px 24px rgba(0,0,0,.14)` over scrim. Toast: `0 4px 12px rgba(0,0,0,.18)`.
- Safe areas: `viewport-fit=cover`; top bar padding `env(safe-area-inset-top)`; tab bar, sheet footer and toast add `env(safe-area-inset-bottom)`. Use `100dvh`. Never disable zoom.

## 5. Icons
Inline SVG only. `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, round caps and joins, 2px inner padding, on whole or half pixels. Rendered 22px in rows and bars, 24px in tabs. One colour from the text role; the only filled icon is an active favourite star. Decorative icons `aria-hidden="true"`; icon-only buttons need `aria-label`.
Set: login (key), bank (columned building), card (rectangle with stripe), safe (square door, round dial, two feet), note (page with 3 lines), contact (head and shoulders), vault tab (box door with keyhole), generator (two arrows in a cycle), check (shield with tick), settings (three sliders), plus, search, star, eye, eye-off, copy, edit, trash, chevron, close, lock, external link, warning triangle.
Row tile: 36x36, radius 8, `surface-2`, type icon in `text-2`.

## 6. Shell and navigation
- Bottom tab bar, 49px + safe area, `surface`, top hairline: **Vault, Generator, Security, Settings**. Active `accent`, inactive `text-3`. Hidden on setup, lock and while a sheet is open.
- Large title at 16px left, 52px row. On scroll past it, a 44px bar (`bg`, bottom hairline) shows the Headline title centred.
- Detail is a push screen: back button "Vault" (chevron) top left, star and "Edit" top right. Tab bar stays.
- Sheets (type picker, add, edit, confirmations): from bottom, max height `100dvh - safe top - 8px`, header row 56px with "Cancel" left, title centre, primary text action right; body scrolls. Close by Cancel, scrim tap or Escape; a dirty form asks first. Trap focus, return it to the opener.

## 7. Screens

**Setup** (no tabs, single column, 24px side padding), two steps.
1. Plate 240x72 "iVault" 96px below safe top; 24 below, title and body; primary button pinned at bottom. Text link below: "Restore from a backup" (opens file picker, then asks that file's password).
2. Title; "Master password" field with eye button; strength meter; "Type it again" field; warning box (`warning-tint`, radius 12, 16 padding, triangle icon); checkbox row (44px) accepting the warning; primary "Create vault". Disabled until: 12+ characters, meter at Fair or better, both match, box ticked. Unmet reason shows as Foot text above the button.
Strength meter: 4 segments, 4px tall, 4px gap, radius 2, label below. Score from estimated bits = length x log2(pool), pool = 26 lower, 26 upper, 10 digits, 33 symbols; halve the bits for a single word plus digits, a repeated chunk, a keyboard run, or a built-in common-password list hit. Under 40 Weak (1, danger), 40-59 Fair (2, warning), 60-79 Good (3, success), 80+ Strong (4, success). Unfilled `surface-2`. Always show the word.

**Lock**: `bg`, nothing from the vault in the DOM. Plate 240x72 "iVault" at 28% of height; 32 below, password field (autofocus where iOS allows, `autocomplete="current-password"`, Return submits) with eye; 12 below, "Unlock". Keep content above the keyboard using `visualViewport`. Wrong: field border `danger` 2px, message under field (`role="alert"`), select all the text. After 5 wrong tries the button disables for 30s with a countdown. While deriving the key: button reads "Unlocking" with a 16px spinner. No "forgot password"; a Foot link "Erase and start again" sits at the bottom and opens the erase sheet.

**Vault**: title "Vault", "+" button top right. Search field (44px, `surface-2`, search icon, clear button; matches title, username, site, bank, issuer, tags, notes; never secret values). Below, a horizontally scrolling chip row: All, Logins, Cards, Banks, Codes, Notes, Contacts (selected = `text` fill, `bg` label). Then group "Favourites" (only if any, only on All with no search) and group "All items" A-Z. Favourites also appear in All items. Row: tile, 12 gap, title (Body) over subtitle (Sub `text-2`), trailing 44px copy button on logins (password), cards (number), codes (combination); otherwise chevron. Subtitle: login username, else site; bank name + "•••• 1234"; card issuer + "•••• 1234"; code location; note "Note" (never note text); contact first phone or email.

**Detail**: plate (full width minus 32, 56 tall) holding the item title; type name and "Edited 3 Oct 2026" centred Foot `text-3` below. Then groups of fields; empty fields are omitted. Field row: label (Foot `text-2`) above value; trailing buttons 44px (eye, copy). Then "Custom fields", "Tags" (static chips), "Notes", and a text button "Delete item" (`danger`).
- Login: Username, Password · Website (opens in browser, external icon; only http/https) · Notes.
- Bank: Bank, Account holder · Account number, Routing number, IBAN, SWIFT/BIC, PIN · Online username, Online password · Phone (tel:) · Notes.
- Card: a flat card face first (ratio 1.586, `surface`, 1px control-line, radius 12, 20 padding): issuer top left, masked grouped number middle, holder bottom left, expiry bottom right; no logos, no fake chip. Then Card number, Expiry, CVV, PIN, Cardholder · Issuer, Phone · Notes.
- Safe / code: Name, Location · Combination (Secret 28/36, centred, groups split at spaces and dashes) · Notes.
- Secure note: Note body in one group, Body text, preserves line breaks, hidden behind "Show note" button.
- Contact: Name · Phones (one row each, tel:) · Emails (mailto:) · Street address · Location (value plus "Open in Maps" linking `https://maps.apple.com/?q=<encoded>`; Foot "Leaves iVault and sends this address to Apple Maps") · Notes.

**Type picker** (sheet "New item"): six 60px rows, tile + name + one-line description. Selecting swaps the same sheet to the form.

**Add/Edit** (sheet, "Save" right): first field "Title" (required), then the fields in detail order, grouped as above. Label always above input; input 48px, `surface`, control-line border; placeholder only as format example. Secret inputs have eye, and password fields have "Generate" (opens generator sheet with "Use this password"). Keyboards: `inputmode="numeric"` for numbers, PIN, CVV, expiry; `tel`, `email`, `url` types. Secrets and usernames: `autocapitalize="off" autocorrect="off" spellcheck="false"`. Card number formats as typed; expiry auto-inserts "/". Phones and emails: repeatable rows with remove button and "Add phone" / "Add email". "Add field": label, value, "Hide value" switch. Tags: text input, Return or comma adds a removable chip. "Favourite" switch last. Validate on blur; on Save focus the first invalid field.

**Generator** (tab, same body as the sheet): output panel (`surface`, radius 12, 20 padding, min 96, Secret 22/30, wraps anywhere) with "New one" and "Copy" buttons below. Segmented control: Random, Passphrase. Random: Length slider 8-64, default 20, with number; switches Capital letters, Lowercase, Digits, Symbols (all on; the last one on cannot be turned off), "Skip look-alikes (l 1 I O 0)". Passphrase: Words 4-10, default 6; separator - . space; Capitalise; Add a digit. Word list is a local file (7,000+ words). Strength meter and "About N bits" under the output, computed from the generator's real choices, not the typed-password estimate. Use `crypto.getRandomValues` with rejection sampling.

**Security**: title "Security". One summary sentence (Title style), no scores, rings or stat cards. Three groups with count in header: Weak passwords (score Weak or Fair), Reused (same value in 2+ login or online-bank passwords; sub-group by shared use), Not changed in a year (365+ days since that password last changed). Each row: tile, title, reason, chevron to detail. An item may appear twice. PINs and combinations are not checked. Footer note.

**Settings**: grouped rows.
- "Auto-lock": Lock after: Immediately, 1 minute (default), 5 minutes, 15 minutes. Idle and time in background both count.
- "Appearance": segmented System, Light, Dark.
- "Master password": "Change master password" (sheet: current, new, again, meter).
- "Backup": "Export encrypted backup" (share sheet / download `iVault-backup-YYYY-MM-DD.ivault`), "Import backup" (file, then its password, then "Merge" or "Replace"; merge keeps the newer copy of each item). Footer shows last backup date.
- "Lock now" (accent). "Erase vault" (danger), sheet requires typing ERASE.

## 8. Component states
| Component | Default | Pressed | Focus-visible | Disabled | Error |
|---|---|---|---|---|---|
| Primary button | accent-fill | accent-press, scale .98 | 2px `text` outline, offset 2 | surface-2 fill, text-3 label | n/a |
| Secondary button | surface-2, text | pressed | 2px accent outline | text-3 label | n/a |
| Danger button | danger fill, on-danger | brightness .9 | 2px `text` outline | surface-2, text-3 | n/a |
| Text/icon button | accent or text-2 | pressed circle/rect behind | 2px accent outline | text-3, not clickable | n/a |
| Input | surface, 1px control-line | n/a | 2px accent border | surface-2, text-3 | 2px danger border + Foot message with icon, `aria-invalid`, `aria-describedby` |
| Row | surface | pressed | 2px inset accent | text-3 | danger Foot line |
| Chip, segment | surface-2 (selected per above) | pressed | 2px accent | text-3 | n/a |
| Switch 51x31 | off control-line, on accent-fill, knob #FFF light / #17191A dark | knob widens 2px | 2px accent | 40% opacity plus helper text why | n/a |
| Tab | text-3 | text | 2px inset accent | n/a | n/a |

Empty states: centred in the content area, 48px `text-3` icon, Headline, Sub `text-2`, at most one button. No illustrations. Loading: only for key derivation, export and import; spinner inside the button, button disabled.

## 9. Motion
Easing `cubic-bezier(.32,.72,0,1)`. Animate only transform and opacity (colour changes 100ms).
| Event | Motion |
|---|---|
| Press | 100ms |
| Push / back | slide from right, 300ms |
| Sheet in / out | translateY 320ms / 240ms, scrim fades with it |
| Unlock | lock screen slides up and fades, 320ms, like a box door lifting |
| Lock | **instant**, no animation; decrypted data removed before the next paint |
| Reveal secret | crossfade 120ms |
| Toast | fade + 8px rise 200ms, stays 2.5s, `role="status"` |
| Wrong password | field shakes 6px twice, 280ms |
| Strength segment | fills 160ms |
No load entrances, loops (spinner excepted) or springs. `prefers-reduced-motion: reduce`: no slides, shake or scale; 120ms opacity fades only.

## 10. Secrets
- Masked by default as 10 bullets regardless of length (cards and accounts keep last 4). Eye reveals one value; re-mask after 30s, on leaving the screen and on lock.
- Revealed: mono; letters `text`, digits `digit`, symbols `symbol` (one span per run; set text with `textContent`, never `innerHTML`). `aria-label` on the eye: "Show password" / "Hide password".
- Long press or "Large view" button on passwords: sheet with each character in a 44px cell, its position number under it and "capital" for capitals, so colour is never the only cue.
- Grouping (display only, copy the raw digits): cards 4-4-4-4, 15-digit 4-6-5; IBAN in fours; account and routing unchanged. Group gaps via margin, not spaces.
- Tap a value or its copy button to copy. Row flashes `pressed`, copy icon becomes a tick for 1.5s, toast. Do not claim the clipboard is cleared; the app cannot guarantee it.
- On `visibilitychange` to hidden or `pagehide`, cover the screen at once with `bg` plus the plate, so the app switcher shows nothing.

## 11. Copy
No exclamation marks. Curly apostrophes. Strings are final.

**Setup**
- "Your own deposit box" / "Passwords, cards and codes, encrypted and kept on this iPhone. No account, works offline." / "Set up iVault"
- "Choose a master password" / "At least 12 characters. A few unrelated words are easy to remember and hard to guess."
- Labels: "Master password", "Type it again"; errors: "Use at least 12 characters", "Too easy to guess. Add another word", "The passwords don’t match"
- Warning: "**There is no way to recover this password.** If you forget it, nobody can open your vault or your backups. Write it down and keep it somewhere safe."
- Checkbox: "I understand it can’t be recovered" / "Create vault" / working: "Creating vault"

**Lock**: "Master password" / "Unlock" / "That password didn’t open the vault. Try again." / "Too many tries. Wait {n} seconds." / "Erase and start again"

**Vault**: "Search" / "All items" / "Favourites" / toasts "Password copied", "Card number copied", "{Field} copied", "Saved", "Item deleted"
- Empty vault: "Nothing in the box yet" / "Add a login, card or code to start." / "Add item"
- No results: "No matches for “{query}”" / "Check the spelling or clear the filter." / "Clear search"
- Empty filter: "No {type} yet" / "Add {a type}"
- Type rows: "Login: Website or app password" · "Bank account: Account numbers and online banking" · "Card: Number, expiry, CVV and PIN" · "Safe or code: Combinations and door codes" · "Secure note: Anything else in words" · "Contact: Phones, emails and address"

**Forms**: "Cancel", "Save", "Title", "Add field", "Field name", "Value", "Hide value", "Tags", "Favourite", "Generate", "Use this password"
- Errors: "Give this item a title", "Enter a month and year, like 08/29", "This card number looks mistyped. Check it, or save it as it is", "Enter a web address, like example.com"
- "Discard changes?" / "What you typed won’t be saved." / "Keep editing" / "Discard"
- "Delete “{title}”?" / "This can’t be undone. An older backup may still contain it." / "Cancel" / "Delete item"

**Generator**: "New one", "Copy", "Random", "Passphrase", "Length", "Words", "Separator", "Capitalise words", "Add a digit", "About {n} bits"

**Security**
- "{n} passwords need attention" / "No problems found" / "No passwords to check yet" (with "Add item")
- Reasons: "Easy to guess", "Used on {n} items", "Unchanged since {month year}"; empty group: "None"
- Footer: "Checked on this iPhone. iVault can’t tell whether a password has appeared in a data breach."

**Settings**
- Backup footer: "Last backup: {date}" or "No backup yet. If Safari’s data is cleared or this iPhone is lost, your vault goes with it."
- Export done: "Backup saved. It opens with your current master password."
- Import: "Enter the password for this backup" / "Merge with this vault" / "Replace this vault" / "Imported {n} items" / "This isn’t an iVault backup, or it’s damaged" / "That password doesn’t open this backup"
- Change password: "Current password", "New password", "Change password" / "Password changed. Older backups still need the old one." / "Current password is wrong"
- Erase: "Erase vault?" / "Every item on this iPhone is deleted. This can’t be undone. Backup files you saved are not touched." / "Type ERASE to confirm" / "Erase vault"

**System**: "Couldn’t save. Free up some storage, then try again." / "Couldn’t copy. Show the value and copy it by hand." / "This browser can’t encrypt data, so iVault won’t open here."

## 12. Desktop
**Centred phone-width frame**, no split view. At width 600px+: body is `bg` darkened (#E3E5E4 light, #08090A dark); app column 430px wide, height `min(100dvh - 48px, 932px)`, centred, radius 24, 1px hairline, scrolls inside. Sheets, tabs and toasts stay inside the column. Hover: rows and buttons use `pressed` under `@media (hover:hover)`. Keyboard: Tab order follows reading order, Enter opens a row, Escape closes sheet or goes back, `/` focuses search, Cmd/Ctrl+L locks.
