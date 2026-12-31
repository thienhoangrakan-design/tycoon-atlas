import { NextResponse } from 'next/server';
import { attachSessionCookie, createGuestSession, getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, getRoomChatHistory, redactStateForViewer, roomActor } from '@/server/room-actor';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    let session = await getSessionFromCookies();
    if (!session) {
      const created = await createGuestSession();
      session = created.info;
      await attachSessionCookie(created.rawToken);
    }

    const body = await req.json().catch(() => ({}));
    const res = await roomActor.joinRoom({
      code,
      session,
      asSpectator: Boolean(body?.asSpectator),
      reconnectToken: typeof body?.reconnectToken === 'string' ? body.reconnectToken : undefined,
    });
    if (!res.ok || !res.room) {
      return NextResponse.json({ error: res.error ?? 'Unable to join room' }, { status: 404 });
    }

    return NextResponse.json({
      playerId: res.playerId,
      reconnectToken: res.reconnectToken,
      state: redactStateForViewer(res.room.state, res.playerId ?? null),
      roomMeta: buildRoomMeta(res.room),
      chat: getRoomChatHistory(code),
    });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/join]', err);
    return NextResponse.json({ error: 'Join room failed' }, { status: 500 });
  }
}
