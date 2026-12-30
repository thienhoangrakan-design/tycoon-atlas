'use client';

import React from 'react';
import Link from 'next/link';
import { Award, Crown, RotateCcw, TrendingUp } from 'lucide-react';
import { getMapById } from '@/data/maps';
import { getTycoonById } from '@/data/tycoons';
import { calculateNetWorth } from '@/engine/rules';
import type { GameState } from '@/engine/types';

interface PostGameViewProps {
  state: GameState;
  isVi: boolean;
  onPlayAgain?: () => void;
}

const AWARD_LABELS: Record<string, { vi: string; en: string }> = {
  landlord_king: { vi: '👑 Chúa Đất Thu Tô', en: '👑 Rent Sovereign' },
  master_builder: { vi: '🏗 Kiến Trúc Sư Đại Tài', en: '🏗 Master Builder' },
  deal_maker: { vi: '🤝 Bậc Thầy Đàm Phán', en: '🤝 Deal Maker' },
  auction_shark: { vi: '🔨 Cá Mập Đấu Giá', en: '🔨 Auction Shark' },
  frequent_inmate: { vi: '⛓ Khách Quen Nhà Tù', en: '⛓ Frequent Inmate' },
};

export function PostGameView({ state, isVi, onPlayAgain }: PostGameViewProps) {
  const map = getMapById(state.mapId);
  const ranked = [...state.players].sort((a, b) => {
    if (a.id === state.winnerId) return -1;
    if (b.id === state.winnerId) return 1;
    if (a.bankrupt !== b.bankrupt) return a.bankrupt ? 1 : -1;
    return calculateNetWorth(state, b) - calculateNetWorth(state, a);
  });

  const winner = ranked[0];
  const topTiles = Object.values(state.properties)
    .filter((p) => p.totalRentEarned > 0)
    .sort((a, b) => b.totalRentEarned - a.totalRentEarned)
    .slice(0, 6);
  const maxTileRent = topTiles[0]?.totalRentEarned ?? 1;

  // Build SVG Net Worth chart geometry
  const snaps = state.snapshots.length > 0 ? state.snapshots : [{ round: 1, playerNetWorths: Object.fromEntries(state.players.map((p) => [p.id, calculateNetWorth(state, p)])), tileRentTotals: {}, globalEventId: null, at: Date.now() }];
  const maxWorth = Math.max(
    500,
    ...snaps.flatMap((s) => Object.values(s.playerNetWorths)),
  );
  const chartW = 680;
  const chartH = 220;
  const padX = 36;
  const padY = 20;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="rounded-3xl border border-amber-500/40 bg-gradient-to-r from-amber-500/15 via-slate-900 to-emerald-500/10 p-8 text-center">
        <Crown className="mx-auto h-12 w-12 text-amber-400" />
        <p className="mt-2 text-xs font-bold uppercase tracking-[0.25em] text-amber-400">
          {isVi ? 'Tổng kết ván đấu' : 'Match Complete'} • {isVi ? map.nameVi : map.nameEn}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-white md:text-4xl">
          {winner ? `${winner.name} ${isVi ? 'Chiến Thắng!' : 'Wins!'}` : isVi ? 'Ván đấu kết thúc' : 'Game Over'}
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          {isVi ? 'Tổng số vòng' : 'Total Rounds'}: {state.round} • {isVi ? 'Tài sản ròng cao nhất' : 'Winning Net Worth'}: ${winner ? calculateNetWorth(state, winner).toLocaleString() : 0}
        </p>
        <div className="mt-5 flex justify-center gap-3">
          {onPlayAgain && (
            <button onClick={onPlayAgain} className="flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400">
              <RotateCcw className="h-4 w-4" /> {isVi ? 'Chơi lại' : 'Play Again'}
            </button>
          )}
          <Link href="/" className="rounded-xl border border-slate-600 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
            {isVi ? 'Về Sảnh chính' : 'Back to Lobby'}
          </Link>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5 lg:col-span-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <TrendingUp className="h-4 w-4 text-emerald-400" />
            {isVi ? 'Biến động Tài sản ròng theo vòng' : 'Net Worth Over Rounds'}
          </h3>
          <svg viewBox={`0 0 ${chartW} ${chartH}`} className="mt-4 h-56 w-full">
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = padY + (1 - t) * (chartH - padY * 2);
              return (
                <g key={t}>
                  <line x1={padX} y1={y} x2={chartW - 12} y2={y} stroke="#1e293b" strokeDasharray="4 4" />
                  <text x={2} y={y + 4} fill="#64748b" fontSize="10">
                    ${Math.round(maxWorth * t)}
                  </text>
                </g>
              );
            })}
            {state.players.map((p) => {
              const points = snaps
                .map((s, idx) => {
                  const x =
                    snaps.length === 1
                      ? chartW / 2
                      : padX + (idx / (snaps.length - 1)) * (chartW - padX - 18);
                  const val = s.playerNetWorths[p.id] ?? 0;
                  const y = padY + (1 - val / maxWorth) * (chartH - padY * 2);
                  return `${x},${y}`;
                })
                .join(' ');
              return (
                <polyline
                  key={p.id}
                  fill="none"
                  stroke={p.cosmetics.tokenColor}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={points}
                />
              );
            })}
          </svg>
          <div className="mt-2 flex flex-wrap gap-3 text-xs">
            {state.players.map((p) => (
              <span key={p.id} className="flex items-center gap-1.5 text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.cosmetics.tokenColor }} />
                {p.name}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <Award className="h-4 w-4 text-amber-400" />
            {isVi ? 'Ô đất sinh lời nhất' : 'Most Profitable Tiles'}
          </h3>
          <div className="mt-4 space-y-3">
            {topTiles.length === 0 ? (
              <p className="text-xs text-slate-400">{isVi ? 'Chưa phát sinh tiền thuê.' : 'No rent collected.'}</p>
            ) : (
              topTiles.map((pt) => {
                const t = map.tiles[pt.tileIndex];
                const pct = Math.max(8, (pt.totalRentEarned / maxTileRent) * 100);
                return (
                  <div key={pt.tileIndex}>
                    <div className="flex justify-between text-xs">
                      <span className="truncate font-medium text-slate-200">{isVi ? t.nameVi ?? t.name : t.name}</span>
                      <span className="font-bold text-emerald-400">${pt.totalRentEarned.toLocaleString()}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: t.groupColor ?? '#10b981' }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Rankings Ledger */}
      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="pb-2">#</th>
              <th className="pb-2">{isVi ? 'Người chơi' : 'Player'}</th>
              <th className="pb-2">{isVi ? 'Ông trùm' : 'Tycoon'}</th>
              <th className="pb-2 text-right">{isVi ? 'Tài sản ròng' : 'Net Worth'}</th>
              <th className="pb-2 text-right">{isVi ? 'Thuê thu' : 'Rent +'}</th>
              <th className="pb-2 text-right">{isVi ? 'Nhà/KS' : 'H/HT'}</th>
              <th className="pb-2 text-right">{isVi ? 'Giao dịch' : 'Trades'}</th>
              <th className="pb-2">{isVi ? 'Danh hiệu' : 'Awards'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {ranked.map((p, idx) => {
              const tyc = getTycoonById(p.tycoonId);
              return (
                <tr key={p.id} className="text-slate-200">
                  <td className="py-3 font-bold text-amber-400">#{idx + 1}</td>
                  <td className="py-3">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.cosmetics.tokenColor }} />
                      {p.name}
                    </span>
                  </td>
                  <td className="py-3 text-slate-400">{tyc ? (isVi ? tyc.nameVi : tyc.name) : '—'}</td>
                  <td className="py-3 text-right font-bold text-white">${calculateNetWorth(state, p).toLocaleString()}</td>
                  <td className="py-3 text-right text-emerald-400">${p.stats.rentCollected.toLocaleString()}</td>
                  <td className="py-3 text-right">{p.stats.housesBuilt}/{p.stats.hotelsBuilt}</td>
                  <td className="py-3 text-right">{p.stats.tradesCompleted}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1">
                      {p.stats.awards.map((a) => (
                        <span key={a} className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          {AWARD_LABELS[a]?.[isVi ? 'vi' : 'en'] ?? a}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
