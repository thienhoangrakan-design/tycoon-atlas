import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { Redis } from '@upstash/redis';
import { getDb, isDatabaseConfigured } from '@/db';
import { users, sessions, rooms, matches, matchPlayers, matchSnapshots, type PlayerCosmetics, type UserPreferences } from '@/db/schema';
import type { GameState, RoundSnapshot } from '@/engine/types';
import { calculateNetWorth } from '@/engine/rules';

export interface StoredUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  passwordHash: string;
  eloRating: number;
  gamesPlayed: number;
  gamesWon: number;
  totalNetWorthEarned: number;
  preferences: UserPreferences;
  cosmetics: PlayerCosmetics;
  createdAt: number;
}

export interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string | null;
  isGuest: boolean;
  guestName: string;
  guestCosmetics: PlayerCosmetics;
  expiresAt: number;
  createdAt: number;
}

export interface StoredParticipant {
  sessionId: string;
  userId: string | null;
  playerId: string;
  name: string;
  role: 'player' | 'spectator';
  reconnectTokenHash: string;
  isConnected: boolean;
  lastSeenAt: number;
}

export interface StoredRoom {
  code: string;
  name: string;
  hostSessionId: string;
  visibility: 'public' | 'private';
  participants: Record<string, StoredParticipant>; // keyed by sessionId
  state: GameState;
  lastActivityAt: number;
  createdAt: number;
  matchSavedId?: string;
}

export interface StoredMatchRecord {
  id: string;
  roomCode: string;
  mapId: string;
  mode: 'classic' | 'speed' | 'card';
  winnerPlayerId: string | null;
  winnerName: string | null;
  totalRounds: number;
  durationSeconds: number;
  startedAt: number;
  endedAt: number;
  players: Array<{
    playerId: string;
    playerName: string;
    userId: string | null;
    isBot: boolean;
    botArchetype?: string;
    tycoonId: string | null;
    finalRank: number;
    finalCash: number;
    finalNetWorth: number;
    propertiesOwned: number;
    housesBuilt: number;
    hotelsBuilt: number;
    rentCollected: number;
    rentPaid: number;
    tradesCompleted: number;
    auctionsWon: number;
    jailVisits: number;
    bankruptAtRound: number | null;
    awards: string[];
  }>;
  snapshots: RoundSnapshot[];
  tileRentTotals: Record<string, number>;
}

interface MemoryBacking {
  users: Map<string, StoredUser>;
  usersByEmail: Map<string, string>;
  sessions: Map<string, StoredSession>;
  rooms: Map<string, StoredRoom>;
  matches: Map<string, StoredMatchRecord>;
}

const g = globalThis as unknown as {
  __tycoonAtlasMem?: MemoryBacking;
  __tycoonAtlasRedis?: Redis | null;
};

function getMem(): MemoryBacking {
  if (!g.__tycoonAtlasMem) {
    g.__tycoonAtlasMem = {
      users: new Map(),
      usersByEmail: new Map(),
      sessions: new Map(),
      rooms: new Map(),
      matches: new Map(),
    };
  }
  return g.__tycoonAtlasMem;
}

function getRedis(): Redis | null {
  if (g.__tycoonAtlasRedis !== undefined) return g.__tycoonAtlasRedis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    g.__tycoonAtlasRedis = new Redis({ url, token });
  } else {
    g.__tycoonAtlasRedis = null;
  }
  return g.__tycoonAtlasRedis;
}

