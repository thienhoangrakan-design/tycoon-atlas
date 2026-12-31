import { getMapById, type MapDefinition, type TileDefinition } from '@/data/maps';
import { getGlobalEventById, type GlobalEventDefinition } from '@/data/global-events';
import type {
  CurrencyCode,
  GameState,
  MacroCyclePhase,
  OptionContract,
  PlayerState,
  PropertyState,
  TeamId,
} from './types';

export const SHARES_PER_TILE = 4;

export function getTileCurrency(map: MapDefinition, tileIndex: number): CurrencyCode {
  const perSide = Math.max(1, map.sideLength - 1);
  const side = Math.min(3, Math.floor(tileIndex / perSide));
  if (side === 0) return 'AUR';
  if (side === 1) return 'DUC';
  if (side === 2) return 'DRA';
  return 'DEN';
}

export function getMacroModifiers(phase: MacroCyclePhase): {
  interestRate: number;
  buyMult: number;
  rentMult: number;
  maxLtv: number;
  labelVi: string;
  labelEn: string;
} {
  switch (phase) {
    case 'boom':
      return { interestRate: 0.04, buyMult: 1.25, rentMult: 1.4, maxLtv: 0.7, labelVi: 'Đỉnh nóng', labelEn: 'Boom' };
    case 'bust':
      return { interestRate: 0.22, buyMult: 0.75, rentMult: 0.65, maxLtv: 0.2, labelVi: 'Suy thoái', labelEn: 'Bust' };
    case 'recovery':
      return { interestRate: 0.1, buyMult: 0.9, rentMult: 0.95, maxLtv: 0.4, labelVi: 'Phục hồi', labelEn: 'Recovery' };
    case 'growth':
    default:
      return { interestRate: 0.06, buyMult: 1.05, rentMult: 1.15, maxLtv: 0.5, labelVi: 'Tăng trưởng', labelEn: 'Growth' };
  }
}

export function getMaxLoanAvailable(state: GameState, player: PlayerState): number {
  if (state.settings.mode !== 'boom_bust' && state.settings.mode !== 'monetary_policy') return 0;
  if (player.bankrupt) return 0;
  const maxLtv =
    state.settings.mode === 'boom_bust'
      ? getMacroModifiers(state.econ?.macroPhase ?? 'growth').maxLtv
      : 0.6;
  const baseWorth = Math.max(500, calculateNetWorth(state, player) + (player.bankDebt ?? 0));
  const maxTotal = Math.max(300, Math.round(baseWorth * maxLtv));
  return Math.max(0, maxTotal - (player.bankDebt ?? 0));
}

export function getTileSharesMap(state: GameState, tileIndex: number): Record<string, number> {
  return state.econ?.tileShares?.[tileIndex] ?? {};
}

export function getRemainingBankShares(state: GameState, tileIndex: number): number {
  const shares = getTileSharesMap(state, tileIndex);
  let held = 0;
  for (const qty of Object.values(shares)) held += qty;
  return Math.max(0, SHARES_PER_TILE - held);
}

export function getMajorityShareholderId(state: GameState, tileIndex: number): string | null {
  const shares = getTileSharesMap(state, tileIndex);
  for (const [pid, qty] of Object.entries(shares)) {
    if (qty >= 3) return pid;
  }
  return null;
}

export function calculateElasticityFactor(markup: number): {
  demandFactor: number;
  bypassed: boolean;
  effectiveMultiplier: number;
} {
  const m = Math.max(0.7, Math.min(1.8, markup));
  if (m <= 1.2) {
    return { demandFactor: 1.0, bypassed: false, effectiveMultiplier: m };
  }
  if (m <= 1.4) {
    const demandFactor = Math.max(0.55, 1 - (m - 1.2) * 1.4);
    return { demandFactor, bypassed: false, effectiveMultiplier: m * demandFactor };
  }
  // Above 1.4x triggers bypass detour toll
  return { demandFactor: 0.42, bypassed: true, effectiveMultiplier: 0.42 };
}

