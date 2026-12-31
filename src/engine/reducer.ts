import { getMapById, type LocalSignatureCard, type MapDefinition } from '@/data/maps';
import { ALL_CHAOS_DECREES, getChaosDecreeById } from '@/data/chaos-decrees';
import { CLASSIC_CHANCE_DECK, CLASSIC_COMMUNITY_DECK } from '@/data/decks';
import { ALL_GLOBAL_EVENTS, getGlobalEventById, type GlobalEventDefinition } from '@/data/global-events';
import { getTycoonById } from '@/data/tycoons';
import type { PlayerCosmetics } from '@/db/schema';
import {
  areTeammates,
  calculateBuyPrice,
  calculateElasticityFactor,
  calculateInflationIndex,
  calculateJailFine,
  calculateMortgagedTransferKeepFee,
  calculateNetWorth,
  calculateRent,
  calculateTaxAmount,
  calculateTeamNetWorth,
  calculateTileOptionPremium,
  calculateUnmortgageCost,
  canBuildOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  canUnmortgageTile,
  getActiveGlobalEventDef,
  getActiveOptionForTile,
  getGameMap,
  getGroupTileIndices,
  getMacroModifiers,
  getMajorityShareholderId,
  getMaxLoanAvailable,
  getRemainingBankShares,
  getTile,
  getTileCurrency,
  getTileSharesMap,
  isPlayerImmuneToCrisis,
  isTileSealed,
  ownsFullGroup,
  SHARES_PER_TILE,
} from './rules';
import {
  DEFAULT_ROOM_SETTINGS,
  type ActionResult,
  type BotArchetype,
  type ChaosDecreeId,
  type CurrencyCode,
  type EconModeState,
  type GameAction,
  type GameState,
  type MacroCyclePhase,
  type PlayerState,
  type PropertyState,
  type RngProvider,
  type RoomSettings,
  type TeamId,
} from './types';

export function createSeededRng(seed = 42): RngProvider {
  let s = seed >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s;
  };
  return {
    rollDie: () => (next() % 6) + 1,
    nextInt: (maxExclusive: number) => (maxExclusive <= 0 ? 0 : next() % maxExclusive),
  };
}

function addLog(
  state: GameState,
  type: string,
  actorId: string | null,
  messageVi: string,
  messageEn: string,
  extra?: { amount?: number; tileIndex?: number },
  now = Date.now(),
) {
  state.logSeq += 1;
  state.logs.push({
    seq: state.logSeq,
    type,
    actorId,
    messageVi,
    messageEn,
    amount: extra?.amount,
    tileIndex: extra?.tileIndex,
    createdAt: now,
  });
  if (state.logs.length > 160) {
    state.logs = state.logs.slice(-160);
  }
}

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function findPlayer(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

function getDeadline(now: number, seconds: number): number {
  return now + Math.max(5, seconds) * 1000;
}

function getTileLabel(map: MapDefinition, tileIndex: number, isVi: boolean): string {
  const tile = map.tiles[tileIndex];
  if (!tile) return `#${tileIndex}`;
  return isVi ? tile.nameVi ?? tile.name : tile.name;
}

function getEventTitle(evt: GlobalEventDefinition, map: MapDefinition, isVi: boolean): string {
  if (map.era === 'ancient') {
    return isVi ? evt.ancientTitleVi : evt.ancientTitleEn;
  }
  return isVi ? evt.titleVi : evt.titleEn;
}

function getEventDesc(evt: GlobalEventDefinition, map: MapDefinition, isVi: boolean): string {
  if (map.era === 'ancient') {
    return isVi ? evt.ancientDescVi : evt.ancientDescEn;
  }
  return isVi ? evt.descVi : evt.descEn;
}

function emitInsight(
  state: GameState,
  key: string,
  playerId: string | null,
  conceptVi: string,
  conceptEn: string,
  bodyVi: string,
  bodyEn: string,
  now = Date.now(),
) {
  if (!state.settings.economicInsights) return;
  if (!state.insights) state.insights = [];
  const exists = state.insights.some((i) => i.key === key && i.playerId === playerId);
  if (exists) return;
  state.insights.push({
    id: `ins-${key}-${state.insights.length + 1}`,
    key,
    playerId,
    conceptVi,
    conceptEn,
    bodyVi,
    bodyEn,
    round: state.round,
    createdAt: now,
  });
  if (state.insights.length > 40) {
    state.insights = state.insights.slice(-40);
  }
}

export function createInitialEconState(): EconModeState {
  return {
    macroPhase: 'growth',
    macroPhaseEndsAtRound: 3,
    baseInterestRate: 0.06,
    priceLevelIndex: 100,
    wealthTaxRate: 0,
    governorIndex: 0,
    policyChangedAtRound: 0,
    tileShares: {},
    equityOffers: [],
    tileRentMarkup: {},
    playerRentShare: {},
    antitrustFineCount: {},
    prosperityIndex: 70,
    tileBuildingKind: {},
    publicProjects: [
      {
        id: 'aqueduct',
        nameVi: 'Hệ thống Dẫn nước Đô thị',
        nameEn: 'City Aqueduct Network',
        descVi: 'Tăng +12 Điểm Thịnh Vượng và +$30 lương qua GO cho cả bàn.',
        descEn: '+12 Prosperity and +$30 GO salary for everyone.',
        targetCost: 300,
        funded: 0,
        completed: false,
        contributions: {},
        prosperityBoost: 12,
        goSalaryBonus: 30,
      },
      {
        id: 'bridge',
        nameVi: 'Cầu Cảng Liên Vùng',
        nameEn: 'Regional Harbor Bridge',
        descVi: 'Tăng +15 Điểm Thịnh Vượng và +$45 lương qua GO cho cả bàn.',
        descEn: '+15 Prosperity and +$45 GO salary for everyone.',
        targetCost: 450,
        funded: 0,
        completed: false,
        contributions: {},
        prosperityBoost: 15,
        goSalaryBonus: 45,
      },
      {
        id: 'monument',
        nameVi: 'Công trình Biểu tượng',
        nameEn: 'Civic Landmark Plaza',
        descVi: 'Tăng +20 Điểm Thịnh Vượng và +$60 lương qua GO cho cả bàn.',
        descEn: '+20 Prosperity and +$60 GO salary for everyone.',
        targetCost: 600,
        funded: 0,
        completed: false,
        contributions: {},
        prosperityBoost: 20,
        goSalaryBonus: 60,
      },
    ],
    fxRates: { AUR: 1, DUC: 1, DRA: 1, DEN: 1 },
    zoneVolume: { AUR: 10, DUC: 10, DRA: 10, DEN: 10 },
    rumors: [],
    groupSentiment: {},
  };
}

export function spawnMarketRumors(state: GameState, rng: RngProvider, now: number) {
  const map = getGameMap(state);
  const alive = state.players.filter((p) => !p.bankrupt);
  if (map.groups.length === 0 || alive.length === 0) return;

  const picks = Math.min(2, map.groups.length);
  const used = new Set<string>();
  for (let i = 0; i < picks; i++) {
    let grp = map.groups[rng.nextInt(map.groups.length)];
    let guard = 0;
    while (used.has(grp.id) && guard < 10) {
      grp = map.groups[rng.nextInt(map.groups.length)];
      guard += 1;
    }
    used.add(grp.id);
    const direction: 'surge' | 'crash' = rng.nextInt(2) === 0 ? 'surge' : 'crash';
    const isTrue = rng.nextInt(10) < 6; // 60% real signal, 40% market noise
    const subsetCount = Math.max(1, Math.ceil(alive.length / 2));
    const shuffled = [...alive];
    for (let k = shuffled.length - 1; k > 0; k--) {
      const j = rng.nextInt(k + 1);
      [shuffled[k], shuffled[j]] = [shuffled[j], shuffled[k]];
    }
    const visibleToPlayerIds = shuffled.slice(0, subsetCount).map((p) => p.id);
    state.econ.rumors.push({
      id: `rum-${now}-${state.econ.rumors.length + 1}`,
      groupId: grp.id,
      groupNameVi: grp.nameVi,
      groupNameEn: grp.name,
      direction,
      headlineVi:
        direction === 'surge'
          ? `Tin mật: Tuyến thương mại lớn sắp đổ vốn vào cụm ${grp.nameVi}`
          : `Tin mật: Nguy cơ khủng hoảng cục bộ tại cụm ${grp.nameVi}`,
      headlineEn:
        direction === 'surge'
          ? `Rumor: Major trade corridor boosting ${grp.name}`
          : `Rumor: Regulatory / crisis risk hitting ${grp.name}`,
      isTrue,
      visibleToPlayerIds,
      resolvesAtRound: state.round + 2,
      resolved: false,
    });
  }
  if (state.econ.rumors.length > 16) {
    state.econ.rumors = state.econ.rumors.slice(-16);
  }
}

export function createInitialGameState(params: {
  roomCode: string;
  mapId: string;
  settings?: Partial<RoomSettings>;
  players: Array<{
    id: string;
    name: string;
    isBot?: boolean;
    botArchetype?: BotArchetype;
    cosmetics: PlayerCosmetics;
    tycoonId?: string | null;
    teamId?: TeamId | null;
  }>;
}): GameState {
  const map = getMapById(params.mapId);
  const rawSettings = { ...DEFAULT_ROOM_SETTINGS, ...params.settings };
  // Legacy defensive normalization: 'card' is a modifier layer, never a standalone mode
  const rawMode = rawSettings.mode as string;
  const settings: RoomSettings =
    rawMode === 'card' ? { ...rawSettings, mode: 'classic', cardMode: true } : rawSettings;
  const properties: Record<number, PropertyState> = {};
  for (const tile of map.tiles) {
    if (tile.type === 'property' || tile.type === 'station' || tile.type === 'utility') {
      properties[tile.index] = {
        tileIndex: tile.index,
        ownerId: null,
        houses: 0,
        mortgaged: false,
        totalRentEarned: 0,
        timesVisited: 0,
      };
    }
  }

  const players: PlayerState[] = params.players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    seatIndex: idx,
    isBot: Boolean(p.isBot),
    botArchetype: p.botArchetype,
    isConnected: true,
    cosmetics: p.cosmetics,
    tycoonId: settings.cardMode ? p.tycoonId ?? null : null,
    teamId: settings.mode === 'team' ? p.teamId ?? (idx % 2 === 0 ? 'alpha' : 'beta') : null,
    cash:
      settings.cardMode && p.tycoonId === 'mansa-musa'
        ? Math.round(settings.startingCash * 1.15)
        : settings.startingCash,
    bankDebt: 0,
    position: 0,
    inJail: false,
    jailTurns: 0,
    jailFreeCards: 0,
    doublesStreak: 0,
    bankrupt: false,
    tradesThisTurn: 0,
    housesBuiltThisTurn: 0,
    houseSpendThisTurn: 0,
    hatshepsutUsed: false,
    widowQingUsed: false,
    mansaTaxWaived: false,
    rothschildLoanUsed: false,
    rothschildLoanOwed: 0,
    mediciCardBlocked: false,
    vanderbiltCooldownRound: 0,
    astorCooldownRound: 0,
    voteKickVoters: [],
    stats: {
      rentCollected: 0,
      rentPaid: 0,
      housesBuilt: 0,
      hotelsBuilt: 0,
      tradesCompleted: 0,
      auctionsWon: 0,
      jailVisits: 0,
      doublesRolled: 0,
      optionsUsed: 0,
      debtsEntered: 0,
      mortgagesUsed: 0,
      vacationPotCollected: 0,
      cashSamplesSum: 0,
      cashSamplesCount: 0,
      bankruptAtRound: null,
      awards: [],
    },
  }));

  return {
    roomCode: params.roomCode,
    mapId: map.id,
    status: 'waiting',
    version: 1,
    settings,
    players,
    properties,
    currentPlayerIndex: 0,
    round: 1,
    turnNumber: 1,
    phase: 'pre_roll',
    phaseDeadlineAt: null,
    hasRolledThisTurn: false,
    vacationPot: 0,
    housesRemaining: 32,
    hotelsRemaining: 12,
    lastDice: null,
    pendingAstorMove: null,
    pendingBuyTile: null,
    auction: null,
    activeTrade: null,
    pendingDebt: null,
    pendingMortgagedTransfer: null,
    crassusBuyout: null,
    optionContracts: [],
    pendingOptionOffer: null,
    insights: [],
    sealedTiles: [],
    nextCataclysmRound: null,
    activeChaosDecree: null,
    chaosCursor: 0,
    winnerTeamId: null,
    econ: createInitialEconState(),
    activeGlobalEvent: null,
    lastCardDrawn: null,
    chanceCursor: 0,
    communityCursor: 0,
    signatureCursor: 0,
    globalEventCursor: 0,
    logSeq: 0,
    logs: [],
    snapshots: [],
    winnerId: null,
    startedAt: null,
    endedAt: null,
    rngCalls: 0,
  };
}

export function startGame(state: GameState, rng: RngProvider, now = Date.now()): GameState {
  const next = cloneState(state);
  const map = getGameMap(next);
  next.status = 'playing';
  next.startedAt = now;
  next.round = 1;
  next.turnNumber = 1;
  next.currentPlayerIndex = 0;
  next.phase = 'pre_roll';
  next.phaseDeadlineAt = getDeadline(now, next.settings.turnTimerSeconds);
  next.version += 1;

  // Apply Mansa Musa starting bonus if selected in lobby after state creation
  for (const p of next.players) {
    if (next.settings.cardMode && p.tycoonId === 'mansa-musa') {
      p.cash = Math.round(next.settings.startingCash * 1.15);
    } else {
      p.cash = next.settings.startingCash;
    }
  }

  // Speed Mode: deal random starting properties
  const dealCount = next.settings.speedInitialTiles;
  if (dealCount > 0) {
    const buyable = map.tiles
      .filter((t) => t.type === 'property' || t.type === 'station' || t.type === 'utility')
      .map((t) => t.index);
    // Fisher-Yates shuffle
    for (let i = buyable.length - 1; i > 0; i--) {
      const j = rng.nextInt(i + 1);
      [buyable[i], buyable[j]] = [buyable[j], buyable[i]];
    }
    let cursor = 0;
    for (const p of next.players) {
      for (let k = 0; k < dealCount && cursor < buyable.length; k++) {
        const tileIndex = buyable[cursor++];
        next.properties[tileIndex].ownerId = p.id;
        const tile = map.tiles[tileIndex];
        if (tile.groupId) {
          checkWidowQingBonus(next, p, tile.groupId, now);
        }
      }
    }
    addLog(
      next,
      'speed_deal',
      null,
      `Chế độ Tốc chiến: Đã chia ngẫu nhiên ${dealCount} ô đất khởi đầu cho mỗi người chơi.`,
      `Speed Mode: Dealt ${dealCount} random starting tiles to each player.`,
      undefined,
      now,
    );
  }

  // Apply Phase 2 mode opening setups
  if (next.settings.mode === 'pure_auction') {
    next.settings.liveAuction = true;
  } else if (next.settings.mode === 'gold_rush') {
    next.settings.vacationCash = true;
    next.vacationPot = 500;
    addLog(
      next,
      'gold_rush_start',
      null,
      'Cơn Mưa Vàng khởi động! Quỹ Nghỉ Mát mở màn $500, lương GO ×2 và có thể xây nhà ngay không cần đủ bộ màu.',
      'Gold Rush begins! Vacation Pot starts at $500, GO salary is 2×, and instant building is enabled.',
      { amount: 500 },
      now,
    );
  } else if (next.settings.mode === 'cataclysm') {
    next.nextCataclysmRound = 5;
    addLog(
      next,
      'cataclysm_info',
      null,
      'Đại Hồng Thủy đang đến: cứ mỗi 5 vòng, 4 ô đất rẻ nhất sẽ bị nhấn chìm & phong ấn!',
      'Cataclysm approaching: every 5 rounds, the 4 cheapest tiles will be submerged & sealed!',
      undefined,
      now,
    );
  } else if (next.settings.mode === 'chaos') {
    triggerChaosDecree(next, rng, now);
  } else if (next.settings.mode === 'team') {
    next.players.forEach((p, idx) => {
      if (!p.teamId) p.teamId = idx % 2 === 0 ? 'alpha' : 'beta';
    });
  } else if (next.settings.mode === 'boom_bust') {
    next.econ.macroPhase = 'growth';
    next.econ.macroPhaseEndsAtRound = 3;
    next.econ.baseInterestRate = 0.06;
    addLog(next, 'econ_cycle', null, 'Chu kỳ Kinh tế bắt đầu ở pha Tăng trưởng (Lãi vay 6%).', 'Boom & Bust starts in Growth phase (6% interest rate).', undefined, now);
  } else if (next.settings.mode === 'monetary_policy') {
    next.econ.governorIndex = 0;
    next.econ.baseInterestRate = 0.08;
    next.econ.priceLevelIndex = 100;
    addLog(
      next,
      'econ_policy',
      next.players[0]?.id ?? null,
      `Quốc Khố mở màn! ${next.players[0]?.name ?? 'Thống đốc'} giữ ghế Thống đốc đầu tiên.`,
      `Monetary Policy begins! ${next.players[0]?.name ?? 'Governor'} is the first Governor.`,
      undefined,
      now,
    );
  } else if (next.settings.mode === 'speculation') {
    spawnMarketRumors(next, rng, now);
    addLog(
      next,
      'rumor_spawn',
      null,
      'Các lá tin đồn thị trường mật vừa được gửi riêng tới từng người chơi!',
      'Confidential market rumors have been privately distributed!',
      undefined,
      now,
    );
  }

  // Trigger opening global event in Card Mode on round 1
  if (next.settings.cardMode) {
    triggerGlobalEvent(next, rng, now);
  }

  recordSnapshot(next, now);
  addLog(
    next,
    'game_start',
    null,
    `Trận đấu bắt đầu trên bản đồ ${map.nameVi}!`,
    `Match started on ${map.nameEn}!`,
    undefined,
    now,
  );
  return next;
}

