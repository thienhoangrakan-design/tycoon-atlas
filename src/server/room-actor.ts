import crypto from 'crypto';
import { DEFAULT_COSMETICS, TOKEN_COLORS, TOKEN_MODELS } from '@/data/cosmetics';
import { ALL_TYCOONS } from '@/data/tycoons';
import { applyGameAction, createInitialGameState, startGame } from '@/engine/reducer';
import { chooseBotAction } from '@/engine/bot-ai';
import type {
  BotArchetype,
  GameAction,
  GameState,
  RngProvider,
  RoomSettings,
} from '@/engine/types';
import { generateOpaqueToken, hashToken, type SessionInfo } from '@/lib/auth';
import { store, type StoredRoom } from './store';

export const cryptoRng: RngProvider = {
  rollDie: () => crypto.randomInt(1, 7),
  nextInt: (maxExclusive: number) => (maxExclusive <= 0 ? 0 : crypto.randomInt(0, maxExclusive)),
};

export type RoomStreamEvent =
  | { type: 'state'; version: number; state: GameState; roomMeta: RoomMeta }
  | { type: 'chat'; id: string; senderId: string; senderName: string; text: string; emote?: string; at: number }
  | { type: 'signal'; fromPlayerId: string; toPlayerId: string; signal: unknown; at: number }
  | { type: 'heartbeat'; at: number }
  | { type: 'recycle'; reason: string };

export interface RoomMeta {
  code: string;
  name: string;
  hostSessionId: string;
  visibility: 'public' | 'private';
  spectatorCount: number;
  matchSavedId?: string;
}

type RoomListener = (evt: RoomStreamEvent) => void;

interface ChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  emote?: string;
  at: number;
}

interface ActorGlobals {
  locks: Map<string, Promise<unknown>>;
  listeners: Map<string, Set<RoomListener>>;
  chats: Map<string, ChatEntry[]>;
  botTimers: Map<string, NodeJS.Timeout>;
  deadlineTimers: Map<string, NodeJS.Timeout>;
}

const g = globalThis as unknown as { __tycoonAtlasActors?: ActorGlobals };

function getGlobals(): ActorGlobals {
  if (!g.__tycoonAtlasActors) {
    g.__tycoonAtlasActors = {
      locks: new Map(),
      listeners: new Map(),
      chats: new Map(),
      botTimers: new Map(),
      deadlineTimers: new Map(),
    };
  }
  return g.__tycoonAtlasActors;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

export function buildRoomMeta(room: StoredRoom): RoomMeta {
  return {
    code: room.code,
    name: room.name,
    hostSessionId: room.hostSessionId,
    visibility: room.visibility,
    spectatorCount: Object.values(room.participants).filter((p) => p.role === 'spectator').length,
    matchSavedId: room.matchSavedId,
  };
}

/**
 * Redacts private unresolved MarketRumors in Speculation mode so players cannot inspect
 * rivals' confidential info or the hidden `isTrue` flag via SSE / API responses.
 */
export function redactStateForViewer(state: GameState, viewerPlayerId: string | null): GameState {
  if (state.settings.mode !== 'speculation' || !state.econ?.rumors?.length) {
    return state;
  }
  const redactedRumors = state.econ.rumors
    .filter((r) => r.resolved || (viewerPlayerId !== null && r.visibleToPlayerIds.includes(viewerPlayerId)))
    .map((r) => (r.resolved ? r : { ...r, isTrue: false, visibleToPlayerIds: viewerPlayerId ? [viewerPlayerId] : [] }));
  return {
    ...state,
    econ: {
      ...state.econ,
      rumors: redactedRumors,
    },
  };
}

/**
 * Serializes mutations per room so concurrent requests never race or corrupt state.
 */
async function withRoomLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
  const norm = code.toUpperCase();
  const actors = getGlobals();
  const prev = actors.locks.get(norm) ?? Promise.resolve();
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  actors.locks.set(norm, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (actors.locks.get(norm) === next) {
      actors.locks.delete(norm);
    }
  }
}

export function broadcastToRoom(code: string, event: RoomStreamEvent): void {
  const norm = code.toUpperCase();
  const set = getGlobals().listeners.get(norm);
  if (!set) return;
  for (const listener of set) {
    try {
      listener(event);
    } catch {
      // ignore closed stream
    }
  }
}