export function isTileSealed(state: GameState, tileIndex: number): boolean {
  return Boolean(state.sealedTiles?.includes(tileIndex));
}

export function areTeammates(state: GameState, p1Id: string, p2Id: string): boolean {
  if (state.settings.mode !== 'team' || p1Id === p2Id) return false;
  const p1 = state.players.find((p) => p.id === p1Id);
  const p2 = state.players.find((p) => p.id === p2Id);
  return Boolean(p1 && p2 && p1.teamId && p1.teamId === p2.teamId);
}

export function calculateTeamNetWorth(state: GameState, teamId: TeamId): number {
  let total = 0;
  for (const p of state.players) {
    if (p.teamId === teamId) {
      total += calculateNetWorth(state, p);
    }
  }
  return total;
}

export function getActiveOptionForTile(state: GameState, tileIndex: number): OptionContract | undefined {
  return state.optionContracts?.find((c) => c.status === 'active' && c.tileIndex === tileIndex);
}

export function calculateTileOptionPremium(buyPrice: number): number {
  return Math.max(10, Math.round(buyPrice * 0.2));
}

export function calculateInflationIndex(state: GameState): number {
  let houses = 0;
  let hotels = 0;
  for (const prop of Object.values(state.properties)) {
    if (prop.houses === 5) hotels += 1;
    else if (prop.houses > 0) houses += prop.houses;
  }
  let idx = 100 + houses * 2 + hotels * 8;
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.rentMultiplier) {
    idx += Math.round((evt.modifiers.rentMultiplier - 1) * 40);
  }
  if (evt?.modifiers.buyPriceMultiplier) {
    idx += Math.round((evt.modifiers.buyPriceMultiplier - 1) * 35);
  }
  if (
    (state.settings.mode === 'monetary_policy' || state.settings.mode === 'boom_bust') &&
    state.econ?.priceLevelIndex
  ) {
    idx = Math.round(state.econ.priceLevelIndex + houses * 1.5 + hotels * 5);
  }
  return Math.max(60, Math.min(280, Math.round(idx)));
}

export function getGameMap(state: GameState): MapDefinition {
  return getMapById(state.mapId);
}

export function getTile(state: GameState, tileIndex: number): TileDefinition {
  const map = getGameMap(state);
  return map.tiles[tileIndex];
}

export function getActiveGlobalEventDef(state: GameState): GlobalEventDefinition | null {
  if (!state.settings.cardMode || !state.activeGlobalEvent) return null;
  if (state.round > state.activeGlobalEvent.endsAtRound) return null;
  return getGlobalEventById(state.activeGlobalEvent.eventId) ?? null;
}

export function hasActiveCrisis(state: GameState): boolean {
  const evt = getActiveGlobalEventDef(state);
  return Boolean(evt?.isCrisis);
}

export function isPlayerImmuneToCrisis(state: GameState, player: PlayerState): boolean {
  return state.settings.cardMode && player.tycoonId === 'pham-lai';
}

export function getGroupTileIndices(map: MapDefinition, groupId: string): number[] {
  return map.tiles.filter((t) => t.type === 'property' && t.groupId === groupId).map((t) => t.index);
}

export function ownsFullGroup(state: GameState, playerId: string, groupId: string): boolean {
  const map = getGameMap(state);
  const indices = getGroupTileIndices(map, groupId).filter((idx) => !isTileSealed(state, idx));
  if (indices.length === 0) return false;
  if (state.settings.mode === 'team') {
    return indices.every((idx) => {
      const ownerId = state.properties[idx]?.ownerId;
      if (!ownerId) return false;
      if (ownerId === playerId) return true;
      const owner = state.players.find((p) => p.id === ownerId);
      return Boolean(owner && !owner.bankrupt && areTeammates(state, playerId, ownerId));
    });
  }
  return indices.every((idx) => state.properties[idx]?.ownerId === playerId);
}

