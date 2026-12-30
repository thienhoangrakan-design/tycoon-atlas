import type { MapBlueprint, MapDefinition, TileDefinition } from './types';

// Standard 8-group price/rent curve (40-tile classic board)
const STANDARD_GROUP_ECONOMY: Array<{
  prices: number[];
  houseCost: number;
}> = [
  { prices: [60, 60], houseCost: 50 },
  { prices: [100, 100, 120], houseCost: 50 },
  { prices: [140, 140, 160], houseCost: 100 },
  { prices: [180, 180, 200], houseCost: 100 },
  { prices: [220, 220, 240], houseCost: 150 },
  { prices: [260, 260, 280], houseCost: 150 },
  { prices: [300, 300, 320], houseCost: 200 },
  { prices: [350, 400], houseCost: 200 },
];

// Grand 10-group price/rent curve (48-tile board for Map 01 Global Powers)
const GRAND_GROUP_ECONOMY: Array<{
  prices: number[];
  houseCost: number;
}> = [
  { prices: [60, 80], houseCost: 50 },
  { prices: [100, 110], houseCost: 50 },
  { prices: [130, 140, 150], houseCost: 100 },
  { prices: [160, 170, 180], houseCost: 100 },
  { prices: [190, 200, 220], houseCost: 125 },
  { prices: [230, 240, 260], houseCost: 150 },
  { prices: [270, 280, 300], houseCost: 150 },
  { prices: [310, 320, 340], houseCost: 200 },
  { prices: [350, 360, 380], houseCost: 200 },
  { prices: [400, 420, 460], houseCost: 250 },
];

function computeRentTiers(price: number): [number, number, number, number, number, number] {
  const base = Math.max(4, Math.round(price * 0.08));
  const h1 = Math.max(20, Math.round(price * 0.35));
  const h2 = Math.max(50, Math.round(price * 0.95));
  const h3 = Math.max(120, Math.round(price * 2.2));
  const h4 = Math.max(200, Math.round(price * 3.1));
  const hotel = Math.max(280, Math.round(price * 4.0));
  return [
    Math.round(base / 2) * 2,
    Math.round(h1 / 5) * 5,
    Math.round(h2 / 10) * 10,
    Math.round(h3 / 10) * 10,
    Math.round(h4 / 20) * 20,
    Math.round(hotel / 25) * 25,
  ];
}

// Slot layout for 40-tile board (11x11 perimeter)
const LAYOUT_40: Array<{ kind: string; g?: number; c?: number; idx?: number }> = [
  { kind: 'go' },
  { kind: 'prop', g: 0, c: 0 },
  { kind: 'community' },
  { kind: 'prop', g: 0, c: 1 },
  { kind: 'tax', idx: 0 },
  { kind: 'station', idx: 0 },
  { kind: 'prop', g: 1, c: 0 },
  { kind: 'chance' },
  { kind: 'prop', g: 1, c: 1 },
  { kind: 'prop', g: 1, c: 2 },
  { kind: 'jail' },
  { kind: 'prop', g: 2, c: 0 },
  { kind: 'utility', idx: 0 },
  { kind: 'prop', g: 2, c: 1 },
  { kind: 'prop', g: 2, c: 2 },
  { kind: 'station', idx: 1 },
  { kind: 'prop', g: 3, c: 0 },
  { kind: 'community' },
  { kind: 'prop', g: 3, c: 1 },
  { kind: 'prop', g: 3, c: 2 },
  { kind: 'vacation' },
  { kind: 'prop', g: 4, c: 0 },
  { kind: 'chance' },
  { kind: 'prop', g: 4, c: 1 },
  { kind: 'prop', g: 4, c: 2 },
  { kind: 'station', idx: 2 },
  { kind: 'prop', g: 5, c: 0 },
  { kind: 'prop', g: 5, c: 1 },
  { kind: 'utility', idx: 1 },
  { kind: 'prop', g: 5, c: 2 },
  { kind: 'go-to-jail' },
  { kind: 'prop', g: 6, c: 0 },
  { kind: 'prop', g: 6, c: 1 },
  { kind: 'community' },
  { kind: 'prop', g: 6, c: 2 },
  { kind: 'station', idx: 3 },
  { kind: 'chance' },
  { kind: 'prop', g: 7, c: 0 },
  { kind: 'tax', idx: 1 },
  { kind: 'prop', g: 7, c: 1 },
];

