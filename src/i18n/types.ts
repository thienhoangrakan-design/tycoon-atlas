export type Locale =
  | 'vi'
  | 'en-US'
  | 'en-GB'
  | 'fr'
  | 'it'
  | 'es'
  | 'zh'
  | 'ja'
  | 'ko';

export interface LocaleMeta {
  code: Locale;
  label: string;
  flag: string;
}

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: 'vi', label: 'Tiếng Việt', flag: '🇻🇳' },
  { code: 'en-US', label: 'English (US)', flag: '🇺🇸' },
  { code: 'en-GB', label: 'English (UK)', flag: '🇬🇧' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'zh', label: '中文', flag: '🇨🇳' },
  { code: 'ja', label: '日本語', flag: '🇯🇵' },
  { code: 'ko', label: '한국어', flag: '🇰🇷' },
];

export interface TranslationDict {
  brandTagline: string;
  heroTitle: string;
  heroSubtitle: string;
  playNow: string;
  quickMatch: string;
  createRoom: string;
  soloVsBots: string;
  joinByCode: string;
  join: string;
  enterRoomCode: string;
  publicRooms: string;
  mapGallery: string;
  leaderboard: string;
  cosmetics: string;
  signIn: string;
  signOut: string;
  guest: string;
  noPublicRooms: string;
  players: string;
  spectators: string;
  startGame: string;
  waitingRoom: string;
  copyInvite: string;
  copied: string;
  addBot: string;
  removeBot: string;
  roomSettings: string;
  mapLabel: string;
  modeLabel: string;
  modeClassic: string;
  modeSpeed: string;
  modeCard: string;
  startingCash: string;
  turnTimer: string;
  vacationCash: string;
  liveAuction: string;
  evenBuild: string;
  supplyLimit: string;
  rentInJail: string;
  bankruptcyPolicy: string;
  bankAuction: string;
  bankReturn: string;
  doubleGo: string;
  speedTiles: string;
  maxRounds: string;
  chooseTycoon: string;
  rollDice: string;
  buyProperty: string;
  passToAuction: string;
  endTurn: string;
  trade: string;
  manageAssets: string;
  buildHouse: string;
  sellHouse: string;
  mortgage: string;
  unmortgage: string;
  payJailFine: string;
  useJailCard: string;
  declareBankruptcy: string;
  payDebt: string;
  auctionTitle: string;
  placeBid: string;
  passAuction: string;
  highestBid: string;
  tradeTitle: string;
  proposeTrade: string;
  counterOffer: string;
  accept: string;
  reject: string;
  chat: string;
  log: string;
  properties: string;
  codex: string;
  voiceChat: string;
  joinVoice: string;
  leaveVoice: string;
  mute: string;
  unmute: string;
  deafen: string;
  postGameTitle: string;
  netWorthChart: string;
  profitableTiles: string;
  playAgain: string;
  backToLobby: string;
  activeEvent: string;
  round: string;
  cash: string;
  netWorth: string;
  inJail: string;
  bankrupt: string;
  yourTurn: string;
  waitingFor: string;
  voteKick: string;
  send: string;
  typeMessage: string;
}
