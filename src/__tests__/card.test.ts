import { describe, expect, it } from 'vitest';
import { CARD } from '../i18n/locales/card';
import { cardIsEmpty, cleanCard, emptyCard, telHref } from '../store/card';

describe('medical card', () => {
  it('every language has every card word', () => {
    const keys = Object.keys(CARD.en);
    for (const [code, dict] of Object.entries(CARD)) expect(Object.keys(dict).sort(), code).toEqual([...keys].sort());
  });

  it('drops empty rows and blank text when saving', () => {
    const c = cleanCard({
      ...emptyCard(),
      allergies: [
        { id: '1', name: ' Penicillin ', reaction: '  ' },
        { id: '2', name: '' },
      ],
      contacts: [{ id: '3', name: '', phone: ' ' }],
      noAllergies: true,
      devices: '  ',
    });
    expect(c.allergies).toEqual([{ id: '1', name: 'Penicillin', reaction: undefined }]);
    expect(c.contacts).toEqual([]);
    expect(c.devices).toBeUndefined();
    // An allergy listed means "no known allergies" no longer applies.
    expect(c.noAllergies).toBe(false);
  });

  it('knows when nothing is filled in', () => {
    expect(cardIsEmpty(undefined)).toBe(true);
    expect(cardIsEmpty(emptyCard())).toBe(true);
    expect(cardIsEmpty({ ...emptyCard(), bloodType: 'O+' })).toBe(false);
  });

  it('makes dialable phone links', () => {
    expect(telHref('+44 (0)20 7946-0000')).toBe('tel:+4402079460000');
  });
});
