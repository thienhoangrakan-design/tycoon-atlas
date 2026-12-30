import { getMapById, type LocalSignatureCard, type MapDefinition } from '@/data/maps';
import { CLASSIC_CHANCE_DECK, CLASSIC_COMMUNITY_DECK } from '@/data/decks';
import { ALL_GLOBAL_EVENTS, getGlobalEventById, type GlobalEventDefinition } from '@/data/global-events';
import { getTycoonById } from '@/data/tycoons';
import type { PlayerCosmetics } from '@/db/schema';
import {
  calculateBuyPrice,
  calculateJailFine,
  calculateMortgagedTransferKeepFee,
  calculateNetWorth,
  calculateRent,
  calculateTaxAmount,
  calculateUnmortgageCost,
  canBuildOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  canUnmortgageTile,
  getActiveGlobalEventDef,
  getGameMap,
  getGroupTileIndices,
  getTile,
  isPlayerImmuneToCrisis,
  ownsFullGroup,
} from './rules';
import {
  DEFAULT_ROOM_SETTINGS,
  type ActionResult,
  type BotArchetype,
  type GameAction,
  type GameState,
  type PlayerState,
  type PropertyState,
  type RngProvider,
  type RoomSettings,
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
  }>;
}): GameState {
  const map = getMapById(params.mapId);
  const settings: RoomSettings = { ...DEFAULT_ROOM_SETTINGS, ...params.settings };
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
    cash:
      settings.cardMode && p.tycoonId === 'mansa-musa'
        ? Math.round(settings.startingCash * 1.15)
        : settings.startingCash,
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
  for (const p of state.players) {
    playerNetWorths[p.id] = calculateNetWorth(state, p);
  }
  const tileRentTotals: Record<string, number> = {};
  for (const [k, v] of Object.entries(state.properties)) {
    if (v.totalRentEarned > 0) tileRentTotals[k] = v.totalRentEarned;
  }
  state.snapshots.push({
    round: state.round,
    playerNetWorths,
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
      state.vacationPot += rounded;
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
  state.phase = 'debt_resolution';
  state.phaseDeadlineAt = getDeadline(now, state.settings.turnTimerSeconds);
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
  if (landedExact && state.settings.doubleGoBonus) salary *= 2;
  if (state.settings.cardMode && player.tycoonId === 'croesus') salary += 75;

  player.cash += salary;
  let note = '';
  let noteEn = '';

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
      if (!prop.ownerId) {
        const price = calculateBuyPrice(state, tile, player);
        if (player.cash >= price || state.settings.liveAuction) {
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
          addLog(
            state,
            'rent',
            player.id,
            `${player.name} trả $${rent} tiền thuê tại ${getTileLabel(map, tile.index, true)} cho ${owner.name}.`,
            `${player.name} pays $${rent} rent at ${getTileLabel(map, tile.index, false)} to ${owner.name}.`,
            { amount: rent, tileIndex: tile.index },
            now,
          );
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
      if (tile.groupId) checkWidowQingBonus(state, winner, tile.groupId, now);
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
    recordSnapshot(state, now);
    if (checkVictory(state, now)) return;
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
  const rawNewPos = oldPos + steps;
  const passedGo = rawNewPos >= map.boardSize;
  const newPos = ((rawNewPos % map.boardSize) + map.boardSize) % map.boardSize;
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
      if (tile.groupId) checkWidowQingBonus(state, player, tile.groupId, now);
      state.version += 1;
      return { ok: true, state };
    }

    case 'PASS_PROPERTY': {
      if (player.id !== active.id || state.phase !== 'awaiting_buy' || state.pendingBuyTile === null) {
        return { ok: false, error: 'No property to pass', state: prevState };
      }
      const tileIndex = state.pendingBuyTile;
      state.pendingBuyTile = null;
      if (state.settings.liveAuction) {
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
        if (tile.type === 'property' && prop.houses > 0) return { ok: false, error: 'Sell houses before trading tile', state: prevState };
      }
      for (const idx of action.requestTiles) {
        const prop = state.properties[idx];
        const tile = map.tiles[idx];
        if (!prop || prop.ownerId !== target.id) return { ok: false, error: 'Target does not own requested tile', state: prevState };
        if (tile.type === 'property' && prop.houses > 0) return { ok: false, error: 'Target must sell houses before trade', state: prevState };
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
        if (tile.groupId) checkWidowQingBonus(state, to, tile.groupId, now);
      }
      for (const idx of t.requestTiles) {
        state.properties[idx].ownerId = from.id;
        const tile = map.tiles[idx];
        if (tile.groupId) checkWidowQingBonus(state, from, tile.groupId, now);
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
      if (state.settings.vacationCash) state.vacationPot += fine;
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
        state.vacationPot += debt.amount;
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
