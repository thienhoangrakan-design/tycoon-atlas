import type { PlayerCosmetics } from '@/db/schema';
import type { MapDefinition, LocalSignatureCard } from '@/data/maps/types';

export type GameMode = 'classic' | 'speed' | 'card';
export type BotArchetype = 'value_investor' | 'monopolist' | 'macro_opportunist';
export type GameStatus = 'waiting' | 'playing' | 'finished';

export type TurnPhase =
  | 'pre_roll'
  | 'astor_adjust' // John Jacob Astor ±1 dice adjustment window
  | 'awaiting_buy'
  | 'auction'
  | 'debt_resolution'
  | 'mortgaged_transfer'
  | 'crassus_buyout' // Crassus first-refusal 75% buyout on bank-forfeited tile
  | 'post_roll'
  | 'game_over';

export interface RoomSettings {
  mode: GameMode;
  startingCash: number;
  maxPlayers: number;
  turnTimerSeconds: number; // roll/post-roll deadline
  decisionTimerSeconds: number; // buy/trade decision deadline
  auctionTimerSeconds: number; // auction countdown (extends on bid)
  auctionExtensionSeconds: number;
  auctionMinIncrement: number;
  vacationCash: boolean;
  liveAuction: boolean;
  evenBuild: boolean;
  supplyLimit: boolean; // 32 houses / 12 hotels
  rentInJail: boolean;
  bankruptcyPolicy: 'auction' | 'return';
  doubleGoBonus: boolean;
  speedInitialTiles: number; // 0, 2, or 3
  maxRounds: number; // 0 = unlimited
  maxMinutes: number; // 0 = unlimited
  maxTradesPerTurn: number;
  cardMode: boolean;
  globalEventIntervalRounds: number; // trigger new global event every N rounds in card mode
  jailFine: number;
  goSalary: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  mode: 'card',
  startingCash: 1500,
  maxPlayers: 6,
  turnTimerSeconds: 45,
  decisionTimerSeconds: 25,
  auctionTimerSeconds: 18,
  auctionExtensionSeconds: 8,
  auctionMinIncrement: 10,
  vacationCash: true,
  liveAuction: true,
  evenBuild: true,
  supplyLimit: true,
  rentInJail: true,
  bankruptcyPolicy: 'auction',
  doubleGoBonus: true,
  speedInitialTiles: 0,
  maxRounds: 0,
  maxMinutes: 0,
  maxTradesPerTurn: 3,
  cardMode: true,
  globalEventIntervalRounds: 3,
  jailFine: 50,
  goSalary: 200,
};

export interface PlayerStats {
  rentCollected: number;
  rentPaid: number;
  housesBuilt: number;
  hotelsBuilt: number;
  tradesCompleted: number;
  auctionsWon: number;
  jailVisits: number;
  doublesRolled: number;
  bankruptAtRound: number | null;
  awards: string[];
}

export interface PlayerState {
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  botArchetype?: BotArchetype;
  isConnected: boolean;
  cosmetics: PlayerCosmetics;
  tycoonId: string | null;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailFreeCards: number;
  doublesStreak: number;
  bankrupt: boolean;
  tradesThisTurn: number;
  housesBuiltThisTurn: number;
  houseSpendThisTurn: number;
  // Tycoon one-time / cooldown flags
  hatshepsutUsed: boolean;
  widowQingUsed: boolean;
  mansaTaxWaived: boolean;
  rothschildLoanUsed: boolean;
  rothschildLoanOwed: number;
  mediciCardBlocked: boolean;
  vanderbiltCooldownRound: number;
  astorCooldownRound: number;
  voteKickVoters: string[];
  stats: PlayerStats;
}

export interface PropertyState {
  tileIndex: number;
  ownerId: string | null;
  houses: number; // 0..4, 5 = hotel
  mortgaged: boolean;
  totalRentEarned: number;
  timesVisited: number;
}

export interface AuctionState {
  tileIndex: number;
  currentBid: number;
  highestBidderId: string | null;
  minIncrement: number;
  eligiblePlayerIds: string[];
  passedPlayerIds: string[];
  deadlineAt: number;
  remainingQueue: number[]; // additional tiles to auction (e.g. bank bankruptcy)
  history: Array<{ playerId: string; amount: number; at: number }>;
}

export interface TradeOffer {
  id: string;
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  offerTiles: number[];
  offerJailCards: number;
  requestCash: number;
  requestTiles: number[];
  requestJailCards: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: number;
  deadlineAt: number;
  roundCounter: number;
}

export interface PendingDebt {
  debtorId: string;
  creditorId: string | null; // null = bank / pot
  amount: number;
  reason: string;
  toPot?: boolean;
  fromRent?: boolean;
}

export interface PendingMortgagedTransfer {
  playerId: string;
  tileIndex: number;
  remainingTiles: number[];
  returnPhase: TurnPhase;
  fromTrade?: boolean;
}

export interface CrassusBuyoutState {
  playerId: string;
  tileIndex: number;
  buyoutPrice: number;
  remainingQueue: number[];
}

export interface ActiveGlobalEvent {
  eventId: string;
  startedAtRound: number;
  endsAtRound: number;
}