export function subscribeToRoom(code: string, listener: RoomListener): () => void {
  const norm = code.toUpperCase();
  const listeners = getGlobals().listeners;
  let set = listeners.get(norm);
  if (!set) {
    set = new Set();
    listeners.set(norm, set);
  }
  set.add(listener);
  return () => {
    set!.delete(listener);
    if (set!.size === 0) listeners.delete(norm);
  };
}

export function getRoomChatHistory(code: string): ChatEntry[] {
  return getGlobals().chats.get(code.toUpperCase()) ?? [];
}

function scheduleRoomTimers(room: StoredRoom) {
  const norm = room.code.toUpperCase();
  const actors = getGlobals();

  const existingBot = actors.botTimers.get(norm);
  if (existingBot) {
    clearTimeout(existingBot);
    actors.botTimers.delete(norm);
  }
  const existingDeadline = actors.deadlineTimers.get(norm);
  if (existingDeadline) {
    clearTimeout(existingDeadline);
    actors.deadlineTimers.delete(norm);
  }

  if (room.state.status !== 'playing') return;

  // Schedule server-enforced deadline tick
  if (room.state.phaseDeadlineAt) {
    const delay = Math.max(250, Math.min(120_000, room.state.phaseDeadlineAt - Date.now() + 150));
    const t = setTimeout(() => {
      void roomActor.tickTimeout(norm);
    }, delay);
    if (typeof t.unref === 'function') t.unref();
    actors.deadlineTimers.set(norm, t);
  }

  // Schedule Smart Bot AI turn if any bot has a valid move
  const hasBotMove = room.state.players.some((p) => p.isBot && !p.bankrupt && chooseBotAction(room.state, p.id) !== null);
  if (hasBotMove) {
    const pacing = room.state.phase === 'auction' ? 1100 : 750;
    const bt = setTimeout(() => {
      void roomActor.runBotStep(norm);
    }, pacing);
    if (typeof bt.unref === 'function') bt.unref();
    actors.botTimers.set(norm, bt);
  }
}

async function persistAndPublish(room: StoredRoom) {
  room.lastActivityAt = Date.now();
  if (room.state.status === 'finished' && !room.matchSavedId) {
    const rec = await store.recordCompletedMatch(room);
    room.matchSavedId = rec.id;
  }
  await store.saveRoom(room);
  broadcastToRoom(room.code, {
    type: 'state',
    version: room.state.version,
    state: room.state,
    roomMeta: buildRoomMeta(room),
  });
  scheduleRoomTimers(room);
}

