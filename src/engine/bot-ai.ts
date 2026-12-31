import type { BotArchetype, GameAction, GameState, PlayerState } from './types';
import {
  areTeammates,
  calculateBuyPrice,
  calculateNetWorth,
  calculateUnmortgageCost,
  canBuildOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  canUnmortgageTile,
  getActiveGlobalEventDef,
  getGameMap,
  getGroupTileIndices,
  getTile,
  ownsFullGroup,
} from './rules';

// Approximate Markov-chain visit heat weights (orange/red/railroads score highest)
function getTileHeatWeight(tileIndex: number, boardSize: number): number {
  const posRatio = tileIndex / boardSize;
  if (posRatio >= 0.4 && posRatio <= 0.65) return 1.3; // Orange/Red sweet spot after Jail
  if (posRatio >= 0.65 && posRatio <= 0.8) return 1.15; // Yellow/Green
  if (posRatio >= 0.25 && posRatio <= 0.4) return 1.12; // Pink
  return 1.0;
}

function getArchetypeParams(archetype: BotArchetype = 'value_investor') {
  switch (archetype) {
    case 'monopolist':
      return { reserveRatio: 0.16, monopolyPremium: 1.55, blockerPremium: 1.25, auctionMaxRatio: 1.25 };
    case 'macro_opportunist':
      return { reserveRatio: 0.28, monopolyPremium: 1.3, blockerPremium: 1.15, auctionMaxRatio: 1.08 };
    case 'value_investor':
    default:
      return { reserveRatio: 0.22, monopolyPremium: 1.38, blockerPremium: 1.12, auctionMaxRatio: 1.12 };
  }
}

function evaluateTileStrategicValue(state: GameState, player: PlayerState, tileIndex: number): number {
  const map = getGameMap(state);
  const tile = map.tiles[tileIndex];
  const basePrice = tile.price ?? 100;
  const params = getArchetypeParams(player.botArchetype);

  let score = basePrice * getTileHeatWeight(tileIndex, map.boardSize);

  // Economic Tag synergy under active Global Event
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.tagMultipliers && tile.tags) {
    for (const tag of tile.tags) {
      const m = evt.modifiers.tagMultipliers[tag];
      if (m && m > 1) score *= 1 + (m - 1) * 0.6;
      if (m && m < 1) score *= 0.88;
    }
  }

  if (tile.type === 'property' && tile.groupId) {
    const groupIndices = getGroupTileIndices(map, tile.groupId);
    const ownedByMe = groupIndices.filter((i) => {
      const o = state.properties[i]?.ownerId;
      return o === player.id || (o !== null && o !== undefined && areTeammates(state, player.id, o));
    }).length;
    const ownedByOneRival = groupIndices.filter((i) => {
      const owner = state.properties[i]?.ownerId;
      return owner && owner !== player.id && !areTeammates(state, player.id, owner);
    }).length;

    if (ownedByMe === groupIndices.length - 1) {
      // Completes a monopoly!
      score *= params.monopolyPremium;
    } else if (ownedByMe > 0) {
      score *= 1.18;
    } else if (ownedByOneRival >= 1) {
      // Blocker value against rivals
      score *= params.blockerPremium;
    }
  } else if (tile.type === 'station') {
    const myStations = map.tiles.filter((t) => t.type === 'station' && state.properties[t.index]?.ownerId === player.id).length;
    score *= 1 + myStations * 0.22;
    if (player.tycoonId === 'vanderbilt' || player.tycoonId === 'iwasaki-yataro') score *= 1.25;
  } else if (tile.type === 'utility') {
    if (player.tycoonId === 'thomas-edison' || player.tycoonId === 'iwasaki-yataro') score *= 1.35;
  }

  return Math.round(score);
}

function getMinimumCashReserve(state: GameState, player: PlayerState): number {
  const params = getArchetypeParams(player.botArchetype);
  const netWorth = calculateNetWorth(state, player);
  return Math.max(180, Math.round(Math.min(550, netWorth * params.reserveRatio)));
}

