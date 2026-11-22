# Clinic EMR v0.1.0 (private-practice PWA)

Data stays in the browser (IndexedDB). No network calls (CSP: connect-src 'self'). Backups are AES-256-GCM encrypted in-app.

## Install (needs HTTPS for Home Screen install + offline)
Upload this folder's contents to any static host (GitHub Pages, Netlify, Cloudflare Pages). The files contain no patient data.
Open the URL in Safari on iPad/iPhone -> Share -> Add to Home Screen. On Mac: Safari -> File -> Add to Dock (macOS Sonoma+).
To update: replace the files and bump CACHE in sw.js.

## Daily use
- Back up now (top banner / Backup tab): iPad/iPhone opens the share sheet -> Save to Files -> iCloud Drive/ClinicEMR.
- Other device: Backup -> Import backup -> pick newest file -> passphrase -> Merge (newest edit per record wins).

## Limits (v0.1)
No app lock (rely on device passcode + disk encryption), no live sync, no PhilHealth eClaims/FHIR, RCRI/DASI aids not validated in Filipino patients.
