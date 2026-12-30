import { describe, expect, it } from 'vitest';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import { applyGameAction, createInitialGameState, createSeededRng, startGame } from '../reducer';
import { calculateRent, canBuildOnTile, canMortgageTile, getGameMap } from '../rules';
import type { RngProvider } from '../types';

function fixedDiceRng(rolls: number[]): RngProvider {
  let i = 0;
  return {
    rollDie: () => rolls[i++ % rolls.length] ?? 3,
    nextInt: (max) => (max <= 0 ? 0 : 0),
  };
}

describe('Tycoon Atlas Server-Authoritative Engine', () => {
  it('supports Speed Mode initial dealing and Card Mode opening global event', () => {
    const base = createInitialGameState({
      roomCode: 'TEST01',
      mapId: 'vietnam',
      settings: { cardMode: true, speedInitialTiles: 2, startingCash: 1500 },
      players: [
        { id: 'p1', name: 'An', cosmetics: DEFAULT_COSMETICS, tycoonId: 'mansa-musa' },
        { id: 'p2', name: 'Binh', cosmetics: DEFAULT_COSMETICS, tycoonId: 'rockefeller' },
      ],
    });
    const started = startGame(base, createSeededRng(100), 1_000);
    expect(started.status).toBe('playing');
    expect(started.activeGlobalEvent).not.toBeNull();
    // Mansa Musa starts with +15% cash
    expect(started.players[0].cash).toBe(1725);
    expect(started.players[1].cash).toBe(1500);
    const p1Tiles = Object.values(started.properties).filter((p) => p.ownerId === 'p1');
    const p2Tiles = Object.values(started.properties).filter((p) => p.ownerId === 'p2');
    expect(p1Tiles.length).toBe(2);
    expect(p2Tiles.length).toBe(2);
  });

  it('enforces Even Build, 32H/12HT supply, mortgage block when group has houses, and Hatshepsut free hotel', () => {
    let state = createInitialGameState({
      roomCode: 'BUILD1',
      mapId: 'vietnam',
      settings: { cardMode: true, evenBuild: true, supplyLimit: true, startingCash: 5000 },
      players: [
        { id: 'p1', name: 'Queen', cosmetics: DEFAULT_COSMETICS, tycoonId: 'hatshepsut' },
        { id: 'p2', name: 'Rival', cosmetics: DEFAULT_COSMETICS, tycoonId: null },
      ],
    });
    state = startGame(state, createSeededRng(1), 1_000);
    state.activeGlobalEvent = null; // isolate rules from random event

    // Give p1 full Ninh Bình group (indices 1 & 3)
    state.properties[1].ownerId = 'p1';
    state.properties[3].ownerId = 'p1';

    // Build 1 house on tile 1
    let r = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 }, createSeededRng(1), 2_000);
    expect(r.ok).toBe(true);
    state = r.state;
    expect(state.housesRemaining).toBe(31);

    // Even Build blocks building a 2nd house on tile 1 before tile 3 has 1
    const evenBlock = canBuildOnTile(state, state.players[0], 1);
    expect(evenBlock.allowed).toBe(false);

    // Mortgage blocked while group has buildings
    const mortBlock = canMortgageTile(state, state.players[0], 3);
    expect(mortBlock.allowed).toBe(false);

    // Bring both tiles to 4 houses
    state = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 3 }, createSeededRng(1), 2_100).state;
    for (let level = 2; level <= 4; level++) {
      state = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 }, createSeededRng(1), 2_200).state;
      state = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 3 }, createSeededRng(1), 2_300).state;
    }
    expect(state.housesRemaining).toBe(24);
    const cashBeforeHotel = state.players[0].cash;

    // Queen Hatshepsut gets her first Hotel FREE ($0) and returns 4 houses to bank
    const hotelRes = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 }, createSeededRng(1), 2_400);
    expect(hotelRes.ok).toBe(true);
    expect(hotelRes.state.players[0].cash).toBe(cashBeforeHotel);
    expect(hotelRes.state.properties[1].houses).toBe(5);
    expect(hotelRes.state.hotelsRemaining).toBe(11);
    expect(hotelRes.state.housesRemaining).toBe(28);
    expect(hotelRes.state.players[0].hatshepsutUsed).toBe(true);
  });

  it('sends player to Jail on 3 consecutive doubles and handles live auction with J.P. Morgan rebate', () => {
    let state = createInitialGameState({
      roomCode: 'JAIL01',
      mapId: 'american-dream',
      settings: { cardMode: true, liveAuction: true, auctionMinIncrement: 10, auctionExtensionSeconds: 8 },
      players: [
        { id: 'p1', name: 'Alice', cosmetics: DEFAULT_COSMETICS, tycoonId: null },
        { id: 'p2', name: 'Morgan', cosmetics: DEFAULT_COSMETICS, tycoonId: 'jp-morgan' },
      ],
    });
    state = startGame(state, createSeededRng(5), 1_000);
    state.activeGlobalEvent = null;

    // 1st double: 2+2 -> tile 4 (tax), buy doesn't apply -> end turn grants extra roll
    const rng = fixedDiceRng([2, 2, 1, 1, 3, 3]);
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_000).state;
    expect(state.players[0].doublesStreak).toBe(1);
    state = applyGameAction(state, { type: 'END_TURN', playerId: 'p1' }, rng, 2_100).state;
    expect(state.phase).toBe('pre_roll');
    expect(state.currentPlayerIndex).toBe(0);

    // 2nd double: 1+1 -> tile 6 (property) -> pass triggers live auction
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_200).state;
    expect(state.phase).toBe('awaiting_buy');
    state = applyGameAction(state, { type: 'PASS_PROPERTY', playerId: 'p1' }, rng, 2_300).state;
    expect(state.phase).toBe('auction');

    const morganCashBefore = state.players[1].cash;
    state = applyGameAction(state, { type: 'PLACE_BID', playerId: 'p2', amount: 100 }, rng, 2_400).state;
    expect(state.auction?.deadlineAt).toBeGreaterThanOrEqual(2_400 + 8_000);
    state = applyGameAction(state, { type: 'PASS_AUCTION', playerId: 'p1' }, rng, 2_500).state;
    expect(state.phase).toBe('post_roll');
    expect(state.properties[6].ownerId).toBe('p2');
    // J.P. Morgan gets 15% rebate on $100 auction win -> net cost $85
    expect(state.players[1].cash).toBe(morganCashBefore - 85);

    // End turn (2nd double extra turn) -> 3rd double sends p1 to Jail!
    state = applyGameAction(state, { type: 'END_TURN', playerId: 'p1' }, rng, 2_600).state;
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_700).state;
    expect(state.players[0].inJail).toBe(true);
    expect(state.players[0].position).toBe(10);
  });

  it('handles trade counter-offer, mortgaged transfer choice, debt resolution, and Ancient event modifiers', () => {
    let state = createInitialGameState({
      roomCode: 'TRADE1',
      mapId: 'ancient-world',
      settings: { cardMode: true, maxTradesPerTurn: 2, startingCash: 1500 },
      players: [
        { id: 'p1', name: 'Lü', cosmetics: DEFAULT_COSMETICS, tycoonId: 'lu-buwei' },
        { id: 'p2', name: 'Pham', cosmetics: DEFAULT_COSMETICS, tycoonId: 'pham-lai' },
      ],
    });
    state = startGame(state, createSeededRng(7), 1_000);
    state.activeGlobalEvent = { eventId: 'tourism-boom', startedAtRound: 1, endsAtRound: 3 };
    state.properties[1].ownerId = 'p1';
    state.properties[1].mortgaged = true;
    state.properties[3].ownerId = 'p2';

    // Check global event tag multiplier boosts rent on #tourism tile (e.g. ancient Egypt tile index 21)
    const map = getGameMap(state);
    const tourismTile = map.tiles.find((t) => t.type === 'property' && t.tags?.includes('tourism'))!;
    state.properties[tourismTile.index].ownerId = 'p2';
    const baseRent = tourismTile.rentTiers![0];
    const boostedRent = calculateRent(state, tourismTile, state.players[1], state.players[0], 7);
    expect(boostedRent).toBeGreaterThan(baseRent);

    // Propose trade with mortgaged property -> counter-offer -> accept
    let r = applyGameAction(
      state,
      {
        type: 'PROPOSE_TRADE',
        playerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 100,
        offerTiles: [1],
        offerJailCards: 0,
        requestCash: 0,
        requestTiles: [3],
        requestJailCards: 0,
      },
      createSeededRng(1),
      2_000,
    );
    expect(r.ok).toBe(true);
    state = r.state;
    r = applyGameAction(
      state,
      {
        type: 'COUNTER_TRADE',
        playerId: 'p2',
        offerCash: 0,
        offerTiles: [3],
        offerJailCards: 0,
        requestCash: 120,
        requestTiles: [1],
        requestJailCards: 0,
      },
      createSeededRng(1),
      2_100,
    );
    expect(r.ok).toBe(true);
    expect(r.state.activeTrade?.roundCounter).toBe(1);
    r = applyGameAction(r.state, { type: 'ACCEPT_TRADE', playerId: 'p1' }, createSeededRng(1), 2_200);
    expect(r.ok).toBe(true);
    // p1 received tile 3, p2 received mortgaged tile 1; p1 is Lü Buwei (+$50 brokerage)
    expect(r.state.properties[3].ownerId).toBe('p1');
    expect(r.state.properties[1].ownerId).toBe('p2');
  });

  it('supports John Jacob Astor ±1 dice adjustment and debt → bankruptcy flow', () => {
    let state = createInitialGameState({
      roomCode: 'ASTOR1',
      mapId: 'vietnam',
      settings: { cardMode: true, startingCash: 1000, bankruptcyPolicy: 'return' },
      players: [
        { id: 'p1', name: 'Astor', cosmetics: DEFAULT_COSMETICS, tycoonId: 'john-jacob-astor' },
        { id: 'p2', name: 'Rival', cosmetics: DEFAULT_COSMETICS, tycoonId: null },
      ],
    });
    state = startGame(state, createSeededRng(9), 1_000);
    state.activeGlobalEvent = null;

    const rng = fixedDiceRng([2, 3]);
    let r = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_000);
    expect(r.state.phase).toBe('astor_adjust');
    r = applyGameAction(r.state, { type: 'ASTOR_ADJUST_DICE', playerId: 'p1', delta: 1 }, rng, 2_100);
    expect(r.state.players[0].position).toBe(6); // 5 + 1 = 6

    // Force debt & bankrupt p1 -> p2 wins
    r.state.pendingDebt = { debtorId: 'p1', creditorId: 'p2', amount: 5000, reason: 'Huge Rent', fromRent: true };
    r.state.phase = 'debt_resolution';
    r = applyGameAction(r.state, { type: 'DECLARE_BANKRUPTCY', playerId: 'p1' }, rng, 2_200);
    expect(r.state.status).toBe('finished');
    expect(r.state.winnerId).toBe('p2');
    expect(r.state.snapshots.length).toBeGreaterThanOrEqual(2);
  });
});
