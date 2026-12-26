# Mercado Medical Clinic EMR v1.4.2

Changed files: pad.js, app.js, sw.js, README.md. Your records, backups and settings are not touched.

- **The drug name alone fills the prescription again.** Say or type the name and your saved dose, frequency and amount are written, in the visit's medicines, on a pad line and in "Type the whole plan". Whatever you say takes the place of the saved value.
- **More than one preparation: you choose** (KENZAR: 50 mg, 100 mg or PLUS). Also asked when you give only the generic name, or when the name sounds like one in your list.
- A strength you wrote is never changed. A strength not in your list, or directions the pad cannot read (every other day, tapering), stay exactly as typed.
- Dictated text is read: "50 milligrams", "twice a day", "for one week", several drugs in one sentence.
- A medicine from your list written in Plans without a dose is now carried to the pad.
- New medicines are added to your list when you save the prescription, with the dose you wrote: also every 6 or 8 hours, weekly, as needed, and unusual directions word for word. The message after saving names them.
- Merging a backup from another device now combines the two medicine lists. Before, the newer device's list replaced the other.
- Medicines taken every 6, 8 or 12 hours, weekly or as needed now print the number per dose (1 tab every 6 hours).
- This replaces the v1.4.0 rule that a frequency or duration you did not write stays blank.

# Mercado Medical Clinic EMR v1.4.0

**Update every device.** Older versions cannot import a backup made by v1.4.0 (they ask you to update first). Backups from older versions still open here.
New files: secure.js, clinical.js, ward.js, cf4.js, rates.js, cf4-1.jpg, cf4-2.jpg. Upload everything.

- **Clinic Pad built in, now the main pad.** Medicines from the visit are written on the pad in one tap. Strengths are never changed; a frequency, quantity or duration you did not write stays blank. Up to 40 medicines on 4 numbered pages. Repeat last Rx (continue / stop / leave out). Lab / imaging request. Generic name asked for any brand without one (RA 6675) and remembered.
- The standalone Mercado Clinic Pad is unchanged. Certificates here use 2026-E0001...; the standalone keeps the plain numbers.
- **Current medication list**, updated by each saved prescription and discharge, with a log of changes.
- **Admissions** (private patients): admit, ward rounds, one-line Seen today, discharge with medication reconciliation, follow-up in the calendar.
- **CF4** typed over the official February 2020 form. Lists what is still blank; long text goes to a continuation sheet. Print on 8.5 x 13 in at Actual size. Read it before signing. CF5 is not included (the hospital prepares it).
- **PhilHealth claims**: case rate from Circular 2024-0037, Annex A and C (medical ICD-10 codes only, no RVS), HCI and PF shares, 60-day filing countdown, status, Checked and collected. TAPAT 20% (Circular 2026-0023) is a tick box for admissions from Jan 1, 2027.
- **Labs as numbers**, trends (BP, weight, labs, eGFR by CKD-EPI 2021), photos of results (they make backups larger).
- **Drug alerts** are OFF until you review the list (Backup > Drug alerts). Not a complete interaction database. Allergy and duplicate-drug warnings are always on.
- **Encryption of the records on the device**: optional, Backup tab, separately on each device. Needs a fresh backup, your backup passphrase, and a new PIN or password of 8 or more characters. If you lose both, nobody can recover the records.

# Mercado Medical Clinic EMR v1.1.1

- The banner and PIN screen now show Hippocrates with the staff of Asclepius. Nothing else changed.

# Mercado Medical Clinic EMR v1.1.0 (MMC EMR)

New file: ui.js. The icons folder and manifest also changed: upload everything.

- New name, icon and look: icon menu, night-sky banner, light and dark mode.
- Dashboard: today's schedule, seen / still to see, follow-ups this month, next 7 days, patients past their follow-up date, recently seen, unsaved notes.
- Patient search on every page. "New visit" starts from the search.
- Patient page with an allergy bar and summary. On a wide screen the visit page keeps allergies, medications and previous visits beside the note.
- Records, backups, passphrase and PIN are unchanged. Backup files keep their ClinicEMR_ names so old and new backups work together.
- On iPhone/iPad the Home Screen keeps the old icon and name. Do not delete it to refresh them: that can erase the records on the device.

# Clinic EMR v1.0.1

- The version number is shown when the app opens (beside the name on wide screens, at the top on phones) and on the lock screen.
- Fixed: the Backup or Print page could open with "Something went wrong" if the app's files loaded slowly.
- Fixed: an update could stay stuck on the old files. The new version now appears the second time you open the app.

# Clinic EMR v1.0.0 (safety release)

New file: safety.js. Upload every file in this folder.

- Medicine hand-off: lines are no longer dropped silently. Anything with a dose that is not carried over is listed with the reason and an Add button (home medications, stop orders, lines in Others with no Tx:/Rx: heading). More than 10 medicines become extra prescription pages in the Pad (up to 40).
- Allergy check on the Print page and in the built-in pad: same drug or common drug class. Not a complete interaction database.
- Unsaved visit and preop notes are kept on the device about every 1.5 seconds and restored after a reload, a lock or leaving the page.
- Edit history on patients, visits, preops, prescriptions and certificates (last 40 changes). When two devices changed the same record, the older version is kept there.
- PIN lock (Backup tab): at opening and after 5 minutes idle. It hides the app; it does not encrypt the records on the device. Keep a device passcode on.
- Refuses future birth dates and follow-up dates before the visit.
- Claude replies that were cut off are marked INCOMPLETE. Default model claude-sonnet-5-6 (a model you already saved stays).

