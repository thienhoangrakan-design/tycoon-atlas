-- Tycoon Atlas Initial PostgreSQL Schema
-- Compatible with Neon Postgres / Vercel Marketplace Postgres

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL,
  username VARCHAR(64) NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  password_hash TEXT NOT NULL,
  avatar_url TEXT,
  elo_rating INTEGER NOT NULL DEFAULT 1200,
  games_played INTEGER NOT NULL DEFAULT 0,
  games_won INTEGER NOT NULL DEFAULT 0,
  total_net_worth_earned BIGINT NOT NULL DEFAULT 0,
  preferences JSONB NOT NULL,
  cosmetics JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users(email);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_idx ON users(username);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  is_guest BOOLEAN NOT NULL DEFAULT TRUE,
  guest_name VARCHAR(80) NOT NULL DEFAULT 'Guest',
  guest_cosmetics JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS sessions_token_hash_idx ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS rooms (
  code VARCHAR(8) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  host_session_id UUID NOT NULL,
  map_id VARCHAR(64) NOT NULL,
  visibility VARCHAR(16) NOT NULL DEFAULT 'public',
  status VARCHAR(16) NOT NULL DEFAULT 'waiting',
  settings JSONB NOT NULL,
  player_count INTEGER NOT NULL DEFAULT 0,
  max_players INTEGER NOT NULL DEFAULT 6,
  spectator_count INTEGER NOT NULL DEFAULT 0,
  state_json JSONB NOT NULL,
  state_version INTEGER NOT NULL DEFAULT 0,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS rooms_visibility_status_idx ON rooms(visibility, status);
CREATE INDEX IF NOT EXISTS rooms_last_activity_idx ON rooms(last_activity_at);

CREATE TABLE IF NOT EXISTS room_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(8) NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  player_id VARCHAR(64) NOT NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'player',
  seat_index INTEGER,
  tycoon_id VARCHAR(64),
  is_connected BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reconnect_token_hash TEXT,
  vote_kick_voters JSONB NOT NULL DEFAULT '[]'::jsonb,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS room_participants_room_idx ON room_participants(room_code);
CREATE INDEX IF NOT EXISTS room_participants_session_idx ON room_participants(session_id);

CREATE TABLE IF NOT EXISTS matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(8) NOT NULL,
  map_id VARCHAR(64) NOT NULL,
  mode VARCHAR(16) NOT NULL,
  settings JSONB NOT NULL,
  winner_player_id VARCHAR(64),
  winner_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  winner_name VARCHAR(80),
  total_rounds INTEGER NOT NULL DEFAULT 0,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS matches_ended_at_idx ON matches(ended_at);

CREATE TABLE IF NOT EXISTS match_players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  player_id VARCHAR(64) NOT NULL,
  player_name VARCHAR(80) NOT NULL,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  bot_archetype VARCHAR(32),
  tycoon_id VARCHAR(64),
  final_rank INTEGER NOT NULL,
  final_cash INTEGER NOT NULL DEFAULT 0,
  final_net_worth INTEGER NOT NULL DEFAULT 0,
  properties_owned INTEGER NOT NULL DEFAULT 0,
  houses_built INTEGER NOT NULL DEFAULT 0,
  hotels_built INTEGER NOT NULL DEFAULT 0,
  rent_collected INTEGER NOT NULL DEFAULT 0,
  rent_paid INTEGER NOT NULL DEFAULT 0,
  trades_completed INTEGER NOT NULL DEFAULT 0,
  auctions_won INTEGER NOT NULL DEFAULT 0,
  jail_visits INTEGER NOT NULL DEFAULT 0,
  bankrupt_at_round INTEGER,
  awards JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS match_players_match_idx ON match_players(match_id);

CREATE TABLE IF NOT EXISTS match_snapshots (
  id SERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  round INTEGER NOT NULL,
  player_net_worths JSONB NOT NULL,
  tile_rent_totals JSONB NOT NULL,
  global_event_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS match_snapshots_match_idx ON match_snapshots(match_id);

CREATE TABLE IF NOT EXISTS match_events (
  id SERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  type VARCHAR(48) NOT NULL,
  actor_id VARCHAR(64),
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS match_events_match_seq_idx ON match_events(match_id, seq);
