import { describe, expect, it } from 'vitest';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import { chooseBotAction } from '../bot-ai';
import { applyGameAction, createInitialGameState, createSeededRng, startGame } from '../reducer';
import { calculateNetWorth } from '../rules';
import type { GameMode } from '../types';

describe('Smart Economic Bot AI', () => {
  it('plays a complete multi-bot Speed Mode match cleanly without getting stuck', () => {
    const rng = createSeededRng(2026);
    let state = createInitialGameState({
      roomCode: 'BOTSIM',
      mapId: 'southeast-asia',
      settings: {
        cardMode: true,
        speedInitialTiles: 2,
        maxRounds: 8,
        startingCash: 1500,
      },
      players: [
        { id: 'b1', name: 'ValueBot', isBot: true, botArchetype: 'value_investor', cosmetics: DEFAULT_COSMETICS, tycoonId: 'carnegie' },
        { id: 'b2', name: 'MonopolyBot', isBot: true, botArchetype: 'monopolist', cosmetics: DEFAULT_COSMETICS, tycoonId: 'rockefeller' },
        { id: 'b3', name: 'MacroBot', isBot: true, botArchetype: 'macro_opportunist', cosmetics: DEFAULT_COSMETICS, tycoonId: 'pham-lai' },
      ],
    });
    state = startGame(state, rng, 1_000);

    let steps = 0;
    let now = 1_500;
    while (state.status === 'playing' && steps < 400) {
      steps += 1;
      now += 500;
      let acted = false;
      for (const p of state.players) {
        if (p.bankrupt) continue;
        const action = chooseBotAction(state, p.id);
        if (action) {
          const res = applyGameAction(state, action, rng, now);
          if (res.ok) {
            state = res.state;
            acted = true;
            break;
          }
        }
      }
      if (!acted) {
        // Fallback tick timeout
        const res = applyGameAction(state, { type: 'TICK_TIMEOUT', now: now + 60_000 }, rng, now + 60_000);
        if (res.ok) state = res.state;
        else break;
      }
    }

    expect(state.status).toBe('finished');
    expect(state.winnerId).toBeTruthy();
    expect(state.snapshots.length).toBeGreaterThanOrEqual(2);
    expect(steps).toBeLessThan(400);
  });

  it('plays a complete 4-bot Pantheon Team (2v2) match cleanly without loops', () => {
    const rng = createSeededRng(4042);
    let state = createInitialGameState({
      roomCode: 'BOTTM',
      mapId: 'vietnam',
      settings: {
        mode: 'team',
        maxRounds: 6,
        startingCash: 1500,
      },
      players: [
        { id: 'a1', name: 'AlphaBot1', isBot: true, botArchetype: 'monopolist', cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' },
        { id: 'b1', name: 'BetaBot1', isBot: true, botArchetype: 'value_investor', cosmetics: DEFAULT_COSMETICS, teamId: 'beta' },
        { id: 'a2', name: 'AlphaBot2', isBot: true, botArchetype: 'macro_opportunist', cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' },
        { id: 'b2', name: 'BetaBot2', isBot: true, botArchetype: 'monopolist', cosmetics: DEFAULT_COSMETICS, teamId: 'beta' },
      ],
    });
    state = startGame(state, rng, 1_000);

    let steps = 0;
    let now = 1_500;
    while (state.status === 'playing' && steps < 500) {
      steps += 1;
      now += 500;
      let acted = false;
      for (const p of state.players) {
        if (p.bankrupt) continue;
        const action = chooseBotAction(state, p.id);
        if (action) {
          const res = applyGameAction(state, action, rng, now);
          if (res.ok) {
            state = res.state;
            acted = true;
            break;
          }
        }
      }
      if (!acted) {
        const res = applyGameAction(state, { type: 'TICK_TIMEOUT', now: now + 60_000 }, rng, now + 60_000);
        if (res.ok) state = res.state;
        else break;
      }
    }

    expect(state.status).toBe('finished');
    expect(state.winnerTeamId === 'alpha' || state.winnerTeamId === 'beta').toBe(true);
    expect(steps).toBeLessThan(500);
  });

  it('plays a complete 3-bot Monetary Policy match cleanly without getting stuck', () => {
    const rng = createSeededRng(7070);
    let state = createInitialGameState({
      roomCode: 'BOTMP',
      mapId: 'vietnam',
      settings: {
        mode: 'monetary_policy',
        maxRounds: 6,
        startingCash: 1500,
      },
      players: [
        { id: 'm1', name: 'GovBot', isBot: true, botArchetype: 'macro_opportunist', cosmetics: DEFAULT_COSMETICS },
        { id: 'm2', name: 'ValBot', isBot: true, botArchetype: 'value_investor', cosmetics: DEFAULT_COSMETICS },
        { id: 'm3', name: 'MonBot', isBot: true, botArchetype: 'monopolist', cosmetics: DEFAULT_COSMETICS },
      ],
    });
    state = startGame(state, rng, 1_000);

    let steps = 0;
    let now = 1_500;
    while (state.status === 'playing' && steps < 450) {
      steps += 1;
      now += 500;
      let acted = false;
      for (const p of state.players) {
        if (p.bankrupt) continue;
        const action = chooseBotAction(state, p.id);
        if (action) {
          const res = applyGameAction(state, action, rng, now);
          if (res.ok) {
            state = res.state;
            acted = true;
            break;
          }
        }
      }
      if (!acted) {
        const res = applyGameAction(state, { type: 'TICK_TIMEOUT', now: now + 60_000 }, rng, now + 60_000);
        if (res.ok) state = res.state;
        else break;
      }
    }

    expect(state.status).toBe('finished');
    expect(state.winnerId).toBeTruthy();
    expect(steps).toBeLessThan(450);
  });

  it('stress-tests ALL 14 game modes with multi-bot matches cleanly to completion', () => {
    const ALL_MODES: GameMode[] = [
      'classic',
      'speed',
      'pure_auction',
      'cataclysm',
      'chaos',
      'team',
      'gold_rush',
      'boom_bust',
      'equity',
      'antitrust',
      'externalities',
      'fx_trade',
      'speculation',
      'monetary_policy',
    ];

    for (let mIdx = 0; mIdx < ALL_MODES.length; mIdx++) {
      const mode = ALL_MODES[mIdx];
      const rng = createSeededRng(9000 + mIdx * 37);
      const players =
        mode === 'team'
          ? [
              { id: 'p1', name: 'B1', isBot: true, botArchetype: 'monopolist' as const, cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' as const },
              { id: 'p2', name: 'B2', isBot: true, botArchetype: 'value_investor' as const, cosmetics: DEFAULT_COSMETICS, teamId: 'beta' as const },
              { id: 'p3', name: 'B3', isBot: true, botArchetype: 'macro_opportunist' as const, cosmetics: DEFAULT_COSMETICS, teamId: 'alpha' as const },
              { id: 'p4', name: 'B4', isBot: true, botArchetype: 'value_investor' as const, cosmetics: DEFAULT_COSMETICS, teamId: 'beta' as const },
            ]
          : [
              { id: 'p1', name: 'B1', isBot: true, botArchetype: 'monopolist' as const, cosmetics: DEFAULT_COSMETICS },
              { id: 'p2', name: 'B2', isBot: true, botArchetype: 'value_investor' as const, cosmetics: DEFAULT_COSMETICS },
              { id: 'p3', name: 'B3', isBot: true, botArchetype: 'macro_opportunist' as const, cosmetics: DEFAULT_COSMETICS },
            ];

      let state = createInitialGameState({
        roomCode: `STR${mIdx}`,
        mapId: mode === 'fx_trade' ? 'global-powers' : 'vietnam',
        settings: {
          mode,
          maxRounds: 6,
          startingCash: 1500,
          optionContracts: true,
          economicInsights: true,
          speedInitialTiles: mode === 'speed' ? 2 : 0,
        },
        players,
      });
      state = startGame(state, rng, 1_000);

      let steps = 0;
      let now = 1_500;
      while (state.status === 'playing' && steps < 600) {
        steps += 1;
        now += 400;
        let acted = false;
        for (const p of state.players) {
          if (p.bankrupt) continue;
          const action = chooseBotAction(state, p.id);
          if (action) {
            const res = applyGameAction(state, action, rng, now);
            if (res.ok) {
              state = res.state;
              acted = true;
              break;
            }
          }
        }
        if (!acted) {
          const res = applyGameAction(state, { type: 'TICK_TIMEOUT', now: now + 60_000 }, rng, now + 60_000);
          if (res.ok) state = res.state;
          else break;
        }
      }

      expect(state.status, `mode ${mode} did not finish`).toBe('finished');
      for (const p of state.players) {
        expect(Number.isFinite(p.cash), `mode ${mode} non-finite cash`).toBe(true);
        expect(p.cash, `mode ${mode} negative cash`).toBeGreaterThanOrEqual(0);
        const nw = calculateNetWorth(state, p);
        expect(Number.isFinite(nw), `mode ${mode} non-finite net worth`).toBe(true);
        expect(nw, `mode ${mode} negative net worth`).toBeGreaterThanOrEqual(0);
      }
      if (mode === 'equity') {
        for (const holders of Object.values(state.econ.tileShares)) {
          const sum = Object.values(holders).reduce((a, b) => a + b, 0);
          expect(sum).toBeLessThanOrEqual(4);
        }
      }
    }
  });
});
