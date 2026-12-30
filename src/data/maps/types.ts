export type EconomicTag =
  | 'oil'
  | 'finance'
  | 'tourism'
  | 'industry'
  | 'agriculture'
  | 'seaport'
  | 'semiconductor'
  | 'minerals';

export type MapRegion =
  | 'global'
  | 'americas'
  | 'europe'
  | 'africa'
  | 'middle-east'
  | 'asia'
  | 'oceania'
  | 'national'
  | 'ancient';

export type TileType =
  | 'go'
  | 'property'
  | 'station'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'community'
  | 'jail'
  | 'vacation'
  | 'go-to-jail';

export interface TileDefinition {
  index: number;
  type: TileType;
  name: string;
  nameVi?: string;
  country?: string;
  countryVi?: string;
  groupId?: string;
  groupColor?: string;
  price?: number;
  baseRent?: number;
  rentTiers?: [number, number, number, number, number, number]; // base, 1H, 2H, 3H, 4H, Hotel
  houseCost?: number;
  mortgageValue?: number;
  taxAmount?: number;
  tags?: EconomicTag[];
}

export interface PropertyGroupSpec {
  id: string;
  name: string;
  nameVi: string;
  color: string;
  tags: EconomicTag[];
  cities: Array<{
    name: string;
    nameVi?: string;
    tags?: EconomicTag[];
  }>;
}

export type SignatureCardEffect =
  | { kind: 'cash'; amount: number }
  | { kind: 'cash_all_others'; amount: number } // positive = receive from each other, negative = pay each
  | { kind: 'tag_dividend'; tag: EconomicTag; perTile: number }
  | { kind: 'repair'; perHouse: number; perHotel: number }
  | { kind: 'move_to_go' }
  | { kind: 'jail_free_card' }
  | { kind: 'go_to_jail' }
  | { kind: 'trigger_event'; eventId: string };

export interface LocalSignatureCard {
  id: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  isNegative: boolean;
  effect: SignatureCardEffect;
}

export interface MapDefinition {
  id: string;
  order: number;
  nameVi: string;
  nameEn: string;
  region: MapRegion;
  era: 'modern' | 'ancient';
  boardSize: 40 | 48;
  sideLength: 11 | 13;
  themeAccent: string;
  descriptionVi: string;
  descriptionEn: string;
  groups: Array<{
    id: string;
    name: string;
    nameVi: string;
    color: string;
    tags: EconomicTag[];
  }>;
  tiles: TileDefinition[];
  signatureDeck: LocalSignatureCard[];
}

export interface MapBlueprint {
  id: string;
  order: number;
  nameVi: string;
  nameEn: string;
  region: MapRegion;
  era?: 'modern' | 'ancient';
  themeAccent: string;
  descriptionVi: string;
  descriptionEn: string;
  groups: PropertyGroupSpec[]; // 8 groups for 40-tile, 10 groups for 48-tile
  stations: [string, string, string, string];
  utilities: [string, string];
  taxes?: [string, string];
  cornerLabels?: {
    go?: string;
    jail?: string;
    vacation?: string;
    goToJail?: string;
  };
  signatureDeck: LocalSignatureCard[];
}

export const ECONOMIC_TAG_META: Record<
  EconomicTag,
  { labelVi: string; labelEn: string; color: string; icon: string }
> = {
  oil: { labelVi: 'Dầu mỏ', labelEn: 'Oil & Energy', color: '#d97706', icon: 'Flame' },
  finance: { labelVi: 'Tài chính', labelEn: 'Finance', color: '#0ea5e9', icon: 'Landmark' },
  tourism: { labelVi: 'Du lịch', labelEn: 'Tourism', color: '#ec4899', icon: 'Palmtree' },
  industry: { labelVi: 'Công nghiệp', labelEn: 'Industry', color: '#64748b', icon: 'Factory' },
  agriculture: { labelVi: 'Nông nghiệp', labelEn: 'Agriculture', color: '#16a34a', icon: 'Wheat' },
  seaport: { labelVi: 'Cảng biển', labelEn: 'Seaport', color: '#0284c7', icon: 'Anchor' },
  semiconductor: { labelVi: 'Bán dẫn', labelEn: 'Semiconductors', color: '#8b5cf6', icon: 'Cpu' },
  minerals: { labelVi: 'Khoáng sản', labelEn: 'Minerals', color: '#ca8a04', icon: 'Gem' },
};
