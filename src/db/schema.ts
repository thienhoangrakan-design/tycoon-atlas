import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
  serial,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface UserPreferences {
  locale: 'vi' | 'en-US' | 'en-GB' | 'fr' | 'it' | 'es' | 'zh' | 'ja' | 'ko';
  sfxVolume: number;
  musicVolume: number;
  cameraPreset: 'isometric' | 'follow' | 'topdown' | 'tactical2d';
  reducedMotion?: boolean;
}

export interface PlayerCosmetics {
  tokenModel: 'crown' | 'ship' | 'tower' | 'car' | 'rocket' | 'gem' | 'compass' | 'lion';
  tokenColor: string;
  diceSkin: 'ivory' | 'obsidian' | 'emerald' | 'gold';
  boardTheme: 'classic-marble' | 'obsidian-gold' | 'parchment-atlas' | 'jade-imperial';
  avatarFrame: 'none' | 'bronze' | 'silver' | 'gold';
}

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    username: varchar('username', { length: 64 }).notNull(),
    displayName: varchar('display_name', { length: 80 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    avatarUrl: text('avatar_url'),
    eloRating: integer('elo_rating').notNull().default(1200),
    gamesPlayed: integer('games_played').notNull().default(0),
    gamesWon: integer('games_won').notNull().default(0),
    totalNetWorthEarned: bigint('total_net_worth_earned', { mode: 'number' }).notNull().default(0),
    preferences: jsonb('preferences').$type<UserPreferences>().notNull(),
    cosmetics: jsonb('cosmetics').$type<PlayerCosmetics>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_idx').on(table.email),
    uniqueIndex('users_username_idx').on(table.username),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tokenHash: text('token_hash').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    isGuest: boolean('is_guest').notNull().default(true),
    guestName: varchar('guest_name', { length: 80 }).notNull().default('Guest'),
    guestCosmetics: jsonb('guest_cosmetics').$type<PlayerCosmetics>().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('sessions_token_hash_idx').on(table.tokenHash)],
);

export const rooms = pgTable(
  'rooms',
  {
    code: varchar('code', { length: 8 }).primaryKey(),
    name: varchar('name', { length: 120 }).notNull(),
    hostSessionId: uuid('host_session_id').notNull(),
    mapId: varchar('map_id', { length: 64 }).notNull(),
    visibility: varchar('visibility', { length: 16 }).$type<'public' | 'private'>().notNull().default('public'),
    status: varchar('status', { length: 16 }).$type<'waiting' | 'playing' | 'finished'>().notNull().default('waiting'),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull(),
    playerCount: integer('player_count').notNull().default(0),
    maxPlayers: integer('max_players').notNull().default(6),
    spectatorCount: integer('spectator_count').notNull().default(0),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>().notNull(),
    stateVersion: integer('state_version').notNull().default(0),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('rooms_visibility_status_idx').on(table.visibility, table.status),
    index('rooms_last_activity_idx').on(table.lastActivityAt),
  ],
);

export const roomParticipants = pgTable(
  'room_participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomCode: varchar('room_code', { length: 8 })
      .notNull()
      .references(() => rooms.code, { onDelete: 'cascade' }),
    sessionId: uuid('session_id').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    playerId: varchar('player_id', { length: 64 }).notNull(),
    role: varchar('role', { length: 16 }).$type<'player' | 'spectator' | 'bot'>().notNull().default('player'),
    seatIndex: integer('seat_index'),
    tycoonId: varchar('tycoon_id', { length: 64 }),
    isConnected: boolean('is_connected').notNull().default(true),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    reconnectTokenHash: text('reconnect_token_hash'),
    voteKickVoters: jsonb('vote_kick_voters').$type<string[]>().notNull().default([]),
    joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('room_participants_room_idx').on(table.roomCode),
    index('room_participants_session_idx').on(table.sessionId),
  ],
);

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomCode: varchar('room_code', { length: 8 }).notNull(),
    mapId: varchar('map_id', { length: 64 }).notNull(),
    mode: varchar('mode', { length: 16 }).$type<'classic' | 'speed' | 'card'>().notNull(),
    settings: jsonb('settings').$type<Record<string, unknown>>().notNull(),
    winnerPlayerId: varchar('winner_player_id', { length: 64 }),
    winnerUserId: uuid('winner_user_id').references(() => users.id, { onDelete: 'set null' }),
    winnerName: varchar('winner_name', { length: 80 }),
    totalRounds: integer('total_rounds').notNull().default(0),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('matches_ended_at_idx').on(table.endedAt)],
);

export const matchPlayers = pgTable(
  'match_players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    playerId: varchar('player_id', { length: 64 }).notNull(),
    playerName: varchar('player_name', { length: 80 }).notNull(),
    isBot: boolean('is_bot').notNull().default(false),
    botArchetype: varchar('bot_archetype', { length: 32 }),
    tycoonId: varchar('tycoon_id', { length: 64 }),
    finalRank: integer('final_rank').notNull(),
    finalCash: integer('final_cash').notNull().default(0),
    finalNetWorth: integer('final_net_worth').notNull().default(0),
    propertiesOwned: integer('properties_owned').notNull().default(0),
    housesBuilt: integer('houses_built').notNull().default(0),
    hotelsBuilt: integer('hotels_built').notNull().default(0),
    rentCollected: integer('rent_collected').notNull().default(0),
    rentPaid: integer('rent_paid').notNull().default(0),
    tradesCompleted: integer('trades_completed').notNull().default(0),
    auctionsWon: integer('auctions_won').notNull().default(0),
    jailVisits: integer('jail_visits').notNull().default(0),
    bankruptAtRound: integer('bankrupt_at_round'),
    awards: jsonb('awards').$type<string[]>().notNull().default([]),
  },
  (table) => [index('match_players_match_idx').on(table.matchId)],
);

export const matchSnapshots = pgTable(
  'match_snapshots',
  {
    id: serial('id').primaryKey(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    round: integer('round').notNull(),
    playerNetWorths: jsonb('player_net_worths').$type<Record<string, number>>().notNull(),
    tileRentTotals: jsonb('tile_rent_totals').$type<Record<string, number>>().notNull(),
    globalEventId: varchar('global_event_id', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('match_snapshots_match_idx').on(table.matchId)],
);

export const matchEvents = pgTable(
  'match_events',
  {
    id: serial('id').primaryKey(),
    matchId: uuid('match_id')
      .notNull()
      .references(() => matches.id, { onDelete: 'cascade' }),
    seq: integer('seq').notNull(),
    type: varchar('type', { length: 48 }).notNull(),
    actorId: varchar('actor_id', { length: 64 }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('match_events_match_seq_idx').on(table.matchId, table.seq)],
);
