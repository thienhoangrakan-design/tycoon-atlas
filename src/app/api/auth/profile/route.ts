import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { z } from 'zod';
import { hashToken, SESSION_COOKIE_NAME } from '@/lib/auth';
import { store } from '@/server/store';

const profileSchema = z.object({
  displayName: z.string().min(2).max(32).optional(),
  cosmetics: z
    .object({
      tokenModel: z.enum(['crown', 'ship', 'tower', 'car', 'rocket', 'gem', 'compass', 'lion']).optional(),
      tokenColor: z.string().max(20).optional(),
      diceSkin: z.enum(['ivory', 'obsidian', 'emerald', 'gold']).optional(),
      boardTheme: z.enum(['bauhaus-studio', 'classic-marble', 'obsidian-gold', 'parchment-atlas', 'jade-imperial']).optional(),
      avatarFrame: z.enum(['none', 'bronze', 'silver', 'gold']).optional(),
    })
    .optional(),
  preferences: z
    .object({
      locale: z.enum(['vi', 'en-US', 'en-GB', 'fr', 'it', 'es', 'zh', 'ja', 'ko']).optional(),
      sfxVolume: z.number().min(0).max(1).optional(),
      musicVolume: z.number().min(0).max(1).optional(),
      cameraPreset: z.enum(['isometric', 'follow', 'topdown', 'tactical2d']).optional(),
    })
    .optional(),
});

export async function PATCH(req: Request) {
  try {
    const jar = await cookies();
    const rawToken = jar.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const session = await store.getSessionByTokenHash(hashToken(rawToken));
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const parsed = profileSchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: 'Invalid profile update' }, { status: 400 });

    if (session.userId) {
      const user = await store.getUserById(session.userId);
      if (user) {
        if (parsed.data.displayName) user.displayName = parsed.data.displayName.trim();
        if (parsed.data.cosmetics) user.cosmetics = { ...user.cosmetics, ...parsed.data.cosmetics };
        if (parsed.data.preferences) user.preferences = { ...user.preferences, ...parsed.data.preferences };
        await store.saveUser(user);
        return NextResponse.json({
          ok: true,
          displayName: user.displayName,
          cosmetics: user.cosmetics,
          preferences: user.preferences,
        });
      }
    }

    if (parsed.data.displayName) session.guestName = parsed.data.displayName.trim();
    if (parsed.data.cosmetics) session.guestCosmetics = { ...session.guestCosmetics, ...parsed.data.cosmetics };
    await store.saveSession(session);
    return NextResponse.json({
      ok: true,
      displayName: session.guestName,
      cosmetics: session.guestCosmetics,
    });
  } catch (err) {
    console.error('[PATCH /api/auth/profile]', err);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}
