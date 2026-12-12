import { describe, expect, it } from 'vitest';
import { createVault, openWithPin, seal, openWithSecret, addBioWrap } from '../store/vault';
import { makeBackup, readBackup, mergeStates } from '../store/backup';
import { dailySeries, recentDailyAverage, weeklyActiveMinutes } from '../store/lifestyle';
import { trendNotes } from '../insights/trends';
import { supply } from '../store/refill';
import { buildIcs } from '../utils/ics';
import { AppleParser, appleDate, parseGoogleFitCsv, parseSamsungCsv, importHealthFiles, withoutDuplicates } from '../import/health';
import { listZip, entryText } from '../import/zip';
import { suggestNextDose } from '../reference/vaccines';
import type { AppState, Medication, Reading, UserData } from '../store/types';

const day = (n: number, h = 9) => {
  const d = new Date(2026, 11, 12, h, 0, 0);
  d.setDate(d.getDate() - n);
  return d.toISOString();
};
const NOW = new Date(2026, 11, 12, 18, 0, 0);
let id = 0;
const r = (x: Record<string, unknown>): Reading => ({ ...x, id: `r${id++}` }) as Reading;

const baseUser = (readings: Reading[] = [], extra: Partial<UserData> = {}): UserData => ({
  profile: { id: 'p1', username: 'Amma', age: 62, ethnicity: 'southAsian', sex: 'female', heightCm: 160, createdAt: day(400) },
  readings,
  medications: [],
  doseLogs: [],
  ...extra,
});
const state = (u: UserData): AppState => ({
  version: 1,
  settings: { theme: 'light', language: 'en', weightUnit: 'kg', heightUnit: 'cm', glucoseUnit: 'mgdl', tempUnit: 'c', reminders: { doses: false, readings: [] }, lock: { autoLockMin: 1, pinHash: 'x', salt: 'y' } },
  activeUserId: u.profile.id,
  users: { [u.profile.id]: u },
});

describe('encryption with the PIN', () => {
  it('round-trips and rejects a wrong PIN', async () => {
    const s = state(baseUser([r({ kind: 'weight', kg: 70, takenAt: day(1) })]));
    const v = await createVault('2468', 1000);
    const file = await seal(s, v);
    expect(JSON.stringify(file)).not.toContain('Amma');
    expect(file.pub.people).toBe(1);
    const back = await openWithPin(file, '2468');
    expect(back.state.users.p1.profile.username).toBe('Amma');
    await expect(openWithPin(file, '1111')).rejects.toBeTruthy();
  });
  it('opens with a Face ID (PRF) secret too', async () => {
    const s = state(baseUser());
    let v = await createVault('2468', 1000);
    const secret = crypto.getRandomValues(new Uint8Array(32));
    v = await addBioWrap(v, secret, crypto.getRandomValues(new Uint8Array(32)));
    const file = await seal(s, v);
    expect((await openWithSecret(file, secret)).state.users.p1.profile.username).toBe('Amma');
    await expect(openWithSecret(file, crypto.getRandomValues(new Uint8Array(32)))).rejects.toBeTruthy();
  });
});

describe('backup file', () => {
  it('never contains the PIN and can be password protected', async () => {
    const s = state(baseUser());
    const plain = await makeBackup(s);
    expect(plain).not.toContain('pinHash');
    const res = await readBackup(plain);
    expect(res.ok && 'state' in res && res.state.users.p1.profile.username).toBe('Amma');
    const locked = await makeBackup(s, 'secret-pw');
    expect(locked).not.toContain('Amma');
    expect(await readBackup(locked)).toEqual({ ok: false, reason: 'needPassword' });
    expect(await readBackup(locked, 'nope')).toEqual({ ok: false, reason: 'wrongPassword' });
    const ok = await readBackup(locked, 'secret-pw');
    expect(ok.ok).toBe(true);
  });
  it('merges people', () => {
    const a = state(baseUser());
    const other = { ...baseUser(), profile: { ...baseUser().profile, id: 'p2', username: 'Appa' } };
    const m = mergeStates(a, { ...a, users: { p2: other } });
    expect(Object.keys(m.users).sort()).toEqual(['p1', 'p2']);
  });
});

