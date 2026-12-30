import { describe, expect, it } from 'vitest';
import { ALL_MAPS, getMapById } from '@/data/maps';
import { ALL_TYCOONS, TYCOON_ARCHETYPE_META } from '@/data/tycoons';
import { ALL_GLOBAL_EVENTS } from '@/data/global-events';
import { SUPPORTED_LOCALES, TRANSLATIONS } from '@/i18n';

describe('Data Integrity: 19 Maps, 20 Tycoons, 24 Global Events, 9 Locales', () => {
  it('defines exactly 19 unique maps with balanced tiles and signature decks', () => {
    expect(ALL_MAPS.length).toBe(19);
    const ids = new Set(ALL_MAPS.map((m) => m.id));
    expect(ids.size).toBe(19);

    for (const map of ALL_MAPS) {
      if (map.id === 'global-powers') {
        expect(map.boardSize).toBe(48);
        expect(map.groups.length).toBe(10);
        expect(map.tiles.length).toBe(48);
        expect(map.tiles.filter((t) => t.type === 'property').length).toBe(28);
      } else {
        expect(map.boardSize).toBe(40);
        expect(map.groups.length).toBe(8);
        expect(map.tiles.length).toBe(40);
        expect(map.tiles.filter((t) => t.type === 'property').length).toBe(22);
      }
      expect(map.signatureDeck.length).toBeGreaterThanOrEqual(6);
      expect(map.tiles.filter((t) => t.type === 'station').length).toBe(4);
      expect(map.tiles.filter((t) => t.type === 'utility').length).toBe(2);
      expect(map.tiles.filter((t) => t.type === 'go').length).toBe(1);
      expect(map.tiles.filter((t) => t.type === 'jail').length).toBe(1);
      expect(map.tiles.filter((t) => t.type === 'vacation').length).toBe(1);
      expect(map.tiles.filter((t) => t.type === 'go-to-jail').length).toBe(1);
    }
  });

  it('fixes Map 11 balance, Map 14 Oceania, Map 16 Belfast, and Map 19 Ancient era', () => {
    const map11 = getMapById('south-central-asia');
    const m11Groups = map11.groups.map((g) => g.id);
    expect(m11Groups).toContain('bangladesh');
    expect(m11Groups).toContain('kyrgyzstan');
    expect(m11Groups).not.toContain('malaysia');

    const map14 = getMapById('oceania-pacific');
    expect(map14.groups.map((g) => g.id)).toContain('samoa');
    expect(map14.groups.map((g) => g.id)).not.toContain('brunei');

    const map16 = getMapById('united-kingdom');
    expect(map16.groups.map((g) => g.id)).toContain('belfast');
    expect(map16.groups.map((g) => g.id)).not.toContain('celtic');

    const map19 = getMapById('ancient-world');
    expect(map19.era).toBe('ancient');
  });

  it('defines exactly 20 historical tycoons evenly split across 4 archetypes', () => {
    expect(ALL_TYCOONS.length).toBe(20);
    const archetypes = Object.keys(TYCOON_ARCHETYPE_META);
    expect(archetypes.length).toBe(4);
    for (const arch of archetypes) {
      expect(ALL_TYCOONS.filter((t) => t.archetype === arch).length).toBe(5);
    }
  });

  it('defines exactly 24 global events with ancient era overrides', () => {
    expect(ALL_GLOBAL_EVENTS.length).toBe(24);
    for (const evt of ALL_GLOBAL_EVENTS) {
      expect(evt.ancientTitleVi.length).toBeGreaterThan(2);
      expect(evt.ancientTitleEn.length).toBeGreaterThan(2);
    }
  });

  it('supports all 9 required languages with Vietnamese primary', () => {
    expect(SUPPORTED_LOCALES.length).toBe(9);
    expect(SUPPORTED_LOCALES[0].code).toBe('vi');
    for (const loc of SUPPORTED_LOCALES) {
      expect(TRANSLATIONS[loc.code].rollDice).toBeTruthy();
      expect(TRANSLATIONS[loc.code].createRoom).toBeTruthy();
    }
  });
});