export const store = {
  async saveUser(user: StoredUser): Promise<void> {
    const mem = getMem();
    mem.users.set(user.id, user);
    mem.usersByEmail.set(user.email.toLowerCase(), user.id);

    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        await db
          .insert(users)
          .values({
            id: user.id,
            email: user.email.toLowerCase(),
            username: user.username,
            displayName: user.displayName,
            passwordHash: user.passwordHash,
            eloRating: user.eloRating,
            gamesPlayed: user.gamesPlayed,
            gamesWon: user.gamesWon,
            totalNetWorthEarned: user.totalNetWorthEarned,
            preferences: user.preferences,
            cosmetics: user.cosmetics,
          })
          .onConflictDoUpdate({
            target: users.id,
            set: {
              displayName: user.displayName,
              eloRating: user.eloRating,
              gamesPlayed: user.gamesPlayed,
              gamesWon: user.gamesWon,
              totalNetWorthEarned: user.totalNetWorthEarned,
              preferences: user.preferences,
              cosmetics: user.cosmetics,
              updatedAt: new Date(),
            },
          });
      } catch (err) {
        console.error('[store.saveUser] DB sync failed, using memory:', err);
      }
    }
  },

  async getUserById(id: string): Promise<StoredUser | null> {
    const mem = getMem();
    const cached = mem.users.get(id);
    if (cached) return cached;
    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
        const row = rows[0];
        if (row) {
          const u: StoredUser = {
            id: row.id,
            email: row.email,
            username: row.username,
            displayName: row.displayName,
            passwordHash: row.passwordHash,
            eloRating: row.eloRating,
            gamesPlayed: row.gamesPlayed,
            gamesWon: row.gamesWon,
            totalNetWorthEarned: row.totalNetWorthEarned,
            preferences: row.preferences,
            cosmetics: row.cosmetics,
            createdAt: row.createdAt.getTime(),
          };
          mem.users.set(u.id, u);
          mem.usersByEmail.set(u.email.toLowerCase(), u.id);
          return u;
        }
      } catch (err) {
        console.error('[store.getUserById] DB read failed:', err);
      }
    }
    return null;
  },

  async getUserByEmail(email: string): Promise<StoredUser | null> {
    const mem = getMem();
    const id = mem.usersByEmail.get(email.toLowerCase());
    if (id) return mem.users.get(id) ?? null;
    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
        const row = rows[0];
        if (row) {
          const u: StoredUser = {
            id: row.id,
            email: row.email,
            username: row.username,
            displayName: row.displayName,
            passwordHash: row.passwordHash,
            eloRating: row.eloRating,
            gamesPlayed: row.gamesPlayed,
            gamesWon: row.gamesWon,
            totalNetWorthEarned: row.totalNetWorthEarned,
            preferences: row.preferences,
            cosmetics: row.cosmetics,
            createdAt: row.createdAt.getTime(),
          };
          mem.users.set(u.id, u);
          mem.usersByEmail.set(u.email.toLowerCase(), u.id);
          return u;
        }
      } catch (err) {
        console.error('[store.getUserByEmail] DB read failed:', err);
      }
    }
    return null;
  },

  async listLeaderboard(limit = 25): Promise<StoredUser[]> {
    const mem = getMem();
    return [...mem.users.values()].sort((a, b) => b.eloRating - a.eloRating).slice(0, limit);
  },

  async saveSession(session: StoredSession): Promise<void> {
    const mem = getMem();
    mem.sessions.set(session.tokenHash, session);
    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        await db
          .insert(sessions)
          .values({
            id: session.id,
            tokenHash: session.tokenHash,
            userId: session.userId,
            isGuest: session.isGuest,
            guestName: session.guestName,
            guestCosmetics: session.guestCosmetics,
            expiresAt: new Date(session.expiresAt),
          })
          .onConflictDoUpdate({
            target: sessions.tokenHash,
            set: {
              userId: session.userId,
              isGuest: session.isGuest,
              guestName: session.guestName,
              guestCosmetics: session.guestCosmetics,
              expiresAt: new Date(session.expiresAt),
            },
          });
      } catch (err) {
        console.error('[store.saveSession] DB sync failed:', err);
      }
    }
  },

  async getSessionByTokenHash(tokenHash: string): Promise<StoredSession | null> {
    const mem = getMem();
    const cached = mem.sessions.get(tokenHash);
    if (cached) return cached;
    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        const rows = await db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash)).limit(1);
        const row = rows[0];
        if (row) {
          const s: StoredSession = {
            id: row.id,
            tokenHash: row.tokenHash,
            userId: row.userId,
            isGuest: row.isGuest,
            guestName: row.guestName,
            guestCosmetics: row.guestCosmetics,
            expiresAt: row.expiresAt.getTime(),
            createdAt: row.createdAt.getTime(),
          };
          mem.sessions.set(s.tokenHash, s);
          return s;
        }
      } catch (err) {
        console.error('[store.getSessionByTokenHash] DB read failed:', err);
      }
    }
    return null;
  },

  async saveRoom(room: StoredRoom): Promise<void> {
    const mem = getMem();
    mem.rooms.set(room.code, room);

    const redis = getRedis();
    if (redis) {
      try {
        await redis.set(`room:${room.code}`, room, { ex: 60 * 60 * 24 });
      } catch (err) {
        console.error('[store.saveRoom] Redis write failed:', err);
      }
    }

    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        await db
          .insert(rooms)
          .values({
            code: room.code,
            name: room.name,
            hostSessionId: room.hostSessionId,
            mapId: room.state.mapId,
            visibility: room.visibility,
            status: room.state.status,
            settings: room.state.settings as unknown as Record<string, unknown>,
            playerCount: room.state.players.length,
            maxPlayers: room.state.settings.maxPlayers,
            spectatorCount: Object.values(room.participants).filter((p) => p.role === 'spectator').length,
            stateJson: room.state as unknown as Record<string, unknown>,
            stateVersion: room.state.version,
            lastActivityAt: new Date(room.lastActivityAt),
          })
          .onConflictDoUpdate({
            target: rooms.code,
            set: {
              name: room.name,
              mapId: room.state.mapId,
              visibility: room.visibility,
              status: room.state.status,
              settings: room.state.settings as unknown as Record<string, unknown>,
              playerCount: room.state.players.length,
              maxPlayers: room.state.settings.maxPlayers,
              spectatorCount: Object.values(room.participants).filter((p) => p.role === 'spectator').length,
              stateJson: room.state as unknown as Record<string, unknown>,
              stateVersion: room.state.version,
              lastActivityAt: new Date(room.lastActivityAt),
            },
          });
      } catch (err) {
        console.error('[store.saveRoom] DB write failed:', err);
      }
    }
  },

  async getRoom(code: string): Promise<StoredRoom | null> {
    const normalized = code.toUpperCase();
    const mem = getMem();
    const cached = mem.rooms.get(normalized);
    if (cached) return cached;

    const redis = getRedis();
    if (redis) {
      try {
        const r = await redis.get<StoredRoom>(`room:${normalized}`);
        if (r) {
          mem.rooms.set(normalized, r);
          return r;
        }
      } catch (err) {
        console.error('[store.getRoom] Redis read failed:', err);
      }
    }
    return null;
  },

  async listPublicRooms(): Promise<StoredRoom[]> {
    const mem = getMem();
    return [...mem.rooms.values()]
      .filter((r) => r.visibility === 'public' && r.state.status !== 'finished')
      .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
      .slice(0, 40);
  },

  async recordCompletedMatch(room: StoredRoom): Promise<StoredMatchRecord> {
    const state = room.state;
    const matchId = crypto.randomUUID();
    const ranked = [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1;
      if (b.id === state.winnerId) return 1;
      if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
      return calculateNetWorth(state, b) - calculateNetWorth(state, a);
    });

    const tileRentTotals: Record<string, number> = {};
    for (const [k, prop] of Object.entries(state.properties)) {
      if (prop.totalRentEarned > 0) tileRentTotals[k] = prop.totalRentEarned;
    }

    const record: StoredMatchRecord = {
      id: matchId,
      roomCode: room.code,
      mapId: state.mapId,
      mode: state.settings.mode,
      winnerPlayerId: state.winnerId,
      winnerName: state.players.find((p) => p.id === state.winnerId)?.name ?? null,
      totalRounds: state.round,
      durationSeconds: Math.max(
        1,
        Math.round(((state.endedAt ?? Date.now()) - (state.startedAt ?? Date.now())) / 1000),
      ),
      startedAt: state.startedAt ?? Date.now(),
      endedAt: state.endedAt ?? Date.now(),
      players: ranked.map((p, idx) => {
        const part = Object.values(room.participants).find((pt) => pt.playerId === p.id);
        return {
          playerId: p.id,
          playerName: p.name,
          userId: part?.userId ?? null,
          isBot: p.isBot,
          botArchetype: p.botArchetype,
          tycoonId: p.tycoonId,
          finalRank: idx + 1,
          finalCash: p.cash,
          finalNetWorth: calculateNetWorth(state, p),
          propertiesOwned: Object.values(state.properties).filter((pr) => pr.ownerId === p.id).length,
          housesBuilt: p.stats.housesBuilt,
          hotelsBuilt: p.stats.hotelsBuilt,
          rentCollected: p.stats.rentCollected,
          rentPaid: p.stats.rentPaid,
          tradesCompleted: p.stats.tradesCompleted,
          auctionsWon: p.stats.auctionsWon,
          jailVisits: p.stats.jailVisits,
          bankruptAtRound: p.stats.bankruptAtRound,
          awards: p.stats.awards,
        };
      }),
      snapshots: state.snapshots,
      tileRentTotals,
    };

    const mem = getMem();
    mem.matches.set(matchId, record);

    // Update registered user stats/ELO
    for (const mp of record.players) {
      if (!mp.userId) continue;
      const u = await this.getUserById(mp.userId);
      if (u) {
        u.gamesPlayed += 1;
        if (mp.finalRank === 1) {
          u.gamesWon += 1;
          u.eloRating += 24;
        } else {
          u.eloRating = Math.max(800, u.eloRating - 10);
        }
        u.totalNetWorthEarned += mp.finalNetWorth;
        await this.saveUser(u);
      }
    }

    if (isDatabaseConfigured()) {
      try {
        const db = getDb();
        await db.insert(matches).values({
          id: record.id,
          roomCode: record.roomCode,
          mapId: record.mapId,
          mode: record.mode,
          settings: state.settings as unknown as Record<string, unknown>,
          winnerPlayerId: record.winnerPlayerId,
          winnerName: record.winnerName,
          totalRounds: record.totalRounds,
          durationSeconds: record.durationSeconds,
          startedAt: new Date(record.startedAt),
          endedAt: new Date(record.endedAt),
        });
        if (record.players.length > 0) {
          await db.insert(matchPlayers).values(
            record.players.map((p) => ({
              matchId: record.id,
              userId: p.userId,
              playerId: p.playerId,
              playerName: p.playerName,
              isBot: p.isBot,
              botArchetype: p.botArchetype ?? null,
              tycoonId: p.tycoonId,
              finalRank: p.finalRank,
              finalCash: p.finalCash,
              finalNetWorth: p.finalNetWorth,
              propertiesOwned: p.propertiesOwned,
              housesBuilt: p.housesBuilt,
              hotelsBuilt: p.hotelsBuilt,
              rentCollected: p.rentCollected,
              rentPaid: p.rentPaid,
              tradesCompleted: p.tradesCompleted,
              auctionsWon: p.auctionsWon,
              jailVisits: p.jailVisits,
              bankruptAtRound: p.bankruptAtRound,
              awards: p.awards,
            })),
          );
        }
        if (record.snapshots.length > 0) {
          await db.insert(matchSnapshots).values(
            record.snapshots.map((s) => ({
              matchId: record.id,
              round: s.round,
              playerNetWorths: s.playerNetWorths,
              tileRentTotals: s.tileRentTotals,
              globalEventId: s.globalEventId,
            })),
          );
        }
      } catch (err) {
        console.error('[store.recordCompletedMatch] DB write failed:', err);
      }
    }

    return record;
  },

  async listRecentMatches(limit = 20): Promise<StoredMatchRecord[]> {
    const mem = getMem();
    return [...mem.matches.values()].sort((a, b) => b.endedAt - a.endedAt).slice(0, limit);
  },

  async getMatchById(id: string): Promise<StoredMatchRecord | null> {
    const mem = getMem();
    return mem.matches.get(id) ?? null;
  },
};
