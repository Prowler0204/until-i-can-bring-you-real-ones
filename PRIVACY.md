# Privacy

The public website contains **no personal content**: no name, letter, photographs or dates. It greets "you" and shows a clearly marked placeholder letter.

## Where things live
- **Bouquets, letters, memories, photos and renders** are kept in this browser's IndexedDB on this device only.
- **Preferences** (theme, quality and similar) are kept in one localStorage entry.
- **Nothing is sent to any server.** There are no analytics, ads, trackers, fonts from CDNs, or third-party requests. The Content Security Policy enforces `connect-src 'self'`.

## Honest limits
- Browser data belongs to one browser profile and one site origin. It doesn't sync to other devices.
- Clearing site data removes everything. A **backup file** (Preferences → Keeping things safe) is the only way back.
- Anyone using the same browser profile can see what's stored. The site has no password screen, because a front-end-only password would not be real security.
- "Ask the browser to keep my data" requests persistent storage. The browser may decline.

## Sharing
- **Share links** carry the bouquet inside the URL fragment (`#/gift/…`). Fragments aren't sent to the web server, but **anyone who has the link can decode it**. The card text and hidden messages are left out unless the sender ticks them, and photographs are never included.
- **Gift files** (`.bouquet`) can include the card, messages and photographs, and can be **sealed** with a passphrase (PBKDF2-SHA-256, 600,000 iterations, then AES-256-GCM through the browser's Web Crypto). Send the passphrase separately.
- **Imports** of every kind (links, gift files, backups, private packs) are size-limited and rebuilt field by field. Images are re-decoded, and text is rendered as text, never as HTML.
- Imported photos are re-encoded, which removes EXIF metadata such as GPS location.

## Service worker
It caches only same-origin public build files for offline use. Private data is never fetched over the network, so it can't end up in caches.