function recordSnapshot(state: GameState, now: number) {
  const playerNetWorths: Record<string, number> = {};
  const playerCash: Record<string, number> = {};
  for (const p of state.players) {
    playerNetWorths[p.id] = calculateNetWorth(state, p);
    playerCash[p.id] = p.bankrupt ? 0 : p.cash;
    if (!p.bankrupt) {
      p.stats.cashSamplesSum = (p.stats.cashSamplesSum ?? 0) + p.cash;
      p.stats.cashSamplesCount = (p.stats.cashSamplesCount ?? 0) + 1;
    }
  }
  const tileRentTotals: Record<string, number> = {};
  for (const [k, v] of Object.entries(state.properties)) {
    if (v.totalRentEarned > 0) tileRentTotals[k] = v.totalRentEarned;
  }
  state.snapshots.push({
    round: state.round,
    playerNetWorths,
    playerCash,
    inflationIndex: calculateInflationIndex(state),
    tileRentTotals,
    globalEventId: state.activeGlobalEvent?.eventId ?? null,
    at: now,
  });
}

function checkWidowQingBonus(state: GameState, player: PlayerState, groupId: string, now: number) {
  if (
    state.settings.cardMode &&
    player.tycoonId === 'widow-qing' &&
    !player.widowQingUsed &&
    ownsFullGroup(state, player.id, groupId)
  ) {
    player.widowQingUsed = true;
    player.cash += 300;
    addLog(
      state,
      'tycoon_bonus',
      player.id,
      `Ba Quả Phụ Thanh thưởng $300 cho ${player.name} khi đủ bộ màu đầu tiên!`,
      `Widow Qing awards $300 to ${player.name} for their first monopoly!`,
      { amount: 300 },
      now,
    );
  }
}

function checkMonopolyGain(state: GameState, player: PlayerState, groupId: string, now: number) {
  if (!ownsFullGroup(state, player.id, groupId)) return;
  emitInsight(
    state,
    'monopoly_power',
    player.id,
    'Sức mạnh Độc quyền',
    'Monopoly Power',
    'Sở hữu trọn bộ màu lập tức tăng gấp đôi tiền thuê và mở khóa quyền xây nhà — nguồn lợi suất phi tuyến tính mạnh nhất bàn cờ.',
    'Completing a full color group immediately doubles base rent and unlocks construction — the strongest non-linear return lever on the board.',
    now,
  );
  checkWidowQingBonus(state, player, groupId, now);
}

function computePostGameAwards(state: GameState) {
  const players = state.players;
  if (players.length === 0) return;

  const byRent = [...players].sort((a, b) => b.stats.rentCollected - a.stats.rentCollected)[0];
  if (byRent && byRent.stats.rentCollected > 0) byRent.stats.awards.push('landlord_king');

  const byBuild = [...players].sort(
    (a, b) =>
      b.stats.housesBuilt + b.stats.hotelsBuilt * 5 - (a.stats.housesBuilt + a.stats.hotelsBuilt * 5),
  )[0];
  if (byBuild && byBuild.stats.housesBuilt + byBuild.stats.hotelsBuilt > 0) {
    byBuild.stats.awards.push('master_builder');
  }

  const byTrade = [...players].sort((a, b) => b.stats.tradesCompleted - a.stats.tradesCompleted)[0];
  if (byTrade && byTrade.stats.tradesCompleted > 0) byTrade.stats.awards.push('deal_maker');

  const byAuction = [...players].sort((a, b) => b.stats.auctionsWon - a.stats.auctionsWon)[0];
  if (byAuction && byAuction.stats.auctionsWon > 0) byAuction.stats.awards.push('auction_shark');

  const byJail = [...players].sort((a, b) => b.stats.jailVisits - a.stats.jailVisits)[0];
  if (byJail && byJail.stats.jailVisits > 0) byJail.stats.awards.push('frequent_inmate');

  // Playstyle titles
  const baseCash = Math.max(1, state.settings.startingCash);
  const byValue = [...players]
    .filter((p) => !p.bankrupt && p.stats.rentCollected > 0)
    .sort(
      (a, b) =>
        (b.stats.rentCollected + calculateNetWorth(state, b)) / baseCash -
        (a.stats.rentCollected + calculateNetWorth(state, a)) / baseCash,
    )[0];
  if (byValue) byValue.stats.awards.push('value_investor_title');

  const byMomentum = [...players].sort(
    (a, b) =>
      (b.stats.tradesCompleted + (b.stats.optionsUsed ?? 0)) -
      (a.stats.tradesCompleted + (a.stats.optionsUsed ?? 0)),
  )[0];
  if (byMomentum && byMomentum.stats.tradesCompleted + (byMomentum.stats.optionsUsed ?? 0) >= 2) {
    byMomentum.stats.awards.push('momentum_trader');
  }

  const byAvgCash = [...players].sort((a, b) => {
    const aAvg = (a.stats.cashSamplesSum ?? 0) / Math.max(1, a.stats.cashSamplesCount ?? 1);
    const bAvg = (b.stats.cashSamplesSum ?? 0) / Math.max(1, b.stats.cashSamplesCount ?? 1);
    return bAvg - aAvg;
  })[0];
  if (byAvgCash && (byAvgCash.stats.cashSamplesCount ?? 0) > 0) {
    byAvgCash.stats.awards.push('cash_king');
  }

  const byLeverage = [...players].sort(
    (a, b) =>
      ((b.stats.debtsEntered ?? 0) + (b.stats.mortgagesUsed ?? 0)) -
      ((a.stats.debtsEntered ?? 0) + (a.stats.mortgagesUsed ?? 0)),
  )[0];
  if (byLeverage && (byLeverage.stats.debtsEntered ?? 0) + (byLeverage.stats.mortgagesUsed ?? 0) >= 2) {
    byLeverage.stats.awards.push('leverage_gambler');
  }

  const freeRider = players.find(
    (p) =>
      p.stats.housesBuilt + p.stats.hotelsBuilt === 0 &&
      ((p.stats.vacationPotCollected ?? 0) > 0 || !p.bankrupt),
  );
  if (freeRider) freeRider.stats.awards.push('free_rider');
}

function finishGame(state: GameState, winnerId: string | null, reasonVi: string, reasonEn: string, now: number) {
  state.status = 'finished';
  state.phase = 'game_over';
  state.phaseDeadlineAt = null;
  state.winnerId = winnerId;
  state.endedAt = now;
  state.auction = null;
  state.pendingDebt = null;
  state.activeTrade = null;
  recordSnapshot(state, now);
  computePostGameAwards(state);
  addLog(state, 'game_over', winnerId, reasonVi, reasonEn, undefined, now);
}

function checkVictory(state: GameState, now: number): boolean {
  const alive = state.players.filter((p) => !p.bankrupt);

  if (state.settings.mode === 'team') {
    const aliveTeams = [...new Set(alive.map((p) => p.teamId).filter((x): x is TeamId => Boolean(x)))];
    if (aliveTeams.length <= 1) {
      const winTeam: TeamId | null = aliveTeams[0] ?? null;
      const topPlayer = winTeam
        ? [...alive.filter((p) => p.teamId === winTeam)].sort(
            (a, b) => calculateNetWorth(state, b) - calculateNetWorth(state, a),
          )[0]
        : null;
      state.winnerTeamId = winTeam;
      finishGame(
        state,
        topPlayer?.id ?? null,
        winTeam ? `Liên minh ${winTeam === 'alpha' ? 'Đỏ (ALPHA)' : 'Xanh (BETA)'} chiến thắng tuyệt đối!` : 'Ván đấu kết thúc!',
        winTeam ? `Team ${winTeam.toUpperCase()} wins the match!` : 'Match finished!',
        now,
      );
      return true;
    }

    const reachedRounds = state.settings.maxRounds > 0 && state.round > state.settings.maxRounds;
    const reachedTime =
      state.settings.maxMinutes > 0 &&
      state.startedAt !== null &&
      now - state.startedAt >= state.settings.maxMinutes * 60_000;

    if (reachedRounds || reachedTime) {
      const alphaNW = calculateTeamNetWorth(state, 'alpha');
      const betaNW = calculateTeamNetWorth(state, 'beta');
      const winTeam: TeamId = alphaNW >= betaNW ? 'alpha' : 'beta';
      const topPlayer = [...state.players.filter((p) => p.teamId === winTeam)].sort(
        (a, b) => calculateNetWorth(state, b) - calculateNetWorth(state, a),
      )[0];
      state.winnerTeamId = winTeam;
      finishGame(
        state,
        topPlayer?.id ?? null,
        `Hết giới hạn! Liên minh ${winTeam === 'alpha' ? 'Đỏ (ALPHA)' : 'Xanh (BETA)'} thắng với tổng tài sản $${Math.max(alphaNW, betaNW).toLocaleString()}.`,
        `Limit reached! Team ${winTeam.toUpperCase()} wins with $${Math.max(alphaNW, betaNW).toLocaleString()} combined net worth.`,
        now,
      );
      return true;
    }
    return false;
  }

  if (alive.length <= 1) {
    const winner = alive[0] ?? null;
    finishGame(
      state,
      winner?.id ?? null,
      winner ? `${winner.name} chiến thắng tuyệt đối!` : 'Ván đấu kết thúc!',
      winner ? `${winner.name} wins the match!` : 'Match finished!',
      now,
    );
    return true;
  }

  const reachedRounds = state.settings.maxRounds > 0 && state.round > state.settings.maxRounds;
  const reachedTime =
    state.settings.maxMinutes > 0 &&
    state.startedAt !== null &&
    now - state.startedAt >= state.settings.maxMinutes * 60_000;

  if (reachedRounds || reachedTime) {
    const sorted = [...alive].sort((a, b) => calculateNetWorth(state, b) - calculateNetWorth(state, a));
    const winner = sorted[0];
    finishGame(
      state,
      winner.id,
      `Hết giới hạn! ${winner.name} thắng với tài sản ròng $${calculateNetWorth(state, winner).toLocaleString()}.`,
      `Limit reached! ${winner.name} wins with $${calculateNetWorth(state, winner).toLocaleString()} net worth.`,
      now,
    );
    return true;
  }
  return false;
}

function stepThroughActiveTiles(
  boardSize: number,
  startPos: number,
  steps: number,
  direction: 1 | -1,
  sealedTiles: number[],
): { newPos: number; passedGo: boolean } {
  const sealed = new Set(sealedTiles);
  let pos = startPos;
  let passedGo = false;
  for (let s = 0; s < steps; s++) {
    let attempts = 0;
    do {
      pos = ((pos + direction) % boardSize + boardSize) % boardSize;
      if (pos === 0) passedGo = true;
      attempts += 1;
    } while (sealed.has(pos) && attempts < boardSize);
  }
  return { newPos: pos, passedGo };
}

export function triggerCataclysm(state: GameState, now: number) {
  const map = getGameMap(state);
  if (!state.sealedTiles) state.sealedTiles = [];
  const sealedSet = new Set(state.sealedTiles);
  const candidates = map.tiles
    .filter((t) => (t.type === 'property' || t.type === 'station' || t.type === 'utility') && !sealedSet.has(t.index))
    .sort((a, b) => (a.price ?? 9999) - (b.price ?? 9999) || a.index - b.index);

  const maxSeal = Math.max(0, Math.min(4, map.boardSize - state.sealedTiles.length - 16));
  const toSeal = candidates.slice(0, maxSeal);
  if (toSeal.length === 0) {
    state.nextCataclysmRound = state.round + 5;
    return;
  }

  const namesVi: string[] = [];
  const namesEn: string[] = [];

  for (const tile of toSeal) {
    state.sealedTiles.push(tile.index);
    sealedSet.add(tile.index);
    namesVi.push(tile.nameVi ?? tile.name);
    namesEn.push(tile.name);

    const prop = state.properties[tile.index];
    if (prop) {
      if (prop.ownerId) {
        const owner = findPlayer(state, prop.ownerId);
        if (owner && !owner.bankrupt) {
          const salvage = Math.round(((tile.price ?? 0) + prop.houses * (tile.houseCost ?? 0)) * 0.5);
          if (salvage > 0) owner.cash += salvage;
        }
      }
      if (prop.houses === 5) state.hotelsRemaining += 1;
      else if (prop.houses > 0) state.housesRemaining += prop.houses;
      prop.ownerId = null;
      prop.houses = 0;
      prop.mortgaged = false;
    }

    for (const c of state.optionContracts ?? []) {
      if (c.status === 'active' && c.tileIndex === tile.index) {
        c.status = 'expired';
      }
    }

    for (const p of state.players) {
      if (!p.bankrupt && p.position === tile.index) {
        let pos = tile.index;
        let guard = 0;
        while (sealedSet.has(pos) && guard < map.boardSize) {
          pos = (pos + 1) % map.boardSize;
          guard += 1;
        }
        p.position = pos;
      }
    }
  }

  state.nextCataclysmRound = state.round + 5;
  addLog(
    state,
    'cataclysm',
    null,
    `Đại Hồng Thủy (Vòng ${state.round}): Đã nhấn chìm ${toSeal.length} ô rẻ nhất — ${namesVi.join(', ')}! Chủ đất nhận 50% đền bù.`,
    `Cataclysm (Round ${state.round}): Sealed ${toSeal.length} cheapest tiles — ${namesEn.join(', ')}! Owners received 50% salvage.`,
    undefined,
    now,
  );
  emitInsight(
    state,
    'scarcity_compression',
    null,
    'Khan hiếm & Nén Không gian',
    'Spatial Scarcity',
    'Khi đất rẻ bị phong ấn, dòng người đổ dồn vào các tài sản đắt giá còn lại — khan hiếm làm biên độ rủi ro và giá trị đất tăng vọt.',
    'When cheaper tiles vanish, traffic concentrates onto premium assets — scarcity dramatically amplifies both value and risk.',
    now,
  );
}

export function triggerChaosDecree(
  state: GameState,
  rng: RngProvider,
  now: number,
  forcedId?: ChaosDecreeId,
) {
  let def = forcedId ? getChaosDecreeById(forcedId) : undefined;
  if (!def) {
    const pool = ALL_CHAOS_DECREES.filter((d) => d.id !== state.activeChaosDecree?.id);
    def = pool[rng.nextInt(pool.length)] ?? ALL_CHAOS_DECREES[0];
  }
  state.chaosCursor = (state.chaosCursor ?? 0) + 1;
  state.activeChaosDecree = {
    id: def.id,
    titleVi: def.titleVi,
    titleEn: def.titleEn,
    descVi: def.descVi,
    descEn: def.descEn,
    startedAtRound: state.round,
    endsAtRound: state.round + def.durationRounds - 1,
    reverseDirection: def.reverseDirection,
    rentMultiplier: def.rentMultiplier,
    goSalaryMultiplier: def.goSalaryMultiplier,
    buildCostMultiplier: def.buildCostMultiplier,
  };
  state.lastCardDrawn = {
    deck: 'global',
    cardId: def.id,
    titleVi: `Thần Ý: ${def.titleVi}`,
    titleEn: `Divine Decree: ${def.titleEn}`,
    descVi: def.descVi,
    descEn: def.descEn,
    isNegative: Boolean(def.isNegative),
    playerId: null,
    drawnAt: now,
  };

  addLog(
    state,
    'chaos_decree',
    null,
    `Thần Ý giáng lâm: [${def.titleVi}] — ${def.descVi}`,
    `Divine Decree: [${def.titleEn}] — ${def.descEn}`,
    undefined,
    now,
  );

  const alive = state.players.filter((p) => !p.bankrupt);
  if (def.immediateSwap && alive.length >= 2) {
    const pool = alive.filter((p) => !p.inJail);
    const swapList = pool.length >= 2 ? pool : alive;
    const idx1 = rng.nextInt(swapList.length);
    let idx2 = rng.nextInt(swapList.length);
    if (idx2 === idx1) idx2 = (idx1 + 1) % swapList.length;
    const a = swapList[idx1];
    const b = swapList[idx2];
    const tmp = a.position;
    a.position = b.position;
    b.position = tmp;
    addLog(
      state,
      'chaos_swap',
      null,
      `Trò đùa của Thần: ${a.name} và ${b.name} bị hoán đổi vị trí cho nhau!`,
      `Trickster Swap: ${a.name} and ${b.name} swapped positions!`,
      undefined,
      now,
    );
  }
  if (def.immediateCash) {
    for (const p of alive) p.cash += def.immediateCash;
  }
  if (def.immediatePot) {
    state.vacationPot += def.immediatePot;
  }
  if (def.robinHood && alive.length >= 2) {
    const sorted = [...alive].sort((a, b) => b.cash - a.cash);
    const richest = sorted[0];
    const poorest = sorted[sorted.length - 1];
    if (richest.id !== poorest.id && richest.cash > 0) {
      const share = Math.round(richest.cash * 0.1);
      if (share > 0) {
        richest.cash -= share;
        poorest.cash += share;
        addLog(
          state,
          'chaos_robin_hood',
          null,
          `Cân Bằng Thiên Đạo: ${richest.name} san sẻ $${share} cho ${poorest.name}!`,
          `Redistribution: ${richest.name} transferred $${share} to ${poorest.name}!`,
          { amount: share },
          now,
        );
      }
    }
  }

  emitInsight(
    state,
    'chaos_shock',
    null,
    'Cú sốc Ngoại sinh',
    'Exogenous Shock',
    'Luật chơi có thể đổi bất ngờ vì biến cố ngoài dự tính — khả năng sống sót phụ thuộc vào dự phòng tiền mặt và sự linh hoạt.',
    'Sudden external shocks reshape payoffs overnight — resilience depends on cash buffers and adaptability.',
    now,
  );
}

