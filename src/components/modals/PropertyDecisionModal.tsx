'use client';

import React, { useEffect, useState } from 'react';
import { ChevronDown, Eye, FileSignature, Gavel, ShoppingBag } from 'lucide-react';
import { ECONOMIC_TAG_META, getMapById } from '@/data/maps';
import {
  calculateBuyPrice,
  calculateTileOptionPremium,
  getRemainingBankShares,
  SHARES_PER_TILE,
} from '@/engine/rules';
import type { ClientGameAction, GameState } from '@/engine/types';

interface PropertyDecisionModalProps {
  state: GameState;
  myPlayerId: string | null;
  isVi: boolean;
  onAction: (action: ClientGameAction) => void;
}

/**
 * Dedicated Property Decision Card (fixes accidental instant-purchase Bug #5).
 * Visually separated from the Roll Dice button and guarded by a 450ms click-lock.
 */
export function PropertyDecisionModal({
  state,
  myPlayerId,
  isVi,
  onAction,
}: PropertyDecisionModalProps) {
  const activePlayer = state.players[state.currentPlayerIndex];
  const me = state.players.find((p) => p.id === myPlayerId);
  const isMyTurn = Boolean(me && activePlayer?.id === me.id && !me.bankrupt);
  const isPending = isMyTurn && state.phase === 'awaiting_buy' && state.pendingBuyTile !== null;

  const [ready, setReady] = useState(false);
  const [minimized, setMinimized] = useState(false);

  useEffect(() => {
    if (!isPending) {
      setReady(false);
      setMinimized(false);
      return;
    }
    setReady(false);
    setMinimized(false);
    const timer = setTimeout(() => setReady(true), 450);
    return () => clearTimeout(timer);
  }, [isPending, state.pendingBuyTile, state.turnNumber]);

  if (!isPending || !me || state.pendingBuyTile === null) return null;

  const map = getMapById(state.mapId);
  const tile = map.tiles[state.pendingBuyTile];
  if (!tile) return null;

  const buyPrice = calculateBuyPrice(state, tile, me);
  const cashAfterBuy = me.cash - buyPrice;
  const canAffordBuy = me.cash >= buyPrice;
  const isEquity = state.settings.mode === 'equity';
  const remShares = isEquity ? getRemainingBankShares(state, tile.index) : 0;
  const perShare = isEquity ? Math.max(10, Math.round(buyPrice / SHARES_PER_TILE)) : 0;
  const optionEnabled = state.settings.optionContracts && !isEquity;
  const optionPremium = calculateTileOptionPremium(buyPrice);
  const canAffordOption = optionEnabled && me.cash >= optionPremium;

  if (minimized) {
    return (
      <div className="pointer-events-auto fixed bottom-24 left-1/2 z-40 -translate-x-1/2 px-3 lg:bottom-20">
        <button
          onClick={() => setMinimized(false)}
          className="bauhaus-btn flex items-center gap-2 bg-[#ffd300] px-4 py-2.5 text-xs text-[#141414] shadow-[4px_4px_0_#141414]"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>
            {isVi ? 'Quyết định mua:' : 'Decide:'}{' '}
            <strong>{isVi ? tile.nameVi ?? tile.name : tile.name}</strong> (${buyPrice})
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 top-0 z-40 flex items-end justify-center p-3 pb-24 lg:items-center lg:p-6">
      <div
        role="dialog"
        aria-modal="false"
        aria-label={isVi ? 'Quyết định mua đất' : 'Property Purchase Decision'}
        className="pointer-events-auto w-full max-w-md border-2 border-[#141414] bg-[#faf8f3] shadow-[8px_8px_0_#141414]"
      >
        {/* Guard progress bar (450ms anti-double-click) */}
        <div className="h-1.5 w-full overflow-hidden bg-[#e5dfd0]">
          {!ready ? (
            <div className="animate-guard-fill h-full bg-[#e3000f]" />
          ) : (
            <div className="h-full w-full bg-[#0057a8]" />
          )}
        </div>

        {/* Color Deed Strip */}
        <div
          className="flex items-center justify-between border-b-2 border-[#141414] px-4 py-2.5"
          style={{ backgroundColor: tile.groupColor ?? '#141414' }}
        >
          <span className="bg-[#faf8f3] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#141414] border border-[#141414]">
            TILE #{tile.index}
          </span>
          <button
            type="button"
            onClick={() => setMinimized(true)}
            className="flex items-center gap-1 border border-[#141414] bg-[#faf8f3] px-2 py-0.5 text-[11px] font-bold text-[#141414] hover:bg-[#ffd300]"
            title={isVi ? 'Thu gọn để xem bàn cờ' : 'Inspect board'}
          >
            <Eye className="h-3 w-3" />
            {isVi ? 'Xem bàn' : 'Board'}
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#52504a]">
                {isVi ? 'Đất chưa có chủ • Tự bạn quyết định' : 'Unowned Property • Your Choice'}
              </p>
              <h3 className="font-display mt-0.5 text-2xl font-extrabold leading-tight text-[#141414]">
                {isVi ? tile.nameVi ?? tile.name : tile.name}
              </h3>
              {(tile.countryVi || tile.country) && (
                <p className="mt-0.5 text-xs font-medium text-[#52504a]">
                  {isVi ? tile.countryVi ?? tile.country : tile.country}
                </p>
              )}
            </div>
            <div className="shrink-0 border-2 border-[#141414] bg-[#ffd300] px-2.5 py-1.5 text-right">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#141414]">
                {isVi ? 'Giá mua' : 'Price'}
              </div>
              <div className="font-mono-num text-lg font-extrabold leading-none text-[#141414]">
                ${buyPrice}
              </div>
            </div>
          </div>

          {tile.tags && tile.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {tile.tags.map((tag) => {
                const meta = ECONOMIC_TAG_META[tag];
                return (
                  <span
                    key={tag}
                    className="border border-[#141414] bg-[#f2eee3] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#141414]"
                  >
                    #{isVi ? meta.labelVi : meta.labelEn}
                  </span>
                );
              })}
            </div>
          )}

          {/* Swiss Cash Impact Grid */}
          <div className="mt-4 grid grid-cols-3 border-2 border-[#141414] bg-[#f2eee3]">
            <div className="border-r-2 border-[#141414] p-2">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">
                {isVi ? 'Tiền mặt' : 'Current'}
              </div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-[#141414]">
                ${me.cash.toLocaleString()}
              </div>
            </div>
            <div className="border-r-2 border-[#141414] p-2">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">
                {isVi ? 'Giá niêm yết' : 'List'}
              </div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-[#e3000f]">
                -${buyPrice.toLocaleString()}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">
                {isVi ? 'Sau khi mua' : 'After'}
              </div>
              <div
                className={`font-mono-num mt-0.5 text-sm font-bold ${
                  cashAfterBuy < 0 ? 'text-[#e3000f]' : 'text-[#146c43]'
                }`}
              >
                {cashAfterBuy < 0 ? `-$${Math.abs(cashAfterBuy)}` : `$${cashAfterBuy.toLocaleString()}`}
              </div>
            </div>
          </div>

          {/* Compact Rent Schedule */}
          {tile.rentTiers && (
            <div className="mt-3 grid grid-cols-4 gap-1 border border-[#141414] bg-[#faf8f3] p-2 text-center">
              {[
                [isVi ? 'Trống' : 'Base', tile.rentTiers[0]],
                [isVi ? 'Đủ bộ' : 'Set ×2', tile.rentTiers[0] * 2],
                [isVi ? '3 Nhà' : '3H', tile.rentTiers[3]],
                [isVi ? 'Khách sạn' : 'Hotel', tile.rentTiers[5]],
              ].map(([lbl, val]) => (
                <div key={String(lbl)}>
                  <div className="text-[9px] font-bold uppercase text-[#52504a]">{lbl}</div>
                  <div className="font-mono-num text-xs font-bold text-[#141414]">${val}</div>
                </div>
              ))}
            </div>
          )}

          {/* Decision Buttons */}
          <div className="mt-4 space-y-2">
            {isEquity ? (
              <div className="space-y-2">
                <p className="text-center font-mono-num text-[11px] font-bold text-[#0057a8]">
                  {isVi
                    ? `Còn ${remShares}/${SHARES_PER_TILE} cổ phần ngân hàng · $${perShare}/cp`
                    : `${remShares}/${SHARES_PER_TILE} bank shares left · $${perShare}/sh`}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, remShares]
                    .filter((q, idx, arr) => q > 0 && q <= remShares && arr.indexOf(q) === idx)
                    .map((qty) => (
                      <button
                        key={qty}
                        type="button"
                        disabled={!ready || me.cash < perShare * qty}
                        onClick={() => onAction({ type: 'BUY_SHARES', tileIndex: tile.index, shares: qty })}
                        className="bauhaus-btn min-h-[44px] bg-[#0057a8] px-2 py-2 font-mono-num text-[11px] text-[#faf8f3] disabled:opacity-40"
                      >
                        {qty === remShares
                          ? isVi
                            ? `Mua hết (${qty})`
                            : `All (${qty})`
                          : `${qty} cp`}
                        <span className="block text-[10px]">${perShare * qty}</span>
                      </button>
                    ))}
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!ready || !canAffordBuy}
                onClick={() => onAction({ type: 'BUY_PROPERTY' })}
                className="bauhaus-btn flex min-h-[44px] w-full items-center justify-center gap-2 bg-[#0057a8] px-4 py-2.5 text-sm text-[#faf8f3] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ShoppingBag className="h-4 w-4" />
                {ready
                  ? isVi
                    ? `Mua ngay — $${buyPrice}`
                    : `Buy Property — $${buyPrice}`
                  : isVi
                    ? 'Đang mở khóa xác nhận...'
                    : 'Confirming landing...'}
              </button>
            )}

            {optionEnabled && (
              <button
                type="button"
                disabled={!ready || !canAffordOption}
                onClick={() => onAction({ type: 'RESERVE_TILE_OPTION' })}
                className="bauhaus-btn flex min-h-[42px] w-full items-center justify-center gap-2 bg-[#ffd300] px-4 py-2 text-xs text-[#141414] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <FileSignature className="h-4 w-4" />
                {isVi
                  ? `Giữ quyền mua 3 vòng — phí $${optionPremium} (chốt $${buyPrice})`
                  : `Reserve 3-Round Option — $${optionPremium} fee (strike $${buyPrice})`}
              </button>
            )}

            <button
              type="button"
              disabled={!ready}
              onClick={() => onAction({ type: 'PASS_PROPERTY' })}
              className="bauhaus-btn flex min-h-[42px] w-full items-center justify-center gap-2 bg-[#f2eee3] px-4 py-2 text-xs text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Gavel className="h-4 w-4" />
              {state.settings.liveAuction
                ? isVi
                  ? 'Bỏ qua → Đưa ra đấu giá'
                  : 'Pass → Live Auction'
                : isVi
                  ? 'Bỏ qua (không mua)'
                  : 'Pass (Do Not Buy)'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
