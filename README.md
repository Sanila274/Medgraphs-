# MedAnalytics

A web app for tracking your vitals and medications with live graphs.

## What it does

- **About & how to use.** A separate page (menu, the ⓘ button in the top bar, or the link on the dashboard) explains why the app exists, what it can do, and gives a 12-step tutorial with links straight to each page. The same link works on phone, tablet and computer; the layout adapts, so there is no desktop/mobile switch.
- **Profile first.** On first launch you enter a username, age and ethnicity (plus optional sex and height). These pick the right reference ranges. Several profiles can live on one device.
- **Vitals with graphs over time.** Blood pressure, heart rate, pulse rate, blood sugar, weight and BMI. Each section has a time-range picker (7 days to all time), stats, a history table and a graph that updates the moment you save a reading.
  - **Blood pressure** shows systolic and diastolic together, and each one on its own graph, with the AHA/ACC category bands shaded.
  - **Blood sugar** records the context (fasting, before meal, 2 h after meal, random, bedtime) and draws one line per context. mg/dL or mmol/L.
  - **Weight & BMI** are one section. BMI is calculated automatically from every weight you enter (the weight form shows it live, and asks for your height once if it is missing), with its own chart and the healthy weight range for your height.
  - **Pulse rate** is its own section, apart from heart rate: record where it was taken (wrist, neck, oximeter, BP monitor, smartwatch) and whether the rhythm was regular or irregular. It uses the same AHA/PALS resting ranges and appears in the analysis and past records.
- **Medications.** Add a medicine with dose, unit and frequency (OD, BID, TDS, QID, Q8H, Q12H, QHS, weekly, PRN) and dose times. Each scheduled dose can be marked *Taken* (time comes from the phone clock, editable) or *Not taken*, and lateness is shown. Doctors' **dose changes** are added as a new dose with a start time; the history keeps every change. The detail view shows dose over time with a marker at each change, a vital (BP, heart rate, sugar, weight, BMI) on the same time axis to see how it responded, and a 30-day adherence chart.
- **More measurements.** Oxygen saturation (SpO2), temperature (°C/°F, with where it was taken), lab results (cholesterol panel and HbA1c), and a symptoms & mood diary with a list of the most frequent symptoms. Each has graphs, reference ranges with sources (WHO/BTS, NHS, NCEP ATP III, ADA), past records, CSV import/export and analysis.
- **Lab tests.** About 150 non-imaging tests in 17 groups: complete blood count, urine (UFR), thyroid, liver, kidney, electrolytes, lipids, diabetes, iron and vitamins, inflammation, heart, clotting, pancreas, hormones, immunology and rheumatology (RF, ASO, ANA, anti-CCP…), serology (HBsAg, HIV, dengue…) and tumour markers. Search by name or abbreviation in any app language, or pick from a group. Each test has a default unit that can be switched (with conversion), an adult reference range with its source (ABIM, KDIGO, MedlinePlus), a graph, history and analysis. A range printed on your own report takes priority. Glucose, HbA1c and cholesterol are saved in their own sections.
- **Scan a report.** Take a photo of a printed lab report: it is read on the device with the free, open-source Tesseract OCR engine (no upload, no account). The app suggests each test, value, unit and printed range and shows them for review; nothing is saved until you confirm. Printed reports in the 10 app languages work best; handwriting is not reliable.
- **Medicines started in the past.** Adding a medicine with an earlier start date can mark every dose since then as taken in one step; a dose calendar on each medicine then lets you tap any dose to switch it between taken, not taken and not recorded.
- **Reminders.** Notifications when a dose is due and daily reminders to take a reading. They work while the app is open or in the background; a web app with no server can't wake a fully closed phone. On iPhone/iPad, notifications need the app added to the Home Screen (iOS 16.4+).
- **Install and offline.** MedAnalytics is a PWA: add it to the home screen and it works offline. Pages are always fetched fresh when online, and an open app shows a "new version" banner after an update.
- **Privacy lock.** Optional PIN (PBKDF2-hashed) with Face ID / Touch ID / fingerprint through WebAuthn where the device supports it. It is a screen lock for this device; the stored data is not encrypted.
- **Device time.** Every entry defaults to the device's current date, time and time zone.
- **Reference ranges** (reference only, not a diagnosis), adjusted for age and ethnicity:
  - Blood pressure: AHA/ACC 2017 / 2025 categories for 13+, AAP 2017 note for children.
  - Heart rate: AHA adult 60–100 bpm; AHA PALS ranges by age for children.
  - BMI: WHO adult categories; lower WHO/NICE thresholds (23 / 27.5) for Asian, Black African/African-Caribbean and Middle Eastern backgrounds; WHO BMI-for-age note under 20.
  - Blood sugar: ADA Standards of Care 2026 / WHO thresholds, ADA hypoglycaemia levels.
- **Light and dark mode** (or follow the system).
- **Languages:** English, 中文, Español, Italiano, Français, Deutsch, Português, 日本語, हिन्दी, العربية (right-to-left).
- **Family members.** Add several people and switch between them from the person menu in the top bar. Each person has their own readings, medicines and reference ranges.
- **Past records.** The *Past records* page adds older readings (with "Save & add another"), medicines you already stopped, a block of past doses (all taken or all missed over a date range), or a CSV of readings.
- **Where each range comes from.** Every reference card shows the standard, the age group it applies to (with this person's age) and the population it was set for (ethnicity-aware for BMI), with links to the sources.
- **Analysis and statistical report.** Every measurement can be analysed: all vitals, blood sugar and HbA1c, lipids, every lab test (word results such as negative/positive or dipstick 1+ are plotted as an ordered score; urine colour is the only exception), mood, symptom severity, number of symptoms and each symptom (yes/no). The picker has a search box and collapsible groups that show how many readings each item has. The report summarises each chosen measurement and correlates every pair of them (daily averages, Pearson r), and it works with or without medicines. Pick one or more measurements and one or more medicines and plot them together (one panel each on a shared time axis, or one chart as % change). The statistical report compares readings before and after each start or dose change (Welch t-test, 95% CI, Cohen's d), checks dose against readings (Pearson r), lists other medicine changes in the same window, and can be printed or downloaded. A note at the top of the section and of the report says it is statistics only and must be reviewed, and conclusions drawn, by a qualified professional.
- **Your data stays on the device** (browser local storage). Export a JSON backup or a CSV of readings, import a backup, or load sample data to try it out.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (ranges, dose schedule, translations)
npm run build    # static site in dist/
```

The build is a static site (relative paths). Every push to `main` deploys it to GitHub Pages through `.github/workflows/deploy.yml` (live at https://sanila274.github.io/Medgraphs-/ once Pages is set to "GitHub Actions" in the repo settings).

## Code map

- `src/reference/ranges.ts`: guideline thresholds and their sources.
- `src/reference/labs.ts`: lab test catalog (names in every language, units, ranges).
- `src/ocr/parse.ts`: turns text read from a report photo into suggested results. OCR files are copied to `public/ocr` by `scripts/copy-ocr.mjs` before `dev` and `build`.
- `src/store/`: data model, local storage, medication schedule logic, sample data.
- `src/analysis/`: statistics (`stats.ts`) and the drug × measurement report (`report.ts`).
- `src/components/`: pages (dashboard, vitals, medications, analysis, past records, reference, settings) and charts (Recharts).
- `src/i18n/locales/`: one file per language. Add a language by copying `es.ts` and listing it in `src/i18n/index.tsx`.

## Logo

`public/logo.svg`: an ECG trace over a bell-curve graph with a pill at the bottom left. Every page shows "MedAnalytics · by Sanila.N.K." at the bottom centre.
