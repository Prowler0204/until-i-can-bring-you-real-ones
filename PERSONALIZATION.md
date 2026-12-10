# Personalisation (private): how to give her the real thing

Personal content never goes into the code or into GitHub. It travels as a **private gift pack** file.

1. Open the site and go to `#/setup` (also linked from Preferences → "Open the pack workshop").
2. Fill in what you want. Every field is optional.
   - Her name (shown on the envelope and greeting) and how you sign.
   - Welcome lines (a different one appears on each visit).
   - **The first letter**: title, body and sign-off.
   - **The bouquet at the door.** Make it in the studio, add hidden messages to individual flowers (select a flower, then "Hidden message"), keep it, and choose it here. If you don't, it falls back to the default sunflowers.
   - Daily notes, one per line (each date shows one, stable all day).
   - Special dates: occasion, month, day and message. Enter only real dates you choose.
   - More letters, memories with photos, bouquets for later, and songs (official Spotify, Apple Music or YouTube links).
3. Choose a passphrase, then **Download the gift pack**. That creates `for-you.sealed.giftpack.json`.
4. Send the file to her privately, and tell her the passphrase separately.
5. On her device: Preferences → "Open a gift pack…" → enter the passphrase. Everything installs locally.

The workshop draft is saved in your own browser while you work. "Preview on this device" installs the pack locally so you can check it. **Never put the pack file in the project folder.** `.gitignore` blocks `*.giftpack*` and `backups/` as a safety net, and the deploy workflow fails if such files appear in `dist/`.

## Things to decide during final personalisation
- **Which version of Teenage Dirtbag?** Paste that exact link in Songs.
- Whether the **public** site may show her first name. By default it doesn't; it appears only through the private pack.
