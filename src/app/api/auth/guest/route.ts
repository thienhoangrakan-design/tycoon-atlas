import { NextResponse } from 'next/server';
import { attachSessionCookie, createGuestSession, getSessionFromCookies } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const existing = await getSessionFromCookies();
    if (existing) {
      return NextResponse.json({ session: existing });
    }
    const body = await req.json().catch(() => ({}));
    const { info, rawToken } = await createGuestSession(
      typeof body?.displayName === 'string' ? body.displayName : undefined,
    );
    await attachSessionCookie(rawToken);
    return NextResponse.json({ session: info });
  } catch (err) {
    console.error('[POST /api/auth/guest]', err);
    return NextResponse.json({ error: 'Failed to create guest session' }, { status: 500 });
  }
}
