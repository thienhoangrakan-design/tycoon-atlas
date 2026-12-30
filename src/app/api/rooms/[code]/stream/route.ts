import { buildRoomMeta, subscribeToRoom, type RoomStreamEvent } from '@/server/room-actor';
import { store } from '@/server/store';

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const room = await store.getRoom(code);
  if (!room) {
    return new Response(JSON.stringify({ error: 'Room not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const encoder = new TextEncoder();
  const sinceVersion = Number(new URL(req.url).searchParams.get('sinceVersion') ?? -1);

  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (evt: RoomStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(evt)}\n\n`));
        } catch {
          closed = true;
        }
      };

      // Send catch-up snapshot if client version lags
      if (room.state.version > sinceVersion) {
        send({
          type: 'state',
          version: room.state.version,
          state: room.state,
          roomMeta: buildRoomMeta(room),
        });
      }

      const unsub = subscribeToRoom(code, send);
      const heartbeat = setInterval(() => {
        send({ type: 'heartbeat', at: Date.now() });
      }, 15_000);

      // Recycle cleanly before Vercel Hobby 300s duration limit
      const recycle = setTimeout(() => {
        send({ type: 'recycle', reason: 'duration_limit' });
        cleanup();
        try {
          controller.close();
        } catch {
          // already closed
        }
      }, 240_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(recycle);
        unsub();
      };

      req.signal.addEventListener('abort', () => {
        cleanup();
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