function triggerGlobalEvent(state: GameState, rng: RngProvider, now: number, forcedEventId?: string) {
  const map = getGameMap(state);
  let evt: GlobalEventDefinition | undefined;
  if (forcedEventId) {
    evt = getGlobalEventById(forcedEventId);
  }
  if (!evt) {
    const stageFilter = state.round <= 4 ? 'early' : state.round <= 12 ? 'mid' : 'late';
    const eligible = ALL_GLOBAL_EVENTS.filter((e) => e.stage === 'any' || e.stage === stageFilter);
    evt = eligible[rng.nextInt(eligible.length)] ?? ALL_GLOBAL_EVENTS[0];
  }

  state.activeGlobalEvent = {
    eventId: evt.id,
    startedAtRound: state.round,
    endsAtRound: state.round + evt.durationRounds - 1,
  };
  state.lastCardDrawn = {
    deck: 'global',
    cardId: evt.id,
    titleVi: getEventTitle(evt, map, true),
    titleEn: getEventTitle(evt, map, false),
    descVi: getEventDesc(evt, map, true),
    descEn: getEventDesc(evt, map, false),
    isNegative: evt.isCrisis,
    playerId: null,
    drawnAt: now,
  };
  addLog(
    state,
    'global_event',
    null,
    `Sự kiện Toàn cầu: ${getEventTitle(evt, map, true)} — ${getEventDesc(evt, map, true)}`,
    `Global Event: ${getEventTitle(evt, map, false)} — ${getEventDesc(evt, map, false)}`,
    undefined,
    now,
  );

  // One-time immediate effects
  if (evt.modifiers.releaseAllJail) {
    for (const p of state.players) {
      if (!p.bankrupt && p.inJail) {
        p.inJail = false;
        p.jailTurns = 0;
      }
    }
  }
  if (evt.modifiers.globalCashDelta) {
    const delta = evt.modifiers.globalCashDelta;
    for (const p of state.players) {
      if (p.bankrupt) continue;
      if (delta < 0 && isPlayerImmuneToCrisis(state, p)) continue;
      p.cash = Math.max(0, p.cash + delta);
    }
  }
  if (evt.modifiers.perBuildingRepairCost) {
    const perHouse = evt.modifiers.perBuildingRepairCost;
    for (const p of state.players) {
      if (p.bankrupt) continue;
      if (isPlayerImmuneToCrisis(state, p)) continue;
      let cost = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === p.id && prop.houses > 0) {
          cost += prop.houses === 5 ? perHouse * 3 : prop.houses * perHouse;
        }
      }
      if (state.settings.cardMode && p.tycoonId === 'thomas-edison') {
        cost = Math.round(cost * 0.5);
      }
      if (cost > 0) {
        p.cash = Math.max(0, p.cash - cost);
      }
    }
  }
  if (evt.modifiers.wealthTaxThreshold) {
    const threshold = evt.modifiers.wealthTaxThreshold;
    for (const p of state.players) {
      if (p.bankrupt || isPlayerImmuneToCrisis(state, p)) continue;
      if (p.cash > threshold) {
        const levy = Math.round((p.cash - threshold) * 0.1);
        p.cash -= levy;
        if (state.settings.vacationCash) state.vacationPot += levy;
      }
    }
  }
}

function sendPlayerToJail(state: GameState, player: PlayerState, now: number) {
  const map = getGameMap(state);
  const jailIndex = map.tiles.findIndex((t) => t.type === 'jail');
  player.position = jailIndex >= 0 ? jailIndex : Math.floor(map.boardSize / 4);
  player.inJail = true;
  player.jailTurns = 0;
  player.doublesStreak = 0;
  player.stats.jailVisits += 1;
  state.hasRolledThisTurn = true;
  state.phase = 'post_roll';
  state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
  addLog(
    state,
    'jail',
    player.id,
    `${player.name} đã bị đưa vào Nhà Tù!`,
    `${player.name} was sent to Jail!`,
    { tileIndex: player.position },
    now,
  );
}

function chargePlayer(
  state: GameState,
  debtor: PlayerState,
  amount: number,
  creditorId: string | null,
  reason: string,
  now: number,
  options?: { toPot?: boolean; fromRent?: boolean },
): boolean {
  const rounded = Math.max(0, Math.round(amount));
  if (rounded <= 0) return true;

  if (debtor.cash >= rounded) {
    debtor.cash -= rounded;
    if (creditorId) {
      const creditor = findPlayer(state, creditorId);
      if (creditor) {
        creditor.cash += rounded;
        if (options?.fromRent) creditor.stats.rentCollected += rounded;
      }
    } else if (options?.toPot && state.settings.vacationCash) {
      state.vacationPot += state.settings.mode === 'gold_rush' ? rounded * 2 : rounded;
    }
    if (options?.fromRent) debtor.stats.rentPaid += rounded;
    return true;
  }

  // Jakob Fugger penalty: +$50 when rent pushes opponent into debt
  let totalDebt = rounded;
  if (options?.fromRent && creditorId && state.settings.cardMode) {
    const creditor = findPlayer(state, creditorId);
    if (creditor?.tycoonId === 'jakob-fugger') {
      totalDebt += 50;
      addLog(
        state,
        'tycoon_bonus',
        creditor.id,
        `Jakob Fugger phạt thêm $50 vì ${debtor.name} không đủ tiền mặt trả thuê!`,
        `Jakob Fugger adds a $50 penalty because ${debtor.name} fell into debt!`,
        { amount: 50 },
        now,
      );
    }
  }

  state.pendingDebt = {
    debtorId: debtor.id,
    creditorId,
    amount: totalDebt,
    reason,
    toPot: options?.toPot,
    fromRent: options?.fromRent,
  };
  debtor.stats.debtsEntered = (debtor.stats.debtsEntered ?? 0) + 1;
  state.phase = 'debt_resolution';
  state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
  emitInsight(
    state,
    'liquidity_crunch',
    debtor.id,
    'Rủi ro Thanh khoản',
    'Liquidity Crunch',
    'Bạn có thể giàu trên giấy tờ nhưng vẫn vỡ trận nếu thiếu tiền mặt đúng lúc cần trả nợ. Hãy luôn giữ quỹ dự phòng thanh khoản!',
    'You can be asset-rich on paper and still go broke without cash when bills come due. Always keep a liquidity buffer.',
    now,
  );
  addLog(
    state,
    'debt',
    debtor.id,
    `${debtor.name} thiếu tiền mặt ($${debtor.cash}/$${totalDebt}) — mở pha xử lý nợ!`,
    `${debtor.name} owes $${totalDebt} (has $${debtor.cash}) — debt resolution opened!`,
    { amount: totalDebt },
    now,
  );
  return false;
}

function handlePassGo(state: GameState, player: PlayerState, landedExact: boolean, now: number) {
  let salary = state.settings.goSalary;
  if (state.settings.mode === 'gold_rush') salary *= 2;
  if (landedExact && state.settings.doubleGoBonus) salary *= 2;
  if (state.settings.mode === 'chaos' && state.activeChaosDecree?.goSalaryMultiplier) {
    salary = Math.round(salary * state.activeChaosDecree.goSalaryMultiplier);
  }
  if (state.settings.mode === 'externalities' && state.econ) {
    const projectBonus = state.econ.publicProjects
      .filter((pr) => pr.completed)
      .reduce((acc, pr) => acc + pr.goSalaryBonus, 0);
    salary += projectBonus;
    if (state.econ.prosperityIndex >= 80) salary += 50;
    else if (state.econ.prosperityIndex < 50) salary = Math.round(salary * 0.75);
  }
  if (state.settings.cardMode && player.tycoonId === 'croesus') salary += 75;

  player.cash += salary;
  let note = '';
  let noteEn = '';

  // Loan interest on GO in boom_bust / monetary_policy
  if (
    (state.settings.mode === 'boom_bust' || state.settings.mode === 'monetary_policy') &&
    player.bankDebt > 0
  ) {
    const interest = Math.round(player.bankDebt * (state.econ?.baseInterestRate ?? 0.08));
    if (interest > 0) {
      note += ` (lãi vay -$${interest})`;
      noteEn += ` (loan interest -$${interest})`;
      const paid = chargePlayer(state, player, interest, null, 'Loan Interest', now);
      if (!paid) {
        emitInsight(
          state,
          'leverage_bust',
          player.id,
          'Rủi ro Đòn bẩy Tài chính',
          'Leverage Risk',
          `Vay nợ giúp mở rộng nhanh khi lãi thấp, nhưng khi lãi vay tăng lên ${Math.round((state.econ?.baseInterestRate ?? 0.08) * 100)}%, gánh nặng trả lãi có thể đánh sập dòng tiền của bạn.`,
          `Debt accelerates growth while rates are cheap, but when rates jump to ${Math.round((state.econ?.baseInterestRate ?? 0.08) * 100)}%, interest service can crush cash flow.`,
          now,
        );
      }
    }
  }

  // Hetty Green: 10% cash interest up to $300 passing GO
  if (state.settings.cardMode && player.tycoonId === 'hetty-green') {
    const interest = Math.min(300, Math.round(player.cash * 0.1));
    if (interest > 0) {
      player.cash += interest;
      note = ` (+$${interest} lãi kép Hetty Green)`;
      noteEn = ` (+$${interest} Hetty Green interest)`;
    }
  }

  // Repay Rothschild emergency loan
  if (player.rothschildLoanOwed > 0) {
    const repay = Math.min(player.cash, player.rothschildLoanOwed);
    player.cash -= repay;
    player.rothschildLoanOwed -= repay;
    note += ` (trả nợ Rothschild -$${repay})`;
    noteEn += ` (repaid Rothschild -$${repay})`;
  }

  addLog(
    state,
    'pass_go',
    player.id,
    `${player.name} nhận $${salary} khi ${landedExact ? 'đáp đúng' : 'đi qua'} ô Bắt đầu${note}.`,
    `${player.name} collected $${salary} ${landedExact ? 'landing on' : 'passing'} GO${noteEn}.`,
    { amount: salary, tileIndex: 0 },
    now,
  );
}

function drawAndApplyCard(
  state: GameState,
  player: PlayerState,
  deckKind: 'chance' | 'community',
  rng: RngProvider,
  now: number,
) {
  const map = getGameMap(state);
  let card: LocalSignatureCard;
  let actualDeck: 'chance' | 'community' | 'signature' = deckKind;

  // In Card Mode, 50% chance to draw from the Map's Local Signature Deck
  if (state.settings.cardMode && map.signatureDeck.length > 0 && rng.nextInt(2) === 0) {
    actualDeck = 'signature';
    card = map.signatureDeck[state.signatureCursor % map.signatureDeck.length];
    state.signatureCursor += 1;
  } else if (deckKind === 'chance') {
    card = CLASSIC_CHANCE_DECK[state.chanceCursor % CLASSIC_CHANCE_DECK.length];
    state.chanceCursor += 1;
  } else {
    card = CLASSIC_COMMUNITY_DECK[state.communityCursor % CLASSIC_COMMUNITY_DECK.length];
    state.communityCursor += 1;
  }

  state.lastCardDrawn = {
    deck: actualDeck,
    cardId: card.id,
    titleVi: card.titleVi,
    titleEn: card.titleEn,
    descVi: card.descVi,
    descEn: card.descEn,
    isNegative: card.isNegative,
    playerId: player.id,
    drawnAt: now,
  };

  addLog(
    state,
    'card_drawn',
    player.id,
    `${player.name} rút thẻ [${card.titleVi}]: ${card.descVi}`,
    `${player.name} drew [${card.titleEn}]: ${card.descEn}`,
    undefined,
    now,
  );

  const eff = card.effect;
  switch (eff.kind) {
    case 'cash': {
      if (eff.amount < 0) {
        if (state.settings.cardMode && player.tycoonId === 'cosimo-medici' && !player.mediciCardBlocked) {
          player.mediciCardBlocked = true;
          addLog(
            state,
            'tycoon_bonus',
            player.id,
            `Cosimo de’ Medici đã chặn lá thẻ trừ tiền cho ${player.name}!`,
            `Cosimo de’ Medici blocked a negative cash card for ${player.name}!`,
            undefined,
            now,
          );
          return;
        }
        chargePlayer(state, player, Math.abs(eff.amount), null, card.titleVi, now, { toPot: true });
      } else {
        player.cash += eff.amount;
      }
      break;
    }
    case 'cash_all_others': {
      const others = state.players.filter((p) => !p.bankrupt && p.id !== player.id);
      if (eff.amount > 0) {
        for (const o of others) {
          const paid = Math.min(o.cash, eff.amount);
          o.cash -= paid;
          player.cash += paid;
        }
      } else {
        const payEach = Math.abs(eff.amount);
        const total = payEach * others.length;
        if (player.cash >= total) {
          player.cash -= total;
          for (const o of others) o.cash += payEach;
        } else {
          chargePlayer(state, player, total, null, card.titleVi, now);
        }
      }
      break;
    }
    case 'tag_dividend': {
      let count = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === player.id) {
          const t = map.tiles[prop.tileIndex];
          if (t.tags?.includes(eff.tag)) count += 1;
        }
      }
      const payout = count * eff.perTile;
      if (payout > 0) {
        player.cash += payout;
        addLog(
          state,
          'tag_dividend',
          player.id,
          `${player.name} nhận $${payout} cổ tức #${eff.tag} (${count} ô).`,
          `${player.name} earned $${payout} from ${count} #${eff.tag} tiles.`,
          { amount: payout },
          now,
        );
      }
      break;
    }
    case 'repair': {
      let cost = 0;
      for (const prop of Object.values(state.properties)) {
        if (prop.ownerId === player.id && prop.houses > 0) {
          cost += prop.houses === 5 ? eff.perHotel : prop.houses * eff.perHouse;
        }
      }
      if (state.settings.cardMode && player.tycoonId === 'thomas-edison') {
        cost = Math.round(cost * 0.5);
      }
      if (cost > 0) {
        chargePlayer(state, player, cost, null, card.titleVi, now, { toPot: true });
      }
      break;
    }
    case 'move_to_go': {
      player.position = 0;
      handlePassGo(state, player, true, now);
      break;
    }
    case 'jail_free_card': {
      player.jailFreeCards += 1;
      break;
    }
    case 'go_to_jail': {
      sendPlayerToJail(state, player, now);
      break;
    }
    case 'trigger_event': {
      if (state.settings.cardMode) {
        triggerGlobalEvent(state, rng, now, eff.eventId);
      }
      break;
    }
  }
}

