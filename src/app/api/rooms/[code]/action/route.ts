import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, roomActor } from '@/server/room-actor';
import type { GameAction } from '@/engine/types';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => null);
    if (!body || typeof body.type !== 'string') {
      return NextResponse.json({ error: 'Invalid action payload' }, { status: 400 });
    }

    const res = await roomActor.dispatchAction(code, session.sessionId, body as Omit<GameAction, 'playerId'>);
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Action rejected' }, { status: 400 });
    }

    return NextResponse.json({
      ok: true,
      state: res.room.state,
      roomMeta: buildRoomMeta(res.room),
    });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/action]', err);
    return NextResponse.json({ error: 'Action failed' }, { status: 500 });
  }
}
