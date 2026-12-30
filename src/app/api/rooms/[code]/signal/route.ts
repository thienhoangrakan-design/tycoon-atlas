import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { roomActor } from '@/server/room-actor';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (typeof body?.toPlayerId !== 'string' || !body?.signal) {
      return NextResponse.json({ error: 'Invalid signal payload' }, { status: 400 });
    }
    const res = await roomActor.relaySignal(code, session.sessionId, body.toPlayerId, body.signal);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/signal]', err);
    return NextResponse.json({ error: 'Signal relay failed' }, { status: 500 });
  }
}