export function groupHasAnyBuildings(state: GameState, groupId: string): boolean {
  const map = getGameMap(state);
  const indices = getGroupTileIndices(map, groupId).filter((idx) => !isTileSealed(state, idx));
  return indices.some((idx) => (state.properties[idx]?.houses ?? 0) > 0);
}

export function groupHasAnyMortgaged(state: GameState, groupId: string): boolean {
  const map = getGameMap(state);
  const indices = getGroupTileIndices(map, groupId).filter((idx) => !isTileSealed(state, idx));
  return indices.some((idx) => Boolean(state.properties[idx]?.mortgaged));
}

export function countOwnedByType(state: GameState, playerId: string, type: 'station' | 'utility'): number {
  const map = getGameMap(state);
  return map.tiles.filter((t) => t.type === type && state.properties[t.index]?.ownerId === playerId).length;
}

export function calculateBuyPrice(state: GameState, tile: TileDefinition, player: PlayerState): number {
  let price = tile.price ?? 0;
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.buyPriceMultiplier) {
    const mult = evt.modifiers.buyPriceMultiplier;
    if (!(mult > 1 && isPlayerImmuneToCrisis(state, player))) {
      price *= mult;
    }
  }
  if (state.settings.cardMode) {
    if (player.tycoonId === 'iwasaki-yataro' && (tile.type === 'station' || tile.type === 'utility')) {
      price *= 0.8;
    }
    if (player.tycoonId === 'bach-thai-buoi' && tile.type === 'property' && state.round <= 10) {
      price *= 0.85;
    }
    if (player.tycoonId === 'pham-lai' && hasActiveCrisis(state)) {
      price *= 0.8;
    }
  }
  // Phase 3 Economics pricing adjustments
  if (state.settings.mode === 'boom_bust' && state.econ) {
    price *= getMacroModifiers(state.econ.macroPhase).buyMult;
  } else if (state.settings.mode === 'monetary_policy' && state.econ) {
    price *= state.econ.priceLevelIndex / 100;
  } else if (state.settings.mode === 'fx_trade' && state.econ) {
    const curr = getTileCurrency(getGameMap(state), tile.index);
    price *= state.econ.fxRates[curr] ?? 1;
  } else if (state.settings.mode === 'speculation' && state.econ && tile.groupId) {
    price *= state.econ.groupSentiment[tile.groupId] ?? 1;
  }
  return Math.max(10, Math.round(price));
}

export function calculateBuildCost(state: GameState, tile: TileDefinition, player: PlayerState): number {
  const prop = state.properties[tile.index];
  // Queen Hatshepsut: first Hotel upgrade is free
  if (
    state.settings.cardMode &&
    player.tycoonId === 'hatshepsut' &&
    !player.hatshepsutUsed &&
    prop &&
    prop.houses === 4
  ) {
    return 0;
  }

  let cost = tile.houseCost ?? 50;
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.buildCostMultiplier) {
    const mult = evt.modifiers.buildCostMultiplier;
    if (!(mult > 1 && isPlayerImmuneToCrisis(state, player))) {
      cost *= mult;
    }
  }
  if (state.settings.mode === 'chaos' && state.activeChaosDecree?.buildCostMultiplier) {
    cost *= state.activeChaosDecree.buildCostMultiplier;
  }
  if (state.settings.cardMode && player.tycoonId === 'carnegie') {
    cost *= 0.8;
  }
  return Math.max(10, Math.round(cost));
}

export function calculateSellHouseRefund(tile: TileDefinition): number {
  return Math.floor((tile.houseCost ?? 50) * 0.5);
}

export function calculateMortgageValue(state: GameState, tile: TileDefinition, player: PlayerState): number {
  const basePrice = tile.price ?? 0;
  const ratio = state.settings.cardMode && player.tycoonId === 'jp-morgan' ? 0.6 : 0.5;
  return Math.floor(basePrice * ratio);
}

