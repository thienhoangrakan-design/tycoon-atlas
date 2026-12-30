import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, roomActor } from '@/server/room-actor';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (typeof body?.targetPlayerId !== 'string') {
      return NextResponse.json({ error: 'Missing targetPlayerId' }, { status: 400 });
    }
    const res = await roomActor.voteKick(code, session.sessionId, body.targetPlayerId);
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Kick failed' }, { status: 400 });
    }
    return NextResponse.json({ state: res.room.state, roomMeta: buildRoomMeta(res.room) });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/kick]', err);
    return NextResponse.json({ error: 'Kick failed' }, { status: 500 });
  }
}