describe('food, activity and sleep', () => {
  const rs = [
    r({ kind: 'activity', activity: 'steps', steps: 6000, takenAt: day(1, 12) }),
    r({ kind: 'activity', activity: 'walk', minutes: 30, steps: 3500, intensity: 'moderate', takenAt: day(1, 7) }),
    r({ kind: 'activity', activity: 'run', minutes: 20, intensity: 'vigorous', takenAt: day(2, 7) }),
    r({ kind: 'sleep', hours: 6.5, takenAt: day(1, 7) }),
    r({ kind: 'sleep', hours: 7.5, takenAt: day(2, 7) }),
    r({ kind: 'meal', meal: 'lunch', text: 'rice', carbsG: 60, takenAt: day(1, 13) }),
    r({ kind: 'meal', meal: 'dinner', text: 'roti', carbsG: 40, takenAt: day(1, 20) }),
  ];
  it('uses the larger of the day total and activity steps', () => {
    expect(dailySeries(rs, 'steps').map((p) => p.v)).toEqual([6000]);
  });
  it('counts vigorous minutes twice (WHO)', () => {
    expect(weeklyActiveMinutes(rs, NOW)).toBe(30 + 40);
  });
  it('averages sleep and sums carbs per day', () => {
    expect(recentDailyAverage(rs, 'sleep', 7, NOW)).toBe(7);
    expect(dailySeries(rs, 'carbs').map((p) => p.v)).toEqual([100]);
  });
});

describe('trend notes', () => {
  it('flags repeated high blood pressure and a crisis reading', () => {
    const high = baseUser([1, 2, 3, 4].map((n) => r({ kind: 'bloodPressure', systolic: 145, diastolic: 92, takenAt: day(n) })));
    expect(trendNotes(high, NOW).map((n) => n.rule)).toContain('bpHigh');
    const crisis = baseUser([r({ kind: 'bloodPressure', systolic: 185, diastolic: 110, takenAt: day(0, 8) })]);
    const n = trendNotes(crisis, NOW);
    expect(n[0].rule).toBe('bpSevere');
    expect(n[0].tone).toBe('urgent');
  });
  it('flags low sugar and a fast weight gain, and stays quiet when all is fine', () => {
    const u = baseUser([
      r({ kind: 'bloodSugar', mgdl: 62, context: 'random', takenAt: day(1) }),
      r({ kind: 'weight', kg: 70, takenAt: day(6) }),
      r({ kind: 'weight', kg: 72.5, takenAt: day(0, 8) }),
    ]);
    const rules = trendNotes(u, NOW).map((n) => n.rule);
    expect(rules).toEqual(expect.arrayContaining(['bsLow', 'weightUp']));
    const fine = baseUser([r({ kind: 'bloodPressure', systolic: 118, diastolic: 76, takenAt: day(1) })]);
    expect(trendNotes(fine, NOW)).toEqual([]);
  });
});

describe('refill tracker', () => {
  it('counts down due doses, skipping missed ones', () => {
    const med: Medication = {
      id: 'm',
      name: 'Amlodipine',
      color: '#000',
      createdAt: day(30),
      regimens: [{ id: 'a', effectiveFrom: day(30, 0), dose: 1, unit: 'tablet', frequency: 'BID', times: ['08:00', '20:00'] }],
      stock: { count: 20, asOf: day(5, 0), perDose: 1, warnDays: 7 },
    };
    const missed = { id: 'l', medicationId: 'm', scheduledFor: new Date(new Date(day(4, 8)).setMinutes(0)).toISOString(), status: 'missed' as const, recordedAt: day(4) };
    const s = supply(med, [missed], NOW)!;
    // 5 days ago 00:00 → now (18:00): 5 full days × 2 + today 08:00 = 11 slots, one missed → 10 used
    expect(s.remaining).toBe(10);
    expect(s.daysLeft).toBe(5);
    expect(s.low).toBe(true);
  });
});