export function getUnmortgageInterestRate(state: GameState, player: PlayerState): number {
  if (state.settings.cardMode && player.tycoonId === 'rothschild') return 0;
  let rate = 0.1;
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.unmortgageInterestDelta) {
    if (!(evt.modifiers.unmortgageInterestDelta > 0 && isPlayerImmuneToCrisis(state, player))) {
      rate += evt.modifiers.unmortgageInterestDelta;
    }
  }
  return Math.max(0, rate);
}

export function calculateUnmortgageCost(state: GameState, tile: TileDefinition, player: PlayerState): number {
  const principal = Math.floor((tile.price ?? 0) * 0.5);
  const interest = Math.round(principal * getUnmortgageInterestRate(state, player));
  return principal + interest;
}

export function calculateMortgagedTransferKeepFee(
  state: GameState,
  tile: TileDefinition,
  recipient: PlayerState,
): number {
  const principal = Math.floor((tile.price ?? 0) * 0.5);
  let fee = Math.round(principal * 0.1);
  if (state.settings.cardMode && recipient.tycoonId === 'lu-buwei') {
    fee = Math.round(fee * 0.5);
  }
  return Math.max(1, fee);
}

export function calculateTaxAmount(state: GameState, tile: TileDefinition, player: PlayerState): number {
  let amount = tile.taxAmount ?? 100;
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.taxMultiplier) {
    const mult = evt.modifiers.taxMultiplier;
    if (!(mult > 1 && isPlayerImmuneToCrisis(state, player))) {
      amount *= mult;
    }
  }
  if (state.settings.cardMode && player.tycoonId === 'cosimo-medici') {
    amount *= 0.5;
  }
  return Math.max(0, Math.round(amount));
}

export function calculateJailFine(state: GameState, player: PlayerState): number {
  const base = state.settings.jailFine;
  if (state.settings.cardMode && player.tycoonId === 'hetty-green') {
    return Math.round(base * 0.5);
  }
  return base;
}