// Slot layout for 48-tile grand board (13x13 perimeter, 10 color groups = 28 properties)
const LAYOUT_48: Array<{ kind: string; g?: number; c?: number; idx?: number }> = [
  // Side 0: 0..11 (Go at 0)
  { kind: 'go' },
  { kind: 'prop', g: 0, c: 0 },
  { kind: 'community' },
  { kind: 'prop', g: 0, c: 1 },
  { kind: 'tax', idx: 0 },
  { kind: 'station', idx: 0 },
  { kind: 'prop', g: 1, c: 0 },
  { kind: 'chance' },
  { kind: 'prop', g: 1, c: 1 },
  { kind: 'prop', g: 2, c: 0 },
  { kind: 'prop', g: 2, c: 1 },
  { kind: 'prop', g: 2, c: 2 },
  // Side 1: 12..23 (Jail at 12)
  { kind: 'jail' },
  { kind: 'prop', g: 3, c: 0 },
  { kind: 'utility', idx: 0 },
  { kind: 'prop', g: 3, c: 1 },
  { kind: 'prop', g: 3, c: 2 },
  { kind: 'community' },
  { kind: 'station', idx: 1 },
  { kind: 'prop', g: 4, c: 0 },
  { kind: 'prop', g: 4, c: 1 },
  { kind: 'chance' },
  { kind: 'prop', g: 4, c: 2 },
  { kind: 'prop', g: 5, c: 0 },
  // Side 2: 24..35 (Vacation at 24)
  { kind: 'vacation' },
  { kind: 'prop', g: 5, c: 1 },
  { kind: 'prop', g: 5, c: 2 },
  { kind: 'chance' },
  { kind: 'prop', g: 6, c: 0 },
  { kind: 'prop', g: 6, c: 1 },
  { kind: 'station', idx: 2 },
  { kind: 'prop', g: 6, c: 2 },
  { kind: 'utility', idx: 1 },
  { kind: 'community' },
  { kind: 'prop', g: 7, c: 0 },
  { kind: 'prop', g: 7, c: 1 },
  // Side 3: 36..47 (Go to Jail at 36)
  { kind: 'go-to-jail' },
  { kind: 'prop', g: 7, c: 2 },
  { kind: 'prop', g: 8, c: 0 },
  { kind: 'community' },
  { kind: 'prop', g: 8, c: 1 },
  { kind: 'prop', g: 8, c: 2 },
  { kind: 'station', idx: 3 },
  { kind: 'chance' },
  { kind: 'prop', g: 9, c: 0 },
  { kind: 'prop', g: 9, c: 1 },
  { kind: 'tax', idx: 1 },
  { kind: 'prop', g: 9, c: 2 },
];

export function buildMap(bp: MapBlueprint): MapDefinition {
  const isGrand = bp.groups.length === 10;
  const layout = isGrand ? LAYOUT_48 : LAYOUT_40;
  const econ = isGrand ? GRAND_GROUP_ECONOMY : STANDARD_GROUP_ECONOMY;
  const taxes = bp.taxes ?? (bp.era === 'ancient' ? ['Cống nạp Hoàng gia', 'Thuế Thương lộ'] : ['Thuế Thu nhập', 'Thuế Tài sản']);
  const corners = bp.cornerLabels ?? {};

  const tiles: TileDefinition[] = layout.map((slot, index) => {
    switch (slot.kind) {
      case 'go':
        return {
          index,
          type: 'go',
          name: corners.go ?? 'GO',
          nameVi: corners.go ?? 'Bắt Đầu',
        };
      case 'jail':
        return {
          index,
          type: 'jail',
          name: corners.jail ?? 'Jail',
          nameVi: corners.jail ?? 'Nhà Tù',
        };
      case 'vacation':
        return {
          index,
          type: 'vacation',
          name: corners.vacation ?? 'Vacation',
          nameVi: corners.vacation ?? 'Nghỉ Mát',
        };
      case 'go-to-jail':
        return {
          index,
          type: 'go-to-jail',
          name: corners.goToJail ?? 'Go To Jail',
          nameVi: corners.goToJail ?? 'Vào Tù',
        };
      case 'chance':
        return {
          index,
          type: 'chance',
          name: bp.era === 'ancient' ? 'Oracle' : 'Global Chance',
          nameVi: bp.era === 'ancient' ? 'Sấm Truyền' : 'Cơ Hội',
        };
      case 'community':
        return {
          index,
          type: 'community',
          name: bp.era === 'ancient' ? 'Royal Decree' : 'Treasury',
          nameVi: bp.era === 'ancient' ? 'Chiếu Chỉ' : 'Khí Vận',
        };
      case 'tax': {
        const ti = slot.idx ?? 0;
        return {
          index,
          type: 'tax',
          name: taxes[ti],
          nameVi: taxes[ti],
          taxAmount: ti === 0 ? 200 : 100,
        };
      }
      case 'station': {
        const si = slot.idx ?? 0;
        return {
          index,
          type: 'station',
          name: bp.stations[si],
          nameVi: bp.stations[si],
          price: 200,
          baseRent: 25,
          mortgageValue: 100,
          tags: ['seaport'],
        };
      }
      case 'utility': {
        const ui = slot.idx ?? 0;
        return {
          index,
          type: 'utility',
          name: bp.utilities[ui],
          nameVi: bp.utilities[ui],
          price: 150,
          mortgageValue: 75,
          tags: ui === 0 ? ['oil'] : ['industry'],
        };
      }
      case 'prop':
      default: {
        const gi = slot.g ?? 0;
        const ci = slot.c ?? 0;
        const group = bp.groups[gi];
        const city = group.cities[ci];
        const groupEcon = econ[gi];
        const price = groupEcon.prices[ci] ?? groupEcon.prices[groupEcon.prices.length - 1];
        const rentTiers = computeRentTiers(price);
        return {
          index,
          type: 'property',
          name: city.name,
          nameVi: city.nameVi ?? city.name,
          country: group.name,
          countryVi: group.nameVi,
          groupId: group.id,
          groupColor: group.color,
          price,
          baseRent: rentTiers[0],
          rentTiers,
          houseCost: groupEcon.houseCost,
          mortgageValue: Math.floor(price / 2),
          tags: city.tags ?? group.tags,
        };
      }
    }
  });

  return {
    id: bp.id,
    order: bp.order,
    nameVi: bp.nameVi,
    nameEn: bp.nameEn,
    region: bp.region,
    era: bp.era ?? 'modern',
    boardSize: isGrand ? 48 : 40,
    sideLength: isGrand ? 13 : 11,
    themeAccent: bp.themeAccent,
    descriptionVi: bp.descriptionVi,
    descriptionEn: bp.descriptionEn,
    groups: bp.groups.map((g) => ({
      id: g.id,
      name: g.name,
      nameVi: g.nameVi,
      color: g.color,
      tags: g.tags,
    })),
    tiles,
    signatureDeck: bp.signatureDeck,
  };
}
