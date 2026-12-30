import crypto from 'crypto';
import { cookies } from 'next/headers';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import type { PlayerCosmetics, UserPreferences } from '@/db/schema';
import { store, type StoredSession, type StoredUser } from '@/server/store';

export const SESSION_COOKIE_NAME = 'ta_session';

export const DEFAULT_PREFERENCES: UserPreferences = {
  locale: 'vi',
  sfxVolume: 0.7,
  musicVolume: 0.3,
  cameraPreset: 'isometric',
};

export function hashToken(raw: string): string {
  const salt = process.env.SESSION_SECRET ?? 'tycoon-atlas-dev-salt';
  return crypto.createHmac('sha256', salt).update(raw).digest('hex');
}

export function generateOpaqueToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export interface SessionInfo {
  sessionId: string;
  isGuest: boolean;
  userId: string | null;
  displayName: string;
  email: string | null;
  username: string | null;
  eloRating: number;
  gamesPlayed: number;
  gamesWon: number;
  cosmetics: PlayerCosmetics;
  preferences: UserPreferences;
}

function toSessionInfo(session: StoredSession, user: StoredUser | null): SessionInfo {
  if (user) {
    return {
      sessionId: session.id,
      isGuest: false,
      userId: user.id,
      displayName: user.displayName,
      email: user.email,
      username: user.username,
      eloRating: user.eloRating,
      gamesPlayed: user.gamesPlayed,
      gamesWon: user.gamesWon,
      cosmetics: user.cosmetics,
      preferences: user.preferences,
    };
  }
  return {
    sessionId: session.id,
    isGuest: true,
    userId: null,
    displayName: session.guestName,
    email: null,
    username: null,
    eloRating: 1200,
    gamesPlayed: 0,
    gamesWon: 0,
    cosmetics: session.guestCosmetics,
    preferences: DEFAULT_PREFERENCES,
  };
}

export async function getSessionFromCookies(): Promise<SessionInfo | null> {
  const jar = await cookies();
  const rawToken = jar.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const session = await store.getSessionByTokenHash(tokenHash);
  if (!session) return null;
  if (session.expiresAt < Date.now()) return null;
  const user = session.userId ? await store.getUserById(session.userId) : null;
  return toSessionInfo(session, user);
}

export async function createGuestSession(displayName?: string): Promise<{
  info: SessionInfo;
  rawToken: string;
}> {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const safeName = (displayName ?? '').trim().slice(0, 32) || `Tycoon-${Math.floor(1000 + Math.random() * 9000)}`;
  const session: StoredSession = {
    id: crypto.randomUUID(),
    tokenHash,
    userId: null,
    isGuest: true,
    guestName: safeName,
    guestCosmetics: { ...DEFAULT_COSMETICS },
    expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 30,
    createdAt: Date.now(),
  };
  await store.saveSession(session);
  return { info: toSessionInfo(session, null), rawToken };
}

export async function attachSessionCookie(rawToken: string): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

export function buildPublicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    eloRating: user.eloRating,
    gamesPlayed: user.gamesPlayed,
    gamesWon: user.gamesWon,
    cosmetics: user.cosmetics,
    preferences: user.preferences,
  };
}
