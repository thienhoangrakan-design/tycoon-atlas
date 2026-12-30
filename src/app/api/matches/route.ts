import { NextResponse } from 'next/server';
import { store } from '@/server/store';

export async function GET() {
  try {
    const [recentMatches, leaderboard] = await Promise.all([
      store.listRecentMatches(20),
      store.listLeaderboard(20),
    ]);
    return NextResponse.json({
      matches: recentMatches,
      leaderboard: leaderboard.map((u) => ({
        id: u.id,
        displayName: u.displayName,
        username: u.username,
        eloRating: u.eloRating,
        gamesPlayed: u.gamesPlayed,
        gamesWon: u.gamesWon,
        totalNetWorthEarned: u.totalNetWorthEarned,
      })),
    });
  } catch (err) {
    console.error('[GET /api/matches]', err);
    return NextResponse.json({ error: 'Failed to load matches' }, { status: 500 });
  }
}
