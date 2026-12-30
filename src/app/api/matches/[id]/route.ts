import { NextResponse } from 'next/server';
import { store } from '@/server/store';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const match = await store.getMatchById(id);
    if (!match) {
      return NextResponse.json({ error: 'Match not found' }, { status: 404 });
    }
    return NextResponse.json({ match });
  } catch (err) {
    console.error('[GET /api/matches/[id]]', err);
    return NextResponse.json({ error: 'Failed to load match' }, { status: 500 });
  }
}
