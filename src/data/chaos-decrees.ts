import type { ChaosDecreeId } from '@/engine/types';

export interface ChaosDecreeDefinition {
  id: ChaosDecreeId;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  durationRounds: number;
  color: string;
  isNegative?: boolean;
  reverseDirection?: boolean;
  rentMultiplier?: number;
  goSalaryMultiplier?: number;
  buildCostMultiplier?: number;
  immediateSwap?: boolean;
  immediateCash?: number;
  immediatePot?: number;
  robinHood?: boolean;
}

export const ALL_CHAOS_DECREES: ChaosDecreeDefinition[] = [
  {
    id: 'reverse_direction',
    titleVi: 'Nghịch Chuyển Càn Khôn',
    titleEn: 'Reverse Tide',
    descVi: 'Đảo ngược chiều di chuyển toàn bàn cờ trong 2 vòng.',
    descEn: 'All movement direction reverses across the board for 2 rounds.',
    durationRounds: 2,
    color: '#0057a8',
    reverseDirection: true,
  },
  {
    id: 'double_rent',
    titleVi: 'Lôi Đình Thu Tô',
    titleEn: 'Wrath of Rents',
    descVi: 'Toàn bộ tiền thuê trên bàn cờ nhân đôi (×2) trong 2 vòng.',
    descEn: 'All rents across the board are doubled (2×) for 2 rounds.',
    durationRounds: 2,
    color: '#e3000f',
    isNegative: true,
    rentMultiplier: 2,
  },
  {
    id: 'swap_positions',
    titleVi: 'Hoán Vị Thần Tốc',
    titleEn: 'Trickster Swap',
    descVi: 'Hoán đổi ngay vị trí của 2 người chơi ngẫu nhiên trên bàn cờ.',
    descEn: 'Immediately swaps the board positions of 2 random active players.',
    durationRounds: 2,
    color: '#7c3aed',
    immediateSwap: true,
  },
  {
    id: 'rent_holiday',
    titleVi: 'Ân Xá Toàn Cõi',
    titleEn: 'Divine Jubilee',
    descVi: 'Miễn phí tiền thuê (0×) cho toàn bộ người chơi trong 1 vòng.',
    descEn: 'Rent holiday! All rents are $0 across the board for 1 round.',
    durationRounds: 1,
    color: '#146c43',
    rentMultiplier: 0,
  },
  {
    id: 'divine_windfall',
    titleVi: 'Lộc Trời Ban Phát',
    titleEn: 'Celestial Windfall',
    descVi: 'Mỗi người nhận ngay +$150, quỹ Nghỉ Mát +$200 và lương qua GO ×1.5 trong 2 vòng.',
    descEn: 'All players gain +$150, Vacation Pot +$200, and GO salary is 1.5× for 2 rounds.',
    durationRounds: 2,
    color: '#d97706',
    immediateCash: 150,
    immediatePot: 200,
    goSalaryMultiplier: 1.5,
  },
  {
    id: 'robin_hood_tax',
    titleVi: 'Cân Bằng Thiên Đạo',
    titleEn: 'Trickster Redistribution',
    descVi: 'Người nhiều tiền mặt nhất chuyển 10% cho người ít tiền nhất; chi phí xây nhà giảm 30% trong 2 vòng.',
    descEn: 'Richest transfers 10% cash to poorest; build costs drop 30% for 2 rounds.',
    durationRounds: 2,
    color: '#141414',
    robinHood: true,
    buildCostMultiplier: 0.7,
  },
];

export function getChaosDecreeById(id: ChaosDecreeId | null | undefined): ChaosDecreeDefinition | undefined {
  if (!id) return undefined;
  return ALL_CHAOS_DECREES.find((d) => d.id === id);
}