export interface LastDiceRoll {
  d1: number;
  d2: number;
  total: number;
  isDouble: boolean;
  adjustedBy?: number;
  rawTotal?: number;
  rolledAt: number;
}

export interface LastCardDrawn {
  deck: 'chance' | 'community' | 'signature' | 'global';
  cardId: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  isNegative: boolean;
  playerId: string | null;
  drawnAt: number;
}

export interface GameEventLog {
  seq: number;
  type: string;
  actorId: string | null;
  messageVi: string;
  messageEn: string;
  amount?: number;
  tileIndex?: number;
  createdAt: number;
}

export interface RoundSnapshot {
  round: number;
  playerNetWorths: Record<string, number>;
  tileRentTotals: Record<string, number>;
  globalEventId: string | null;
  at: number;
}

export interface GameState {
  roomCode: string;
  mapId: string;
  status: GameStatus;
  version: number;
  settings: RoomSettings;
  players: PlayerState[];
  properties: Record<number, PropertyState>;
  currentPlayerIndex: number;
  round: number;
  turnNumber: number;
  phase: TurnPhase;
  phaseDeadlineAt: number | null;
  hasRolledThisTurn: boolean;
  vacationPot: number;
  housesRemaining: number; // max 32 when supplyLimit is on
  hotelsRemaining: number; // max 12 when supplyLimit is on
  lastDice: LastDiceRoll | null;
  pendingAstorMove: { rawSteps: number; d1: number; d2: number; isDouble: boolean } | null;
  pendingBuyTile: number | null;
  auction: AuctionState | null;
  activeTrade: TradeOffer | null;
  pendingDebt: PendingDebt | null;
  pendingMortgagedTransfer: PendingMortgagedTransfer | null;
  crassusBuyout: CrassusBuyoutState | null;
  activeGlobalEvent: ActiveGlobalEvent | null;
  lastCardDrawn: LastCardDrawn | null;
  chanceCursor: number;
  communityCursor: number;
  signatureCursor: number;
  globalEventCursor: number;
  logSeq: number;
  logs: GameEventLog[];
  snapshots: RoundSnapshot[];
  winnerId: string | null;
  startedAt: number | null;
  endedAt: number | null;
  // Deterministic PRNG state only for testing; production passes crypto.randomInt
  rngCalls: number;
}

export interface RngProvider {
  rollDie(): number; // 1..6
  nextInt(maxExclusive: number): number; // 0..maxExclusive-1
}

export type GameAction =
  | { type: 'ROLL_DICE'; playerId: string }
  | { type: 'ASTOR_ADJUST_DICE'; playerId: string; delta: -1 | 0 | 1 }
  | { type: 'BUY_PROPERTY'; playerId: string }
  | { type: 'PASS_PROPERTY'; playerId: string }
  | { type: 'PLACE_BID'; playerId: string; amount: number }
  | { type: 'PASS_AUCTION'; playerId: string }
  | { type: 'BUILD_HOUSE'; playerId: string; tileIndex: number }
  | { type: 'SELL_HOUSE'; playerId: string; tileIndex: number }
  | { type: 'MORTGAGE_PROPERTY'; playerId: string; tileIndex: number }
  | { type: 'UNMORTGAGE_PROPERTY'; playerId: string; tileIndex: number }
  | { type: 'RESOLVE_MORTGAGED_TRANSFER'; playerId: string; choice: 'keep_mortgaged' | 'unmortgage_now' }
  | {
      type: 'PROPOSE_TRADE';
      playerId: string;
      toPlayerId: string;
      offerCash: number;
      offerTiles: number[];
      offerJailCards: number;
      requestCash: number;
      requestTiles: number[];
      requestJailCards: number;
    }
  | {
      type: 'COUNTER_TRADE';
      playerId: string;
      offerCash: number;
      offerTiles: number[];
      offerJailCards: number;
      requestCash: number;
      requestTiles: number[];
      requestJailCards: number;
    }
  | { type: 'ACCEPT_TRADE'; playerId: string }
  | { type: 'REJECT_TRADE'; playerId: string }
  | { type: 'CANCEL_TRADE'; playerId: string }
  | { type: 'PAY_JAIL_FINE'; playerId: string }
  | { type: 'USE_JAIL_CARD'; playerId: string }
  | { type: 'VANDERBILT_TELEPORT'; playerId: string; targetTileIndex: number }
  | { type: 'ROTHSCHILD_LOAN'; playerId: string }
  | { type: 'CRASSUS_BUY_FORFEITED'; playerId: string; buy: boolean }
  | { type: 'PAY_DEBT'; playerId: string }
  | { type: 'DECLARE_BANKRUPTCY'; playerId: string }
  | { type: 'END_TURN'; playerId: string }
  | { type: 'TICK_TIMEOUT'; now: number };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
export type ClientGameAction = DistributiveOmit<Exclude<GameAction, { type: 'TICK_TIMEOUT' }>, 'playerId'>;

export interface ActionResult {
  ok: boolean;
  error?: string;
  state: GameState;
}

export interface TileLookupContext {
  map: MapDefinition;
  signatureDeck: LocalSignatureCard[];
}