/**
 * Pure server-side decision function for Smart Economic Bot AI.
 * Returns the next authoritative GameAction for `botId`, or null if no action needed.
 */
export function chooseBotAction(state: GameState, botId: string): GameAction | null {
  if (state.status !== 'playing') return null;
  const bot = state.players.find((p) => p.id === botId);
  if (!bot || bot.bankrupt) return null;

  const map = getGameMap(state);
  const active = state.players[state.currentPlayerIndex];

  // 1. Incoming Trade Evaluation (Pareto-efficient NPV check)
  if (state.activeTrade && state.activeTrade.status === 'pending' && state.activeTrade.toPlayerId === bot.id) {
    const t = state.activeTrade;
    let incomingValue = t.offerCash + t.offerJailCards * 45;
    let outgoingValue = t.requestCash + t.requestJailCards * 45;

    for (const idx of t.offerTiles) {
      incomingValue += evaluateTileStrategicValue(state, bot, idx) * (state.properties[idx]?.mortgaged ? 0.65 : 1);
    }
    const sender = state.players.find((p) => p.id === t.fromPlayerId);
    for (const idx of t.requestTiles) {
      let val = evaluateTileStrategicValue(state, bot, idx) * (state.properties[idx]?.mortgaged ? 0.65 : 1);
      // Huge caution if handing sender a monopoly
      const tile = map.tiles[idx];
      if (sender && tile.groupId) {
        const g = getGroupTileIndices(map, tile.groupId);
        const senderOwns = g.filter((i) => state.properties[i]?.ownerId === sender.id).length;
        if (senderOwns === g.length - 1) val *= 1.65;
      }
      outgoingValue += val;
    }

    if (incomingValue >= outgoingValue * 1.05 && bot.cash - t.requestCash >= 80) {
      return { type: 'ACCEPT_TRADE', playerId: bot.id };
    }
    return { type: 'REJECT_TRADE', playerId: bot.id };
  }

  // 1b. Incoming Option Contract evaluation
  if (state.pendingOptionOffer && state.pendingOptionOffer.toPlayerId === bot.id) {
    const offer = state.pendingOptionOffer;
    const tileValue = evaluateTileStrategicValue(state, bot, offer.tileIndex);
    const tile = map.tiles[offer.tileIndex];
    const buyer = state.players.find((p) => p.id === offer.fromPlayerId);
    const giftsMonopoly =
      buyer && tile.groupId
        ? getGroupTileIndices(map, tile.groupId).filter((i) => state.properties[i]?.ownerId === buyer.id).length ===
          getGroupTileIndices(map, tile.groupId).length - 1
        : false;
    const totalCompensation = offer.premium + offer.strikePrice;
    if (offer.premium >= 25 && totalCompensation >= tileValue * (giftsMonopoly ? 1.5 : 1.15)) {
      return { type: 'ACCEPT_OPTION', playerId: bot.id };
    }
    return { type: 'REJECT_OPTION', playerId: bot.id };
  }

  // 2. Mortgaged Property Transfer choice
  if (state.phase === 'mortgaged_transfer' && state.pendingMortgagedTransfer?.playerId === bot.id) {
    const tile = getTile(state, state.pendingMortgagedTransfer.tileIndex);
    const unmortCost = calculateUnmortgageCost(state, tile, bot);
    if (bot.cash >= unmortCost + getMinimumCashReserve(state, bot)) {
      return { type: 'RESOLVE_MORTGAGED_TRANSFER', playerId: bot.id, choice: 'unmortgage_now' };
    }
    return { type: 'RESOLVE_MORTGAGED_TRANSFER', playerId: bot.id, choice: 'keep_mortgaged' };
  }

  // 3. Crassus 75% buyout
  if (state.phase === 'crassus_buyout' && state.crassusBuyout?.playerId === bot.id) {
    const worth = evaluateTileStrategicValue(state, bot, state.crassusBuyout.tileIndex);
    const shouldBuy = bot.cash >= state.crassusBuyout.buyoutPrice + 120 && worth >= state.crassusBuyout.buyoutPrice;
    return { type: 'CRASSUS_BUY_FORFEITED', playerId: bot.id, buy: shouldBuy };
  }

  // 4. Live Auction participation (can act even when not active turn player)
  if (state.phase === 'auction' && state.auction) {
    const a = state.auction;
    if (a.passedPlayerIds.includes(bot.id)) return null;
    if (a.highestBidderId === bot.id) return null; // Hold current lead
    if (a.highestBidderId && areTeammates(state, bot.id, a.highestBidderId)) {
      return { type: 'PASS_AUCTION', playerId: bot.id };
    }

    const params = getArchetypeParams(bot.botArchetype);
    const strategicValue = evaluateTileStrategicValue(state, bot, a.tileIndex);
    const maxWilling = Math.min(bot.cash - 50, Math.round(strategicValue * params.auctionMaxRatio));
    const nextBid = a.currentBid + a.minIncrement;
    if (nextBid <= maxWilling && bot.cash >= nextBid) {
      return { type: 'PLACE_BID', playerId: bot.id, amount: nextBid };
    }
    return { type: 'PASS_AUCTION', playerId: bot.id };
  }

  // 5. Debt Resolution (optimal liquidation ordering)
  if (state.phase === 'debt_resolution' && state.pendingDebt?.debtorId === bot.id) {
    const debt = state.pendingDebt;
    if (bot.cash >= debt.amount) {
      return { type: 'PAY_DEBT', playerId: bot.id };
    }
    // Use Rothschild emergency loan first!
    if (state.settings.cardMode && bot.tycoonId === 'rothschild' && !bot.rothschildLoanUsed) {
      return { type: 'ROTHSCHILD_LOAN', playerId: bot.id };
    }
    // Mortgage single non-monopoly properties first (least strategic loss)
    const mortCandidates = Object.values(state.properties)
      .filter((p) => p.ownerId === bot.id && !p.mortgaged)
      .map((p) => ({ idx: p.tileIndex, check: canMortgageTile(state, bot, p.tileIndex), val: evaluateTileStrategicValue(state, bot, p.tileIndex) }))
      .filter((c) => c.check.allowed)
      .sort((a, b) => a.val - b.val);
    if (mortCandidates.length > 0) {
      return { type: 'MORTGAGE_PROPERTY', playerId: bot.id, tileIndex: mortCandidates[0].idx };
    }
    // Sell houses (highest count first for even build)
    const sellCandidates = Object.values(state.properties)
      .filter((p) => p.ownerId === bot.id && p.houses > 0)
      .map((p) => ({ idx: p.tileIndex, houses: p.houses, check: canSellHouseOnTile(state, bot, p.tileIndex) }))
      .filter((c) => c.check.allowed)
      .sort((a, b) => b.houses - a.houses);
    if (sellCandidates.length > 0) {
      return { type: 'SELL_HOUSE', playerId: bot.id, tileIndex: sellCandidates[0].idx };
    }
    return { type: 'DECLARE_BANKRUPTCY', playerId: bot.id };
  }

  // Remaining actions require being the active turn player
  if (active.id !== bot.id) return null;

  // 6. Pre-roll
  if (state.phase === 'pre_roll') {
    if (bot.inJail) {
      if (bot.jailFreeCards > 0) {
        return { type: 'USE_JAIL_CARD', playerId: bot.id };
      }
      // Late game with monopolies built: stay in jail to avoid rent; early game: pay out to grab land
      const unownedCount = Object.values(state.properties).filter((p) => !p.ownerId).length;
      if (unownedCount > 8 && bot.cash > 450) {
        return { type: 'PAY_JAIL_FINE', playerId: bot.id };
      }
    }
    return { type: 'ROLL_DICE', playerId: bot.id };
  }

  // 7. Astor ±1 Dice Adjustment (pick landing with highest EV)
  if (state.phase === 'astor_adjust' && state.pendingAstorMove) {
    const { rawSteps } = state.pendingAstorMove;
    let bestDelta: -1 | 0 | 1 = 0;
    let bestScore = -1e9;
    for (const d of [-1, 0, 1] as const) {
      const targetPos = (bot.position + rawSteps + d + map.boardSize) % map.boardSize;
      const tile = map.tiles[targetPos];
      const prop = state.properties[targetPos];
      let s = 0;
      if (tile.type === 'go' || tile.type === 'vacation') s = 300;
      else if (tile.type === 'go-to-jail') s = -500;
      else if (tile.type === 'tax') s = -(tile.taxAmount ?? 100);
      else if (prop && !prop.ownerId) s = evaluateTileStrategicValue(state, bot, targetPos) * 0.5;
      else if (prop && prop.ownerId && prop.ownerId !== bot.id && !prop.mortgaged) s = -((tile.rentTiers?.[prop.houses] ?? 40) * 1.5);
      if (s > bestScore) {
        bestScore = s;
        bestDelta = d;
      }
    }
    return { type: 'ASTOR_ADJUST_DICE', playerId: bot.id, delta: bestDelta };
  }

  // 8. Buying decision
  if (state.phase === 'awaiting_buy' && state.pendingBuyTile !== null) {
    const tile = map.tiles[state.pendingBuyTile];
    const price = calculateBuyPrice(state, tile, bot);
    if (state.settings.mode === 'equity') {
      const rem = Math.max(0, 4 - Object.values(state.econ?.tileShares?.[tile.index] ?? {}).reduce((a, b) => a + b, 0));
      const perShare = Math.max(10, Math.round(price / 4));
      const qty = Math.min(rem, bot.cash >= perShare * 2 ? 2 : 1);
      if (qty > 0 && bot.cash >= perShare * qty) {
        return { type: 'BUY_SHARES', playerId: bot.id, tileIndex: tile.index, shares: qty };
      }
      return { type: 'PASS_PROPERTY', playerId: bot.id };
    }
    const val = evaluateTileStrategicValue(state, bot, tile.index);
    const reserve = Math.max(80, getMinimumCashReserve(state, bot) * 0.4);
    const isMonopolyCompleter = tile.groupId
      ? getGroupTileIndices(map, tile.groupId).filter((i) => state.properties[i]?.ownerId === bot.id).length >=
        getGroupTileIndices(map, tile.groupId).length - 1
      : false;

    if (bot.cash >= price && (bot.cash - price >= reserve || isMonopolyCompleter) && val >= price * 0.85) {
      return { type: 'BUY_PROPERTY', playerId: bot.id };
    }
    return { type: 'PASS_PROPERTY', playerId: bot.id };
  }

  // 9. Post-roll asset optimization (exercise options → econ actions → unmortgage → build → trade → end turn)
  if (state.phase === 'post_roll') {
    const reserve = getMinimumCashReserve(state, bot);

    // Phase 3: Governor sets monetary policy once per round
    if (
      state.settings.mode === 'monetary_policy' &&
      state.players[state.econ.governorIndex]?.id === bot.id &&
      state.econ.policyChangedAtRound !== state.round
    ) {
      const indebted = (bot.bankDebt ?? 0) > 150;
      return {
        type: 'SET_MONETARY_POLICY',
        playerId: bot.id,
        interestRate: indebted ? 0.04 : 0.18,
        stimulusAmount: indebted ? 150 : 0,
        wealthTaxRate: 0,
      };
    }

    // Phase 3: Repay expensive bank debt when cash-rich
    if (
      (state.settings.mode === 'boom_bust' || state.settings.mode === 'monetary_policy') &&
      (bot.bankDebt ?? 0) > 0 &&
      (state.econ.baseInterestRate >= 0.15 || state.econ.macroPhase === 'bust') &&
      bot.cash > reserve + 150
    ) {
      return {
        type: 'REPAY_LOAN',
        playerId: bot.id,
        amount: Math.min(bot.bankDebt, bot.cash - reserve),
      };
    }

    // Exercise profitable active option contracts held by bot
    const activeOpt = (state.optionContracts ?? []).find(
      (c) =>
        c.status === 'active' &&
        c.holderId === bot.id &&
        state.round <= c.expiresAtRound &&
        bot.cash - c.strikePrice >= reserve &&
        evaluateTileStrategicValue(state, bot, c.tileIndex) >= c.strikePrice,
    );
    if (activeOpt) {
      return { type: 'EXERCISE_OPTION', playerId: bot.id, contractId: activeOpt.id };
    }

    // Unmortgage profitable owned monopolies
    const unmortCandidates = Object.values(state.properties)
      .filter((p) => p.ownerId === bot.id && p.mortgaged)
      .map((p) => ({ idx: p.tileIndex, check: canUnmortgageTile(state, bot, p.tileIndex) }))
      .filter((c) => c.check.allowed && c.check.cost !== undefined && bot.cash - c.check.cost >= reserve);
    if (unmortCandidates.length > 0) {
      return { type: 'UNMORTGAGE_PROPERTY', playerId: bot.id, tileIndex: unmortCandidates[0].idx };
    }

    // Build houses prioritizing tiles below 3 houses (best ROI on classic/Atlas curves)
    const buildCandidates = Object.values(state.properties)
      .filter((p) => p.ownerId === bot.id && !p.mortgaged)
      .map((p) => ({
        idx: p.tileIndex,
        houses: p.houses,
        check: canBuildOnTile(state, bot, p.tileIndex),
        heat: getTileHeatWeight(p.tileIndex, map.boardSize),
      }))
      .filter((c) => c.check.allowed && c.check.cost !== undefined && bot.cash - c.check.cost >= reserve)
      .sort((a, b) => {
        // Prioritize reaching 3 houses first, then heat weight
        const aBoost = a.houses < 3 ? 1 : 0;
        const bBoost = b.houses < 3 ? 1 : 0;
        if (bBoost !== aBoost) return bBoost - aBoost;
        return b.heat - a.heat;
      });
    if (buildCandidates.length > 0) {
      return { type: 'BUILD_HOUSE', playerId: bot.id, tileIndex: buildCandidates[0].idx };
    }

    // Team Mode support: help a low-cash teammate once per turn
    if (state.settings.mode === 'team' && bot.tradesThisTurn === 0 && bot.cash > reserve + 350) {
      const needyMate = state.players.find(
        (p) => !p.bankrupt && areTeammates(state, bot.id, p.id) && p.cash < 150,
      );
      if (needyMate) {
        return {
          type: 'TEAM_TRANSFER',
          playerId: bot.id,
          toPlayerId: needyMate.id,
          cash: 150,
          tileIndices: [],
        };
      }
    }

    // Proactive trade: if bot is 1 tile short of a monopoly and has cash, offer cash + premium
    if (!state.activeTrade && bot.tradesThisTurn < 1) {
      const evt = getActiveGlobalEventDef(state);
      if (!evt?.modifiers.freezeTrading) {
        for (const group of map.groups) {
          if (ownsFullGroup(state, bot.id, group.id)) continue;
          const indices = getGroupTileIndices(map, group.id);
          const unowned = indices.filter((i) => !state.properties[i]?.ownerId);
          const rivalTiles = indices.filter((i) => {
            const o = state.properties[i]?.ownerId;
            return o && o !== bot.id;
          });
          if (unowned.length === 0 && rivalTiles.length === 1) {
            const targetIdx = rivalTiles[0];
            const targetOwnerId = state.properties[targetIdx].ownerId!;
            const targetOwner = state.players.find((p) => p.id === targetOwnerId);
            const tile = map.tiles[targetIdx];
            if (targetOwner && !targetOwner.bankrupt && state.properties[targetIdx].houses === 0) {
              const offerCash = Math.round((tile.price ?? 120) * 1.45);
              if (bot.cash - offerCash >= reserve) {
                return {
                  type: 'PROPOSE_TRADE',
                  playerId: bot.id,
                  toPlayerId: targetOwnerId,
                  offerCash,
                  offerTiles: [],
                  offerJailCards: 0,
                  requestCash: 0,
                  requestTiles: [targetIdx],
                  requestJailCards: 0,
                };
              }
            }
          }
        }
      }
    }

    return { type: 'END_TURN', playerId: bot.id };
  }

  return null;
}