function resolveLanding(
  state: GameState,
  player: PlayerState,
  diceTotal: number,
  rng: RngProvider,
  now: number,
) {
  const map = getGameMap(state);
  const tile = map.tiles[player.position];
  const prop = state.properties[tile.index];
  if (prop) prop.timesVisited += 1;

  state.phase = 'post_roll';
  state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);

  switch (tile.type) {
    case 'go':
      // Pass GO handler already credited double bonus
      break;
    case 'jail':
      addLog(state, 'visit_jail', player.id, `${player.name} ghé thăm Nhà Tù.`, `${player.name} is just visiting Jail.`, { tileIndex: tile.index }, now);
      break;
    case 'go-to-jail':
      sendPlayerToJail(state, player, now);
      break;
    case 'vacation': {
      if (state.settings.vacationCash && state.vacationPot > 0) {
        const pot = state.vacationPot;
        player.cash += pot;
        player.stats.vacationPotCollected = (player.stats.vacationPotCollected ?? 0) + pot;
        state.vacationPot = 0;
        addLog(
          state,
          'vacation_pot',
          player.id,
          `${player.name} nhận trọn quỹ Nghỉ Mát $${pot}!`,
          `${player.name} collected the $${pot} Vacation Cash pot!`,
          { amount: pot, tileIndex: tile.index },
          now,
        );
      }
      break;
    }
    case 'tax': {
      if (state.settings.cardMode && player.tycoonId === 'mansa-musa' && !player.mansaTaxWaived) {
        player.mansaTaxWaived = true;
        addLog(
          state,
          'tycoon_bonus',
          player.id,
          `Mansa Musa miễn thuế lần đầu cho ${player.name}!`,
          `Mansa Musa waived ${player.name}’s first tax payment!`,
          { tileIndex: tile.index },
          now,
        );
        break;
      }
      const tax = calculateTaxAmount(state, tile, player);
      addLog(
        state,
        'tax',
        player.id,
        `${player.name} nộp $${tax} tại ${getTileLabel(map, tile.index, true)}.`,
        `${player.name} pays $${tax} tax at ${getTileLabel(map, tile.index, false)}.`,
        { amount: tax, tileIndex: tile.index },
        now,
      );
      chargePlayer(state, player, tax, null, tile.name, now, { toPot: true });
      break;
    }
    case 'chance':
      drawAndApplyCard(state, player, 'chance', rng, now);
      break;
    case 'community':
      drawAndApplyCard(state, player, 'community', rng, now);
      break;
    case 'property':
    case 'station':
    case 'utility': {
      if (!prop) break;
      if (state.settings.mode === 'fx_trade' && state.econ) {
        const curr = getTileCurrency(map, tile.index);
        state.econ.zoneVolume[curr] = (state.econ.zoneVolume[curr] ?? 10) + 12;
      }

      // Equity mode: fractional shares & dividend distribution
      if (state.settings.mode === 'equity' && state.econ) {
        const bankRem = getRemainingBankShares(state, tile.index);
        if (bankRem > 0) {
          state.pendingBuyTile = tile.index;
          state.phase = 'awaiting_buy';
          state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
          break;
        }
        const sharesMap = getTileSharesMap(state, tile.index);
        const majorityId = getMajorityShareholderId(state, tile.index);
        const refOwnerId =
          majorityId ??
          Object.entries(sharesMap).sort((a, b) => b[1] - a[1])[0]?.[0] ??
          prop.ownerId;
        const refOwner = refOwnerId ? findPlayer(state, refOwnerId) : undefined;
        if (refOwner && !refOwner.bankrupt) {
          const totalRent = calculateRent(state, tile, refOwner, player, diceTotal);
          if (totalRent > 0) {
            const payouts: Array<{ holder: PlayerState; div: number }> = [];
            let payableToOthers = 0;
            for (const [holderId, qty] of Object.entries(sharesMap)) {
              if (holderId === player.id || qty <= 0) continue;
              const holder = findPlayer(state, holderId);
              if (!holder || holder.bankrupt) continue;
              const div = Math.round((totalRent * qty) / SHARES_PER_TILE);
              if (div > 0) {
                payouts.push({ holder, div });
                payableToOthers += div;
              }
            }
            if (payableToOthers > 0) {
              prop.totalRentEarned += payableToOthers;
              if (player.cash >= payableToOthers) {
                player.cash -= payableToOthers;
                player.stats.rentPaid += payableToOthers;
                for (const { holder, div } of payouts) {
                  holder.cash += div;
                  holder.stats.rentCollected += div;
                }
              } else {
                // Distribute available cash proportionally without creating money out of thin air
                const avail = player.cash;
                let distributed = 0;
                for (let i = 0; i < payouts.length; i++) {
                  const { holder, div } = payouts[i];
                  const part =
                    i === payouts.length - 1
                      ? Math.max(0, avail - distributed)
                      : Math.floor((avail * div) / payableToOthers);
                  holder.cash += part;
                  holder.stats.rentCollected += part;
                  distributed += part;
                }
                player.cash = 0;
                player.stats.rentPaid += distributed;
                const largest = [...payouts].sort((a, b) => b.div - a.div)[0];
                const shortfall = payableToOthers - distributed;
                if (shortfall > 0) {
                  chargePlayer(
                    state,
                    player,
                    shortfall,
                    largest?.holder.id ?? null,
                    `Dividend shortfall at ${tile.name}`,
                    now,
                    { fromRent: true },
                  );
                }
              }
              addLog(
                state,
                'dividend',
                player.id,
                `${player.name} trả $${payableToOthers} cổ tức thuê chia theo cổ phần tại ${getTileLabel(map, tile.index, true)}.`,
                `${player.name} paid $${payableToOthers} dividend rent split by share ownership at ${getTileLabel(map, tile.index, false)}.`,
                { amount: payableToOthers, tileIndex: tile.index },
                now,
              );
              emitInsight(
                state,
                'equity_diversification',
                player.id,
                'Cổ phần hóa & Đa dạng hóa',
                'Fractional Ownership & Dividends',
                'Chia nhỏ tài sản thành cổ phần giúp nhiều người cùng chia sẻ dòng tiền cổ tức và giảm rủi ro "đóng băng vốn" vào một ô duy nhất.',
                'Splitting assets into shares lets multiple holders earn proportional dividends and improves liquidity over locked whole-tile ownership.',
                now,
              );
            }
          }
        }
        break;
      }

      if (!prop.ownerId) {
        const activeOpt = getActiveOptionForTile(state, tile.index);
        if (activeOpt && activeOpt.writerId === null && activeOpt.holderId !== player.id) {
          const holder = findPlayer(state, activeOpt.holderId);
          addLog(
            state,
            'option_locked',
            player.id,
            `Ô ${getTileLabel(map, tile.index, true)} đang được ${holder?.name ?? 'người chơi khác'} giữ quyền chọn mua đến vòng ${activeOpt.expiresAtRound}.`,
            `${getTileLabel(map, tile.index, false)} is reserved under an option contract by ${holder?.name ?? 'another player'} until round ${activeOpt.expiresAtRound}.`,
            { tileIndex: tile.index },
            now,
          );
          break;
        }
        const price = calculateBuyPrice(state, tile, player);
        if (state.settings.mode === 'pure_auction') {
          startAuction(state, tile.index, [], now);
        } else if (player.cash >= price || state.settings.liveAuction || state.settings.optionContracts) {
          state.pendingBuyTile = tile.index;
          state.phase = 'awaiting_buy';
          state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
        }
      } else if (prop.ownerId !== player.id) {
        const owner = findPlayer(state, prop.ownerId);
        if (!owner || owner.bankrupt) break;
        const rent = calculateRent(state, tile, owner, player, diceTotal);
        if (rent > 0) {
          prop.totalRentEarned += rent;
          if (state.settings.mode === 'antitrust' && state.econ) {
            const markup = state.econ.tileRentMarkup[tile.index] ?? 1;
            const { bypassed } = calculateElasticityFactor(markup);
            if (bypassed) {
              addLog(
                state,
                'bypass_toll',
                player.id,
                `Độ co giãn kích hoạt! Giá thuê ${markup.toFixed(1)}× quá cao, ${player.name} đi đường vòng chỉ trả $${rent}.`,
                `Elasticity triggered! Markup ${markup.toFixed(1)}× was too high — ${player.name} bypassed for only $${rent}.`,
                { amount: rent, tileIndex: tile.index },
                now,
              );
              emitInsight(
                state,
                'antitrust_elasticity',
                owner.id,
                'Độ co giãn của Cầu theo Giá',
                'Price Elasticity of Demand',
                'Tối đa hóa mức giá ≠ tối đa hóa doanh thu! Khi tăng giá quá ngưỡng, khách hàng bỏ sang lựa chọn thay thế khiến tổng thu sụt giảm.',
                'Maximizing price ≠ maximizing revenue! Above the threshold, demand substitutes away and total revenue collapses.',
                now,
              );
            }
          }
          addLog(
            state,
            'rent',
            player.id,
            `${player.name} trả $${rent} tiền thuê tại ${getTileLabel(map, tile.index, true)} cho ${owner.name}.`,
            `${player.name} pays $${rent} rent at ${getTileLabel(map, tile.index, false)} to ${owner.name}.`,
            { amount: rent, tileIndex: tile.index },
            now,
          );
          if (rent >= 200) {
            emitInsight(
              state,
              'capital_compounding',
              player.id,
              'Lợi suất Quy mô Vốn',
              'Marginal Return on Capital',
              `Một cú trả $${rent} cho thấy dòng tiền tập trung ở các ô đã đầu tư lớn — vốn không đứng yên, nó tạo ra lợi thế kép.`,
              `A $${rent} rent hit shows how heavily improved assets concentrate cash flow — compounding capital creates nonlinear advantage.`,
              now,
            );
          }
          chargePlayer(state, player, rent, owner.id, `Rent at ${tile.name}`, now, { fromRent: true });
        }
      }
      break;
    }
  }
}

function startAuction(state: GameState, tileIndex: number, queue: number[], now: number) {
  const eligible = state.players.filter((p) => !p.bankrupt).map((p) => p.id);
  const map = getGameMap(state);
  if (eligible.length === 0) {
    state.auction = null;
    state.phase = 'post_roll';
    return;
  }
  state.pendingBuyTile = null;
  state.auction = {
    tileIndex,
    currentBid: 0,
    highestBidderId: null,
    minIncrement: state.settings.auctionMinIncrement,
    eligiblePlayerIds: eligible,
    passedPlayerIds: [],
    deadlineAt: getDeadline(now, state.settings.auctionTimerSeconds),
    remainingQueue: queue,
    history: [],
  };
  state.phase = 'auction';
  state.phaseDeadlineAt = state.auction.deadlineAt;
  addLog(
    state,
    'auction_start',
    null,
    `Mở đấu giá trực tiếp ô ${getTileLabel(map, tileIndex, true)}!`,
    `Live auction started for ${getTileLabel(map, tileIndex, false)}!`,
    { tileIndex },
    now,
  );
}

function finalizeAuction(state: GameState, now: number) {
  const auction = state.auction;
  if (!auction) return;
  const map = getGameMap(state);
  const tile = map.tiles[auction.tileIndex];

  if (auction.highestBidderId && auction.currentBid > 0) {
    const winner = findPlayer(state, auction.highestBidderId);
    if (winner && !winner.bankrupt && winner.cash >= auction.currentBid) {
      winner.cash -= auction.currentBid;
      state.properties[tile.index].ownerId = winner.id;
      if (state.settings.mode === 'equity' && state.econ) {
        state.econ.tileShares[tile.index] = { [winner.id]: SHARES_PER_TILE };
      }
      winner.stats.auctionsWon += 1;

      let rebateMsgVi = '';
      let rebateMsgEn = '';
      if (state.settings.cardMode && winner.tycoonId === 'jp-morgan') {
        const rebate = Math.round(auction.currentBid * 0.15);
        winner.cash += rebate;
        rebateMsgVi = ` (J.P. Morgan hoàn $${rebate})`;
        rebateMsgEn = ` (J.P. Morgan rebate $${rebate})`;
      }

      addLog(
        state,
        'auction_win',
        winner.id,
        `${winner.name} thắng đấu giá ${getTileLabel(map, tile.index, true)} với giá $${auction.currentBid}${rebateMsgVi}!`,
        `${winner.name} won ${getTileLabel(map, tile.index, false)} at auction for $${auction.currentBid}${rebateMsgEn}!`,
        { amount: auction.currentBid, tileIndex: tile.index },
        now,
      );
      const listPrice = tile.price ?? auction.currentBid;
      emitInsight(
        state,
        'price_discovery',
        winner.id,
        'Khám phá Giá (Price Discovery)',
        'Price Discovery',
        auction.currentBid > listPrice
          ? `Giá đấu ($${auction.currentBid}) vượt giá niêm yết ($${listPrice}) — khi cả bàn cùng thèm, giá trị thực phản ánh kỳ vọng tương lai.`
          : `Giá đấu ($${auction.currentBid}) thấp hơn giá niêm yết ($${listPrice}) — đấu giá công khai luôn tìm ra mức giá cân bằng theo cầu.`,
        auction.currentBid > listPrice
          ? `Winning bid ($${auction.currentBid}) exceeded list price ($${listPrice}) — competitive bidding reveals future-value expectations.`
          : `Winning bid ($${auction.currentBid}) cleared below list price ($${listPrice}) — open auctions discover true demand-clearing price.`,
        now,
      );
      if (tile.groupId) checkMonopolyGain(state, winner, tile.groupId, now);
    }
  } else {
    addLog(
      state,
      'auction_end',
      null,
      `Không ai trả giá cho ${getTileLabel(map, tile.index, true)}.`,
      `No bids placed for ${getTileLabel(map, tile.index, false)}.`,
      { tileIndex: tile.index },
      now,
    );
  }

  const nextQueue = [...auction.remainingQueue];
  state.auction = null;
  if (nextQueue.length > 0) {
    const nextTile = nextQueue.shift()!;
    startNextBankForfeitOrAuction(state, nextTile, nextQueue, now);
    return;
  }

  state.phase = 'post_roll';
  state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
}

function startNextBankForfeitOrAuction(state: GameState, tileIndex: number, queue: number[], now: number) {
  if (state.settings.cardMode) {
    const crassus = state.players.find((p) => !p.bankrupt && p.tycoonId === 'crassus');
    const tile = getTile(state, tileIndex);
    const buyoutPrice = Math.round((tile.price ?? 0) * 0.75);
    if (crassus && crassus.cash >= buyoutPrice) {
      state.crassusBuyout = {
        playerId: crassus.id,
        tileIndex,
        buyoutPrice,
        remainingQueue: queue,
      };
      state.phase = 'crassus_buyout';
      state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
      return;
    }
  }
  startAuction(state, tileIndex, queue, now);
}

function executeBankruptcy(state: GameState, debtor: PlayerState, creditorId: string | null, now: number) {
  debtor.bankrupt = true;
  debtor.stats.bankruptAtRound = state.round;
  state.pendingDebt = null;
  for (const c of state.optionContracts ?? []) {
    if (c.status === 'active' && (c.holderId === debtor.id || c.writerId === debtor.id)) {
      c.status = 'expired';
    }
  }
  const map = getGameMap(state);

  const ownedProps = Object.values(state.properties).filter((p) => p.ownerId === debtor.id);
  const creditor = creditorId ? findPlayer(state, creditorId) : undefined;

  if (creditor && !creditor.bankrupt) {
    creditor.cash += debtor.cash;
    creditor.jailFreeCards += debtor.jailFreeCards;
    debtor.cash = 0;
    debtor.jailFreeCards = 0;

    const mortgagedTiles: number[] = [];
    for (const prop of ownedProps) {
      prop.ownerId = creditor.id;
      if (prop.mortgaged) mortgagedTiles.push(prop.tileIndex);
      const tile = map.tiles[prop.tileIndex];
      if (tile.groupId) checkWidowQingBonus(state, creditor, tile.groupId, now);
    }

    addLog(
      state,
      'bankrupt',
      debtor.id,
      `${debtor.name} phá sản! Toàn bộ tài sản chuyển cho ${creditor.name}.`,
      `${debtor.name} went bankrupt! All assets transferred to ${creditor.name}.`,
      undefined,
      now,
    );

    if (checkVictory(state, now)) return;

    if (mortgagedTiles.length > 0) {
      state.pendingMortgagedTransfer = {
        playerId: creditor.id,
        tileIndex: mortgagedTiles.shift()!,
        remainingTiles: mortgagedTiles,
        returnPhase: 'post_roll',
      };
      state.phase = 'mortgaged_transfer';
      state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
      return;
    }
    state.phase = 'post_roll';
    state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
  } else {
    // Bankrupt to Bank
    if (state.settings.vacationCash && debtor.cash > 0) {
      state.vacationPot += debtor.cash;
    }
    debtor.cash = 0;
    debtor.jailFreeCards = 0;
    const forfeited: number[] = [];
    for (const prop of ownedProps) {
      if (prop.houses === 5) state.hotelsRemaining += 1;
      else if (prop.houses > 0) state.housesRemaining += prop.houses;
      prop.houses = 0;
      prop.mortgaged = false;
      prop.ownerId = null;
      forfeited.push(prop.tileIndex);
    }

    addLog(
      state,
      'bankrupt',
      debtor.id,
      `${debtor.name} phá sản về Ngân hàng (${forfeited.length} ô đất bị thu hồi).`,
      `${debtor.name} went bankrupt to the Bank (${forfeited.length} tiles forfeited).`,
      undefined,
      now,
    );

    if (checkVictory(state, now)) return;

    if (state.settings.bankruptcyPolicy === 'auction' && forfeited.length > 0) {
      const first = forfeited.shift()!;
      startNextBankForfeitOrAuction(state, first, forfeited, now);
      return;
    }
    state.phase = 'post_roll';
    state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
  }
}

