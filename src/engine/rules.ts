import { getMapById, type MapDefinition, type TileDefinition } from '@/data/maps';
import { getGlobalEventById, type GlobalEventDefinition } from '@/data/global-events';
import type { GameState, PlayerState, PropertyState } from './types';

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
  const indices = getGroupTileIndices(map, groupId);
  if (indices.length === 0) return false;
  return indices.every((idx) => state.properties[idx]?.ownerId === playerId);
}

export function groupHasAnyBuildings(state: GameState, groupId: string): boolean {
  const map = getGameMap(state);
  const indices = getGroupTileIndices(map, groupId);
  return indices.some((idx) => (state.properties[idx]?.houses ?? 0) > 0);
}

export function groupHasAnyMortgaged(state: GameState, groupId: string): boolean {
  const map = getGameMap(state);
  const indices = getGroupTileIndices(map, groupId);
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
  if (!prop || prop.ownerId !== player.id) {
    return { allowed: false, reason: 'You do not own this property' };
  }
  if (prop.mortgaged) {
    return { allowed: false, reason: 'Property is mortgaged' };
  }
  if (!ownsFullGroup(state, player.id, tile.groupId)) {
    return { allowed: false, reason: 'Complete the color group first' };
  }
  if (groupHasAnyMortgaged(state, tile.groupId)) {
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
    const groupIndices = getGroupTileIndices(map, tile.groupId);
    const minHouses = Math.min(...groupIndices.map((idx) => state.properties[idx]?.houses ?? 0));
    if (prop.houses > minHouses) {
      return { allowed: false, reason: 'Even Build rule: build on other tiles in this group first' };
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
  if (prop.mortgaged) {
    return { allowed: false, reason: 'Already mortgaged' };
  }
  if (tile.type === 'property' && tile.groupId && groupHasAnyBuildings(state, tile.groupId)) {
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
  let worth = player.cash - player.rothschildLoanOwed;
  for (const tile of map.tiles) {
    const prop = state.properties[tile.index];
    if (!prop || prop.ownerId !== player.id) continue;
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
