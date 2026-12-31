import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, roomActor } from '@/server/room-actor';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const res = await roomActor.updateLobby({
      code,
      sessionId: session.sessionId,
      settings: body?.settings,
      mapId: typeof body?.mapId === 'string' ? body.mapId : undefined,
      visibility: body?.visibility === 'private' || body?.visibility === 'public' ? body.visibility : undefined,
      tycoonId: body?.tycoonId === null || typeof body?.tycoonId === 'string' ? body.tycoonId : undefined,
      swapTeamPlayerId: typeof body?.swapTeamPlayerId === 'string' ? body.swapTeamPlayerId : undefined,
    });
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Failed to update room' }, { status: 400 });
    }
    return NextResponse.json({ state: res.room.state, roomMeta: buildRoomMeta(res.room) });
  } catch (err) {
    console.error('[PATCH /api/rooms/[code]/settings]', err);
    return NextResponse.json({ error: 'Update settings failed' }, { status: 500 });
  }
}