function advanceTurn(state: GameState, rng: RngProvider, now: number) {
  if (checkVictory(state, now)) return;

  const prev = state.players[state.currentPlayerIndex];
  if (prev) {
    prev.tradesThisTurn = 0;
    prev.housesBuiltThisTurn = 0;
    prev.houseSpendThisTurn = 0;
    // Henry Ford doesn't wait; refund already handled immediately when reaching 2+ houses
  }

  const total = state.players.length;
  let nextIdx = state.currentPlayerIndex;
  let wrappedRound = false;
  for (let i = 0; i < total; i++) {
    nextIdx = (nextIdx + 1) % total;
    if (nextIdx === 0) wrappedRound = true;
    if (!state.players[nextIdx].bankrupt) break;
  }

  state.currentPlayerIndex = nextIdx;
  state.turnNumber += 1;
  state.hasRolledThisTurn = false;
  state.pendingBuyTile = null;
  state.pendingAstorMove = null;
  state.activeTrade = null;

  if (wrappedRound) {
    state.round += 1;
    // Expire overdue option contracts
    const map = getGameMap(state);
    for (const c of state.optionContracts ?? []) {
      if (c.status === 'active' && state.round > c.expiresAtRound) {
        c.status = 'expired';
        const holder = findPlayer(state, c.holderId);
        addLog(
          state,
          'option_expired',
          c.holderId,
          `Quyền chọn ô ${getTileLabel(map, c.tileIndex, true)} của ${holder?.name ?? c.holderId} đã đáo hạn (mất phí $${c.premium}).`,
          `${holder?.name ?? c.holderId}’s option on ${getTileLabel(map, c.tileIndex, false)} expired (premium $${c.premium} forfeited).`,
          { amount: c.premium, tileIndex: c.tileIndex },
          now,
        );
        emitInsight(
          state,
          'option_asymmetry',
          c.holderId,
          'Quyền chọn mua (Asymmetric Payoff)',
          'Option Asymmetry',
          'Với hợp đồng quyền chọn, phần lỗ tối đa bị chặn ở khoản phí đã trả trước — còn nếu thị trường tăng vọt, lợi nhuận là không giới hạn.',
          'With a call option, downside is capped at the upfront premium while upside remains open if the asset rallies.',
          now,
        );
      }
    }
    recordSnapshot(state, now);
    if (checkVictory(state, now)) return;
    if (state.settings.mode === 'gold_rush') {
      state.vacationPot += 150;
    }
    if (
      state.settings.mode === 'cataclysm' &&
      state.nextCataclysmRound !== null &&
      state.round >= state.nextCataclysmRound
    ) {
      triggerCataclysm(state, now);
    }
    if (
      state.settings.mode === 'chaos' &&
      (!state.activeChaosDecree || state.round > state.activeChaosDecree.endsAtRound)
    ) {
      triggerChaosDecree(state, rng, now);
    }
    if (
      state.settings.mode === 'chaos' &&
      (!state.activeChaosDecree || state.round > state.activeChaosDecree.endsAtRound)
    ) {
      triggerChaosDecree(state, rng, now);
    }

    // Phase 3 Economics round-wrap ticks
    if (state.settings.mode === 'boom_bust' && state.round > state.econ.macroPhaseEndsAtRound) {
      const order: MacroCyclePhase[] = ['growth', 'boom', 'bust', 'recovery'];
      const nextPhase = order[(order.indexOf(state.econ.macroPhase) + 1) % order.length];
      const mods = getMacroModifiers(nextPhase);
      state.econ.macroPhase = nextPhase;
      state.econ.macroPhaseEndsAtRound = state.round + 2;
      state.econ.baseInterestRate = mods.interestRate;
      state.econ.priceLevelIndex =
        nextPhase === 'boom' ? 124 : nextPhase === 'bust' ? 80 : nextPhase === 'growth' ? 106 : 95;
      addLog(
        state,
        'econ_cycle',
        null,
        `Chu kỳ Kinh tế chuyển sang pha [${mods.labelVi}] (Lãi vay ${Math.round(mods.interestRate * 100)}%, Giá thuê ×${mods.rentMult}).`,
        `Macro Cycle shifted to [${mods.labelEn}] (Rate ${Math.round(mods.interestRate * 100)}%, Rent ×${mods.rentMult}).`,
        undefined,
        now,
      );
      if (nextPhase === 'bust') {
        emitInsight(
          state,
          'leverage_bust',
          null,
          'Suy thoái & Rủi ro Đòn bẩy',
          'Bust Cycle & Leverage',
          'Khi kinh tế rơi vào Suy thoái, tiền thuê tụt giảm đúng lúc lãi suất nhảy vọt — người cầm tiền mặt có lợi thế lớn nhất để mua rẻ.',
          'During a Bust, rents fall just as interest rates spike — cash holders gain maximum bargaining power to buy distressed assets.',
          now,
        );
      }
    }

    if (state.settings.mode === 'antitrust') {
      const totalRent = state.players.reduce((acc, p) => acc + p.stats.rentCollected, 0);
      const shareMap: Record<string, number> = {};
      for (const p of state.players) {
        shareMap[p.id] = totalRent > 0 ? p.stats.rentCollected / totalRent : 0;
      }
      state.econ.playerRentShare = shareMap;
      if (state.round >= 4 && totalRent >= 300) {
        for (const p of state.players) {
          if (p.bankrupt) continue;
          const share = shareMap[p.id] ?? 0;
          const owned = Object.values(state.properties).filter((pr) => pr.ownerId === p.id);
          if (share > 0.4 && owned.length >= 3) {
            const tax = Math.max(40, Math.round(p.cash * 0.15));
            p.cash = Math.max(0, p.cash - tax);
            state.econ.antitrustFineCount[p.id] = (state.econ.antitrustFineCount[p.id] ?? 0) + 1;
            if (state.settings.vacationCash) state.vacationPot += tax;
            addLog(
              state,
              'antitrust_tax',
              p.id,
              `Cơ quan Chống Độc Quyền phạt ${p.name} $${tax} vì chiếm ${Math.round(share * 100)}% thị phần doanh thu!`,
              `Antitrust Regulator taxed ${p.name} $${tax} for holding ${Math.round(share * 100)}% market share!`,
              { amount: tax },
              now,
            );
            emitInsight(
              state,
              'antitrust_elasticity',
              p.id,
              'Luật Chống Độc Quyền',
              'Antitrust Regulation',
              'Khi một thực thể vượt 40% thị phần doanh thu, động lực cạnh tranh suy giảm — thuế điều tiết buộc tái phân bổ cơ hội cho toàn thị trường.',
              'When one player exceeds 40% market share, competitive pressure erodes — antitrust taxes keep the market contestable.',
              now,
            );
          }
        }
      }
    }

    if (state.settings.mode === 'externalities' && state.econ.prosperityIndex < 50) {
      for (const p of state.players) {
        if (p.bankrupt) continue;
        const indCount = Object.entries(state.econ.tileBuildingKind).filter(
          ([idxStr, kind]) => kind === 'industrial' && state.properties[Number(idxStr)]?.ownerId === p.id,
        ).length;
        if (indCount > 0) {
          const pigouTax = indCount * 40;
          p.cash = Math.max(0, p.cash - pigouTax);
          if (state.settings.vacationCash) state.vacationPot += pigouTax;
          addLog(
            state,
            'pigouvian_tax',
            p.id,
            `Thuế Ngoại tác (Pigouvian): ${p.name} nộp $${pigouTax} do chỉ số Môi trường xuống thấp (${state.econ.prosperityIndex}/100).`,
            `Pigouvian Tax: ${p.name} paid $${pigouTax} due to low Prosperity Index (${state.econ.prosperityIndex}/100).`,
            { amount: pigouTax },
            now,
          );
          emitInsight(
            state,
            'tragedy_of_commons',
            p.id,
            'Bi kịch Tài nguyên Chung',
            'Tragedy of the Commons',
            'Khi lợi nhuận xưởng công nghiệp về túi riêng nhưng ô nhiễm cả bàn gánh, thị trường sụp đổ cho đến khi thuế Pigouvian định giá lại chi phí xã hội.',
            'Private profits with shared pollution damage everyone until a Pigouvian tax internalizes the social cost.',
            now,
          );
        }
      }
    }

    if (state.settings.mode === 'fx_trade') {
      const codes: CurrencyCode[] = ['AUR', 'DUC', 'DRA', 'DEN'];
      const scores: Record<CurrencyCode, number> = { AUR: 0, DUC: 0, DRA: 0, DEN: 0 };
      for (const c of codes) {
        scores[c] = state.econ.zoneVolume[c] ?? 10;
      }
      for (const prop of Object.values(state.properties)) {
        if (prop.houses > 0) {
          const c = getTileCurrency(map, prop.tileIndex);
          scores[c] += prop.houses * 20;
        }
      }
      const avg = (scores.AUR + scores.DUC + scores.DRA + scores.DEN) / 4;
      for (const c of codes) {
        const raw = avg > 0 ? scores[c] / avg : 1;
        state.econ.fxRates[c] = Math.round(Math.max(0.65, Math.min(1.65, raw)) * 100) / 100;
      }
      emitInsight(
        state,
        'fx_floating_rates',
        null,
        'Tỷ giá Thả nổi',
        'Floating Exchange Rates',
        'Vùng càng hút vốn và xây dựng mạnh thì đồng tiền càng tăng giá — làm tài sản vùng đó đắt hơn với người ngoài và tạo rủi ro tỷ giá.',
        'Strong capital inflows appreciate a zone’s currency, raising prices for outsiders and introducing cross-border FX risk.',
        now,
      );
    }

    if (state.settings.mode === 'speculation') {
      for (const r of state.econ.rumors) {
        if (!r.resolved && state.round >= r.resolvesAtRound) {
          r.resolved = true;
          if (r.isTrue) {
            state.econ.groupSentiment[r.groupId] = r.direction === 'surge' ? 1.45 : 0.65;
            addLog(
              state,
              'rumor_resolved',
              null,
              `Xác nhận tin THẬT tại cụm ${r.groupNameVi}: Giá trị điều chỉnh ×${state.econ.groupSentiment[r.groupId]}!`,
              `Confirmed TRUE rumor on ${r.groupNameEn}: Value multiplier now ×${state.econ.groupSentiment[r.groupId]}!`,
              undefined,
              now,
            );
          } else {
            state.econ.groupSentiment[r.groupId] = r.direction === 'surge' ? 0.85 : 1.0;
            addLog(
              state,
              'rumor_resolved',
              null,
              `Bong bóng vỡ! Tin về cụm ${r.groupNameVi} chỉ là NHIỄU — giá trị quay về thực tế!`,
              `Bubble burst! The rumor about ${r.groupNameEn} was NOISE — prices snapped back!`,
              undefined,
              now,
            );
            emitInsight(
              state,
              'speculative_bubble',
              null,
              'Bong bóng & Thông tin Bất đối xứng',
              'Speculative Bubble & Noise',
              'Khi mọi người chạy theo tin đồn thiếu kiểm chứng, giá tách rời giá trị thực — và khi sự thật lộ ra, bong bóng vỡ đột ngột.',
              'Herding on unverified noise drives prices far from fundamentals — and bubbles snap sharply once truth arrives.',
              now,
            );
          }
        }
      }
      if (state.round % 3 === 1) {
        spawnMarketRumors(state, rng, now);
      }
    }

    if (state.settings.mode === 'monetary_policy') {
      if (state.round % 2 === 1) {
        const total = state.players.length;
        let govIdx = state.econ.governorIndex;
        for (let i = 0; i < total; i++) {
          govIdx = (govIdx + 1) % total;
          if (!state.players[govIdx].bankrupt) break;
        }
        state.econ.governorIndex = govIdx;
        addLog(
          state,
          'governor_rotate',
          state.players[govIdx]?.id ?? null,
          `Luân phiên Thống đốc Quốc Khố: ${state.players[govIdx]?.name ?? ''} nắm quyền điều hành!`,
          `Treasury Governor rotated: ${state.players[govIdx]?.name ?? ''} now sets policy!`,
          undefined,
          now,
        );
      }
      if (state.econ.wealthTaxRate > 0) {
        for (const p of state.players) {
          if (p.bankrupt) continue;
          const nw = calculateNetWorth(state, p);
          if (nw > 1500) {
            const tax = Math.round((nw - 1500) * state.econ.wealthTaxRate);
            const paid = Math.min(p.cash, tax);
            p.cash -= paid;
            if (state.settings.vacationCash) state.vacationPot += paid;
          }
        }
      }
    }

    if (
      state.settings.cardMode &&
      (!state.activeGlobalEvent || state.round > state.activeGlobalEvent.endsAtRound)
    ) {
      triggerGlobalEvent(state, rng, now);
    }
  }

  state.phase = 'pre_roll';
  state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
}

function executeMovement(
  state: GameState,
  player: PlayerState,
  steps: number,
  d1: number,
  d2: number,
  isDouble: boolean,
  rng: RngProvider,
  now: number,
  adjustedBy?: number,
) {
  const map = getGameMap(state);
  const oldPos = player.position;
  const direction: 1 | -1 =
    state.settings.mode === 'chaos' && state.activeChaosDecree?.reverseDirection ? -1 : 1;
  const { newPos, passedGo } = stepThroughActiveTiles(
    map.boardSize,
    oldPos,
    steps,
    direction,
    state.sealedTiles ?? [],
  );
  player.position = newPos;

  state.lastDice = {
    d1,
    d2,
    total: steps,
    isDouble,
    adjustedBy,
    rawTotal: d1 + d2,
    rolledAt: now,
  };
  state.hasRolledThisTurn = true;
  state.pendingAstorMove = null;

  if (passedGo) {
    handlePassGo(state, player, newPos === 0, now);
  }

  addLog(
    state,
    'move',
    player.id,
    `${player.name} đổ ${d1}+${d2}${adjustedBy ? ` (${adjustedBy > 0 ? '+' : ''}${adjustedBy})` : ''} = ${steps}, đến ${getTileLabel(map, newPos, true)}.`,
    `${player.name} rolled ${d1}+${d2}${adjustedBy ? ` (${adjustedBy > 0 ? '+' : ''}${adjustedBy})` : ''} = ${steps}, landed on ${getTileLabel(map, newPos, false)}.`,
    { tileIndex: newPos },
    now,
  );

  resolveLanding(state, player, steps, rng, now);
}

