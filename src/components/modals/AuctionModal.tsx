'use client';

import React, { useEffect, useState } from 'react';
import { Gavel } from 'lucide-react';
import { getMapById } from '@/data/maps';
import { areTeammates } from '@/engine/rules';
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
  const leader = auction.highestBidderId
    ? state.players.find((p) => p.id === auction.highestBidderId)
    : null;
  const passed = myPlayerId ? auction.passedPlayerIds.includes(myPlayerId) : true;
  const secondsLeft = Math.max(0, Math.ceil((auction.deadlineAt - now) / 1000));
  const minBid = auction.currentBid + auction.minIncrement;
  const isMorgan = state.settings.cardMode && me?.tycoonId === 'jp-morgan';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-3">
      <div className="w-full max-w-md border-4 border-[#141414] bg-[#faf8f3] shadow-[8px_8px_0_#141414]">
        <div className="flex items-center justify-between border-b-2 border-[#141414] bg-[#ffd300] px-4 py-2.5">
          <div className="flex items-center gap-2 text-[#141414]">
            <Gavel className="h-5 w-5" />
            <span className="font-display text-sm font-extrabold uppercase tracking-wider">
              {state.settings.mode === 'pure_auction'
                ? isVi
                  ? 'Đấu Giá Toàn Tập'
                  : 'Pure Auction'
                : isVi
                  ? 'Đấu giá Trực tiếp'
                  : 'Live Auction'}
            </span>
          </div>
          <span
            className={`border-2 border-[#141414] px-2 py-0.5 font-mono-num text-xs font-extrabold ${
              secondsLeft <= 5 ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#faf8f3] text-[#141414]'
            }`}
          >
            {secondsLeft}s
          </span>
        </div>

        <div className="p-5">
          <div className="border-2 border-[#141414] bg-[#f2eee3]">
            <div
              className="h-3 w-full border-b-2 border-[#141414]"
              style={{ backgroundColor: tile.groupColor ?? '#0057a8' }}
            />
            <div className="p-4 text-center">
              <h3 className="font-display text-xl font-extrabold text-[#141414]">
                {isVi ? tile.nameVi ?? tile.name : tile.name}
              </h3>
              <p className="font-mono-num text-xs font-bold text-[#52504a]">
                {isVi ? 'Giá niêm yết' : 'List'}: ${tile.price} · {isVi ? 'Bước' : 'Step'}: +${auction.minIncrement}
              </p>
              <div className="font-mono-num mt-3 text-4xl font-extrabold text-[#e3000f]">
                ${auction.currentBid.toLocaleString()}
              </div>
              <p className="mt-1 text-xs font-bold text-[#141414]">
                {leader
                  ? `${isVi ? 'Dẫn đầu' : 'Leading'}: ${leader.name}${
                      myPlayerId && areTeammates(state, myPlayerId, leader.id)
                        ? isVi
                          ? ' (Đồng đội)'
                          : ' (Teammate)'
                        : ''
                    }`
                  : isVi
                    ? 'Chưa có lượt trả giá'
                    : 'No bids yet'}
              </p>
              {isMorgan && (
                <p className="mt-2 border border-[#141414] bg-[#ffd300] px-2 py-1 text-[11px] font-bold text-[#141414]">
                  J.P. Morgan: {isVi ? 'Hoàn 15% khi thắng!' : '15% auction rebate!'}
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
                      className="bauhaus-btn min-h-[44px] bg-[#0057a8] py-2 font-mono-num text-xs text-[#faf8f3] disabled:opacity-40"
                    >
                      +${inc}
                      <span className="block text-[10px]">${bid}</span>
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => onAction({ type: 'PASS_AUCTION' })}
                className="bauhaus-btn min-h-[40px] w-full bg-[#f2eee3] py-2 text-xs text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3]"
              >
                {isVi ? 'Bỏ lượt đấu giá' : 'Pass Auction'}
              </button>
              <p className="text-center font-mono-num text-[11px] font-medium text-[#52504a]">
                +{state.settings.auctionExtensionSeconds}s / bid · {isVi ? 'Tối thiểu' : 'Min'}: ${minBid}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-center text-xs font-bold text-[#52504a]">
              {passed
                ? isVi
                  ? 'Bạn đã bỏ lượt phiên đấu giá này.'
                  : 'You passed this auction.'
                : isVi
                  ? 'Đang theo dõi đấu giá...'
                  : 'Watching auction...'}
            </p>
          )}

          {auction.history.length > 0 && (
            <div className="mt-4 max-h-24 space-y-1 overflow-y-auto border-t-2 border-[#141414] pt-2">
              {[...auction.history]
                .reverse()
                .slice(0, 5)
                .map((h, i) => {
                  const p = state.players.find((pl) => pl.id === h.playerId);
                  return (
                    <div
                      key={i}
                      className="flex justify-between font-mono-num text-[11px] text-[#141414]"
                    >
                      <span className="font-bold">{p?.name ?? h.playerId}</span>
                      <span className="font-extrabold text-[#146c43]">${h.amount}</span>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
