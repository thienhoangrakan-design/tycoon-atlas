import { describe, expect, it } from 'vitest';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import { chooseBotAction } from '../bot-ai';
import { applyGameAction, createInitialGameState, createSeededRng, startGame } from '../reducer';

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
});
