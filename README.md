# MedAnalytics

A web app for tracking your vitals and medications with live graphs.

## What it does

- **Profile first.** On first launch you enter a username, age and ethnicity (plus optional sex and height). These pick the right reference ranges. Several profiles can live on one device.
- **Vitals with graphs over time.** Blood pressure, heart rate, blood sugar, weight and BMI. Each section has a time-range picker (7 days to all time), stats, a history table and a graph that updates the moment you save a reading.
  - **Blood pressure** shows systolic and diastolic together, and each one on its own graph, with the AHA/ACC category bands shaded.
  - **Blood sugar** records the context (fasting, before meal, 2 h after meal, random, bedtime) and draws one line per context. mg/dL or mmol/L.
  - **BMI** is calculated from your weight readings and height, with the healthy weight range for your height.
- **Medications.** Add a medicine with dose, unit and frequency (OD, BID, TDS, QID, Q8H, Q12H, QHS, weekly, PRN) and dose times. Each scheduled dose can be marked *Taken* (time comes from the phone clock, editable) or *Not taken*, and lateness is shown. Doctors' **dose changes** are added as a new dose with a start time; the history keeps every change. The detail view shows dose over time with a marker at each change, a vital (BP, heart rate, sugar, weight, BMI) on the same time axis to see how it responded, and a 30-day adherence chart.
- **Device time.** Every entry defaults to the device's current date, time and time zone.
- **Reference ranges** (reference only, not a diagnosis), adjusted for age and ethnicity:
  - Blood pressure: AHA/ACC 2017 / 2025 categories for 13+, AAP 2017 note for children.
  - Heart rate: AHA adult 60–100 bpm; AHA PALS ranges by age for children.
  - BMI: WHO adult categories; lower WHO/NICE thresholds (23 / 27.5) for Asian, Black African/African-Caribbean and Middle Eastern backgrounds; WHO BMI-for-age note under 20.
  - Blood sugar: ADA Standards of Care 2026 / WHO thresholds, ADA hypoglycaemia levels.
- **Light and dark mode** (or follow the system).
- **Languages:** English, 中文, Español, Italiano, Français, Deutsch, Português, 日本語, हिन्दी, العربية (right-to-left).
- **Your data stays on the device** (browser local storage). Export a JSON backup or a CSV of readings, import a backup, or load sample data to try it out.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # unit tests (ranges, dose schedule, translations)
npm run build    # static site in dist/
```

The build is a static site (relative paths), so `dist/` can be hosted on GitHub Pages, Netlify, Vercel or any static host.

## Code map

- `src/reference/ranges.ts`: guideline thresholds and their sources.
- `src/store/`: data model, local storage, medication schedule logic, sample data.
- `src/components/`: pages (dashboard, vitals, medications, reference, settings) and charts (Recharts).
- `src/i18n/locales/`: one file per language. Add a language by copying `es.ts` and listing it in `src/i18n/index.tsx`.

## Logo

The logo slot is intentionally empty (`LogoSlot` in `src/components/UI.tsx`). Drop the image into `public/` and render it there.
