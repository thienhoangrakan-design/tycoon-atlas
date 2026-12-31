import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { buildRoomMeta, getRoomChatHistory, redactStateForViewer } from '@/server/room-actor';
import { store } from '@/server/store';

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const room = await store.getRoom(code);
    if (!room) {
      return NextResponse.json({ error: 'Room not found' }, { status: 404 });
    }
    const session = await getSessionFromCookies();
    const myParticipant = session ? room.participants[session.sessionId] : undefined;

    return NextResponse.json({
      state: redactStateForViewer(room.state, myParticipant?.playerId ?? null),
      roomMeta: buildRoomMeta(room),
      myPlayerId: myParticipant?.playerId ?? null,
      myRole: myParticipant?.role ?? null,
      chat: getRoomChatHistory(code),
    });
  } catch (err) {
    console.error('[GET /api/rooms/[code]/state]', err);
    return NextResponse.json({ error: 'Failed to load room state' }, { status: 500 });
  }
}