export function calculateRent(
  state: GameState,
  tile: TileDefinition,
  owner: PlayerState,
  payer: PlayerState,
  diceTotal: number,
): number {
  const prop: PropertyState | undefined = state.properties[tile.index];
  if (!prop || !prop.ownerId || prop.ownerId !== owner.id || prop.mortgaged) return 0;
  if (isTileSealed(state, tile.index)) return 0;
  if (areTeammates(state, owner.id, payer.id)) return 0;
  if (owner.inJail && !state.settings.rentInJail) return 0;

  const evt = getActiveGlobalEventDef(state);
  let rent = 0;

  if (tile.type === 'station') {
    if (evt?.modifiers.freezeStationRent) return 0;
    const count = countOwnedByType(state, owner.id, 'station');
    rent = 25 * Math.pow(2, Math.max(0, count - 1));
    if (state.settings.cardMode && owner.tycoonId === 'vanderbilt') {
      rent *= 1.25;
    }
    if (state.settings.cardMode && owner.tycoonId === 'iwasaki-yataro' && countOwnedByType(state, owner.id, 'utility') > 0) {
      rent *= 1.2;
    }
    if (state.settings.cardMode && payer.tycoonId === 'bach-thai-buoi') {
      rent *= 0.5;
    }
  } else if (tile.type === 'utility') {
    const count = countOwnedByType(state, owner.id, 'utility');
    let mult = count >= 2 ? 10 : 4;
    if (state.settings.cardMode && owner.tycoonId === 'thomas-edison') {
      mult *= 2;
    }
    rent = Math.max(4, diceTotal) * mult;
    if (state.settings.cardMode && owner.tycoonId === 'iwasaki-yataro' && countOwnedByType(state, owner.id, 'station') > 0) {
      rent *= 1.2;
    }
  } else if (tile.type === 'property' && tile.groupId && tile.rentTiers) {
    const hasMonopoly = ownsFullGroup(state, owner.id, tile.groupId);
    if (prop.houses > 0) {
      rent = tile.rentTiers[Math.min(5, prop.houses)];
    } else {
      rent = tile.rentTiers[0] * (hasMonopoly ? 2 : 1);
    }
    if (hasMonopoly && state.settings.cardMode && owner.tycoonId === 'rockefeller') {
      rent *= 1.15;
    }
  }

  // Apply Global Event rentMultiplier + tag multipliers
  if (evt) {
    if (evt.modifiers.rentMultiplier) {
      const m = evt.modifiers.rentMultiplier;
      if (!(m < 1 && isPlayerImmuneToCrisis(state, owner))) {
        rent *= m;
      }
    }
    if (evt.modifiers.tagMultipliers && tile.tags) {
      for (const tag of tile.tags) {
        const tm = evt.modifiers.tagMultipliers[tag];
        if (tm !== undefined) {
          if (!(tm < 1 && isPlayerImmuneToCrisis(state, owner))) {
            rent *= tm;
          }
        }
      }
    }
  }

  // Apply Chaos Decree rent multiplier (e.g. double_rent = 2, rent_holiday = 0)
  if (state.settings.mode === 'chaos' && state.activeChaosDecree?.rentMultiplier !== undefined) {
    rent *= state.activeChaosDecree.rentMultiplier;
  }

  // Phase 3 Economics rent adjustments
  if (state.settings.mode === 'boom_bust' && state.econ) {
    rent *= getMacroModifiers(state.econ.macroPhase).rentMult;
  } else if (state.settings.mode === 'monetary_policy' && state.econ) {
    rent *= state.econ.priceLevelIndex / 100;
  } else if (state.settings.mode === 'antitrust' && state.econ) {
    const markup = state.econ.tileRentMarkup[tile.index] ?? 1;
    const { effectiveMultiplier } = calculateElasticityFactor(markup);
    rent *= effectiveMultiplier;
  } else if (state.settings.mode === 'externalities' && state.econ) {
    const map = getGameMap(state);
    if (state.econ.tileBuildingKind[tile.index] === 'industrial') rent *= 1.6;
    const prevIdx = (tile.index - 1 + map.boardSize) % map.boardSize;
    const nextIdx = (tile.index + 1) % map.boardSize;
    if (
      state.econ.tileBuildingKind[prevIdx] === 'industrial' ||
      state.econ.tileBuildingKind[nextIdx] === 'industrial'
    ) {
      rent *= 0.85;
    }
    if (state.econ.prosperityIndex >= 80) rent *= 1.2;
    else if (state.econ.prosperityIndex < 50) rent *= 0.85;
  } else if (state.settings.mode === 'fx_trade' && state.econ) {
    const curr = getTileCurrency(getGameMap(state), tile.index);
    rent *= state.econ.fxRates[curr] ?? 1;
  } else if (state.settings.mode === 'speculation' && state.econ && tile.groupId) {
    rent *= state.econ.groupSentiment[tile.groupId] ?? 1;
  }

  return Math.max(0, Math.round(rent));
}

