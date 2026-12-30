import { NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie, createGuestSession, getSessionFromCookies } from '@/lib/auth';
import { roomActor } from '@/server/room-actor';
import { store } from '@/server/store';

export async function GET() {
  try {
    const rooms = await store.listPublicRooms();
    return NextResponse.json({
      rooms: rooms.map((r) => ({
        code: r.code,
        name: r.name,
        mapId: r.state.mapId,
        mode: r.state.settings.mode,
        status: r.state.status,
        playerCount: r.state.players.length,
        maxPlayers: r.state.settings.maxPlayers,
        spectatorCount: Object.values(r.participants).filter((p) => p.role === 'spectator').length,
        cardMode: r.state.settings.cardMode,
        lastActivityAt: r.lastActivityAt,
      })),
    });
  } catch (err) {
    console.error('[GET /api/rooms]', err);
    return NextResponse.json({ error: 'Failed to list rooms' }, { status: 500 });
  }
}

const createSchema = z.object({
  name: z.string().max(60).optional(),
  mapId: z.string().default('global-powers'),
  visibility: z.enum(['public', 'private']).default('public'),
  addBots: z.number().int().min(0).max(5).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: Request) {
  try {
    let session = await getSessionFromCookies();
    if (!session) {
      const created = await createGuestSession();
      session = created.info;
      await attachSessionCookie(created.rawToken);
    }

    const parsed = createSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid room configuration' }, { status: 400 });
    }

    const { room, playerId, reconnectToken } = await roomActor.createRoom({
      host: session,
      name: parsed.data.name,
      mapId: parsed.data.mapId,
      visibility: parsed.data.visibility,
      settings: parsed.data.settings as Record<string, never>,
      addBots: parsed.data.addBots,
    });

    return NextResponse.json({
      code: room.code,
      playerId,
      reconnectToken,
      state: room.state,
    });
  } catch (err) {
    console.error('[POST /api/rooms]', err);
    return NextResponse.json({ error: 'Failed to create room' }, { status: 500 });
  }
}
