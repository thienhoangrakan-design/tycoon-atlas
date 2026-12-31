'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Award, Crown, Flame, RotateCcw, TrendingUp } from 'lucide-react';
import { getMapById } from '@/data/maps';
import { getTycoonById } from '@/data/tycoons';
import { calculateNetWorth, calculateTeamNetWorth } from '@/engine/rules';
import type { GameState } from '@/engine/types';

interface PostGameViewProps {
  state: GameState;
  isVi: boolean;
  onPlayAgain?: () => void;
}

const AWARD_LABELS: Record<string, { vi: string; en: string; bg: string; fg: string }> = {
  landlord_king: { vi: 'Chúa Đất Thu Tô', en: 'Rent Sovereign', bg: '#ffd300', fg: '#141414' },
  master_builder: { vi: 'Kiến Trúc Sư Đại Tài', en: 'Master Builder', bg: '#0057a8', fg: '#faf8f3' },
  deal_maker: { vi: 'Bậc Thầy Đàm Phán', en: 'Deal Maker', bg: '#146c43', fg: '#faf8f3' },
  auction_shark: { vi: 'Cá Mập Đấu Giá', en: 'Auction Shark', bg: '#e3000f', fg: '#faf8f3' },
  frequent_inmate: { vi: 'Khách Quen Nhà Tù', en: 'Frequent Inmate', bg: '#141414', fg: '#faf8f3' },
  value_investor_title: { vi: 'Nhà Đầu Tư Giá Trị', en: 'Value Investor', bg: '#0057a8', fg: '#faf8f3' },
  momentum_trader: { vi: 'Tay Lướt Sóng', en: 'Momentum Trader', bg: '#e3000f', fg: '#faf8f3' },
  cash_king: { vi: 'Vua Tiền Mặt', en: 'Cash King', bg: '#ffd300', fg: '#141414' },
  leverage_gambler: { vi: 'Tay Chơi Đòn Bẩy', en: 'Leverage Gambler', bg: '#141414', fg: '#ffd300' },
  free_rider: { vi: 'Kẻ Đi Nhờ', en: 'Free Rider', bg: '#e5dfd0', fg: '#141414' },
};