export function canBuildOnTile(
  state: GameState,
  player: PlayerState,
  tileIndex: number,
): { allowed: boolean; reason?: string; cost?: number } {
  const evt = getActiveGlobalEventDef(state);
  if (evt?.modifiers.freezeBuilding) {
    return { allowed: false, reason: 'Building is frozen by Global Event' };
  }
  const tile = getTile(state, tileIndex);
  if (!tile || tile.type !== 'property' || !tile.groupId) {
    return { allowed: false, reason: 'Not a buildable property' };
  }
  const prop = state.properties[tileIndex];
  const isEquity = state.settings.mode === 'equity';
  if (isEquity) {
    if (getMajorityShareholderId(state, tileIndex) !== player.id) {
      return { allowed: false, reason: 'Need at least 3/4 shares to control & build' };
    }
  } else if (!prop || prop.ownerId !== player.id) {
    return { allowed: false, reason: 'You do not own this property' };
  }
  if (!prop) return { allowed: false, reason: 'Invalid property' };
  if (isTileSealed(state, tileIndex)) {
    return { allowed: false, reason: 'Property is submerged / sealed' };
  }
  if (prop.mortgaged) {
    return { allowed: false, reason: 'Property is mortgaged' };
  }
  if (getActiveOptionForTile(state, tileIndex)) {
    return { allowed: false, reason: 'Property is locked by an active Option Contract' };
  }
  const isGoldRush = state.settings.mode === 'gold_rush';
  if (!isGoldRush && !isEquity && !ownsFullGroup(state, player.id, tile.groupId)) {
    return { allowed: false, reason: 'Complete the color group first' };
  }
  if (!isGoldRush && !isEquity && groupHasAnyMortgaged(state, tile.groupId)) {
    return { allowed: false, reason: 'Unmortgage all tiles in this group first' };
  }
  if (prop.houses >= 5) {
    return { allowed: false, reason: 'Hotel already built' };
  }

  const isUpgradingToHotel = prop.houses === 4;
  if (state.settings.supplyLimit) {
    if (isUpgradingToHotel && state.hotelsRemaining <= 0) {
      return { allowed: false, reason: 'No hotels remaining in bank supply' };
    }
    if (!isUpgradingToHotel && state.housesRemaining <= 0) {
      return { allowed: false, reason: 'No houses remaining in bank supply' };
    }
  }

  if (state.settings.evenBuild) {
    const map = getGameMap(state);
    const groupIndices = getGroupTileIndices(map, tile.groupId).filter((idx) => {
      if (isTileSealed(state, idx)) return false;
      if (isGoldRush || state.settings.mode === 'team') {
        return state.properties[idx]?.ownerId === player.id;
      }
      return true;
    });
    if (groupIndices.length > 0) {
      const minHouses = Math.min(...groupIndices.map((idx) => state.properties[idx]?.houses ?? 0));
      if (prop.houses > minHouses) {
        return { allowed: false, reason: 'Even Build rule: build on other tiles in this group first' };
      }
    }
  }

  const cost = calculateBuildCost(state, tile, player);
  if (player.cash < cost) {
    return { allowed: false, reason: 'Insufficient cash' };
  }

  return { allowed: true, cost };
}

export function canSellHouseOnTile(
  state: GameState,
  player: PlayerState,
  tileIndex: number,
): { allowed: boolean; reason?: string; refund?: number } {
  const tile = getTile(state, tileIndex);
  if (!tile || tile.type !== 'property' || !tile.groupId) {
    return { allowed: false, reason: 'Not a property' };
  }
  const prop = state.properties[tileIndex];
  if (!prop || prop.ownerId !== player.id) {
    return { allowed: false, reason: 'Not your property' };
  }
  if (prop.houses <= 0) {
    return { allowed: false, reason: 'No buildings to sell' };
  }

  // If selling a hotel when supplyLimit is on, check 4 houses available (or allow direct cash-out fallback if bank empty)
  if (state.settings.evenBuild) {
    const map = getGameMap(state);
    const groupIndices = getGroupTileIndices(map, tile.groupId);
    const maxHouses = Math.max(...groupIndices.map((idx) => state.properties[idx]?.houses ?? 0));
    if (prop.houses < maxHouses) {
      return { allowed: false, reason: 'Even Build rule: sell from the highest-built tile first' };
    }
  }

  return { allowed: true, refund: calculateSellHouseRefund(tile) };
}

