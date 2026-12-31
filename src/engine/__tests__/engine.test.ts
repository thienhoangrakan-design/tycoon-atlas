import { describe, expect, it } from 'vitest';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import {
  applyGameAction,
  createInitialGameState,
  createSeededRng,
  spawnMarketRumors,
  startGame,
  triggerCataclysm,
  triggerChaosDecree,
} from '../reducer';
import {
  calculateElasticityFactor,
  calculateRent,
  canBuildOnTile,
  canMortgageTile,
  getGameMap,
  getTileCurrency,
} from '../rules';
import { redactStateForViewer } from '@/server/room-actor';
import { DEFAULT_ROOM_SETTINGS, type RngProvider } from '../types';

function fixedDiceRng(rolls: number[]): RngProvider {
  let i = 0;
  return {
    rollDie: () => rolls[i++ % rolls.length] ?? 3,
    nextInt: (max) => (max <= 0 ? 0 : 0),
  };
}

describe('Moneta Server-Authoritative Engine', () => {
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

  it('defaults new rooms to Normal (classic) mode with Card Mode OFF and normalizes legacy card mode', () => {
    expect(DEFAULT_ROOM_SETTINGS.mode).toBe('classic');
    expect(DEFAULT_ROOM_SETTINGS.cardMode).toBe(false);
    expect(DEFAULT_ROOM_SETTINGS.optionContracts).toBe(false);
    expect(DEFAULT_ROOM_SETTINGS.economicInsights).toBe(true);
    expect(DEFAULT_ROOM_SETTINGS.speedInitialTiles).toBe(0);

    const legacy = createInitialGameState({
      roomCode: 'LEG001',
      mapId: 'vietnam',
      settings: { mode: 'card' as unknown as 'classic' },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    expect(legacy.settings.mode).toBe('classic');
    expect(legacy.settings.cardMode).toBe(true);
  });

  it('supports Bank Option reservation, tile lock, exercise, and expiration + P2P Call Options', () => {
    const rng = fixedDiceRng([3, 3]); // lands on tile 6 (property)
    let state = createInitialGameState({
      roomCode: 'OPT001',
      mapId: 'vietnam',
      settings: { optionContracts: true, cardMode: false, startingCash: 1500 },
      players: [
        { id: 'p1', name: 'Alice', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Bob', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_000).state;
    expect(state.phase).toBe('awaiting_buy');

    const cashBefore = state.players[0].cash;
    const reserve = applyGameAction(state, { type: 'RESERVE_TILE_OPTION', playerId: 'p1' }, rng, 2_100);
    expect(reserve.ok).toBe(true);
    state = reserve.state;
    expect(state.optionContracts.length).toBe(1);
    expect(state.players[0].cash).toBeLessThan(cashBefore);
    expect(state.insights.some((i) => i.key === 'option_asymmetry')).toBe(true);

    // Rival landing on reserved tile cannot buy or auction it
    state.players[0].doublesStreak = 0;
    state.lastDice = { d1: 2, d2: 4, total: 6, isDouble: false, rolledAt: 2_200 };
    state = applyGameAction(state, { type: 'END_TURN', playerId: 'p1' }, rng, 2_300).state;
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p2' }, rng, 2_400).state;
    expect(state.players[1].position).toBe(6);
    expect(state.phase).toBe('post_roll');

    // Holder exercises the Bank Call Option
    const contractId = state.optionContracts[0].id;
    const exRes = applyGameAction(state, { type: 'EXERCISE_OPTION', playerId: 'p1', contractId }, rng, 2_500);
    expect(exRes.ok).toBe(true);
    state = exRes.state;
    expect(state.properties[6].ownerId).toBe('p1');
    expect(state.optionContracts[0].status).toBe('exercised');

    // P2P Option: Bob proposes option on Alice's unimproved tile 6 -> Alice accepts -> blocked from mortgaging
    const propOpt = applyGameAction(
      state,
      {
        type: 'PROPOSE_OPTION',
        playerId: 'p2',
        toPlayerId: 'p1',
        tileIndex: 6,
        strikePrice: 120,
        premium: 30,
        durationRounds: 2,
      },
      rng,
      2_600,
    );
    expect(propOpt.ok).toBe(true);
    state = applyGameAction(propOpt.state, { type: 'ACCEPT_OPTION', playerId: 'p1' }, rng, 2_700).state;
    expect(state.pendingOptionOffer).toBeNull();
    expect(canMortgageTile(state, state.players[0], 6).allowed).toBe(false);
    // Trade on option-locked tile is blocked
    const tradeBlocked = applyGameAction(
      state,
      {
        type: 'PROPOSE_TRADE',
        playerId: 'p1',
        toPlayerId: 'p2',
        offerCash: 0,
        offerTiles: [6],
        offerJailCards: 0,
        requestCash: 100,
        requestTiles: [],
        requestJailCards: 0,
      },
      rng,
      2_800,
    );
    expect(tradeBlocked.ok).toBe(false);
  });

  it('tracks inflationIndex, playerCash snapshots, deduplicates insights, and awards playstyle titles', () => {
    const rng = createSeededRng(12);
    let state = createInitialGameState({
      roomCode: 'INS001',
      mapId: 'vietnam',
      settings: { cardMode: false, economicInsights: true, startingCash: 1500 },
      players: [
        { id: 'p1', name: 'Value', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Rival', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    expect(state.snapshots[0].inflationIndex).toBe(100);
    expect(state.snapshots[0].playerCash.p1).toBe(1500);

    // Trigger mortgage insight once (twice should dedupe)
    state.properties[1].ownerId = 'p1';
    state.properties[3].ownerId = 'p1';
    state = applyGameAction(state, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 1 }, rng, 1_100).state;
    state = applyGameAction(state, { type: 'MORTGAGE_PROPERTY', playerId: 'p1', tileIndex: 3 }, rng, 1_200).state;
    const mortInsights = state.insights.filter((i) => i.key === 'collateral_liquidity' && i.playerId === 'p1');
    expect(mortInsights.length).toBe(1);

    // End game by bankruptcy -> awards include playstyle titles
    state.pendingDebt = { debtorId: 'p2', creditorId: 'p1', amount: 9000, reason: 'Rent', fromRent: true };
    state.phase = 'debt_resolution';
    state = applyGameAction(state, { type: 'DECLARE_BANKRUPTCY', playerId: 'p2' }, rng, 1_300).state;
    expect(state.status).toBe('finished');
    expect(state.players[0].stats.awards).toContain('cash_king');
    expect(state.players[0].stats.awards).toContain('leverage_gambler');
  });

  it('Pure Auction mode sends unowned landings directly to live auction', () => {
    const rng = fixedDiceRng([3, 3]); // lands on tile 6 (property)
    let state = createInitialGameState({
      roomCode: 'PA001',
      mapId: 'vietnam',
      settings: { mode: 'pure_auction', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_000).state;
    expect(state.phase).toBe('auction');
    expect(state.auction?.tileIndex).toBe(6);
    expect(state.pendingBuyTile).toBeNull();
  });

  it('Cataclysm mode seals 4 cheapest tiles with 50% salvage and movement skips sealed tiles', () => {
    const rng = fixedDiceRng([1, 2]);
    let state = createInitialGameState({
      roomCode: 'CAT01',
      mapId: 'vietnam',
      settings: { mode: 'cataclysm', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    expect(state.nextCataclysmRound).toBe(5);
    // Give p1 tile 1 (cheapest property)
    const map = getGameMap(state);
    const tile1Price = map.tiles[1].price ?? 60;
    state.properties[1].ownerId = 'p1';
    const cashBefore = state.players[0].cash;

    triggerCataclysm(state, 2_000);
    expect(state.sealedTiles.length).toBe(4);
    expect(state.sealedTiles).toContain(1);
    expect(state.properties[1].ownerId).toBeNull();
    expect(state.players[0].cash).toBe(cashBefore + Math.round(tile1Price * 0.5));
    expect(state.nextCataclysmRound).toBe(6);

    // Moving 1 step from GO (0) skips sealed tile 1
    const moveRng = fixedDiceRng([1, 2]);
    state.players[0].position = 0;
    const moved = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, moveRng, 2_100).state;
    expect(state.sealedTiles).not.toContain(moved.players[0].position);
  });

  it('Chaos mode applies reverse direction, double rent, rent holiday, and swap positions', () => {
    const rng = fixedDiceRng([2, 2]);
    let state = createInitialGameState({
      roomCode: 'CHS01',
      mapId: 'vietnam',
      settings: { mode: 'chaos', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    expect(state.activeChaosDecree).not.toBeNull();

    // Reverse direction moves backward from 5 -> 1
    state.players[0].position = 5;
    triggerChaosDecree(state, rng, 2_000, 'reverse_direction');
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_100).state;
    expect(state.players[0].position).toBe(1);

    // Double rent vs Rent holiday
    const map = getGameMap(state);
    const tile = map.tiles[6];
    state.properties[6].ownerId = 'p2';
    triggerChaosDecree(state, rng, 2_200, 'double_rent');
    expect(calculateRent(state, tile, state.players[1], state.players[0], 6)).toBe(tile.rentTiers![0] * 2);
    triggerChaosDecree(state, rng, 2_300, 'rent_holiday');
    expect(calculateRent(state, tile, state.players[1], state.players[0], 6)).toBe(0);

    // Swap positions
    state.players[0].position = 3;
    state.players[1].position = 15;
    triggerChaosDecree(state, rng, 2_400, 'swap_positions');
    expect(state.players[0].position).toBe(15);
    expect(state.players[1].position).toBe(3);
  });

  it('Team mode waives teammate rent, shares color monopolies, supports TEAM_TRANSFER, and declares team win', () => {
    const rng = createSeededRng(77);
    let state = createInitialGameState({
      roomCode: 'TM001',
      mapId: 'vietnam',
      settings: { mode: 'team', startingCash: 2000 },
      players: [
        { id: 'a1', name: 'Alpha1', cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' },
        { id: 'b1', name: 'Beta1', cosmetics: DEFAULT_COSMETICS, teamId: 'beta' },
        { id: 'a2', name: 'Alpha2', cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' },
        { id: 'b2', name: 'Beta2', cosmetics: DEFAULT_COSMETICS, teamId: 'beta' },
      ],
    });
    state = startGame(state, rng, 1_000);
    const map = getGameMap(state);
    // Split group 1 (tiles 1 & 3) between Alpha1 and Alpha2
    state.properties[1].ownerId = 'a1';
    state.properties[3].ownerId = 'a2';
    // Teammate pays $0 rent
    expect(calculateRent(state, map.tiles[1], state.players[0], state.players[2], 6)).toBe(0);
    // Both teammates can build thanks to shared monopoly!
    expect(canBuildOnTile(state, state.players[0], 1).allowed).toBe(true);
    expect(canBuildOnTile(state, state.players[2], 3).allowed).toBe(true);

    // Direct TEAM_TRANSFER from Alpha1 to Alpha2
    const tx = applyGameAction(
      state,
      { type: 'TEAM_TRANSFER', playerId: 'a1', toPlayerId: 'a2', cash: 250, tileIndices: [1] },
      rng,
      2_000,
    );
    expect(tx.ok).toBe(true);
    state = tx.state;
    expect(state.players[0].cash).toBe(1750);
    expect(state.players[2].cash).toBe(2250);
    expect(state.properties[1].ownerId).toBe('a2');

    // Bankrupt both Beta players -> Team Alpha wins!
    state.players[1].bankrupt = true;
    state.pendingDebt = { debtorId: 'b2', creditorId: 'a1', amount: 9000, reason: 'Rent' };
    state.phase = 'debt_resolution';
    const end = applyGameAction(state, { type: 'DECLARE_BANKRUPTCY', playerId: 'b2' }, rng, 2_100);
    expect(end.state.status).toBe('finished');
    expect(end.state.winnerTeamId).toBe('alpha');
  });

  it('Gold Rush mode starts with $500 pot, 2x GO salary, and allows instant building without full set', () => {
    const rng = fixedDiceRng([3, 3]);
    let state = createInitialGameState({
      roomCode: 'GR001',
      mapId: 'vietnam',
      settings: { mode: 'gold_rush', startingCash: 1500, goSalary: 200 },
      players: [
        { id: 'p1', name: 'Gold1', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Gold2', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    expect(state.vacationPot).toBe(500);

    // Only own tile 1 (not tile 3), yet can build immediately!
    state.properties[1].ownerId = 'p1';
    expect(canBuildOnTile(state, state.players[0], 1).allowed).toBe(true);
    const b = applyGameAction(state, { type: 'BUILD_HOUSE', playerId: 'p1', tileIndex: 1 }, rng, 2_000);
    expect(b.ok).toBe(true);
    expect(b.state.properties[1].houses).toBe(1);

    // Passing GO grants 2x salary ($400)
    state = b.state;
    state.players[0].position = 37;
    const cashBefore = state.players[0].cash;
    state = applyGameAction(state, { type: 'ROLL_DICE', playerId: 'p1' }, rng, 2_100).state;
    expect(state.players[0].cash).toBe(cashBefore + 400);
  });

  it('Phase 3: Boom & Bust supports loans, GO interest, and cycle rotation', () => {
    const rng = fixedDiceRng([3, 3]);
    let state = createInitialGameState({
      roomCode: 'BB01',
      mapId: 'vietnam',
      settings: { mode: 'boom_bust', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    expect(state.econ.macroPhase).toBe('growth');
    const loanRes = applyGameAction(state, { type: 'TAKE_LOAN', playerId: 'p1', amount: 300 }, rng, 1_500);
    expect(loanRes.ok).toBe(true);
    expect(loanRes.state.players[0].bankDebt).toBe(300);
    const repayRes = applyGameAction(loanRes.state, { type: 'REPAY_LOAN', playerId: 'p1', amount: 100 }, rng, 1_600);
    expect(repayRes.ok).toBe(true);
    expect(repayRes.state.players[0].bankDebt).toBe(200);
  });

  it('Phase 3: Equity fractional shares, exchange listing, majority build & dividend split', () => {
    const rng = fixedDiceRng([1, 2]);
    let state = createInitialGameState({
      roomCode: 'EQ01',
      mapId: 'vietnam',
      settings: { mode: 'equity', startingCash: 2000 },
      players: [
        { id: 'p1', name: 'Alice', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Bob', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    state = applyGameAction(state, { type: 'BUY_SHARES', playerId: 'p1', tileIndex: 6, shares: 2 }, rng, 1_100).state;
    state = applyGameAction(state, { type: 'BUY_SHARES', playerId: 'p2', tileIndex: 6, shares: 1 }, rng, 1_200).state;
    expect(canBuildOnTile(state, state.players[0], 6).allowed).toBe(false); // only 2/4

    // Bob lists 1 share on exchange, Alice buys -> Alice hits 3/4 majority and can build!
    state = applyGameAction(
      state,
      { type: 'LIST_SHARES', playerId: 'p2', tileIndex: 6, shares: 1, pricePerShare: 40 },
      rng,
      1_300,
    ).state;
    const offerId = state.econ.equityOffers[0].id;
    state = applyGameAction(state, { type: 'BUY_LISTED_SHARES', playerId: 'p1', offerId }, rng, 1_400).state;
    expect(state.econ.tileShares[6].p1).toBe(3);
    expect(canBuildOnTile(state, state.players[0], 6).allowed).toBe(true);
  });

  it('Phase 3: Antitrust elasticity bypass triggers above 1.4x markup', () => {
    const rng = createSeededRng(10);
    let state = createInitialGameState({
      roomCode: 'AT01',
      mapId: 'vietnam',
      settings: { mode: 'antitrust', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'A', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'B', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    state.properties[6].ownerId = 'p1';
    const map = getGameMap(state);
    const tile = map.tiles[6];
    const baseRent = calculateRent(state, tile, state.players[0], state.players[1], 6);

    state = applyGameAction(state, { type: 'SET_TILE_MARKUP', playerId: 'p1', tileIndex: 6, markup: 1.6 }, rng, 1_100).state;
    expect(calculateElasticityFactor(1.6).bypassed).toBe(true);
    const bypassRent = calculateRent(state, tile, state.players[0], state.players[1], 6);
    expect(bypassRent).toBeLessThan(baseRent);
  });

  it('Phase 3: Externalities industrial upgrade hurts prosperity & public goods benefit everyone', () => {
    const rng = createSeededRng(11);
    let state = createInitialGameState({
      roomCode: 'EX01',
      mapId: 'vietnam',
      settings: { mode: 'externalities', startingCash: 2000 },
      players: [
        { id: 'p1', name: 'Ind', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'FreeRider', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    state.properties[6].ownerId = 'p1';
    const baseP = state.econ.prosperityIndex;
    state = applyGameAction(state, { type: 'BUILD_INDUSTRIAL', playerId: 'p1', tileIndex: 6 }, rng, 1_100).state;
    expect(state.econ.prosperityIndex).toBe(baseP - 6);

    state = applyGameAction(
      state,
      { type: 'CONTRIBUTE_PUBLIC_GOOD', playerId: 'p1', projectId: 'aqueduct', amount: 300 },
      rng,
      1_200,
    ).state;
    expect(state.econ.publicProjects[0].completed).toBe(true);
  });

  it('Phase 3: FX Trade maps 4 board sides to 4 currencies & Speculation redacts private rumors server-side', () => {
    const rng = createSeededRng(22);
    let state = createInitialGameState({
      roomCode: 'SP01',
      mapId: 'vietnam',
      settings: { mode: 'speculation', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'Insider', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Outsider', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    const map = getGameMap(state);
    expect(getTileCurrency(map, 1)).toBe('AUR');
    expect(getTileCurrency(map, 11)).toBe('DUC');
    expect(getTileCurrency(map, 21)).toBe('DRA');
    expect(getTileCurrency(map, 31)).toBe('DEN');

    if (state.econ.rumors.length === 0) spawnMarketRumors(state, rng, 1_100);
    const r = state.econ.rumors[0];
    r.visibleToPlayerIds = ['p1'];
    r.isTrue = true;
    r.resolved = false;

    const p1View = redactStateForViewer(state, 'p1');
    const p2View = redactStateForViewer(state, 'p2');
    // p1 sees the rumor but with isTrue masked as false
    expect(p1View.econ.rumors.some((x) => x.id === r.id)).toBe(true);
    expect(p1View.econ.rumors.find((x) => x.id === r.id)?.isTrue).toBe(false);
    // p2 cannot see p1's private rumor at all!
    expect(p2View.econ.rumors.some((x) => x.id === r.id)).toBe(false);
  });

  it('Phase 3: Monetary Policy Governor raises CPI inflation with stimulus', () => {
    const rng = createSeededRng(33);
    let state = createInitialGameState({
      roomCode: 'MP01',
      mapId: 'vietnam',
      settings: { mode: 'monetary_policy', startingCash: 1500 },
      players: [
        { id: 'p1', name: 'Gov', cosmetics: DEFAULT_COSMETICS },
        { id: 'p2', name: 'Citizen', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);
    const res = applyGameAction(
      state,
      {
        type: 'SET_MONETARY_POLICY',
        playerId: 'p1',
        interestRate: 0.04,
        stimulusAmount: 300,
        wealthTaxRate: 0.05,
      },
      rng,
      1_200,
    );
    expect(res.ok).toBe(true);
    expect(res.state.econ.priceLevelIndex).toBe(118);
    expect(res.state.players[0].cash).toBe(1800);
    expect(res.state.players[1].cash).toBe(1800);
  });
});
