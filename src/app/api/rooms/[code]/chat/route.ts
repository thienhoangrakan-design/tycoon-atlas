import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/auth';
import { roomActor } from '@/server/room-actor';

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await context.params;
    const session = await getSessionFromCookies();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const text = typeof body?.text === 'string' ? body.text : '';
    const emote = typeof body?.emote === 'string' ? body.emote.slice(0, 12) : undefined;
    if (!text.trim() && !emote) {
      return NextResponse.json({ error: 'Empty message' }, { status: 400 });
    }
    const res = await roomActor.sendChat(code, session.sessionId, text, emote);
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/rooms/[code]/chat]', err);
    return NextResponse.json({ error: 'Chat failed' }, { status: 500 });
  }
}
