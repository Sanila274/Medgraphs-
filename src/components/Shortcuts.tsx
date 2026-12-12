import { useEffect, useState } from 'react';
import type { VitalKind } from '../store/types';
import { ReadingModal } from './ReadingModal';

// Home-screen shortcuts (long-press the app icon, see public/manifest.webmanifest)
// open the app at "#/dashboard?add=bloodPressure" and so on. This opens the
// matching "add reading" window and then tidies the address.

const KINDS: VitalKind[] = ['bloodPressure', 'heartRate', 'pulse', 'bloodSugar', 'weight', 'spo2', 'temperature', 'mood', 'lab', 'meal', 'activity', 'sleep'];

export function ShortcutAdd({ query }: { query: string }) {
  const [kind, setKind] = useState<VitalKind | null>(null);
  useEffect(() => {
    const add = new URLSearchParams(query).get('add') as VitalKind | null;
    if (add && KINDS.includes(add)) {
      setKind(add);
      const [path] = window.location.hash.split('?');
      window.history.replaceState(null, '', path);
    }
  }, [query]);
  return kind ? <ReadingModal kind={kind} onClose={() => setKind(null)} /> : null;
}
