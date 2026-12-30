'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getMapById } from '@/data/maps';
import type { StoredMatchRecord } from '@/server/store';

export default function MatchReportPage() {
  const params = useParams<{ id: string }>();
  const [match, setMatch] = useState<StoredMatchRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch(`/api/matches/${params.id}`);
      const data = await res.json();
      if (!res.ok) setError(data.error ?? 'Match not found');
      else setMatch(data.match);
    })();
  }, [params.id]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#070b14] text-center">
        <p className="text-red-400">{error}</p>
        <Link href="/" className="mt-4 rounded-xl bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950">
          Về Sảnh chính
        </Link>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#070b14] text-slate-400">
        Loading match analytics...
      </div>
    );
  }

  const map = getMapById(match.mapId);
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="rounded-2xl border border-amber-500/40 bg-slate-900 p-6">
        <h1 className="text-2xl font-extrabold text-white">{map.nameVi} — Match #{match.roomCode}</h1>
        <p className="mt-1 text-xs text-slate-400">
          Winner: <strong className="text-amber-400">{match.winnerName ?? '—'}</strong> • {match.totalRounds} Rounds • {match.durationSeconds}s
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="pb-2">#</th>
              <th className="pb-2">Player</th>
              <th className="pb-2 text-right">Net Worth</th>
              <th className="pb-2 text-right">Rent Earned</th>
              <th className="pb-2 text-right">Houses/Hotels</th>
              <th className="pb-2 text-right">Trades</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {match.players.map((p) => (
              <tr key={p.playerId}>
                <td className="py-2.5 font-bold text-amber-400">#{p.finalRank}</td>
                <td className="py-2.5 font-semibold text-white">{p.playerName}</td>
                <td className="py-2.5 text-right font-bold text-emerald-400">${p.finalNetWorth.toLocaleString()}</td>
                <td className="py-2.5 text-right text-slate-300">${p.rentCollected.toLocaleString()}</td>
                <td className="py-2.5 text-right text-slate-300">{p.housesBuilt}/{p.hotelsBuilt}</td>
                <td className="py-2.5 text-right text-slate-300">{p.tradesCompleted}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Link href="/" className="inline-block rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950">
        ← Về Sảnh chính
      </Link>
    </div>
  );
}
