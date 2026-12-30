import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie, generateOpaqueToken, hashToken, verifyPassword } from '@/lib/auth';
import { store } from '@/server/store';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Email hoặc mật khẩu không hợp lệ' }, { status: 400 });
    }
    const user = await store.getUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      return NextResponse.json({ error: 'Sai email hoặc mật khẩu' }, { status: 401 });
    }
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
    console.error('[POST /api/auth/login]', err);
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