export function canMortgageTile(
  state: GameState,
  player: PlayerState,
  tileIndex: number,
): { allowed: boolean; reason?: string; value?: number } {
  const tile = getTile(state, tileIndex);
  if (!tile || (tile.type !== 'property' && tile.type !== 'station' && tile.type !== 'utility')) {
    return { allowed: false, reason: 'Cannot mortgage this tile' };
  }
  const prop = state.properties[tileIndex];
  if (!prop || prop.ownerId !== player.id) {
    return { allowed: false, reason: 'Not your property' };
  }
  if (isTileSealed(state, tileIndex)) {
    return { allowed: false, reason: 'Property is submerged / sealed' };
  }
  if (prop.mortgaged) {
    return { allowed: false, reason: 'Already mortgaged' };
  }
  if (getActiveOptionForTile(state, tileIndex)) {
    return { allowed: false, reason: 'Cannot mortgage a tile locked by an active Option Contract' };
  }
  if (state.settings.mode === 'gold_rush') {
    if (prop.houses > 0) {
      return { allowed: false, reason: 'Sell buildings on this tile before mortgaging' };
    }
  } else if (state.settings.mode === 'team') {
    const map = getGameMap(state);
    const myGroupTiles = tile.groupId
      ? getGroupTileIndices(map, tile.groupId).filter(
          (idx) => !isTileSealed(state, idx) && state.properties[idx]?.ownerId === player.id,
        )
      : [tileIndex];
    if (myGroupTiles.some((idx) => (state.properties[idx]?.houses ?? 0) > 0)) {
      return { allowed: false, reason: 'Sell your buildings in this color group before mortgaging' };
    }
  } else if (tile.type === 'property' && tile.groupId && groupHasAnyBuildings(state, tile.groupId)) {
    return { allowed: false, reason: 'Sell all buildings in this color group before mortgaging' };
  }
  return { allowed: true, value: calculateMortgageValue(state, tile, player) };
}

export function canUnmortgageTile(
  state: GameState,
  player: PlayerState,
  tileIndex: number,
): { allowed: boolean; reason?: string; cost?: number } {
  const tile = getTile(state, tileIndex);
  if (!tile || !tile.price) return { allowed: false, reason: 'Invalid tile' };
  const prop = state.properties[tileIndex];
  if (!prop || prop.ownerId !== player.id) return { allowed: false, reason: 'Not your property' };
  if (!prop.mortgaged) return { allowed: false, reason: 'Not mortgaged' };
  const cost = calculateUnmortgageCost(state, tile, player);
  if (player.cash < cost) return { allowed: false, reason: 'Insufficient cash' };
  return { allowed: true, cost };
}

export function calculateNetWorth(state: GameState, player: PlayerState): number {
  if (player.bankrupt) return 0;
  const map = getGameMap(state);
  let worth = player.cash - player.rothschildLoanOwed - (player.bankDebt ?? 0);
  const isEquity = state.settings.mode === 'equity';
  for (const tile of map.tiles) {
    const prop = state.properties[tile.index];
    if (!prop) continue;
    if (isEquity) {
      const myShares = state.econ?.tileShares?.[tile.index]?.[player.id] ?? 0;
      if (myShares > 0) {
        worth += Math.round((tile.price ?? 0) * (myShares / SHARES_PER_TILE));
        if (prop.ownerId === player.id && prop.houses > 0 && tile.houseCost) {
          worth += Math.round(prop.houses * tile.houseCost * (myShares / SHARES_PER_TILE));
        }
      }
      continue;
    }
    if (prop.ownerId !== player.id) continue;
    if (prop.mortgaged) {
      worth += Math.floor((tile.price ?? 0) * 0.5);
    } else {
      worth += tile.price ?? 0;
    }
    if (prop.houses > 0 && tile.houseCost) {
      worth += prop.houses * tile.houseCost;
    }
  }
  return Math.max(0, Math.round(worth));
}

export function getActivePlayer(state: GameState): PlayerState {
  return state.players[state.currentPlayerIndex];
}

export function getAlivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((p) => !p.bankrupt);
}