export function PostGameView({ state, isVi, onPlayAgain }: PostGameViewProps) {
  const [chartMode, setChartMode] = useState<'both' | 'net_worth' | 'cash'>('both');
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

  const snaps =
    state.snapshots.length > 0
      ? state.snapshots
      : [
          {
            round: 1,
            playerNetWorths: Object.fromEntries(
              state.players.map((p) => [p.id, calculateNetWorth(state, p)]),
            ),
            playerCash: Object.fromEntries(state.players.map((p) => [p.id, p.cash])),
            inflationIndex: 100,
            tileRentTotals: {},
            globalEventId: null,
            at: Date.now(),
          },
        ];

  const maxMetric = Math.max(
    500,
    ...snaps.flatMap((s) => [
      ...(chartMode !== 'cash' ? Object.values(s.playerNetWorths) : []),
      ...(chartMode !== 'net_worth' ? Object.values(s.playerCash ?? {}) : []),
    ]),
  );

  const inflationValues = snaps.map((s) => s.inflationIndex ?? 100);
  const minInf = Math.max(60, Math.min(...inflationValues) - 10);
  const maxInf = Math.max(120, ...inflationValues) + 10;

  const chartW = 680;
  const chartH = 220;
  const padX = 44;
  const padY = 20;

  const infH = 160;
  const infPoints = snaps
    .map((s, idx) => {
      const x =
        snaps.length === 1
          ? chartW / 2
          : padX + (idx / (snaps.length - 1)) * (chartW - padX - 18);
      const val = s.inflationIndex ?? 100;
      const y = padY + (1 - (val - minInf) / Math.max(1, maxInf - minInf)) * (infH - padY * 2);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div className="min-h-screen bg-[#f2eee3] px-4 py-6 text-[#141414] sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Victory Banner */}
        <div className="bauhaus-card relative overflow-hidden p-6 text-center sm:p-10">
          <div className="pointer-events-none absolute -left-8 -top-8 h-24 w-24 border-2 border-[#141414] bg-[#e3000f]" />
          <div className="pointer-events-none absolute -bottom-10 -right-10 h-28 w-28 rounded-full border-2 border-[#141414] bg-[#0057a8]" />

          <Crown className="relative z-10 mx-auto h-11 w-11 text-[#141414]" />
          <p className="relative z-10 mt-2 font-mono-num text-xs font-extrabold uppercase tracking-[0.22em] text-[#e3000f]">
            {isVi ? 'Tổng kết ván đấu' : 'Match Complete'} · {isVi ? map.nameVi : map.nameEn}
          </p>
          <h1 className="font-display relative z-10 mt-2 text-3xl font-extrabold text-[#141414] md:text-5xl">
            {state.settings.mode === 'team' && state.winnerTeamId
              ? state.winnerTeamId === 'alpha'
                ? isVi
                  ? 'Liên Minh Đỏ (ALPHA) Thắng!'
                  : 'Team Alpha Wins!'
                : isVi
                  ? 'Liên Minh Xanh (BETA) Thắng!'
                  : 'Team Beta Wins!'
              : winner
                ? `${winner.name} ${isVi ? 'Chiến Thắng!' : 'Wins!'}`
                : isVi
                  ? 'Ván đấu kết thúc'
                  : 'Game Over'}
          </h1>
          <p className="relative z-10 mt-2 font-mono-num text-xs font-bold text-[#52504a] sm:text-sm">
            {isVi ? 'Số vòng' : 'Rounds'}: {state.round} ·{' '}
            {isVi ? 'Tài sản ròng cao nhất' : 'Peak Net Worth'}: $
            {winner ? calculateNetWorth(state, winner).toLocaleString() : 0}
          </p>
          <div className="relative z-10 mt-6 flex flex-wrap justify-center gap-3">
            {onPlayAgain && (
              <button
                onClick={onPlayAgain}
                className="bauhaus-btn flex min-h-[44px] items-center gap-2 bg-[#ffd300] px-5 py-2.5 text-sm text-[#141414]"
              >
                <RotateCcw className="h-4 w-4" /> {isVi ? 'Chơi lại' : 'Play Again'}
              </button>
            )}
            <Link
              href="/"
              className="bauhaus-btn inline-flex min-h-[44px] items-center bg-[#141414] px-5 py-2.5 text-sm text-[#faf8f3] hover:bg-[#0057a8]"
            >
              {isVi ? 'Về Sảnh chính' : 'Back to Lobby'}
            </Link>
          </div>
        </div>

        {/* Team Mode Scoreboard Strip */}
        {state.settings.mode === 'team' && (
          <div className="grid grid-cols-2 gap-4">
            <div className={`bauhaus-card p-4 ${state.winnerTeamId === 'alpha' ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#faf8f3]'}`}>
              <p className="text-xs font-extrabold uppercase tracking-wider">TEAM ALPHA (ĐỎ)</p>
              <p className="font-mono-num mt-1 text-2xl font-extrabold">
                ${calculateTeamNetWorth(state, 'alpha').toLocaleString()}
              </p>
            </div>
            <div className={`bauhaus-card p-4 ${state.winnerTeamId === 'beta' ? 'bg-[#0057a8] text-[#faf8f3]' : 'bg-[#faf8f3]'}`}>
              <p className="text-xs font-extrabold uppercase tracking-wider">TEAM BETA (XANH)</p>
              <p className="font-mono-num mt-1 text-2xl font-extrabold">
                ${calculateTeamNetWorth(state, 'beta').toLocaleString()}
              </p>
            </div>
          </div>
        )}

        {/* Charts Row 1: Net Worth vs Cash + Profitable Tiles */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="bauhaus-card p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#141414] pb-2.5">
              <h3 className="font-display flex items-center gap-2 text-sm font-extrabold uppercase text-[#141414]">
                <TrendingUp className="h-4 w-4 text-[#0057a8]" />
                {isVi ? 'Tài sản ròng vs. Tiền mặt' : 'Net Worth vs. Cash'}
              </h3>
              <div className="flex border-2 border-[#141414] bg-[#e5dfd0] text-[10px] font-bold uppercase">
                {(
                  [
                    ['both', isVi ? 'Cả hai' : 'Both'],
                    ['net_worth', isVi ? 'Tài sản' : 'Net Worth'],
                    ['cash', isVi ? 'Tiền mặt' : 'Cash'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    onClick={() => setChartMode(id)}
                    className={`px-2.5 py-1 ${
                      chartMode === id ? 'bg-[#ffd300] text-[#141414]' : 'text-[#52504a]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="mt-4 h-56 w-full">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padY + (1 - t) * (chartH - padY * 2);
                return (
                  <g key={t}>
                    <line x1={padX} y1={y} x2={chartW - 12} y2={y} stroke="#141414" strokeOpacity="0.18" strokeDasharray="4 4" />
                    <text x={2} y={y + 4} fill="#52504a" fontSize="10" fontFamily="monospace">
                      ${Math.round(maxMetric * t)}
                    </text>
                  </g>
                );
              })}
              {state.players.map((p) => {
                const nwPoints = snaps
                  .map((s, idx) => {
                    const x =
                      snaps.length === 1
                        ? chartW / 2
                        : padX + (idx / (snaps.length - 1)) * (chartW - padX - 18);
                    const val = s.playerNetWorths[p.id] ?? 0;
                    const y = padY + (1 - val / maxMetric) * (chartH - padY * 2);
                    return `${x},${y}`;
                  })
                  .join(' ');
                const cashPoints = snaps
                  .map((s, idx) => {
                    const x =
                      snaps.length === 1
                        ? chartW / 2
                        : padX + (idx / (snaps.length - 1)) * (chartW - padX - 18);
                    const val = s.playerCash?.[p.id] ?? 0;
                    const y = padY + (1 - val / maxMetric) * (chartH - padY * 2);
                    return `${x},${y}`;
                  })
                  .join(' ');
                return (
                  <g key={p.id}>
                    {chartMode !== 'cash' && (
                      <polyline
                        fill="none"
                        stroke={p.cosmetics.tokenColor}
                        strokeWidth="3"
                        points={nwPoints}
                      />
                    )}
                    {chartMode !== 'net_worth' && (
                      <polyline
                        fill="none"
                        stroke={p.cosmetics.tokenColor}
                        strokeWidth="2"
                        strokeDasharray={chartMode === 'both' ? '5 4' : undefined}
                        strokeOpacity={chartMode === 'both' ? 0.75 : 1}
                        points={cashPoints}
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap gap-3">
                {state.players.map((p) => (
                  <span key={p.id} className="flex items-center gap-1.5 font-bold text-[#141414]">
                    <span
                      className="h-2.5 w-2.5 border border-[#141414]"
                      style={{ backgroundColor: p.cosmetics.tokenColor }}
                    />
                    {p.name}
                  </span>
                ))}
              </div>
              {chartMode === 'both' && (
                <span className="font-mono-num text-[10px] font-bold text-[#52504a]">
                  {isVi ? 'Nét liền: Tài sản · Nét đứt: Tiền mặt' : 'Solid: Net Worth · Dashed: Cash'}
                </span>
              )}
            </div>
          </div>

          <div className="bauhaus-card p-5">
            <h3 className="font-display flex items-center gap-2 border-b-2 border-[#141414] pb-2.5 text-sm font-extrabold uppercase text-[#141414]">
              <Award className="h-4 w-4 text-[#e3000f]" />
              {isVi ? 'Ô đất sinh lời nhất' : 'Most Profitable Tiles'}
            </h3>
            <div className="mt-4 space-y-3">
              {topTiles.length === 0 ? (
                <p className="text-xs text-[#52504a]">
                  {isVi ? 'Chưa phát sinh tiền thuê.' : 'No rent collected.'}
                </p>
              ) : (
                topTiles.map((pt) => {
                  const t = map.tiles[pt.tileIndex];
                  const pct = Math.max(8, (pt.totalRentEarned / maxTileRent) * 100);
                  return (
                    <div key={pt.tileIndex}>
                      <div className="flex justify-between text-xs">
                        <span className="truncate font-bold text-[#141414]">
                          {isVi ? t.nameVi ?? t.name : t.name}
                        </span>
                        <span className="font-mono-num font-extrabold text-[#146c43]">
                          ${pt.totalRentEarned.toLocaleString()}
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 w-full border border-[#141414] bg-[#e5dfd0]">
                        <div
                          className="h-full"
                          style={{ width: `${pct}%`, backgroundColor: t.groupColor ?? '#0057a8' }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Inflation / Price Level Index Chart */}
        <div className="bauhaus-card p-5">
          <div className="flex items-center justify-between border-b-2 border-[#141414] pb-2.5">
            <h3 className="font-display flex items-center gap-2 text-sm font-extrabold uppercase text-[#141414]">
              <Flame className="h-4 w-4 text-[#e3000f]" />
              {isVi ? 'Chỉ số Lạm phát / Mặt bằng giá (Gốc = 100)' : 'Inflation / Price-Level Index (Base = 100)'}
            </h3>
            <span className="font-mono-num border border-[#141414] bg-[#ffd300] px-2 py-0.5 text-xs font-extrabold">
              {inflationValues[inflationValues.length - 1] ?? 100}
            </span>
          </div>
          <svg viewBox={`0 0 ${chartW} ${infH}`} className="mt-3 h-40 w-full">
            {[minInf, 100, maxInf].map((v) => {
              const y = padY + (1 - (v - minInf) / Math.max(1, maxInf - minInf)) * (infH - padY * 2);
              return (
                <g key={v}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={chartW - 12}
                    y2={y}
                    stroke={v === 100 ? '#0057a8' : '#141414'}
                    strokeOpacity={v === 100 ? 0.65 : 0.18}
                    strokeDasharray="4 4"
                  />
                  <text x={4} y={y + 4} fill="#52504a" fontSize="10" fontFamily="monospace">
                    {Math.round(v)}
                  </text>
                </g>
              );
            })}
            <polyline fill="none" stroke="#e3000f" strokeWidth="3.5" points={infPoints} />
          </svg>
        </div>

        {/* Rankings Ledger */}
        <div className="bauhaus-card overflow-x-auto p-5">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b-2 border-[#141414] font-display text-[11px] uppercase text-[#52504a]">
                <th className="pb-2">#</th>
                <th className="pb-2">{isVi ? 'Người chơi' : 'Player'}</th>
                <th className="pb-2">{isVi ? 'Ông trùm' : 'Tycoon'}</th>
                <th className="pb-2 text-right">{isVi ? 'Tài sản ròng' : 'Net Worth'}</th>
                <th className="pb-2 text-right">{isVi ? 'Thuê thu' : 'Rent +'}</th>
                <th className="pb-2 text-right">{isVi ? 'Nhà/KS' : 'H/HT'}</th>
                <th className="pb-2 text-right">{isVi ? 'GD/QC' : 'Tr/Opt'}</th>
                <th className="pb-2">{isVi ? 'Danh hiệu' : 'Awards'}</th>
              </tr>
            </thead>
            <tbody className="divide-y border-[#141414]/25">
              {ranked.map((p, idx) => {
                const tyc = getTycoonById(p.tycoonId);
                return (
                  <tr key={p.id}>
                    <td className="py-3 font-mono-num font-extrabold text-[#e3000f]">#{idx + 1}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2 font-bold text-[#141414]">
                        <span
                          className="h-3.5 w-3.5 border border-[#141414]"
                          style={{ backgroundColor: p.cosmetics.tokenColor }}
                        />
                        {p.name}
                        {state.settings.mode === 'team' && p.teamId && (
                          <span
                            className={`border border-[#141414] px-1 text-[9px] font-extrabold text-[#faf8f3] ${
                              p.teamId === 'alpha' ? 'bg-[#e3000f]' : 'bg-[#0057a8]'
                            }`}
                          >
                            {p.teamId === 'alpha' ? 'ALPHA' : 'BETA'}
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="py-3 text-[#52504a]">{tyc ? (isVi ? tyc.nameVi : tyc.name) : '—'}</td>
                    <td className="py-3 text-right font-mono-num font-extrabold text-[#141414]">
                      ${calculateNetWorth(state, p).toLocaleString()}
                    </td>
                    <td className="py-3 text-right font-mono-num font-bold text-[#146c43]">
                      ${p.stats.rentCollected.toLocaleString()}
                    </td>
                    <td className="py-3 text-right font-mono-num">
                      {p.stats.housesBuilt}/{p.stats.hotelsBuilt}
                    </td>
                    <td className="py-3 text-right font-mono-num">
                      {p.stats.tradesCompleted}/{p.stats.optionsUsed ?? 0}
                    </td>
                    <td className="py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.stats.awards.map((a) => {
                          const meta = AWARD_LABELS[a];
                          return (
                            <span
                              key={a}
                              style={{
                                backgroundColor: meta?.bg ?? '#ffd300',
                                color: meta?.fg ?? '#141414',
                              }}
                              className="border border-[#141414] px-1.5 py-0.5 text-[10px] font-bold"
                            >
                              {meta ? (isVi ? meta.vi : meta.en) : a}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