export const roomActor = {
  async createRoom(params: {
    host: SessionInfo;
    name?: string;
    mapId: string;
    visibility?: 'public' | 'private';
    settings?: Partial<RoomSettings>;
    addBots?: number;
  }): Promise<{ room: StoredRoom; playerId: string; reconnectToken: string }> {
    let code = generateRoomCode();
    while (await store.getRoom(code)) {
      code = generateRoomCode();
    }

    const hostPlayerId = `p-${crypto.randomUUID().slice(0, 8)}`;
    const reconnectToken = generateOpaqueToken(16);
    const wantsCardMode = Boolean(params.settings?.cardMode);
    const defaultTycoon = wantsCardMode ? ALL_TYCOONS[0].id : null;

    const initialPlayers = [
      {
        id: hostPlayerId,
        name: params.host.displayName,
        isBot: false,
        cosmetics: params.host.cosmetics ?? DEFAULT_COSMETICS,
        tycoonId: defaultTycoon,
      },
    ];

    const botsToAdd = Math.min(Math.max(0, params.addBots ?? 0), (params.settings?.maxPlayers ?? 6) - 1);
    const botNames = ['Rockefell-AI', 'Medici-AI', 'Carnegie-AI', 'Musa-AI', 'Astor-AI'];
    const archetypes: BotArchetype[] = ['value_investor', 'monopolist', 'macro_opportunist'];
    for (let i = 0; i < botsToAdd; i++) {
      initialPlayers.push({
        id: `bot-${crypto.randomUUID().slice(0, 8)}`,
        name: botNames[i % botNames.length],
        isBot: true,
        cosmetics: {
          tokenModel: TOKEN_MODELS[(i + 2) % TOKEN_MODELS.length].id,
          tokenColor: TOKEN_COLORS[(i + 1) % TOKEN_COLORS.length],
          diceSkin: 'ivory',
          boardTheme: 'bauhaus-studio',
          avatarFrame: 'bronze',
        },
        tycoonId: wantsCardMode ? ALL_TYCOONS[(i + 1) % ALL_TYCOONS.length].id : null,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any);
      // attach archetype
      (initialPlayers[initialPlayers.length - 1] as { botArchetype?: BotArchetype }).botArchetype =
        archetypes[i % archetypes.length];
    }

    const state = createInitialGameState({
      roomCode: code,
      mapId: params.mapId,
      settings: params.settings,
      players: initialPlayers,
    });

    const room: StoredRoom = {
      code,
      name: (params.name ?? '').trim().slice(0, 60) || `${params.host.displayName}'s Table`,
      hostSessionId: params.host.sessionId,
      visibility: params.visibility ?? 'public',
      participants: {
        [params.host.sessionId]: {
          sessionId: params.host.sessionId,
          userId: params.host.userId,
          playerId: hostPlayerId,
          name: params.host.displayName,
          role: 'player',
          reconnectTokenHash: hashToken(reconnectToken),
          isConnected: true,
          lastSeenAt: Date.now(),
        },
      },
      state,
      lastActivityAt: Date.now(),
      createdAt: Date.now(),
    };

    await persistAndPublish(room);
    return { room, playerId: hostPlayerId, reconnectToken };
  },

  async joinRoom(params: {
    code: string;
    session: SessionInfo;
    asSpectator?: boolean;
    reconnectToken?: string;
  }): Promise<{ ok: boolean; error?: string; room?: StoredRoom; playerId?: string; reconnectToken?: string }> {
    return withRoomLock(params.code, async () => {
      const room = await store.getRoom(params.code);
      if (!room) return { ok: false, error: 'Room not found' };

      // Check existing seat for session (seamless F5 / reconnect)
      const existing = room.participants[params.session.sessionId];
      if (existing) {
        existing.isConnected = true;
        existing.lastSeenAt = Date.now();
        const seat = room.state.players.find((p) => p.id === existing.playerId);
        if (seat) seat.isConnected = true;
        await persistAndPublish(room);
        return { ok: true, room, playerId: existing.playerId };
      }

      // Check reconnectToken (e.g., cookie rotated but localStorage kept reconnect token)
      if (params.reconnectToken) {
        const tkHash = hashToken(params.reconnectToken);
        const matchPart = Object.values(room.participants).find((p) => p.reconnectTokenHash === tkHash);
        if (matchPart) {
          const seat = room.state.players.find((p) => p.id === matchPart.playerId);
          if (seat && !seat.bankrupt) {
            matchPart.isConnected = true;
            matchPart.lastSeenAt = Date.now();
            matchPart.sessionId = params.session.sessionId;
            room.participants[params.session.sessionId] = matchPart;
            seat.isConnected = true;
            await persistAndPublish(room);
            return { ok: true, room, playerId: matchPart.playerId };
          }
        }
      }

      // If game already running or room full, join as spectator
      const canTakeSeat =
        !params.asSpectator &&
        room.state.status === 'waiting' &&
        room.state.players.length < room.state.settings.maxPlayers;

      const reconnectToken = generateOpaqueToken(16);
      if (!canTakeSeat) {
        const specId = `spec-${crypto.randomUUID().slice(0, 6)}`;
        room.participants[params.session.sessionId] = {
          sessionId: params.session.sessionId,
          userId: params.session.userId,
          playerId: specId,
          name: params.session.displayName,
          role: 'spectator',
          reconnectTokenHash: hashToken(reconnectToken),
          isConnected: true,
          lastSeenAt: Date.now(),
        };
        await persistAndPublish(room);
        return { ok: true, room, playerId: specId, reconnectToken };
      }

      const playerId = `p-${crypto.randomUUID().slice(0, 8)}`;
      const seatIdx = room.state.players.length;
      const usedTycoons = new Set(room.state.players.map((p) => p.tycoonId));
      const freeTycoon = ALL_TYCOONS.find((t) => !usedTycoons.has(t.id)) ?? ALL_TYCOONS[seatIdx % ALL_TYCOONS.length];

      room.state.players.push({
        id: playerId,
        name: params.session.displayName,
        seatIndex: seatIdx,
        isBot: false,
        isConnected: true,
        cosmetics: params.session.cosmetics ?? DEFAULT_COSMETICS,
        tycoonId: room.state.settings.cardMode ? freeTycoon.id : null,
        teamId:
          room.state.settings.mode === 'team'
            ? room.state.players.filter((p) => p.teamId === 'alpha').length <=
              room.state.players.filter((p) => p.teamId === 'beta').length
              ? 'alpha'
              : 'beta'
            : null,
        cash: room.state.settings.startingCash,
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
      });
      room.state.version += 1;

      room.participants[params.session.sessionId] = {
        sessionId: params.session.sessionId,
        userId: params.session.userId,
        playerId,
        name: params.session.displayName,
        role: 'player',
        reconnectTokenHash: hashToken(reconnectToken),
        isConnected: true,
        lastSeenAt: Date.now(),
      };

      await persistAndPublish(room);
      return { ok: true, room, playerId, reconnectToken };
    });
  },

  async updateLobby(params: {
    code: string;
    sessionId: string;
    settings?: Partial<RoomSettings>;
    mapId?: string;
    visibility?: 'public' | 'private';
    tycoonId?: string | null;
    swapTeamPlayerId?: string;
  }): Promise<{ ok: boolean; error?: string; room?: StoredRoom }> {
    return withRoomLock(params.code, async () => {
      const room = await store.getRoom(params.code);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.state.status !== 'waiting') return { ok: false, error: 'Game already started' };

      const part = room.participants[params.sessionId];
      if (!part) return { ok: false, error: 'Not in room' };

      // Anyone seated can pick their own tycoon
      if (params.tycoonId !== undefined) {
        const seat = room.state.players.find((p) => p.id === part.playerId);
        if (seat) seat.tycoonId = params.tycoonId;
      }

      // Host can swap any player's team, or a player can swap their own team
      if (params.swapTeamPlayerId && room.state.settings.mode === 'team') {
        if (room.hostSessionId === params.sessionId || params.swapTeamPlayerId === part.playerId) {
          const target = room.state.players.find((p) => p.id === params.swapTeamPlayerId);
          if (target) {
            target.teamId = target.teamId === 'alpha' ? 'beta' : 'alpha';
          }
        }
      }

      // Only host edits settings / map / visibility
      if (room.hostSessionId === params.sessionId) {
        if (params.settings) {
          const merged = { ...room.state.settings, ...params.settings };
          // Normalize legacy 'card' mode into modifier flag
          if ((merged.mode as string) === 'card') {
            merged.mode = 'classic';
            merged.cardMode = true;
          }
          if (merged.mode === 'pure_auction') merged.liveAuction = true;
          if (merged.mode === 'gold_rush') merged.vacationCash = true;

          const prevMode = room.state.settings.mode;
          const wasCard = room.state.settings.cardMode;
          room.state.settings = merged;

          if (prevMode !== 'team' && merged.mode === 'team') {
            room.state.players.forEach((p, idx) => {
              p.teamId = idx % 2 === 0 ? 'alpha' : 'beta';
            });
          } else if (prevMode === 'team' && merged.mode !== 'team') {
            room.state.players.forEach((p) => {
              p.teamId = null;
            });
          }
          if (!wasCard && merged.cardMode) {
            const used = new Set(room.state.players.map((p) => p.tycoonId).filter(Boolean));
            for (let i = 0; i < room.state.players.length; i++) {
              const p = room.state.players[i];
              if (!p.tycoonId) {
                const free = ALL_TYCOONS.find((t) => !used.has(t.id)) ?? ALL_TYCOONS[i % ALL_TYCOONS.length];
                p.tycoonId = free.id;
                used.add(free.id);
              }
            }
          } else if (wasCard && !merged.cardMode) {
            for (const p of room.state.players) {
              p.tycoonId = null;
            }
          }
          for (const p of room.state.players) {
            p.cash = room.state.settings.startingCash;
          }
        }
        if (params.visibility) room.visibility = params.visibility;
        if (params.mapId && params.mapId !== room.state.mapId) {
          const fresh = createInitialGameState({
            roomCode: room.code,
            mapId: params.mapId,
            settings: room.state.settings,
            players: room.state.players.map((p) => ({
              id: p.id,
              name: p.name,
              isBot: p.isBot,
              botArchetype: p.botArchetype,
              cosmetics: p.cosmetics,
              tycoonId: p.tycoonId,
            })),
          });
          fresh.version = room.state.version + 1;
          room.state = fresh;
        }
      }

      room.state.version += 1;
      await persistAndPublish(room);
      return { ok: true, room };
    });
  },

  async manageBot(params: {
    code: string;
    sessionId: string;
    op: 'add' | 'remove';
    archetype?: BotArchetype;
    botPlayerId?: string;
    tycoonId?: string | null;
  }): Promise<{ ok: boolean; error?: string; room?: StoredRoom }> {
    return withRoomLock(params.code, async () => {
      const room = await store.getRoom(params.code);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.hostSessionId !== params.sessionId) return { ok: false, error: 'Only host can manage bots' };
      if (room.state.status !== 'waiting') return { ok: false, error: 'Match already started' };

      if (params.op === 'add') {
        if (room.state.players.length >= room.state.settings.maxPlayers) {
          return { ok: false, error: 'Room is full' };
        }
        const idx = room.state.players.length;
        const usedTycoons = new Set(room.state.players.map((p) => p.tycoonId));
        const freeTycoon = ALL_TYCOONS.find((t) => !usedTycoons.has(t.id)) ?? ALL_TYCOONS[idx % ALL_TYCOONS.length];
        const names = ['Medici-AI', 'Carnegie-AI', 'Musa-AI', 'Rockefell-AI', 'Astor-AI', 'Vanderbilt-AI'];
        room.state.players.push({
          id: `bot-${crypto.randomUUID().slice(0, 8)}`,
          name: names[idx % names.length],
          seatIndex: idx,
          isBot: true,
          botArchetype: params.archetype ?? 'value_investor',
          isConnected: true,
          cosmetics: {
            tokenModel: TOKEN_MODELS[idx % TOKEN_MODELS.length].id,
            tokenColor: TOKEN_COLORS[idx % TOKEN_COLORS.length],
            diceSkin: 'ivory',
            boardTheme: 'bauhaus-studio',
            avatarFrame: 'bronze',
          },
          tycoonId:
            params.tycoonId !== undefined
              ? params.tycoonId
              : room.state.settings.cardMode
                ? freeTycoon.id
                : null,
          teamId:
            room.state.settings.mode === 'team'
              ? room.state.players.filter((p) => p.teamId === 'alpha').length <=
                room.state.players.filter((p) => p.teamId === 'beta').length
                ? 'alpha'
                : 'beta'
              : null,
          cash: room.state.settings.startingCash,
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
        });
      } else if (params.botPlayerId) {
        room.state.players = room.state.players.filter((p) => p.id !== params.botPlayerId || !p.isBot);
        room.state.players.forEach((p, i) => {
          p.seatIndex = i;
        });
      }

      room.state.version += 1;
      await persistAndPublish(room);
      return { ok: true, room };
    });
  },

  async startRoom(code: string, sessionId: string): Promise<{ ok: boolean; error?: string; room?: StoredRoom }> {
    return withRoomLock(code, async () => {
      const room = await store.getRoom(code);
      if (!room) return { ok: false, error: 'Room not found' };
      if (room.hostSessionId !== sessionId) return { ok: false, error: 'Only host can start the game' };
      if (room.state.status !== 'waiting') return { ok: false, error: 'Game already started' };
      if (room.state.players.length < 2) return { ok: false, error: 'Need at least 2 players (or add a Bot AI)' };
      if (room.state.settings.mode === 'team') {
        const count = room.state.players.length;
        const alpha = room.state.players.filter((p) => p.teamId === 'alpha').length;
        const beta = room.state.players.filter((p) => p.teamId === 'beta').length;
        if ((count !== 4 && count !== 6) || alpha !== beta) {
          return {
            ok: false,
            error: 'Liên Minh (Team Mode) cần 4 (2v2) hoặc 6 (3v3) người chơi chia đều 2 đội.',
          };
        }
      }

      room.state = startGame(room.state, cryptoRng, Date.now());
      await persistAndPublish(room);
      return { ok: true, room };
    });
  },

  async dispatchAction(code: string, sessionId: string, action: Omit<GameAction, 'playerId'>): Promise<{ ok: boolean; error?: string; room?: StoredRoom }> {
    return withRoomLock(code, async () => {
      const room = await store.getRoom(code);
      if (!room) return { ok: false, error: 'Room not found' };
      const part = room.participants[sessionId];
      if (!part || part.role !== 'player') {
        return { ok: false, error: 'Spectators cannot submit game actions' };
      }

      const fullAction = { ...action, playerId: part.playerId } as GameAction;
      const res = applyGameAction(room.state, fullAction, cryptoRng, Date.now());
      if (!res.ok) return { ok: false, error: res.error, room };

      room.state = res.state;
      await persistAndPublish(room);
      return { ok: true, room };
    });
  },

  async voteKick(code: string, sessionId: string, targetPlayerId: string): Promise<{ ok: boolean; error?: string; room?: StoredRoom }> {
    return withRoomLock(code, async () => {
      const room = await store.getRoom(code);
      if (!room) return { ok: false, error: 'Room not found' };
      const part = room.participants[sessionId];
      if (!part || part.role !== 'player') return { ok: false, error: 'Only players can vote' };

      const target = room.state.players.find((p) => p.id === targetPlayerId);
      if (!target || target.id === part.playerId) return { ok: false, error: 'Invalid target' };

      if (room.state.status === 'waiting') {
        if (room.hostSessionId !== sessionId) return { ok: false, error: 'Only host can kick in lobby' };
        room.state.players = room.state.players.filter((p) => p.id !== targetPlayerId);
        room.state.players.forEach((p, i) => {
          p.seatIndex = i;
        });
        for (const [sid, p] of Object.entries(room.participants)) {
          if (p.playerId === targetPlayerId) delete room.participants[sid];
        }
      } else {
        if (!target.voteKickVoters.includes(part.playerId)) {
          target.voteKickVoters.push(part.playerId);
        }
        const aliveHumans = room.state.players.filter((p) => !p.bankrupt && !p.isBot && p.id !== target.id);
        if (target.voteKickVoters.length >= Math.max(1, Math.ceil(aliveHumans.length / 2))) {
          target.isBot = true;
          target.botArchetype = 'value_investor';
          target.name = `${target.name} (AI)`;
          target.voteKickVoters = [];
        }
      }

      room.state.version += 1;
      await persistAndPublish(room);
      return { ok: true, room };
    });
  },

  async sendChat(code: string, sessionId: string, text: string, emote?: string): Promise<{ ok: boolean; error?: string }> {
    const room = await store.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };
    const part = room.participants[sessionId];
    if (!part) return { ok: false, error: 'Not in room' };

    const entry: ChatEntry = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      senderId: part.playerId,
      senderName: part.name,
      text: text.trim().slice(0, 240),
      emote,
      at: Date.now(),
    };
    const chats = getGlobals().chats;
    const norm = code.toUpperCase();
    const list = chats.get(norm) ?? [];
    list.push(entry);
    if (list.length > 100) list.shift();
    chats.set(norm, list);

    broadcastToRoom(norm, { type: 'chat', ...entry });
    return { ok: true };
  },

  async relaySignal(code: string, sessionId: string, toPlayerId: string, signal: unknown): Promise<{ ok: boolean; error?: string }> {
    const room = await store.getRoom(code);
    if (!room) return { ok: false, error: 'Room not found' };
    const part = room.participants[sessionId];
    if (!part) return { ok: false, error: 'Not in room' };
    broadcastToRoom(code.toUpperCase(), {
      type: 'signal',
      fromPlayerId: part.playerId,
      toPlayerId,
      signal,
      at: Date.now(),
    });
    return { ok: true };
  },

  async tickTimeout(code: string): Promise<void> {
    await withRoomLock(code, async () => {
      const room = await store.getRoom(code);
      if (!room || room.state.status !== 'playing') return;
      const res = applyGameAction(room.state, { type: 'TICK_TIMEOUT', now: Date.now() }, cryptoRng, Date.now());
      if (res.ok) {
        room.state = res.state;
        await persistAndPublish(room);
      } else {
        scheduleRoomTimers(room);
      }
    });
  },

  async runBotStep(code: string): Promise<void> {
    await withRoomLock(code, async () => {
      const room = await store.getRoom(code);
      if (!room || room.state.status !== 'playing') return;
      for (const p of room.state.players) {
        if (!p.isBot || p.bankrupt) continue;
        const action = chooseBotAction(room.state, p.id);
        if (action) {
          const res = applyGameAction(room.state, action, cryptoRng, Date.now());
          if (res.ok) {
            room.state = res.state;
            await persistAndPublish(room);
          }
          return;
        }
      }
    });
  },
};