describe('calendar file', () => {
  it('builds a valid VEVENT with alarms', () => {
    const ics = buildIcs([{ uid: 'a1', title: 'Doctor, check-up; BP', start: new Date(Date.UTC(2026, 11, 20, 4, 30)), durationMin: 30, alarms: [1440, 60] }], new Date(Date.UTC(2026, 11, 12)));
    expect(ics).toContain('DTSTART:20261220T043000Z');
    expect(ics).toContain('DTEND:20261220T050000Z');
    expect(ics).toContain('SUMMARY:Doctor\\, check-up\; BP');
    expect(ics.match(/BEGIN:VALARM/g)).toHaveLength(2);
    expect(ics).toContain('TRIGGER:-PT1440M');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it('suggests the next vaccine dose', () => {
    expect(suggestNextDose('flu', new Date(2026, 0, 15))?.getFullYear()).toBe(2027);
    expect(suggestNextDose('td', new Date(2026, 0, 15))?.getFullYear()).toBe(2036);
    expect(suggestNextDose('hepb', new Date(2026, 0, 15), 2)?.getMonth()).toBe(5);
    expect(suggestNextDose('covid', new Date(2026, 0, 15))).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// Health-app import
// ---------------------------------------------------------------------------

const opts = { since: 0, hrMode: 'daily' as const };
const APPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<HealthData locale="en_GB">
 <Record type="HKQuantityTypeIdentifierHeight" sourceName="Health" unit="cm" creationDate="2025-01-01 10:00:00 +0530" startDate="2025-01-01 10:00:00 +0530" endDate="2025-01-01 10:00:00 +0530" value="162"/>
 <Record type="HKQuantityTypeIdentifierBodyMass" sourceName="Scale" unit="kg" startDate="2026-12-01 07:00:00 +0530" endDate="2026-12-01 07:00:00 +0530" value="68.4"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureSystolic" sourceName="Omron" unit="mmHg" startDate="2026-12-01 08:00:00 +0530" endDate="2026-12-01 08:00:00 +0530" value="132"/>
 <Record type="HKQuantityTypeIdentifierBloodPressureDiastolic" sourceName="Omron" unit="mmHg" startDate="2026-12-01 08:00:00 +0530" endDate="2026-12-01 08:00:00 +0530" value="84"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Watch" unit="count/min" startDate="2026-12-01 09:00:00 +0530" endDate="2026-12-01 09:00:00 +0530" value="80"/>
 <Record type="HKQuantityTypeIdentifierHeartRate" sourceName="Watch" unit="count/min" startDate="2026-12-01 10:00:00 +0530" endDate="2026-12-01 10:00:00 +0530" value="90">
  <MetadataEntry key="HKMetadataKeyHeartRateMotionContext" value="0"/>
 </Record>
 <Record type="HKQuantityTypeIdentifierRestingHeartRate" sourceName="Watch" unit="count/min" startDate="2026-12-02 09:00:00 +0530" endDate="2026-12-02 09:00:00 +0530" value="61"/>
 <Record type="HKQuantityTypeIdentifierBloodGlucose" sourceName="Meter" unit="mmol&lt;180.1558800000541&gt;/L" startDate="2026-12-01 07:30:00 +0530" endDate="2026-12-01 07:30:00 +0530" value="5.5"/>
 <Record type="HKQuantityTypeIdentifierOxygenSaturation" sourceName="Watch" unit="%" startDate="2026-12-01 07:30:00 +0530" endDate="2026-12-01 07:30:00 +0530" value="0.97"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" startDate="2026-12-01 08:00:00 +0530" endDate="2026-12-01 09:00:00 +0530" value="3000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="iPhone" unit="count" startDate="2026-12-01 18:00:00 +0530" endDate="2026-12-01 19:00:00 +0530" value="2000"/>
 <Record type="HKQuantityTypeIdentifierStepCount" sourceName="Watch" unit="count" startDate="2026-12-01 08:00:00 +0530" endDate="2026-12-01 09:00:00 +0530" value="4200"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-12-01 23:00:00 +0530" endDate="2026-12-02 03:00:00 +0530"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" value="HKCategoryValueSleepAnalysisAsleepDeep" startDate="2026-12-02 03:00:00 +0530" endDate="2026-12-02 06:30:00 +0530"/>
 <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="Watch" value="HKCategoryValueSleepAnalysisInBed" startDate="2026-12-01 22:30:00 +0530" endDate="2026-12-02 07:00:00 +0530"/>
 <Record type="HKQuantityTypeIdentifierDietaryWater" sourceName="App" unit="mL" startDate="2026-12-01 07:30:00 +0530" endDate="2026-12-01 07:30:00 +0530" value="250"/>
 <Workout workoutActivityType="HKWorkoutActivityTypeWalking" duration="32.5" durationUnit="min" totalDistance="2.8" totalDistanceUnit="km" totalEnergyBurned="140" totalEnergyBurnedUnit="kcal" sourceName="Watch" startDate="2026-12-01 17:00:00 +0530" endDate="2026-12-01 17:32:30 +0530">
  <WorkoutStatistics type="HKQuantityTypeIdentifierStepCount"/>
 </Workout>
</HealthData>`;

function crc32(d: Uint8Array): number {
  let c = ~0;
  for (const b of d) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
async function deflateRaw(d: Uint8Array): Promise<Uint8Array> {
  const out = new Blob([d as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(out).arrayBuffer());
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
/** A minimal deflate ZIP, built in the test so no binary fixtures are needed. */
async function zip(files: Record<string, string>): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = enc.encode(text);
    const comp = await deflateRaw(data);
    const nameB = enc.encode(name);
    const crc = crc32(data);
    const h = new Uint8Array(30);
    const hv = new DataView(h.buffer);
    hv.setUint32(0, 0x04034b50, true);
    hv.setUint16(4, 20, true);
    hv.setUint16(8, 8, true);
    hv.setUint32(14, crc, true);
    hv.setUint32(18, comp.length, true);
    hv.setUint32(22, data.length, true);
    hv.setUint16(26, nameB.length, true);
    parts.push(h, nameB, comp);
    const c = new Uint8Array(46);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameB.length, true);
    cv.setUint32(42, offset, true);
    central.push(c, nameB);
    offset += 30 + nameB.length + comp.length;
  }
  const cd = concat(central);
  const e = new Uint8Array(22);
  const ev = new DataView(e.buffer);
  const n = Object.keys(files).length;
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, n, true);
  ev.setUint16(10, n, true);
  ev.setUint32(12, cd.length, true);
  ev.setUint32(16, offset, true);
  return concat([...parts, cd, e]);
}

describe('Apple Health import', () => {
  it('parses dates with offsets', () => {
    expect(appleDate('2026-12-01 08:00:00 +0530')).toBe('2026-12-01T02:30:00.000Z');
  });
  it('reads vitals, pairs blood pressure, sums steps per source and sleep per night', () => {
    const p = new AppleParser(opts);
    // Feed in awkward pieces to test tags split across chunks.
    for (let i = 0; i < APPLE_XML.length; i += 37) p.push(APPLE_XML.slice(i, i + 37));
    const rs = p.finish();
    const by = (k: string) => rs.filter((x) => x.kind === k);
    expect(p.heightCm).toBe(162);
    expect(by('weight')).toHaveLength(1);
    expect(by('bloodPressure')).toEqual([expect.objectContaining({ systolic: 132, diastolic: 84 })]);
    expect(by('bloodSugar')[0]).toEqual(expect.objectContaining({ mgdl: 99.1 }));
    expect(by('spo2')[0]).toEqual(expect.objectContaining({ percent: 97 }));
    // Daily heart rate: average on day 1 (85), resting on day 2 (61).
    expect(by('heartRate').map((x) => (x.kind === 'heartRate' ? x.bpm : 0)).sort()).toEqual([61, 85]);
    const steps = rs.find((x) => x.kind === 'activity' && x.activity === 'steps');
    expect(steps && steps.kind === 'activity' && steps.steps).toBe(5000);
    const walk = rs.find((x) => x.kind === 'activity' && x.activity === 'walk');
    expect(walk).toEqual(expect.objectContaining({ minutes: 33, distanceKm: 2.8, kcal: 140 }));
    // Asleep 4 h + 3.5 h; "in bed" is ignored when asleep stages exist.
    expect(by('sleep')).toEqual([expect.objectContaining({ hours: 7.5 })]);
  });
  it('reads export.xml from inside export.zip', async () => {
    const f = new File([(await zip({ 'apple_health_export/export.xml': APPLE_XML, 'apple_health_export/export_cda.xml': '<x/>' })) as BlobPart], 'export.zip');
    const entries = await listZip(f);
    expect(entries.map((e) => e.name)).toContain('apple_health_export/export.xml');
    expect(await entryText(f, entries[0])).toBe(APPLE_XML);
    const res = await importHealthFiles([f], opts);
    expect(res.source).toBe('Apple Health');
    expect(res.readings.length).toBeGreaterThan(8);
    // Nothing imported twice.
    const again = withoutDuplicates(res.readings, res.readings.map((x, i) => ({ ...x, id: String(i) }) as Reading));
    expect(again).toEqual([]);
  });
});

describe('Google Fit and Samsung Health import', () => {
  it('reads the Takeout daily summary', () => {
    const csv = 'Date,Move Minutes count,Calories (kcal),Distance (m),Heart Points,Heart Minutes,Average heart rate (bpm),Max heart rate (bpm),Min heart rate (bpm),Step count,Average weight (kg)\n2026-12-01,55,1900.5,4200,32,25,74.2,120,58,7012,70.4\n2026-12-02,10,1700,800,,,,,,1200,\n';
    const rs = parseGoogleFitCsv(csv, 'Daily activity metrics.csv', opts);
    expect(rs.filter((x) => x.kind === 'activity' && x.activity === 'steps').map((x) => (x.kind === 'activity' ? x.steps : 0))).toEqual([7012, 1200]);
    expect(rs.find((x) => x.kind === 'activity' && x.activity === 'other')).toEqual(expect.objectContaining({ minutes: 32 }));
    expect(rs.find((x) => x.kind === 'heartRate')).toEqual(expect.objectContaining({ bpm: 74 }));
    expect(rs.find((x) => x.kind === 'weight')).toEqual(expect.objectContaining({ kg: 70.4 }));
  });
  it('reads Samsung blood pressure, glucose (mmol/L) and steps files', () => {
    const bp = 'com.samsung.health.blood_pressure,6313007,4\nsystolic,diastolic,pulse,start_time,time_offset,mean\n128,82,72,2026-12-01 02:30:00.000,UTC+0530,97\n';
    const rs = parseSamsungCsv(bp, 'com.samsung.health.blood_pressure.20261212101010.csv', opts)!;
    expect(rs).toEqual([expect.objectContaining({ kind: 'bloodPressure', systolic: 128, diastolic: 82, pulse: 72, takenAt: '2026-12-01T02:30:00.000Z' })]);
    const g = 'com.samsung.health.blood_glucose,1,1\ncom.samsung.health.blood_glucose.glucose,com.samsung.health.blood_glucose.start_time\n6.1,2026-12-01 01:00:00.000\n';
    expect(parseSamsungCsv(g, 'com.samsung.health.blood_glucose.20261212.csv', opts)![0]).toEqual(expect.objectContaining({ kind: 'bloodSugar', mgdl: 109.9 }));
    const st = 'com.samsung.shealth.tracker.pedometer_day_summary,1,1\nstep_count,day_time,create_time\n8123,1764547200000,2026-12-01 23:00:00.000\n';
    expect(parseSamsungCsv(st, 'com.samsung.shealth.tracker.pedometer_day_summary.20261212.csv', opts)![0]).toEqual(expect.objectContaining({ kind: 'activity', steps: 8123 }));
    expect(parseSamsungCsv('a,b', 'something-else.csv', opts)).toBeNull();
  });
});
