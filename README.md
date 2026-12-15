# Clinic EMR v0.3.0 (private-practice PWA)

Data stays in the browser (IndexedDB). No network calls (CSP: connect-src 'self'). Backups are AES-256-GCM encrypted in-app.

## What's new in v0.3.0: Print workbench (the Mercado Clinic Pad, inside the EMR)
Print tab (or "Rx / Cert / Referral" on a patient): tick Prescription / Medical Certificate / Referral, pick the patient (or leave blank for a walk-in),
type on the A5 pads, tap Save PDF -> one A5 PDF of the ticked pages. Name, age, sex, address and date are typed once.
- Rx: brand/generic search from your formulary, `od/bid/tid/hs/14d` shortcuts, "Type the whole plan", usual-medication tiles, follow-up chips, allergy text check.
- Certificate / referral: Dx lines and date seen prefilled from the latest visit; physician selector; Full pad or Pre-printed stock mode with print shifts.
- Saved to the patient's file (Rx, certificate, referral). "Copy to Print" on an old Rx/certificate reloads it for a new visit.
- PDF file names carry no patient details. Walk-in certificates store only the control number.
- Certificate control numbers continue from 2026-0015 on the main device. On every other device set a one-letter device code (Backup tab) -> 2026-B0001, so numbers never clash after a merge.
- Letterhead, PRC/PTR, supply (30/60/90 d), print shifts, formulary additions: Backup tab -> "Print pad".

## Install (needs HTTPS for Home Screen install + offline)
Upload this folder's contents to any static host (GitHub Pages, Netlify, Cloudflare Pages). The files contain no patient data.
Open the URL in Safari on iPad/iPhone -> Share -> Add to Home Screen. On Mac: Safari -> File -> Add to Dock (macOS Sonoma+).
To update: replace the files (now including pad.js) and bump CACHE in sw.js.

## Daily use
- Back up now (top banner / Backup tab): iPad/iPhone opens the share sheet -> Save to Files -> iCloud Drive/ClinicEMR.
- Other device: Backup -> Import backup -> pick newest file -> passphrase -> Merge (newest edit per record wins).

## Limits
No app lock (rely on device passcode + disk encryption), no live sync, no PhilHealth eClaims/FHIR, RCRI/DASI aids not validated in Filipino patients.
Formulary doses/amounts are suggestions from the Pad's starter list; the physician verifies every line. Allergy check is a text match only.
