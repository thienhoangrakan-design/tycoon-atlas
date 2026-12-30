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
    const res = await roomActor.manageBot({
      code,
      sessionId: session.sessionId,
      op: body?.op === 'remove' ? 'remove' : 'add',
      archetype: body?.archetype,
      botPlayerId: typeof body?.botPlayerId === 'string' ? body.botPlayerId : undefined,
      tycoonId: body?.tycoonId,
    });
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Bot operation failed' }, { status: 400 });
    }
    return NextResponse.json({ state: res.room.state, roomMeta: buildRoomMeta(res.room) });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/bot]', err);
    return NextResponse.json({ error: 'Bot management failed' }, { status: 500 });
  }
}
