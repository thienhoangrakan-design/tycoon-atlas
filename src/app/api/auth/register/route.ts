import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { DEFAULT_COSMETICS } from '@/data/cosmetics';
import {
  attachSessionCookie,
  DEFAULT_PREFERENCES,
  generateOpaqueToken,
  hashPassword,
  hashToken,
} from '@/lib/auth';
import { store } from '@/server/store';

const registerSchema = z.object({
  email: z.string().email().max(255),
  username: z.string().min(3).max(32).regex(/^[a-zA-Z0-9_-]+$/),
  displayName: z.string().min(2).max(40),
  password: z.string().min(6).max(128),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Dữ liệu đăng ký không hợp lệ' }, { status: 400 });
    }
    const existing = await store.getUserByEmail(parsed.data.email);
    if (existing) {
      return NextResponse.json({ error: 'Email này đã được đăng ký' }, { status: 409 });
    }

    const user = {
      id: crypto.randomUUID(),
      email: parsed.data.email.toLowerCase(),
      username: parsed.data.username,
      displayName: parsed.data.displayName.trim(),
      passwordHash: hashPassword(parsed.data.password),
      eloRating: 1200,
      gamesPlayed: 0,
      gamesWon: 0,
      totalNetWorthEarned: 0,
      preferences: { ...DEFAULT_PREFERENCES },
      cosmetics: { ...DEFAULT_COSMETICS },
      createdAt: Date.now(),
    };
    await store.saveUser(user);

    const rawToken = generateOpaqueToken();
    await store.saveSession({
      id: crypto.randomUUID(),
      tokenHash: hashToken(rawToken),
      userId: user.id,
      isGuest: false,
      guestName: user.displayName,
      guestCosmetics: user.cosmetics,
      expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 30,
      createdAt: Date.now(),
    });
    await attachSessionCookie(rawToken);

    return NextResponse.json({
      session: {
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
      },
    });
  } catch (err) {
    console.error('[POST /api/auth/register]', err);
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
