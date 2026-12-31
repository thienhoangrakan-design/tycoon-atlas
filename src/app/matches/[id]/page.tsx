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
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f2eee3] p-6 text-center">
        <div className="bauhaus-card max-w-md p-8">
          <p className="font-bold text-[#e3000f]">{error}</p>
          <Link href="/" className="bauhaus-btn mt-4 inline-block bg-[#ffd300] px-4 py-2 text-sm text-[#141414]">
            Về Sảnh chính
          </Link>
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f2eee3] font-mono-num text-sm font-bold text-[#141414]">
        Loading match analytics...
      </div>
    );
  }

  const map = getMapById(match.mapId);
  return (
    <div className="min-h-screen bg-[#f2eee3] p-4 text-[#141414] sm:p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="bauhaus-card p-6">
          <span className="border border-[#141414] bg-[#ffd300] px-2 py-0.5 font-mono-num text-[11px] font-extrabold">
            MONETA · #{match.roomCode}
          </span>
          <h1 className="font-display mt-2 text-2xl font-extrabold text-[#141414]">{map.nameVi}</h1>
          <p className="mt-1 font-mono-num text-xs font-bold text-[#52504a]">
            Winner: <strong className="text-[#e3000f]">{match.winnerName ?? '—'}</strong> · {match.totalRounds} Rounds · {match.durationSeconds}s
          </p>
        </div>

        <div className="bauhaus-card overflow-x-auto p-5">
          <table className="w-full min-w-[560px] text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#141414] font-display text-[11px] uppercase text-[#52504a]">
                <th className="pb-2">#</th>
                <th className="pb-2">Player</th>
                <th className="pb-2 text-right">Net Worth</th>
                <th className="pb-2 text-right">Rent Earned</th>
                <th className="pb-2 text-right">Houses/Hotels</th>
                <th className="pb-2 text-right">Trades</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#141414]/25">
              {match.players.map((p) => (
                <tr key={p.playerId}>
                  <td className="py-2.5 font-mono-num font-extrabold text-[#e3000f]">#{p.finalRank}</td>
                  <td className="py-2.5 font-bold text-[#141414]">{p.playerName}</td>
                  <td className="py-2.5 text-right font-mono-num font-extrabold text-[#146c43]">
                    ${p.finalNetWorth.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-right font-mono-num">${p.rentCollected.toLocaleString()}</td>
                  <td className="py-2.5 text-right font-mono-num">
                    {p.housesBuilt}/{p.hotelsBuilt}
                  </td>
                  <td className="py-2.5 text-right font-mono-num">{p.tradesCompleted}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Link href="/" className="bauhaus-btn inline-block bg-[#141414] px-5 py-2.5 text-sm text-[#faf8f3] hover:bg-[#0057a8]">
          ← Về Sảnh chính
        </Link>
      </div>
    </div>
  );
}
