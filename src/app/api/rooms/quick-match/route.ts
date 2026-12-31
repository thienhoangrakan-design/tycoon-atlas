import { NextResponse } from 'next/server';
import { attachSessionCookie, createGuestSession, getSessionFromCookies } from '@/lib/auth';
import { roomActor } from '@/server/room-actor';
import { store } from '@/server/store';

export async function POST() {
  try {
    let session = await getSessionFromCookies();
    if (!session) {
      const created = await createGuestSession();
      session = created.info;
      await attachSessionCookie(created.rawToken);
    }

    const publicRooms = await store.listPublicRooms();
    const open = publicRooms.find(
      (r) => r.state.status === 'waiting' && r.state.players.length < r.state.settings.maxPlayers,
    );

    if (open) {
      const joined = await roomActor.joinRoom({ code: open.code, session });
      if (joined.ok && joined.room) {
        return NextResponse.json({
          code: joined.room.code,
          playerId: joined.playerId,
          reconnectToken: joined.reconnectToken,
          joinedExisting: true,
        });
      }
    }

    const { room, playerId, reconnectToken } = await roomActor.createRoom({
      host: session,
      name: `Moneta Match #${Math.floor(100 + Math.random() * 900)}`,
      mapId: 'vietnam',
      visibility: 'public',
      addBots: 2,
      settings: { mode: 'classic', cardMode: false, speedInitialTiles: 0, maxRounds: 0 },
    });

    return NextResponse.json({
      code: room.code,
      playerId,
      reconnectToken,
      joinedExisting: false,
    });
  } catch (err) {
    console.error('[POST /api/rooms/quick-match]', err);
    return NextResponse.json({ error: 'Quick match failed' }, { status: 500 });
  }
}
