// Emergency medical card: the facts a paramedic or a new doctor needs first.
// Kept per person, on this device only, like everything else.

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

export const ALLERGY_SEVERITIES = ['mild', 'moderate', 'severe', 'anaphylaxis'] as const;
export type AllergySeverity = (typeof ALLERGY_SEVERITIES)[number];

export interface CardAllergy {
  id: string;
  /** What causes it: a medicine, food, latex, insect stings… */
  name: string;
  /** What happens, e.g. rash, swelling. */
  reaction?: string;
  severity?: AllergySeverity;
}

export interface CardCondition {
  id: string;
  name: string;
  /** Free text such as "2019" or "since childhood". */
  since?: string;
  /** Still ongoing (true) or in the past (false). */
  current?: boolean;
  /** Past-records note it came from, if any. */
  noteId?: string;
}

export interface CardContact {
  id: string;
  name: string;
  relation?: string;
  phone: string;
}

export interface MedicalCard {
  bloodType?: BloodType;
  /** Ticked when the person has no known allergies (shown as "NKDA"). */
  noAllergies?: boolean;
  allergies: CardAllergy[];
  conditions: CardCondition[];
  contacts: CardContact[];
  doctorName?: string;
  doctorPhone?: string;
  /** Pacemaker, stent, implants, hearing aid… */
  devices?: string;
  /** Anything else: pregnancy, advance directive, religion and treatment wishes… */
  otherInfo?: string;
  /** Health service / insurance number. */
  healthId?: string;
  organDonor?: 'yes' | 'no';
  /** Show current medicines from the Medications section (default on). */
  hideMeds?: boolean;
  /** Let someone open the card from the lock screen without the PIN. */
  showOnLock?: boolean;
  updatedAt?: string;
}

export const emptyCard = (): MedicalCard => ({ allergies: [], conditions: [], contacts: [] });

/** Tidy a card before saving: drop empty rows and blank strings. */
export function cleanCard(c: MedicalCard): MedicalCard {
  const s = (v?: string) => (v && v.trim() ? v.trim() : undefined);
  return {
    ...c,
    allergies: c.allergies.filter((a) => a.name.trim()).map((a) => ({ ...a, name: a.name.trim(), reaction: s(a.reaction) })),
    conditions: c.conditions.filter((x) => x.name.trim()).map((x) => ({ ...x, name: x.name.trim(), since: s(x.since) })),
    contacts: c.contacts.filter((x) => x.name.trim() || x.phone.trim()).map((x) => ({ ...x, name: x.name.trim(), relation: s(x.relation), phone: x.phone.trim() })),
    doctorName: s(c.doctorName),
    doctorPhone: s(c.doctorPhone),
    devices: s(c.devices),
    otherInfo: s(c.otherInfo),
    healthId: s(c.healthId),
    noAllergies: c.allergies.some((a) => a.name.trim()) ? false : c.noAllergies,
  };
}

/** A phone number as a tel: link (keeps + and digits only). */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** True when nothing has been filled in yet. */
export const cardIsEmpty = (c?: MedicalCard) =>
  !c || (!c.bloodType && !c.noAllergies && !c.allergies.length && !c.conditions.length && !c.contacts.length && !c.doctorName && !c.doctorPhone && !c.devices && !c.otherInfo && !c.healthId && !c.organDonor);
