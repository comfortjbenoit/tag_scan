TagScan - continuous shelf-tag barcode scanner (PWA)

DEPLOY (Cloudflare Pages)
1. Cloudflare dashboard > Workers & Pages > Create > Pages > Upload assets.
2. Drag in every file from this folder (keep them together, no subfolder).
3. Open the https://<project>.pages.dev link in Safari on the iPhone.
4. Share > Add to Home Screen. Launch it from the icon from now on.
   (Home Screen apps keep their data; plain Safari tabs can lose
   it after ~7 days unused.)
If you put it behind Cloudflare Access, open it once online each
day so the Access sign-in stays fresh. Scanning works offline.

USE
- Reads MSI Plessey shelf tags (yellow regular + TPR tags). The barcode
  holds the item code + a Mod 10 check digit (149-518 -> 1495183); the
  check digit is verified, then dropped. Misreads fail the check and are
  ignored. Product UPC/EAN/Code 128 reading is off by default (Settings).
- Start scanning, lay the red line across the barcode. It saves on
  two matching reads, beeps, and waits for the next tag.
- Same tag twice = skipped with an "Add again" button (Settings to change).
- Label field stamps every following scan (Aisle 7, Backstock, etc.).
- Export = iOS share sheet > Save to Files / Mail / AirDrop. CSV columns:
  #, Code (149518), Scanned (1495183, raw w/ check digit), Format,
  Label, Date, Time.

UPDATING
Change files, bump VERSION in sw.js, re-upload. App picks it up on next
launch while online.
