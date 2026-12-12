# FET website

Online questionnaires for the FET temperament research project (McMaster University, HiREB project 18060).
Static pages on GitHub Pages; answers are written to a Google Sheet through a Google Apps Script web app.

Live site: https://parvareshmahan10-oss.github.io/fet-website/

## What a participant goes through

| Step | Page | What it does |
|---|---|---|
| Home | `index.html` | Shows the three parts, locks Part 2 and 3 until the previous part is done, offers "continue" |
| Consent | `consent.html` | Consent letter, language choice, "I agree" / "I do not agree". Part 1 does not open without it; nothing is stored or sent before |
| Part 1 | `participant-info.html` | Background questions, 10-character nickname, "continue on another device" |
| Part 2 | `stq77-form.html` | STQ-77, 77 items, answers 1–4 |
| Part 3 | `sep-stq-form.html` | SEP-STQ, 144 items, answers 1–10 |
| Results | `results.html` | The participant's 12 STQ-77 scale scores, PDF / Excel download |
| Learn more | `background.html` | Background reading |

Languages: English, Persian, Arabic, Russian (Persian and Arabic are right-to-left). The consent letter itself is in English only.

"Exit and clear survey" is at the top of Part 1, Part 2 and Part 3. It deletes the participant's row in the sheet and everything stored in the browser. It is available until Part 3 is submitted.

## Files

- `fet-common.js` — **settings and shared code for every page.** The Apps Script address, `DEV_MODE` and the consent version are set here and nowhere else. Also: light/dark theme, anonymous device ID, the two ways of sending data to the server, saving progress to the server, the consent record, the "Exit and clear survey" button.
- `tools/check.js` — self-check, see below.
- `tools/test/` — tests: `backend-test.js` (Apps Script logic alone) and `e2e.py` (a browser walks through the whole study against a local copy of the Apps Script).
- `Code_v9.gs` — the Apps Script (server side). **Keep it out of this public repository:** it contains the ID of the Google Sheet. It lives only in the local project folder.

## Settings (`fet-common.js`)

- `GOOGLE_SCRIPT_URL` — address of the Apps Script web app. Changes only if a *new deployment* is created.
- `DEV_MODE` — `true` while testing (STQ-77 questions can be passed without answering). **Set to `false` before real participants take part.**
- `CONSENT_VERSION` — label of the consent text on `consent.html`; it is written to the sheet with every participant. Change it whenever the text changes.
- `CONSENT_IS_DRAFT` — `true` shows a "draft, not approved" notice on the consent page. **Set to `false` only when the approved text is in place.**

## Before every upload

```
node tools/check.js
```

It checks: JavaScript syntax of every page, that settings exist only in `fet-common.js`, that every text exists in all four languages, the number and order of questionnaire items per language, links between pages, that Part 1 waits for consent, that every survey page has the exit button, that the old name/address/phone fields have not come back, and that the STQ-77 scoring key on the results page matches the Apps Script.
`✗` lines must be fixed before uploading; `!` lines are warnings.

## Publishing

Order matters when both changed: **Apps Script first, website second.**

1. Apps Script (only when `Code_vN.gs` changed): paste the code into the Apps Script editor, save, then **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy**. Do not use "New deployment": it changes the address, and then `GOOGLE_SCRIPT_URL` must be updated too. Opening the web app address in a browser shows the deployed version (`FET Script v9 — OK`).
2. Website: upload the changed files to GitHub (Add file → Upload files → Commit). GitHub Pages updates in 1–2 minutes.

## Data

One row per participant in the sheet `FET_Responses`, found by participant ID (`FET-YYYYMMDD-XXXX`): consent (time, text version, language), Part 1 answers, 77 STQ-77 answers with the 13 scale scores, 144 SEP-STQ answers, timestamps and durations. No names, e-mail addresses or IP addresses are collected. Coded fields are stored as numbers.

A row is only created when the request carries a consent record. A withdrawal deletes the row; the sheet `FET_Withdrawals` keeps one line per withdrawal with the date, how far the person got (`part1` / `stq` / `sep`) and the language — no ID and no answers.

## Consent text: draft, and how it differs from the approved letter

The text on `consent.html` is the approved Consent Form, **Version 4 (3 March 2026)**, changed only where that letter describes LimeSurvey and SONA, which this website does not use. These changes have **not** been approved by HiREB:

| Section | Approved Version 4 | On the website |
|---|---|---|
| Investigators | Lists the student investigators and their e-mail addresses | Principal investigator only (the page is public) |
| Procedures | Continue later with the "Resume Later" button | Continue later, on the same or another device, with the nickname and date of birth |
| Risks | Data are encrypted on the LimeSurvey McMaster secure server | Answers are stored in a Google Sheets file with restricted access that only the research team can open |
| Confidentiality | LimeSurvey assigns a random 10-digit ID; automatic course credit on SONA; encryption | Participant ID created by the website plus a nickname chosen by the participant; date of birth is asked and used to continue later; no e-mail or phone number, IP addresses not stored with the answers. SONA sentences removed |
| Consent statement 4 | "by clicking “Next”" | "by clicking “I agree”" |

Everything else is word for word. A newer approved version (Version 7, 17 August 2026) exists and should replace this text once it is available.

## Open items (December 2026)

- Consent text is a draft (see above). The consent letter exists in English only.
- Debriefing / re-consent page at the end is still missing.
- Russian SEP-STQ has 143 items instead of 144 (item 103 is missing, item 101 differs from the English). Waiting for the correct wording. Until then Russian answers from item 103 on are shifted by one column.
- Answers may be skipped under the protocol: replace silent skipping with an explicit Skip option.
- Final submissions do not wait for the server's confirmation.
- Durations include breaks; time per item is not recorded.
- Several points depend on the ethics protocol (data storage platform, date of birth, languages, exclusion criteria, what is shown before the test).
- New page texts in Arabic and Russian (exit button and dialog, consent page buttons) have not been checked by a native speaker.
- `LABELS` in `participant-info.html` still has texts for fields that are not in the form (past surgeries, current medication, birth order, sibling age difference, parents' profession).