# Clinic EMR v0.9.0

- **Messenger reminders**: new "Messenger name or link" field on the patient. In the reminder dialog, the Messenger button copies the message and opens the chat (m.me link) or Messenger (name), where you or your secretary paste and send.
- **Send list to secretary**: on a Calendar day, one text with the day's patients (name, Messenger, time, type) and the message template, to copy or share.

# Clinic EMR v0.8.0

- **Appointment reminders**: on the Calendar day list, "Remind" (one patient) or "Remind this day's patients". Composes a short message (date, time, follow-up or appointment; no diagnosis) and opens it in your own Messages, WhatsApp or Viber to send. Rows show "reminded". Needs the patient's mobile number (PH format) and your clinic phone in Backup tab, letterhead.
- The Mercado Clinic Pad now fills a generic name (via Claude) for medicines not in its list; saving the Rx adds them to the list.

# Clinic EMR v0.7.0

- **Calendar**: the first tab is now a month grid; each day shows how many appointments and follow-ups are booked, with a monthly total. Tap a day for its list; follow-up rows show the Dx and Plans written at the last visit.
- **One-tap backup to a folder** (Chrome or Edge on Mac/Windows/Android): Backup tab, choose your iCloud Drive EMR folder once; Back up now then writes ClinicEMR_latest.emr.json (and a dated copy) with no dialog. Optional automatic backup after each change. Safari, iPad and iPhone cannot do this for web apps and keep the share sheet.

# Clinic EMR v0.6.0

- Visit boxes now end: Dx, **Differential diagnosis** (AI-suggested, own box, never used on certificates/referrals), **Plans** (therapeutics and diagnostics for the next follow-up). Medications are read from the Plans box (lines under Therapeutics/Tx/Rx) for the Mercado Clinic Pad.
- Suggest differential: button under the box. With a Claude API key it calls Claude, with name, address and phone/ID numbers removed first. Optional setting (Backup tab, Claude connection): do it automatically when you leave the Dx box (off by default, asks to confirm). Your own text in the box is never overwritten by auto.
- Claude's workup/gaps are offered separately; "Add to Plans" writes them with an AI label.

# Clinic EMR v0.5.1

- Medications written under Tx: / Rx: / Plan: in a visit (Others box) are listed on the Print page (home medications and allergy lines are skipped; edit the list) and written into the Mercado Clinic Pad Rx lines by From EMR. Dx lines go to the Pad certificate and referral.

# Clinic EMR v0.5.0

What changed from 0.4:
- **Mercado Clinic Pad is the Rx / certificate / referral issuer.** Print page → "Open in Mercado Clinic Pad ↗" copies a patient block (name, age, sex, address, Dx, follow-up, allergies) and opens the Pad. In the Pad tap **From EMR** and paste. Details pass through the clipboard only; the Pad stores none.
- The built-in print is now an offline fallback. Its certificates are numbered 2026-E0001... (device code defaults to E) so they never clash with the Pad's plain numbers (2026-0015...).
- **Claude connection (optional).** Settings → Claude connection: paste an Anthropic API key (console.anthropic.com; billed separately from claude.ai). The key stays on the device (never in backups). In a visit: Dictate → AI analysis → edit prompt → tick "I removed names and identifiers" → Ask Claude → "Use reply: Fill boxes". CSP allows only self + api.anthropic.com.
- Settings page phone-width overflow fixed.

Hosting: replace all files on GitHub Pages (new file: claude.js), then fully close and reopen the Home Screen app.

# Clinic EMR v0.4.0 (private-practice PWA)

Data stays in the browser (IndexedDB). No network calls (CSP: connect-src 'self'). Backups are AES-256-GCM encrypted in-app.

## What's new in v0.4.0: visit note, previous-visit summary, AI hand-off
- Visit boxes: CC, HPI, PMH, Others, PE, Ancillary & Laboratory, Dx (+ follow-up tick/date). Older Tx / Plans text is folded into Others.
- Previous visits: panel + option (on by default) that adds a local summary of past consultations to Others on each new visit. AI-labelled text is never carried forward.
- AI analysis...: builds a de-identified prompt (differential diagnosis, past-consultation summary, or structuring a dictation) to copy or open in Claude / Gemini; paste the reply back and Fill boxes (DDx -> Dx, labelled AI; cannot-miss / workup / gaps -> Others, labelled AI). Nothing is sent by the app. Siri/keyboard dictation works in every box.
- Save -> Rx / Cert / Referral: opens Print prefilled from that visit (working Dx only). Link to the standalone Mercado Clinic Pad on the Print page.

## v0.3.0: Print workbench (the Mercado Clinic Pad, inside the EMR)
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
No live sync, no PhilHealth eClaims/FHIR, RCRI/DASI aids not validated in Filipino patients.
Formulary doses/amounts are suggestions from the Pad's starter list; the physician verifies every line. Allergy check is a text match only.
