import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, redactStateForViewer, roomActor } from '@/server/room-actor';

export async function POST(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const res = await roomActor.startRoom(code, session.sessionId);
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Unable to start match' }, { status: 400 });
    }
    const myPlayerId = res.room.participants[session.sessionId]?.playerId ?? null;
    return NextResponse.json({
      state: redactStateForViewer(res.room.state, myPlayerId),
      roomMeta: buildRoomMeta(res.room),
    });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/start]', err);
    return NextResponse.json({ error: 'Start game failed' }, { status: 500 });
  }
}
