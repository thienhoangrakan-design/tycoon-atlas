'use client';

import React, { useEffect, useState } from 'react';
import { Gavel } from 'lucide-react';
import { getMapById } from '@/data/maps';
import type { ClientGameAction, GameState } from '@/engine/types';

interface AuctionModalProps {
  state: GameState;
  myPlayerId: string | null;
  isVi: boolean;
  onAction: (action: ClientGameAction) => void;
}

export function AuctionModal({ state, myPlayerId, isVi, onAction }: AuctionModalProps) {
  const auction = state.auction;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  if (!auction || state.phase !== 'auction') return null;

  const map = getMapById(state.mapId);
  const tile = map.tiles[auction.tileIndex];
  const me = state.players.find((p) => p.id === myPlayerId);
  const leader = auction.highestBidderId ? state.players.find((p) => p.id === auction.highestBidderId) : null;
  const passed = myPlayerId ? auction.passedPlayerIds.includes(myPlayerId) : true;
  const secondsLeft = Math.max(0, Math.ceil((auction.deadlineAt - now) / 1000));
  const minBid = auction.currentBid + auction.minIncrement;
  const isMorgan = state.settings.cardMode && me?.tycoonId === 'jp-morgan';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-400">
            <Gavel className="h-5 w-5" />
            <span className="text-sm font-bold uppercase tracking-wider">
              {isVi ? 'Đấu giá Trực tiếp' : 'Live Auction'}
            </span>
          </div>
          <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${secondsLeft <= 5 ? 'bg-red-500/20 text-red-300' : 'bg-slate-800 text-slate-200'}`}>
            {secondsLeft}s
          </span>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
          <div className="h-3 w-full" style={{ backgroundColor: tile.groupColor ?? '#0ea5e9' }} />
          <div className="p-4 text-center">
            <h3 className="text-xl font-bold text-white">{isVi ? tile.nameVi ?? tile.name : tile.name}</h3>
            <p className="text-xs text-slate-400">
              {isVi ? 'Giá niêm yết' : 'List price'}: ${tile.price} • {isVi ? 'Bước giá' : 'Min step'}: +${auction.minIncrement}
            </p>
            <div className="mt-4 text-3xl font-extrabold text-amber-400">
              ${auction.currentBid.toLocaleString()}
            </div>
            <p className="mt-1 text-xs text-slate-300">
              {leader
                ? `${isVi ? 'Dẫn đầu' : 'Leading'}: ${leader.name}`
                : isVi
                  ? 'Chưa có lượt trả giá'
                  : 'No bids yet'}
            </p>
            {isMorgan && (
              <p className="mt-2 rounded-lg bg-amber-500/15 px-2 py-1 text-[11px] font-semibold text-amber-300">
                ★ J.P. Morgan: {isVi ? 'Hoàn 15% khi thắng đấu giá!' : '15% rebate on auction win!'}
              </p>
            )}
          </div>
        </div>

        {me && !me.bankrupt && !passed ? (
          <div className="mt-4 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              {[auction.minIncrement, 50, 100].map((inc) => {
                const bid = auction.currentBid + inc;
                return (
                  <button
                    key={inc}
                    disabled={me.cash < bid}
                    onClick={() => onAction({ type: 'PLACE_BID', amount: bid })}
                    className="rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-40"
                  >
                    +${inc} (${bid})
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => onAction({ type: 'PASS_AUCTION' })}
              className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              {isVi ? 'Bỏ lượt đấu giá' : 'Pass Auction'}
            </button>
            <p className="text-center text-[11px] text-slate-400">
              {isVi ? `Mỗi lượt trả giá cộng thêm ${state.settings.auctionExtensionSeconds}s` : `Each bid extends timer by ${state.settings.auctionExtensionSeconds}s`} • {isVi ? 'Tối thiểu' : 'Min'}: ${minBid}
            </p>
          </div>
        ) : (
          <p className="mt-4 text-center text-xs text-slate-400">
            {passed ? (isVi ? 'Bạn đã bỏ lượt phiên đấu giá này.' : 'You passed this auction.') : isVi ? 'Đang theo dõi đấu giá...' : 'Watching auction...'}
          </p>
        )}

        {auction.history.length > 0 && (
          <div className="mt-4 max-h-24 space-y-1 overflow-y-auto border-t border-slate-800 pt-2">
            {[...auction.history].reverse().slice(0, 5).map((h, i) => {
              const p = state.players.find((pl) => pl.id === h.playerId);
              return (
                <div key={i} className="flex justify-between text-[11px] text-slate-400">
                  <span>{p?.name ?? h.playerId}</span>
                  <span className="font-semibold text-emerald-400">${h.amount}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