export function applyGameAction(
  prevState: GameState,
  action: GameAction,
  rng: RngProvider,
  now = Date.now(),
): ActionResult {
  const state = cloneState(prevState);

  if (state.status !== 'playing') {
    return { ok: false, error: 'Game is not in progress', state: prevState };
  }

  const map = getGameMap(state);

  // Timeout tick handler (server-enforced AFK & auction deadlines)
  if (action.type === 'TICK_TIMEOUT') {
    if (!state.phaseDeadlineAt || now < state.phaseDeadlineAt) {
      return { ok: false, error: 'Not timed out', state: prevState };
    }
    const active = state.players[state.currentPlayerIndex];
    switch (state.phase) {
      case 'pre_roll':
        return applyGameAction(prevState, { type: 'ROLL_DICE', playerId: active.id }, rng, now);
      case 'astor_adjust':
        return applyGameAction(prevState, { type: 'ASTOR_ADJUST_DICE', playerId: active.id, delta: 0 }, rng, now);
      case 'awaiting_buy':
        return applyGameAction(prevState, { type: 'PASS_PROPERTY', playerId: active.id }, rng, now);
      case 'auction':
        finalizeAuction(state, now);
        state.version += 1;
        return { ok: true, state };
      case 'mortgaged_transfer':
        if (state.pendingMortgagedTransfer) {
          return applyGameAction(
            prevState,
            { type: 'RESOLVE_MORTGAGED_TRANSFER', playerId: state.pendingMortgagedTransfer.playerId, choice: 'keep_mortgaged' },
            rng,
            now,
          );
        }
        break;
      case 'crassus_buyout':
        if (state.crassusBuyout) {
          return applyGameAction(
            prevState,
            { type: 'CRASSUS_BUY_FORFEITED', playerId: state.crassusBuyout.playerId, buy: false },
            rng,
            now,
          );
        }
        break;
      case 'debt_resolution':
        if (state.pendingDebt) {
          const debtor = findPlayer(state, state.pendingDebt.debtorId);
          if (debtor && debtor.cash >= state.pendingDebt.amount) {
            return applyGameAction(prevState, { type: 'PAY_DEBT', playerId: debtor.id }, rng, now);
          }
          return applyGameAction(prevState, { type: 'DECLARE_BANKRUPTCY', playerId: state.pendingDebt.debtorId }, rng, now);
        }
        break;
      case 'post_roll':
        return applyGameAction(prevState, { type: 'END_TURN', playerId: active.id }, rng, now);
    }
    return { ok: false, error: 'Nothing to timeout', state: prevState };
  }

  const player = findPlayer(state, action.playerId);
  if (!player || player.bankrupt) {
    return { ok: false, error: 'Invalid or bankrupt player', state: prevState };
  }
  const active = state.players[state.currentPlayerIndex];

  switch (action.type) {
    case 'ROLL_DICE': {
      if (player.id !== active.id) return { ok: false, error: 'Not your turn', state: prevState };
      if (state.phase !== 'pre_roll') return { ok: false, error: 'Cannot roll now', state: prevState };

      const d1 = rng.rollDie();
      const d2 = rng.rollDie();
      state.rngCalls += 2;
      const isDouble = d1 === d2;
      if (isDouble) player.stats.doublesRolled += 1;

      if (player.inJail) {
        if (isDouble) {
          player.inJail = false;
          player.jailTurns = 0;
          player.doublesStreak = 0;
          addLog(state, 'jail_escape', player.id, `${player.name} đổ đôi (${d1}+${d2}) thoát tù!`, `${player.name} rolled doubles (${d1}+${d2}) to leave Jail!`, undefined, now);
          executeMovement(state, player, d1 + d2, d1, d2, false, rng, now);
        } else {
          player.jailTurns += 1;
          if (player.jailTurns >= 3) {
            const fine = calculateJailFine(state, player);
            player.inJail = false;
            player.jailTurns = 0;
            addLog(
              state,
              'jail_forced_fine',
              player.id,
              `${player.name} trượt đôi lần 3: bắt buộc nộp $${fine} và di chuyển ${d1 + d2} bước!`,
              `${player.name} missed doubles 3 times: pays $${fine} and moves ${d1 + d2}!`,
              { amount: fine },
              now,
            );
            const paid = chargePlayer(state, player, fine, null, 'Forced Jail Fine', now, { toPot: true });
            if (paid) {
              executeMovement(state, player, d1 + d2, d1, d2, false, rng, now);
            }
          } else {
            state.lastDice = { d1, d2, total: d1 + d2, isDouble: false, rolledAt: now };
            state.hasRolledThisTurn = true;
            state.phase = 'post_roll';
            state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
            addLog(
              state,
              'jail_stay',
              player.id,
              `${player.name} chưa đổ đôi (${d1}+${d2}), ở lại tù (lượt ${player.jailTurns}/3).`,
              `${player.name} did not roll doubles (${d1}+${d2}), stays in Jail (${player.jailTurns}/3).`,
              undefined,
              now,
            );
          }
        }
        state.version += 1;
        return { ok: true, state };
      }

      // Normal roll
      if (isDouble) {
        player.doublesStreak += 1;
        if (player.doublesStreak >= 3) {
          state.lastDice = { d1, d2, total: d1 + d2, isDouble: true, rolledAt: now };
          sendPlayerToJail(state, player, now);
          state.version += 1;
          return { ok: true, state };
        }
      } else {
        player.doublesStreak = 0;
      }

      // John Jacob Astor ±1 dice adjustment check
      if (
        state.settings.cardMode &&
        player.tycoonId === 'john-jacob-astor' &&
        state.round >= player.astorCooldownRound
      ) {
        state.pendingAstorMove = { rawSteps: d1 + d2, d1, d2, isDouble };
        state.lastDice = { d1, d2, total: d1 + d2, isDouble, rolledAt: now };
        state.phase = 'astor_adjust';
        state.phaseDeadlineAt = getDeadline(now, 12);
        state.version += 1;
        return { ok: true, state };
      }

      executeMovement(state, player, d1 + d2, d1, d2, isDouble, rng, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'ASTOR_ADJUST_DICE': {
      if (player.id !== active.id || state.phase !== 'astor_adjust' || !state.pendingAstorMove) {
        return { ok: false, error: 'No Astor adjustment pending', state: prevState };
      }
      const { rawSteps, d1, d2, isDouble } = state.pendingAstorMove;
      const delta = action.delta;
      if (delta !== 0) {
        player.astorCooldownRound = state.round + 2;
      }
      executeMovement(state, player, rawSteps + delta, d1, d2, isDouble, rng, now, delta);
      state.version += 1;
      return { ok: true, state };
    }

    case 'BUY_PROPERTY': {
      if (player.id !== active.id || state.phase !== 'awaiting_buy' || state.pendingBuyTile === null) {
        return { ok: false, error: 'No property to buy', state: prevState };
      }
      const tile = getTile(state, state.pendingBuyTile);
      const price = calculateBuyPrice(state, tile, player);
      if (player.cash < price) {
        return { ok: false, error: 'Insufficient cash', state: prevState };
      }
      player.cash -= price;
      state.properties[tile.index].ownerId = player.id;
      if (state.settings.mode === 'equity' && state.econ) {
        state.econ.tileShares[tile.index] = { [player.id]: SHARES_PER_TILE };
      }
      state.pendingBuyTile = null;
      state.phase = 'post_roll';
      state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);

      addLog(
        state,
        'buy',
        player.id,
        `${player.name} đã mua ${getTileLabel(map, tile.index, true)} với giá $${price}.`,
        `${player.name} bought ${getTileLabel(map, tile.index, false)} for $${price}.`,
        { amount: price, tileIndex: tile.index },
        now,
      );
      if (tile.groupId) checkMonopolyGain(state, player, tile.groupId, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'PASS_PROPERTY': {
      if (player.id !== active.id || state.phase !== 'awaiting_buy' || state.pendingBuyTile === null) {
        return { ok: false, error: 'No property to pass', state: prevState };
      }
      const tileIndex = state.pendingBuyTile;
      state.pendingBuyTile = null;
      if (state.settings.mode === 'equity') {
        // Do not auction partially owned tiles away from existing shareholders
        state.phase = 'post_roll';
        state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      } else if (state.settings.liveAuction) {
        startAuction(state, tileIndex, [], now);
      } else {
        state.phase = 'post_roll';
        state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      }
      state.version += 1;
      return { ok: true, state };
    }

    case 'PLACE_BID': {
      if (state.phase !== 'auction' || !state.auction) {
        return { ok: false, error: 'No active auction', state: prevState };
      }
      const a = state.auction;
      if (a.passedPlayerIds.includes(player.id)) {
        return { ok: false, error: 'You already passed this auction', state: prevState };
      }
      const minBid = a.currentBid + a.minIncrement;
      if (action.amount < minBid) {
        return { ok: false, error: `Bid must be at least $${minBid}`, state: prevState };
      }
      if (player.cash < action.amount) {
        return { ok: false, error: 'Insufficient cash for bid', state: prevState };
      }
      a.currentBid = Math.round(action.amount);
      a.highestBidderId = player.id;
      a.deadlineAt = Math.max(a.deadlineAt, now + state.settings.auctionExtensionSeconds * 1000);
      state.phaseDeadlineAt = a.deadlineAt;
      a.history.push({ playerId: player.id, amount: a.currentBid, at: now });
      state.version += 1;
      return { ok: true, state };
    }

    case 'PASS_AUCTION': {
      if (state.phase !== 'auction' || !state.auction) {
        return { ok: false, error: 'No active auction', state: prevState };
      }
      const a = state.auction;
      if (!a.passedPlayerIds.includes(player.id)) {
        a.passedPlayerIds.push(player.id);
      }
      const remaining = a.eligiblePlayerIds.filter((id) => !a.passedPlayerIds.includes(id));
      if (
        remaining.length === 0 ||
        (remaining.length === 1 && a.highestBidderId === remaining[0])
      ) {
        finalizeAuction(state, now);
      }
      state.version += 1;
      return { ok: true, state };
    }

    case 'BUILD_HOUSE': {
      const check = canBuildOnTile(state, player, action.tileIndex);
      if (!check.allowed || check.cost === undefined) {
        return { ok: false, error: check.reason ?? 'Cannot build', state: prevState };
      }
      const prop = state.properties[action.tileIndex];
      const isHotel = prop.houses === 4;
      player.cash -= check.cost;
      prop.houses += 1;

      if (isHotel) {
        if (state.settings.supplyLimit) {
          state.hotelsRemaining -= 1;
          state.housesRemaining += 4;
        }
        player.stats.hotelsBuilt += 1;
        if (state.settings.cardMode && player.tycoonId === 'hatshepsut' && !player.hatshepsutUsed && check.cost === 0) {
          player.hatshepsutUsed = true;
          addLog(state, 'tycoon_bonus', player.id, `Nữ hoàng Hatshepsut tặng miễn phí Khách sạn đầu tiên cho ${player.name}!`, `Queen Hatshepsut grants ${player.name} a free first Hotel!`, { tileIndex: action.tileIndex }, now);
        }
      } else {
        if (state.settings.supplyLimit) {
          state.housesRemaining -= 1;
        }
        player.stats.housesBuilt += 1;
        player.housesBuiltThisTurn += 1;
        player.houseSpendThisTurn += check.cost;

        // Henry Ford: 25% cashback when building >= 2 houses in the same turn
        if (state.settings.cardMode && player.tycoonId === 'henry-ford') {
          if (player.housesBuiltThisTurn === 2) {
            const rebate = Math.round(player.houseSpendThisTurn * 0.25);
            player.cash += rebate;
            addLog(state, 'tycoon_bonus', player.id, `Henry Ford hoàn lại $${rebate} (25% phí xây dây chuyền)!`, `Henry Ford rebates $${rebate} (25% assembly-line cashback)!`, { amount: rebate }, now);
          } else if (player.housesBuiltThisTurn > 2) {
            const rebate = Math.round(check.cost * 0.25);
            player.cash += rebate;
          }
        }
      }

      addLog(
        state,
        'build',
        player.id,
        `${player.name} xây ${isHotel ? 'Khách sạn' : `nhà thứ ${prop.houses}`} tại ${getTileLabel(map, action.tileIndex, true)} (-$${check.cost}).`,
        `${player.name} built ${isHotel ? 'a Hotel' : `house #${prop.houses}`} on ${getTileLabel(map, action.tileIndex, false)} (-$${check.cost}).`,
        { amount: check.cost, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'SELL_HOUSE': {
      const check = canSellHouseOnTile(state, player, action.tileIndex);
      if (!check.allowed || check.refund === undefined) {
        return { ok: false, error: check.reason ?? 'Cannot sell house', state: prevState };
      }
      const prop = state.properties[action.tileIndex];
      const wasHotel = prop.houses === 5;
      prop.houses -= 1;
      player.cash += check.refund;
      if (state.settings.supplyLimit) {
        if (wasHotel) {
          state.hotelsRemaining += 1;
          state.housesRemaining = Math.max(0, state.housesRemaining - 4);
        } else {
          state.housesRemaining += 1;
        }
      }
      addLog(
        state,
        'sell_house',
        player.id,
        `${player.name} bán ${wasHotel ? 'Khách sạn' : '1 nhà'} tại ${getTileLabel(map, action.tileIndex, true)} (+$${check.refund}).`,
        `${player.name} sold ${wasHotel ? 'a Hotel' : '1 house'} on ${getTileLabel(map, action.tileIndex, false)} (+$${check.refund}).`,
        { amount: check.refund, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'MORTGAGE_PROPERTY': {
      const check = canMortgageTile(state, player, action.tileIndex);
      if (!check.allowed || check.value === undefined) {
        return { ok: false, error: check.reason ?? 'Cannot mortgage', state: prevState };
      }
      state.properties[action.tileIndex].mortgaged = true;
      player.cash += check.value;
      player.stats.mortgagesUsed = (player.stats.mortgagesUsed ?? 0) + 1;
      emitInsight(
        state,
        'collateral_liquidity',
        player.id,
        'Thế chấp & Chi phí Cơ hội',
        'Collateral & Liquidity',
        'Cầm cố biến tài sản "chết cứng" thành tiền mặt tức thì, nhưng cái giá là mất toàn bộ dòng tiền thuê và phải chịu lãi khi chuộc lại.',
        'Mortgaging turns illiquid land into cash fast, at the cost of losing all rent flow plus interest when redeeming it.',
        now,
      );
      addLog(
        state,
        'mortgage',
        player.id,
        `${player.name} cầm cố ${getTileLabel(map, action.tileIndex, true)} nhận $${check.value}.`,
        `${player.name} mortgaged ${getTileLabel(map, action.tileIndex, false)} for $${check.value}.`,
        { amount: check.value, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'UNMORTGAGE_PROPERTY': {
      const check = canUnmortgageTile(state, player, action.tileIndex);
      if (!check.allowed || check.cost === undefined) {
        return { ok: false, error: check.reason ?? 'Cannot unmortgage', state: prevState };
      }
      player.cash -= check.cost;
      state.properties[action.tileIndex].mortgaged = false;
      addLog(
        state,
        'unmortgage',
        player.id,
        `${player.name} chuộc lại ${getTileLabel(map, action.tileIndex, true)} với giá $${check.cost}.`,
        `${player.name} unmortgaged ${getTileLabel(map, action.tileIndex, false)} for $${check.cost}.`,
        { amount: check.cost, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'RESOLVE_MORTGAGED_TRANSFER': {
      const pending = state.pendingMortgagedTransfer;
      if (!pending || pending.playerId !== player.id) {
        return { ok: false, error: 'No mortgaged transfer to resolve', state: prevState };
      }
      const tile = getTile(state, pending.tileIndex);
      if (action.choice === 'unmortgage_now') {
        const cost = calculateUnmortgageCost(state, tile, player);
        if (player.cash >= cost) {
          player.cash -= cost;
          state.properties[tile.index].mortgaged = false;
          addLog(state, 'unmortgage_transfer', player.id, `${player.name} chuộc luôn ${getTileLabel(map, tile.index, true)} (-$${cost}).`, `${player.name} immediately unmortgaged ${getTileLabel(map, tile.index, false)} (-$${cost}).`, { amount: cost, tileIndex: tile.index }, now);
        } else {
          return { ok: false, error: 'Insufficient cash to unmortgage immediately', state: prevState };
        }
      } else {
        const fee = calculateMortgagedTransferKeepFee(state, tile, player);
        if (player.cash >= fee) {
          player.cash -= fee;
        } else {
          chargePlayer(state, player, fee, null, 'Mortgaged Transfer 10% Fee', now);
        }
        addLog(state, 'keep_mortgage_fee', player.id, `${player.name} đóng phí chuyển nhượng 10% ($${fee}) để giữ cầm cố ${getTileLabel(map, tile.index, true)}.`, `${player.name} paid $${fee} (10% fee) keeping ${getTileLabel(map, tile.index, false)} mortgaged.`, { amount: fee, tileIndex: tile.index }, now);
      }

      if (pending.remainingTiles.length > 0) {
        const nextTile = pending.remainingTiles.shift()!;
        state.pendingMortgagedTransfer = { ...pending, tileIndex: nextTile };
        state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
      } else {
        state.pendingMortgagedTransfer = null;
        if (!state.pendingDebt) {
          state.phase = pending.returnPhase;
          state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
        }
      }
      state.version += 1;
      return { ok: true, state };
    }

    case 'PROPOSE_TRADE': {
      const evt = getActiveGlobalEventDef(state);
      if (evt?.modifiers.freezeTrading) {
        return { ok: false, error: 'Trading is frozen by Global Event', state: prevState };
      }
      if (player.tradesThisTurn >= state.settings.maxTradesPerTurn) {
        return { ok: false, error: `Trade limit reached (${state.settings.maxTradesPerTurn}/turn)`, state: prevState };
      }
      const target = findPlayer(state, action.toPlayerId);
      if (!target || target.bankrupt || target.id === player.id) {
        return { ok: false, error: 'Invalid trade target', state: prevState };
      }
      if (action.offerCash < 0 || action.requestCash < 0 || action.offerCash > player.cash || action.requestCash > target.cash) {
        return { ok: false, error: 'Invalid trade cash amount', state: prevState };
      }
      if (action.offerJailCards > player.jailFreeCards || action.requestJailCards > target.jailFreeCards) {
        return { ok: false, error: 'Invalid jail card count', state: prevState };
      }
      for (const idx of action.offerTiles) {
        const prop = state.properties[idx];
        const tile = map.tiles[idx];
        if (!prop || prop.ownerId !== player.id) return { ok: false, error: 'You do not own offered tile', state: prevState };
        if (isTileSealed(state, idx)) return { ok: false, error: 'Offered tile is sealed', state: prevState };
        if (tile.type === 'property' && prop.houses > 0) return { ok: false, error: 'Sell houses before trading tile', state: prevState };
        if (getActiveOptionForTile(state, idx)) return { ok: false, error: 'Offered tile is locked by an Option Contract', state: prevState };
      }
      for (const idx of action.requestTiles) {
        const prop = state.properties[idx];
        const tile = map.tiles[idx];
        if (!prop || prop.ownerId !== target.id) return { ok: false, error: 'Target does not own requested tile', state: prevState };
        if (isTileSealed(state, idx)) return { ok: false, error: 'Requested tile is sealed', state: prevState };
        if (tile.type === 'property' && prop.houses > 0) return { ok: false, error: 'Target must sell houses before trade', state: prevState };
        if (getActiveOptionForTile(state, idx)) return { ok: false, error: 'Requested tile is locked by an Option Contract', state: prevState };
      }
      player.tradesThisTurn += 1;
      state.activeTrade = {
        id: `tr-${now}-${state.version}`,
        fromPlayerId: player.id,
        toPlayerId: target.id,
        offerCash: Math.round(action.offerCash),
        offerTiles: [...new Set(action.offerTiles)],
        offerJailCards: action.offerJailCards,
        requestCash: Math.round(action.requestCash),
        requestTiles: [...new Set(action.requestTiles)],
        requestJailCards: action.requestJailCards,
        status: 'pending',
        createdAt: now,
        deadlineAt: getDeadline(now, state.settings.decisionTimerSeconds),
        roundCounter: 0,
      };
      addLog(state, 'trade_offer', player.id, `${player.name} gửi đề nghị giao dịch tới ${target.name}.`, `${player.name} sent a trade offer to ${target.name}.`, undefined, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'COUNTER_TRADE': {
      const t = state.activeTrade;
      if (!t || t.status !== 'pending' || t.toPlayerId !== player.id) {
        return { ok: false, error: 'No pending trade for you to counter', state: prevState };
      }
      const originalFrom = findPlayer(state, t.fromPlayerId);
      if (!originalFrom || originalFrom.bankrupt) return { ok: false, error: 'Counterparty invalid', state: prevState };
      state.activeTrade = {
        ...t,
        fromPlayerId: player.id,
        toPlayerId: originalFrom.id,
        offerCash: Math.round(action.offerCash),
        offerTiles: [...new Set(action.offerTiles)],
        offerJailCards: action.offerJailCards,
        requestCash: Math.round(action.requestCash),
        requestTiles: [...new Set(action.requestTiles)],
        requestJailCards: action.requestJailCards,
        deadlineAt: getDeadline(now, state.settings.decisionTimerSeconds),
        roundCounter: t.roundCounter + 1,
      };
      addLog(state, 'trade_counter', player.id, `${player.name} gửi phản đề nghị tới ${originalFrom.name}.`, `${player.name} sent a counter-offer to ${originalFrom.name}.`, undefined, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'ACCEPT_TRADE': {
      const t = state.activeTrade;
      if (!t || t.status !== 'pending' || t.toPlayerId !== player.id) {
        return { ok: false, error: 'No pending trade to accept', state: prevState };
      }
      const from = findPlayer(state, t.fromPlayerId);
      const to = player;
      if (!from || from.bankrupt) return { ok: false, error: 'Offerer invalid', state: prevState };
      if (from.cash < t.offerCash || to.cash < t.requestCash) {
        return { ok: false, error: 'Insufficient cash to complete trade', state: prevState };
      }

      from.cash = from.cash - t.offerCash + t.requestCash;
      to.cash = to.cash - t.requestCash + t.offerCash;
      from.jailFreeCards = from.jailFreeCards - t.offerJailCards + t.requestJailCards;
      to.jailFreeCards = to.jailFreeCards - t.requestJailCards + t.offerJailCards;

      const toMortgaged: number[] = [];
      for (const idx of t.offerTiles) {
        state.properties[idx].ownerId = to.id;
        if (state.properties[idx].mortgaged) toMortgaged.push(idx);
        const tile = map.tiles[idx];
        if (tile.groupId) checkMonopolyGain(state, to, tile.groupId, now);
      }
      for (const idx of t.requestTiles) {
        state.properties[idx].ownerId = from.id;
        const tile = map.tiles[idx];
        if (tile.groupId) checkMonopolyGain(state, from, tile.groupId, now);
      }

      from.stats.tradesCompleted += 1;
      to.stats.tradesCompleted += 1;

      // Lü Buwei brokerage bonus
      if (state.settings.cardMode && from.tycoonId === 'lu-buwei') from.cash += 50;
      if (state.settings.cardMode && to.tycoonId === 'lu-buwei') to.cash += 50;

      state.activeTrade = null;
      addLog(state, 'trade_accept', player.id, `${to.name} đã chấp nhận giao dịch với ${from.name}!`, `${to.name} accepted the trade with ${from.name}!`, undefined, now);

      if (toMortgaged.length > 0 && state.phase !== 'debt_resolution') {
        state.pendingMortgagedTransfer = {
          playerId: to.id,
          tileIndex: toMortgaged.shift()!,
          remainingTiles: toMortgaged,
          returnPhase: state.phase,
          fromTrade: true,
        };
        state.phase = 'mortgaged_transfer';
        state.phaseDeadlineAt = getDeadline(now, state.settings.decisionTimerSeconds);
      }

      state.version += 1;
      return { ok: true, state };
    }

    case 'REJECT_TRADE': {
      if (!state.activeTrade || state.activeTrade.toPlayerId !== player.id) {
        return { ok: false, error: 'No trade to reject', state: prevState };
      }
      state.activeTrade = null;
      addLog(state, 'trade_reject', player.id, `${player.name} từ chối giao dịch.`, `${player.name} rejected the trade.`, undefined, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'CANCEL_TRADE': {
      if (!state.activeTrade || state.activeTrade.fromPlayerId !== player.id) {
        return { ok: false, error: 'No trade to cancel', state: prevState };
      }
      state.activeTrade = null;
      state.version += 1;
      return { ok: true, state };
    }

    case 'PAY_JAIL_FINE': {
      if (player.id !== active.id || !player.inJail || state.phase !== 'pre_roll') {
        return { ok: false, error: 'Cannot pay jail fine now', state: prevState };
      }
      const fine = calculateJailFine(state, player);
      if (player.cash < fine) return { ok: false, error: 'Insufficient cash', state: prevState };
      player.cash -= fine;
      if (state.settings.vacationCash) {
        state.vacationPot += state.settings.mode === 'gold_rush' ? fine * 2 : fine;
      }
      player.inJail = false;
      player.jailTurns = 0;
      addLog(state, 'jail_paid', player.id, `${player.name} nộp phạt $${fine} để ra tù.`, `${player.name} paid $${fine} to leave Jail.`, { amount: fine }, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'USE_JAIL_CARD': {
      if (player.id !== active.id || !player.inJail || player.jailFreeCards <= 0 || state.phase !== 'pre_roll') {
        return { ok: false, error: 'Cannot use jail card now', state: prevState };
      }
      player.jailFreeCards -= 1;
      player.inJail = false;
      player.jailTurns = 0;
      addLog(state, 'jail_card', player.id, `${player.name} dùng thẻ Thoát tù miễn phí!`, `${player.name} used a Get Out of Jail Free card!`, undefined, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'VANDERBILT_TELEPORT': {
      if (!state.settings.cardMode || player.tycoonId !== 'vanderbilt' || player.id !== active.id || state.phase !== 'pre_roll') {
        return { ok: false, error: 'Vanderbilt teleport unavailable', state: prevState };
      }
      if (state.round < player.vanderbiltCooldownRound) {
        return { ok: false, error: 'Teleport is on cooldown', state: prevState };
      }
      const curTile = map.tiles[player.position];
      const tgtTile = map.tiles[action.targetTileIndex];
      if (!tgtTile || curTile.type !== 'station' || tgtTile.type !== 'station' || tgtTile.index === curTile.index) {
        return { ok: false, error: 'Must stand on an owned station and target another owned station', state: prevState };
      }
      if (state.properties[curTile.index]?.ownerId !== player.id || state.properties[tgtTile.index]?.ownerId !== player.id) {
        return { ok: false, error: 'You must own both stations', state: prevState };
      }
      player.position = tgtTile.index;
      player.vanderbiltCooldownRound = state.round + 3;
      addLog(state, 'tycoon_bonus', player.id, `Vanderbilt dịch chuyển tức thời đến ${getTileLabel(map, tgtTile.index, true)}!`, `Vanderbilt teleported to ${getTileLabel(map, tgtTile.index, false)}!`, { tileIndex: tgtTile.index }, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'ROTHSCHILD_LOAN': {
      if (!state.settings.cardMode || player.tycoonId !== 'rothschild' || player.rothschildLoanUsed) {
        return { ok: false, error: 'Rothschild emergency loan unavailable', state: prevState };
      }
      player.rothschildLoanUsed = true;
      player.rothschildLoanOwed = 250;
      player.cash += 250;
      addLog(state, 'tycoon_bonus', player.id, `Rothschild ứng nóng $250 cho ${player.name} (sẽ hoàn khi qua GO).`, `Rothschild issued a $250 emergency loan to ${player.name} (due next GO).`, { amount: 250 }, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'CRASSUS_BUY_FORFEITED': {
      const buyout = state.crassusBuyout;
      if (!buyout || buyout.playerId !== player.id || state.phase !== 'crassus_buyout') {
        return { ok: false, error: 'No buyout offer pending', state: prevState };
      }
      state.crassusBuyout = null;
      if (action.buy && player.cash >= buyout.buyoutPrice) {
        player.cash -= buyout.buyoutPrice;
        state.properties[buyout.tileIndex].ownerId = player.id;
        addLog(state, 'tycoon_bonus', player.id, `Crassus mua đứt ${getTileLabel(map, buyout.tileIndex, true)} giá 75% ($${buyout.buyoutPrice})!`, `Crassus bought forfeited ${getTileLabel(map, buyout.tileIndex, false)} at 75% ($${buyout.buyoutPrice})!`, { amount: buyout.buyoutPrice, tileIndex: buyout.tileIndex }, now);
        const tile = map.tiles[buyout.tileIndex];
        if (tile.groupId) checkWidowQingBonus(state, player, tile.groupId, now);
        if (buyout.remainingQueue.length > 0) {
          const nextTile = buyout.remainingQueue.shift()!;
          startNextBankForfeitOrAuction(state, nextTile, buyout.remainingQueue, now);
        } else {
          state.phase = 'post_roll';
          state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
        }
      } else {
        startAuction(state, buyout.tileIndex, buyout.remainingQueue, now);
      }
      state.version += 1;
      return { ok: true, state };
    }

    case 'PAY_DEBT': {
      const debt = state.pendingDebt;
      if (!debt || debt.debtorId !== player.id) {
        return { ok: false, error: 'No debt to pay', state: prevState };
      }
      if (player.cash < debt.amount) {
        return { ok: false, error: 'Still insufficient cash — sell houses, mortgage, or trade first', state: prevState };
      }
      player.cash -= debt.amount;
      if (debt.creditorId) {
        const creditor = findPlayer(state, debt.creditorId);
        if (creditor) {
          creditor.cash += debt.amount;
          if (debt.fromRent) creditor.stats.rentCollected += debt.amount;
        }
      } else if (debt.toPot && state.settings.vacationCash) {
        state.vacationPot += state.settings.mode === 'gold_rush' ? debt.amount * 2 : debt.amount;
      }
      if (debt.fromRent) player.stats.rentPaid += debt.amount;
      state.pendingDebt = null;
      state.phase = 'post_roll';
      state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      addLog(state, 'debt_paid', player.id, `${player.name} đã thanh toán khoản nợ $${debt.amount}!`, `${player.name} settled the $${debt.amount} debt!`, { amount: debt.amount }, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'DECLARE_BANKRUPTCY': {
      const creditorId = state.pendingDebt?.debtorId === player.id ? state.pendingDebt.creditorId : null;
      executeBankruptcy(state, player, creditorId, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'RESERVE_TILE_OPTION': {
      if (!state.settings.optionContracts) {
        return { ok: false, error: 'Option contracts are disabled in this room', state: prevState };
      }
      if (player.id !== active.id || state.phase !== 'awaiting_buy' || state.pendingBuyTile === null) {
        return { ok: false, error: 'No tile available to reserve', state: prevState };
      }
      const tile = getTile(state, state.pendingBuyTile);
      const prop = state.properties[tile.index];
      if (!prop || prop.ownerId) {
        return { ok: false, error: 'Tile is already owned', state: prevState };
      }
      if (getActiveOptionForTile(state, tile.index)) {
        return { ok: false, error: 'Tile already has an active option contract', state: prevState };
      }
      const strikePrice = calculateBuyPrice(state, tile, player);
      const premium = calculateTileOptionPremium(strikePrice);
      if (player.cash < premium) {
        return { ok: false, error: `Insufficient cash for $${premium} option premium`, state: prevState };
      }
      player.cash -= premium;
      player.stats.optionsUsed = (player.stats.optionsUsed ?? 0) + 1;
      state.optionContracts.push({
        id: `opt-${now}-${state.optionContracts.length + 1}`,
        holderId: player.id,
        writerId: null,
        tileIndex: tile.index,
        strikePrice,
        premium,
        createdAtRound: state.round,
        expiresAtRound: state.round + 3,
        status: 'active',
      });
      state.pendingBuyTile = null;
      state.phase = 'post_roll';
      state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      addLog(
        state,
        'option_reserved',
        player.id,
        `${player.name} đóng phí $${premium} giữ quyền mua ${getTileLabel(map, tile.index, true)} giá cố định $${strikePrice} trong 3 vòng.`,
        `${player.name} paid $${premium} for a 3-round Call Option on ${getTileLabel(map, tile.index, false)} at strike $${strikePrice}.`,
        { amount: premium, tileIndex: tile.index },
        now,
      );
      emitInsight(
        state,
        'option_asymmetry',
        player.id,
        'Quyền chọn mua (Asymmetric Payoff)',
        'Option Asymmetry',
        'Trả phí nhỏ hôm nay để khóa giá mua trong 3 vòng: bạn giữ toàn bộ cơ hội tăng giá trong khi giới hạn rủi ro tối đa ở khoản phí quyền chọn.',
        'Paying a small upfront premium locks your purchase price for 3 rounds — capping downside while keeping full upside flexibility.',
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'PROPOSE_OPTION': {
      if (!state.settings.optionContracts) {
        return { ok: false, error: 'Option contracts are disabled', state: prevState };
      }
      if (state.pendingOptionOffer) {
        return { ok: false, error: 'Another option offer is pending', state: prevState };
      }
      const target = findPlayer(state, action.toPlayerId);
      if (!target || target.bankrupt || target.id === player.id) {
        return { ok: false, error: 'Invalid counterparty', state: prevState };
      }
      const prop = state.properties[action.tileIndex];
      const tile = map.tiles[action.tileIndex];
      if (!prop || !tile || prop.ownerId !== target.id) {
        return { ok: false, error: 'Target does not own this tile', state: prevState };
      }
      if (prop.houses > 0) {
        return { ok: false, error: 'Cannot write option on an improved tile', state: prevState };
      }
      if (getActiveOptionForTile(state, action.tileIndex)) {
        return { ok: false, error: 'Tile already has an active option', state: prevState };
      }
      const premium = Math.round(action.premium);
      const strikePrice = Math.round(action.strikePrice);
      const durationRounds = Math.max(1, Math.min(5, Math.round(action.durationRounds)));
      if (premium <= 0 || premium > player.cash || strikePrice < 10) {
        return { ok: false, error: 'Invalid option terms', state: prevState };
      }
      state.pendingOptionOffer = {
        id: `optoffer-${now}-${state.version}`,
        fromPlayerId: player.id,
        toPlayerId: target.id,
        tileIndex: action.tileIndex,
        strikePrice,
        premium,
        durationRounds,
        createdAt: now,
      };
      addLog(
        state,
        'option_offer',
        player.id,
        `${player.name} đề nghị mua quyền chọn ${getTileLabel(map, action.tileIndex, true)} từ ${target.name} (phí $${premium}, giá chốt $${strikePrice}, ${durationRounds} vòng).`,
        `${player.name} offered $${premium} for a ${durationRounds}-round Call Option on ${target.name}’s ${getTileLabel(map, action.tileIndex, false)} (strike $${strikePrice}).`,
        { amount: premium, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'ACCEPT_OPTION': {
      const offer = state.pendingOptionOffer;
      if (!offer || offer.toPlayerId !== player.id) {
        return { ok: false, error: 'No pending option offer for you', state: prevState };
      }
      const buyer = findPlayer(state, offer.fromPlayerId);
      const prop = state.properties[offer.tileIndex];
      if (!buyer || buyer.bankrupt || !prop || prop.ownerId !== player.id || prop.houses > 0) {
        state.pendingOptionOffer = null;
        return { ok: false, error: 'Option offer is no longer valid', state: prevState };
      }
      if (buyer.cash < offer.premium || getActiveOptionForTile(state, offer.tileIndex)) {
        state.pendingOptionOffer = null;
        return { ok: false, error: 'Buyer lacks cash or tile already optioned', state: prevState };
      }
      buyer.cash -= offer.premium;
      player.cash += offer.premium;
      state.optionContracts.push({
        id: `opt-${now}-${state.optionContracts.length + 1}`,
        holderId: buyer.id,
        writerId: player.id,
        tileIndex: offer.tileIndex,
        strikePrice: offer.strikePrice,
        premium: offer.premium,
        createdAtRound: state.round,
        expiresAtRound: state.round + offer.durationRounds,
        status: 'active',
      });
      state.pendingOptionOffer = null;
      addLog(
        state,
        'option_accepted',
        player.id,
        `${player.name} đã bán quyền chọn ${getTileLabel(map, offer.tileIndex, true)} cho ${buyer.name} (nhận phí $${offer.premium}).`,
        `${player.name} sold a Call Option on ${getTileLabel(map, offer.tileIndex, false)} to ${buyer.name} (+$${offer.premium} premium).`,
        { amount: offer.premium, tileIndex: offer.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'REJECT_OPTION': {
      const offer = state.pendingOptionOffer;
      if (!offer || (offer.toPlayerId !== player.id && offer.fromPlayerId !== player.id)) {
        return { ok: false, error: 'No pending option offer to reject', state: prevState };
      }
      state.pendingOptionOffer = null;
      addLog(state, 'option_rejected', player.id, `${player.name} từ chối hợp đồng quyền chọn.`, `${player.name} declined the option contract.`, undefined, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'EXERCISE_OPTION': {
      const contract = state.optionContracts?.find((c) => c.id === action.contractId);
      if (!contract || contract.status !== 'active' || contract.holderId !== player.id) {
        return { ok: false, error: 'Active option contract not found', state: prevState };
      }
      if (state.round > contract.expiresAtRound) {
        contract.status = 'expired';
        return { ok: false, error: 'Option contract has expired', state: prevState };
      }
      if (player.cash < contract.strikePrice) {
        return { ok: false, error: `Insufficient cash ($${player.cash}/$${contract.strikePrice})`, state: prevState };
      }
      const prop = state.properties[contract.tileIndex];
      if (!prop) return { ok: false, error: 'Invalid tile', state: prevState };
      player.cash -= contract.strikePrice;
      if (contract.writerId) {
        const writer = findPlayer(state, contract.writerId);
        if (writer && !writer.bankrupt) writer.cash += contract.strikePrice;
      } else {
        prop.mortgaged = false;
      }
      prop.ownerId = player.id;
      if (state.settings.mode === 'equity' && state.econ) {
        state.econ.tileShares[contract.tileIndex] = { [player.id]: SHARES_PER_TILE };
      }
      contract.status = 'exercised';
      player.stats.optionsUsed = (player.stats.optionsUsed ?? 0) + 1;
      if (state.pendingBuyTile === contract.tileIndex && state.phase === 'awaiting_buy') {
        state.pendingBuyTile = null;
        state.phase = 'post_roll';
        state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      }
      const tile = map.tiles[contract.tileIndex];
      addLog(
        state,
        'option_exercised',
        player.id,
        `${player.name} thực hiện quyền chọn mua ${getTileLabel(map, tile.index, true)} ở giá chốt $${contract.strikePrice}!`,
        `${player.name} exercised their Call Option on ${getTileLabel(map, tile.index, false)} at strike $${contract.strikePrice}!`,
        { amount: contract.strikePrice, tileIndex: tile.index },
        now,
      );
      emitInsight(
        state,
        'option_asymmetry',
        player.id,
        'Quyền chọn mua (Asymmetric Payoff)',
        'Option Asymmetry',
        `Thực hiện quyền chọn ở giá chốt $${contract.strikePrice} giúp bạn khóa lợi thế đúng thời điểm mà không cần chôn toàn bộ vốn từ trước.`,
        `Exercising at the locked $${contract.strikePrice} strike captures upside timing without locking up full capital upfront.`,
        now,
      );
      if (tile.groupId) checkMonopolyGain(state, player, tile.groupId, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'TEAM_TRANSFER': {
      if (state.settings.mode !== 'team') {
        return { ok: false, error: 'Team transfers are only available in Team Mode', state: prevState };
      }
      if (player.id !== active.id) {
        return { ok: false, error: 'You can only transfer to teammates on your turn', state: prevState };
      }
      if (!areTeammates(state, player.id, action.toPlayerId)) {
        return { ok: false, error: 'Target is not your teammate', state: prevState };
      }
      const teammate = findPlayer(state, action.toPlayerId);
      if (!teammate || teammate.bankrupt) {
        return { ok: false, error: 'Teammate is unavailable', state: prevState };
      }
      const cash = Math.max(0, Math.round(action.cash));
      if (cash > player.cash) {
        return { ok: false, error: 'Insufficient cash', state: prevState };
      }
      for (const idx of action.tileIndices) {
        const prop = state.properties[idx];
        if (!prop || prop.ownerId !== player.id) {
          return { ok: false, error: 'You do not own that tile', state: prevState };
        }
        if (isTileSealed(state, idx) || prop.houses > 0 || getActiveOptionForTile(state, idx)) {
          return { ok: false, error: 'Tile cannot be transferred right now', state: prevState };
        }
      }
      player.cash -= cash;
      teammate.cash += cash;
      player.tradesThisTurn += 1;
      for (const idx of action.tileIndices) {
        state.properties[idx].ownerId = teammate.id;
        const tile = map.tiles[idx];
        if (tile.groupId) checkMonopolyGain(state, teammate, tile.groupId, now);
      }
      addLog(
        state,
        'team_transfer',
        player.id,
        `Liên minh: ${player.name} chuyển $${cash} và ${action.tileIndices.length} ô đất cho đồng đội ${teammate.name}.`,
        `Team Transfer: ${player.name} sent $${cash} and ${action.tileIndices.length} tile(s) to teammate ${teammate.name}.`,
        { amount: cash },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'TAKE_LOAN': {
      if (state.settings.mode !== 'boom_bust' && state.settings.mode !== 'monetary_policy') {
        return { ok: false, error: 'Loans are only available in Boom & Bust or Monetary Policy modes', state: prevState };
      }
      const maxAvail = getMaxLoanAvailable(state, player);
      const amount = Math.round(action.amount);
      if (amount <= 0 || amount > maxAvail) {
        return { ok: false, error: `Loan amount exceeds limit ($${maxAvail})`, state: prevState };
      }
      player.cash += amount;
      player.bankDebt = (player.bankDebt ?? 0) + amount;
      addLog(
        state,
        'loan_taken',
        player.id,
        `${player.name} vay Ngân hàng $${amount} (tổng dư nợ $${player.bankDebt}, lãi ${Math.round(state.econ.baseInterestRate * 100)}%/vòng GO).`,
        `${player.name} borrowed $${amount} (total debt $${player.bankDebt}, ${Math.round(state.econ.baseInterestRate * 100)}% per GO).`,
        { amount },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'REPAY_LOAN': {
      const owed = player.bankDebt ?? 0;
      const amount = Math.min(owed, Math.round(action.amount));
      if (amount <= 0 || player.cash < amount) {
        return { ok: false, error: 'Invalid repayment amount', state: prevState };
      }
      player.cash -= amount;
      player.bankDebt = owed - amount;
      addLog(
        state,
        'loan_repaid',
        player.id,
        `${player.name} trả nợ gốc $${amount} (dư nợ còn $${player.bankDebt}).`,
        `${player.name} repaid $${amount} bank loan (remaining $${player.bankDebt}).`,
        { amount },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'BUY_SHARES': {
      if (state.settings.mode !== 'equity') {
        return { ok: false, error: 'Share trading requires Equity Mode', state: prevState };
      }
      const tile = map.tiles[action.tileIndex];
      const prop = state.properties[action.tileIndex];
      if (!tile || !prop || !tile.price) {
        return { ok: false, error: 'Invalid tile', state: prevState };
      }
      const rem = getRemainingBankShares(state, action.tileIndex);
      const qty = Math.max(1, Math.min(rem, Math.round(action.shares)));
      if (rem <= 0) {
        return { ok: false, error: 'No bank shares remaining', state: prevState };
      }
      const perShare = Math.max(10, Math.round(calculateBuyPrice(state, tile, player) / SHARES_PER_TILE));
      const totalCost = perShare * qty;
      if (player.cash < totalCost) {
        return { ok: false, error: `Need $${totalCost} to buy ${qty} share(s)`, state: prevState };
      }
      player.cash -= totalCost;
      if (!state.econ.tileShares[action.tileIndex]) state.econ.tileShares[action.tileIndex] = {};
      state.econ.tileShares[action.tileIndex][player.id] =
        (state.econ.tileShares[action.tileIndex][player.id] ?? 0) + qty;
      const majority = getMajorityShareholderId(state, action.tileIndex);
      if (majority) prop.ownerId = majority;
      else if (!prop.ownerId) prop.ownerId = player.id;
      if (state.pendingBuyTile === action.tileIndex && state.phase === 'awaiting_buy') {
        state.pendingBuyTile = null;
        state.phase = 'post_roll';
        state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
      }
      addLog(
        state,
        'buy_shares',
        player.id,
        `${player.name} mua ${qty}/${SHARES_PER_TILE} cổ phần ${getTileLabel(map, tile.index, true)} (-$${totalCost}).`,
        `${player.name} bought ${qty}/${SHARES_PER_TILE} share(s) of ${getTileLabel(map, tile.index, false)} (-$${totalCost}).`,
        { amount: totalCost, tileIndex: tile.index },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'LIST_SHARES': {
      if (state.settings.mode !== 'equity') {
        return { ok: false, error: 'Equity Mode only', state: prevState };
      }
      const held = state.econ.tileShares[action.tileIndex]?.[player.id] ?? 0;
      const qty = Math.round(action.shares);
      const pricePerShare = Math.round(action.pricePerShare);
      if (qty <= 0 || qty > held || pricePerShare < 10) {
        return { ok: false, error: 'Invalid share listing', state: prevState };
      }
      state.econ.tileShares[action.tileIndex][player.id] = held - qty;
      state.econ.equityOffers.push({
        id: `eq-${now}-${state.econ.equityOffers.length + 1}`,
        sellerId: player.id,
        tileIndex: action.tileIndex,
        shares: qty,
        pricePerShare,
        createdAtRound: state.round,
      });
      addLog(
        state,
        'list_shares',
        player.id,
        `${player.name} niêm yết bán ${qty} cổ phần ${getTileLabel(map, action.tileIndex, true)} giá $${pricePerShare}/cp.`,
        `${player.name} listed ${qty} share(s) of ${getTileLabel(map, action.tileIndex, false)} at $${pricePerShare}/sh.`,
        { amount: pricePerShare * qty, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'BUY_LISTED_SHARES': {
      if (state.settings.mode !== 'equity') {
        return { ok: false, error: 'Equity Mode only', state: prevState };
      }
      const idx = state.econ.equityOffers.findIndex((o) => o.id === action.offerId);
      if (idx < 0) return { ok: false, error: 'Listing not found', state: prevState };
      const offer = state.econ.equityOffers[idx];
      if (offer.sellerId === player.id) return { ok: false, error: 'Cannot buy your own listing', state: prevState };
      const total = offer.shares * offer.pricePerShare;
      if (player.cash < total) return { ok: false, error: `Need $${total}`, state: prevState };
      const seller = findPlayer(state, offer.sellerId);
      player.cash -= total;
      if (seller && !seller.bankrupt) seller.cash += total;
      if (!state.econ.tileShares[offer.tileIndex]) state.econ.tileShares[offer.tileIndex] = {};
      state.econ.tileShares[offer.tileIndex][player.id] =
        (state.econ.tileShares[offer.tileIndex][player.id] ?? 0) + offer.shares;
      const maj = getMajorityShareholderId(state, offer.tileIndex);
      if (maj) state.properties[offer.tileIndex].ownerId = maj;
      state.econ.equityOffers.splice(idx, 1);
      addLog(
        state,
        'buy_listed_shares',
        player.id,
        `${player.name} khớp lệnh mua ${offer.shares} cổ phần ${getTileLabel(map, offer.tileIndex, true)} từ ${seller?.name ?? 'sàn'} (-$${total}).`,
        `${player.name} bought ${offer.shares} listed share(s) of ${getTileLabel(map, offer.tileIndex, false)} (-$${total}).`,
        { amount: total, tileIndex: offer.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'CANCEL_SHARE_LISTING': {
      const idx = state.econ.equityOffers.findIndex((o) => o.id === action.offerId && o.sellerId === player.id);
      if (idx < 0) return { ok: false, error: 'Listing not found', state: prevState };
      const offer = state.econ.equityOffers[idx];
      if (!state.econ.tileShares[offer.tileIndex]) state.econ.tileShares[offer.tileIndex] = {};
      state.econ.tileShares[offer.tileIndex][player.id] =
        (state.econ.tileShares[offer.tileIndex][player.id] ?? 0) + offer.shares;
      state.econ.equityOffers.splice(idx, 1);
      state.version += 1;
      return { ok: true, state };
    }

    case 'SET_TILE_MARKUP': {
      if (state.settings.mode !== 'antitrust') {
        return { ok: false, error: 'Markup pricing requires Antitrust Mode', state: prevState };
      }
      const prop = state.properties[action.tileIndex];
      if (!prop || prop.ownerId !== player.id) {
        return { ok: false, error: 'You do not own this tile', state: prevState };
      }
      const markup = Math.round(Math.max(0.7, Math.min(1.8, action.markup)) * 100) / 100;
      state.econ.tileRentMarkup[action.tileIndex] = markup;
      addLog(
        state,
        'set_markup',
        player.id,
        `${player.name} điều chỉnh hệ số giá thuê ${getTileLabel(map, action.tileIndex, true)} thành ${markup.toFixed(2)}×.`,
        `${player.name} set rent markup on ${getTileLabel(map, action.tileIndex, false)} to ${markup.toFixed(2)}×.`,
        { tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'BUILD_INDUSTRIAL': {
      if (state.settings.mode !== 'externalities') {
        return { ok: false, error: 'Externalities Mode only', state: prevState };
      }
      const prop = state.properties[action.tileIndex];
      if (!prop || prop.ownerId !== player.id) {
        return { ok: false, error: 'You do not own this tile', state: prevState };
      }
      if (state.econ.tileBuildingKind[action.tileIndex] === 'industrial') {
        return { ok: false, error: 'Already an industrial facility', state: prevState };
      }
      const cost = 150;
      if (player.cash < cost) return { ok: false, error: `Need $${cost}`, state: prevState };
      player.cash -= cost;
      state.econ.tileBuildingKind[action.tileIndex] = 'industrial';
      state.econ.prosperityIndex = Math.max(0, state.econ.prosperityIndex - 6);
      addLog(
        state,
        'build_industrial',
        player.id,
        `${player.name} xây Xưởng Công nghiệp tại ${getTileLabel(map, action.tileIndex, true)} (+60% thuê riêng, -6 Môi trường chung!).`,
        `${player.name} built an Industrial facility at ${getTileLabel(map, action.tileIndex, false)} (+60% rent, -6 shared Prosperity!).`,
        { amount: cost, tileIndex: action.tileIndex },
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'CONTRIBUTE_PUBLIC_GOOD': {
      if (state.settings.mode !== 'externalities') {
        return { ok: false, error: 'Externalities Mode only', state: prevState };
      }
      const proj = state.econ.publicProjects.find((p) => p.id === action.projectId);
      if (!proj || proj.completed) return { ok: false, error: 'Project unavailable', state: prevState };
      const amt = Math.min(proj.targetCost - proj.funded, Math.round(action.amount));
      if (amt <= 0 || player.cash < amt) return { ok: false, error: 'Invalid contribution', state: prevState };
      player.cash -= amt;
      proj.funded += amt;
      proj.contributions[player.id] = (proj.contributions[player.id] ?? 0) + amt;
      if (proj.funded >= proj.targetCost) {
        proj.completed = true;
        state.econ.prosperityIndex = Math.min(100, state.econ.prosperityIndex + proj.prosperityBoost);
        addLog(
          state,
          'public_good_done',
          player.id,
          `Dự án công [${proj.nameVi}] hoàn thành! Cả bàn hưởng +$${proj.goSalaryBonus} lương GO & +${proj.prosperityBoost} Thịnh Vượng!`,
          `Public good [${proj.nameEn}] completed! Everyone gains +$${proj.goSalaryBonus} GO salary & +${proj.prosperityBoost} Prosperity!`,
          undefined,
          now,
        );
      } else {
        addLog(
          state,
          'public_good_fund',
          player.id,
          `${player.name} đóng góp $${amt} cho [${proj.nameVi}] (${proj.funded}/${proj.targetCost}).`,
          `${player.name} contributed $${amt} to [${proj.nameEn}] (${proj.funded}/${proj.targetCost}).`,
          { amount: amt },
          now,
        );
      }
      state.version += 1;
      return { ok: true, state };
    }

    case 'SPREAD_RUMOR': {
      if (state.settings.mode !== 'speculation') {
        return { ok: false, error: 'Speculation Mode only', state: prevState };
      }
      const rumor = state.econ.rumors.find((r) => r.id === action.rumorId && !r.resolved);
      if (!rumor || !rumor.visibleToPlayerIds.includes(player.id)) {
        return { ok: false, error: 'Rumor not available to you', state: prevState };
      }
      rumor.visibleToPlayerIds = state.players.map((p) => p.id);
      const cur = state.econ.groupSentiment[rumor.groupId] ?? 1;
      state.econ.groupSentiment[rumor.groupId] =
        rumor.direction === 'surge'
          ? Math.min(1.8, Math.round((cur + 0.2) * 100) / 100)
          : Math.max(0.6, Math.round((cur - 0.15) * 100) / 100);
      addLog(
        state,
        'rumor_spread',
        player.id,
        `${player.name} tung tin ra cả bàn: "${rumor.headlineVi}" — tâm lý thị trường đang biến động!`,
        `${player.name} broadcast rumor: "${rumor.headlineEn}" — market sentiment shifting!`,
        undefined,
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'SET_MONETARY_POLICY': {
      if (state.settings.mode !== 'monetary_policy') {
        return { ok: false, error: 'Monetary Policy Mode only', state: prevState };
      }
      const gov = state.players[state.econ.governorIndex];
      if (!gov || gov.id !== player.id) {
        return { ok: false, error: 'Only the current Treasury Governor can set policy', state: prevState };
      }
      if (state.econ.policyChangedAtRound === state.round) {
        return { ok: false, error: 'Policy already adjusted this round', state: prevState };
      }
      const rate = [0.04, 0.1, 0.18].includes(action.interestRate) ? action.interestRate : 0.1;
      const stim = [0, 150, 300].includes(action.stimulusAmount) ? action.stimulusAmount : 0;
      const wTax = [0, 0.05, 0.1].includes(action.wealthTaxRate) ? action.wealthTaxRate : 0;
      state.econ.baseInterestRate = rate;
      state.econ.wealthTaxRate = wTax;
      state.econ.policyChangedAtRound = state.round;
      if (stim > 0) {
        for (const p of state.players) {
          if (!p.bankrupt) p.cash += stim;
        }
        state.econ.priceLevelIndex = Math.min(220, state.econ.priceLevelIndex + (stim === 300 ? 18 : 10));
      } else {
        state.econ.priceLevelIndex = Math.max(85, state.econ.priceLevelIndex - 4);
      }
      addLog(
        state,
        'monetary_policy',
        player.id,
        `Thống đốc ${player.name} ban hành: Lãi ${Math.round(rate * 100)}% · Kích cầu $${stim} · Thuế tài sản ${Math.round(wTax * 100)}% (Lạm phát: ${state.econ.priceLevelIndex}).`,
        `Governor ${player.name} set: Rate ${Math.round(rate * 100)}% · Stimulus $${stim} · Wealth Tax ${Math.round(wTax * 100)}% (CPI: ${state.econ.priceLevelIndex}).`,
        undefined,
        now,
      );
      emitInsight(
        state,
        'policy_tradeoff',
        player.id,
        'Đánh đổi Tăng trưởng vs. Lạm phát',
        'Growth vs. Inflation Trade-off',
        'Bơm tiền cứu thanh khoản nhưng lập tức đẩy mặt bằng giá toàn bàn cờ lên — người ôm tiền mặt chịu thiệt vì mất sức mua!',
        'Stimulus rescues liquidity but immediately raises the price level — cash holders lose real purchasing power!',
        now,
      );
      state.version += 1;
      return { ok: true, state };
    }

    case 'END_TURN': {
      if (player.id !== active.id) return { ok: false, error: 'Not your turn', state: prevState };
      if (state.phase !== 'post_roll') return { ok: false, error: 'Finish current action before ending turn', state: prevState };

      // Doubles grant another roll (unless jailed)
      if (!player.inJail && state.lastDice?.isDouble && player.doublesStreak > 0 && player.doublesStreak < 3) {
        state.phase = 'pre_roll';
        state.hasRolledThisTurn = false;
        state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
        addLog(state, 'extra_turn', player.id, `${player.name} đổ đôi nên được tung thêm lượt!`, `${player.name} rolled doubles and gets another roll!`, undefined, now);
        state.version += 1;
        return { ok: true, state };
      }

      advanceTurn(state, rng, now);
      state.version += 1;
      return { ok: true, state };
    }
  }
}

export function getTycoonDisplayName(tycoonId: string | null, isVi: boolean): string {
  const t = getTycoonById(tycoonId);
  if (!t) return isVi ? 'Không có' : 'None';
  return isVi ? t.nameVi : t.name;
}
