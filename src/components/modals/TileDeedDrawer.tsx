'use client';

import React from 'react';
import { Building2, ShieldAlert, X } from 'lucide-react';
import { ECONOMIC_TAG_META, getMapById } from '@/data/maps';
import { canBuildOnTile, canMortgageTile, canSellHouseOnTile, canUnmortgageTile } from '@/engine/rules';
import type { ClientGameAction, GameState } from '@/engine/types';

interface TileDeedDrawerProps {
  state: GameState;
  tileIndex: number | null;
  myPlayerId: string | null;
  isVi: boolean;
  onClose: () => void;
  onAction: (action: ClientGameAction) => void;
}

export function TileDeedDrawer({ state, tileIndex, myPlayerId, isVi, onClose, onAction }: TileDeedDrawerProps) {
  if (tileIndex === null) return null;
  const map = getMapById(state.mapId);
  const tile = map.tiles[tileIndex];
  if (!tile) return null;

  const prop = state.properties[tileIndex];
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
  const me = state.players.find((p) => p.id === myPlayerId);
  const isOwner = Boolean(me && prop && prop.ownerId === me.id);

  const buildCheck = isOwner && me ? canBuildOnTile(state, me, tileIndex) : { allowed: false };
  const sellCheck = isOwner && me ? canSellHouseOnTile(state, me, tileIndex) : { allowed: false };
  const mortCheck = isOwner && me ? canMortgageTile(state, me, tileIndex) : { allowed: false };
  const unmortCheck = isOwner && me ? canUnmortgageTile(state, me, tileIndex) : { allowed: false };

  return (
    <div className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xs flex-col border-l border-slate-700 bg-slate-900/95 p-5 shadow-2xl backdrop-blur-md">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {isVi ? 'Thông tin ô đất' : 'Title Deed'} #{tile.index}
        </span>
        <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
        <div className="h-4 w-full" style={{ backgroundColor: tile.groupColor ?? '#334155' }} />
        <div className="p-4">
          <h3 className="text-lg font-bold text-white">{isVi ? tile.nameVi ?? tile.name : tile.name}</h3>
          {tile.country && (
            <p className="text-xs text-slate-400">{isVi ? tile.countryVi ?? tile.country : tile.country}</p>
          )}

          {tile.tags && tile.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tile.tags.map((tag) => {
                const meta = ECONOMIC_TAG_META[tag];
                return (
                  <span
                    key={tag}
                    className="rounded-md px-2 py-0.5 text-[10px] font-bold text-white"
                    style={{ backgroundColor: `${meta.color}cc` }}
                  >
                    #{isVi ? meta.labelVi : meta.labelEn}
                  </span>
                );
              })}
            </div>
          )}

          {owner && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs">
              <span className="h-3 w-3 rounded-full" style={{ backgroundColor: owner.cosmetics.tokenColor }} />
              <span className="font-semibold text-white">{owner.name}</span>
              {prop?.mortgaged && <span className="ml-auto text-[10px] font-bold text-red-400">MORTGAGED</span>}
            </div>
          )}

          {tile.price && (
            <div className="mt-3 flex justify-between border-t border-slate-800 pt-2 text-xs">
              <span className="text-slate-400">{isVi ? 'Giá mua' : 'Price'}</span>
              <span className="font-bold text-amber-400">${tile.price}</span>
            </div>
          )}
          {prop && (
            <div className="mt-1 flex justify-between text-xs">
              <span className="text-slate-400">{isVi ? 'Tổng thuê đã thu' : 'Total rent earned'}</span>
              <span className="font-bold text-emerald-400">${prop.totalRentEarned.toLocaleString()}</span>
            </div>
          )}

          {tile.rentTiers && (
            <div className="mt-3 space-y-1 border-t border-slate-800 pt-2 text-xs">
              {[
                [isVi ? 'Đất trống' : 'Base rent', `$${tile.rentTiers[0]}`],
                [isVi ? 'Đủ bộ màu (x2)' : 'Full set (x2)', `$${tile.rentTiers[0] * 2}`],
                [isVi ? '1 Nhà' : '1 House', `$${tile.rentTiers[1]}`],
                [isVi ? '2 Nhà' : '2 Houses', `$${tile.rentTiers[2]}`],
                [isVi ? '3 Nhà' : '3 Houses', `$${tile.rentTiers[3]}`],
                [isVi ? '4 Nhà' : '4 Houses', `$${tile.rentTiers[4]}`],
                [isVi ? 'Khách sạn' : 'Hotel', `$${tile.rentTiers[5]}`],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between">
                  <span className="text-slate-400">{label}</span>
                  <span className="font-medium text-slate-200">{val}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-slate-800 pt-1.5">
                <span className="text-slate-400">{isVi ? 'Chi phí xây nhà' : 'House cost'}</span>
                <span className="font-bold text-white">${tile.houseCost}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {isOwner && (
        <div className="mt-4 space-y-2">
          {tile.type === 'property' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={!buildCheck.allowed}
                onClick={() => onAction({ type: 'BUILD_HOUSE', tileIndex })}
                className="flex items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-35"
              >
                <Building2 className="h-3.5 w-3.5" />
                {prop?.houses === 4 ? (isVi ? 'Lên KS' : 'Hotel') : isVi ? 'Xây nhà' : 'Build'}
              </button>
              <button
                disabled={!sellCheck.allowed}
                onClick={() => onAction({ type: 'SELL_HOUSE', tileIndex })}
                className="rounded-xl bg-slate-800 py-2.5 text-xs font-semibold text-amber-300 transition hover:bg-slate-700 disabled:opacity-35"
              >
                {isVi ? 'Bán (+50%)' : 'Sell (+50%)'}
              </button>
            </div>
          )}
          {!prop?.mortgaged ? (
            <button
              disabled={!mortCheck.allowed}
              onClick={() => onAction({ type: 'MORTGAGE_PROPERTY', tileIndex })}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-35"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {isVi ? 'Cầm cố đất' : 'Mortgage'} {mortCheck.value ? `(+$${mortCheck.value})` : ''}
            </button>
          ) : (
            <button
              disabled={!unmortCheck.allowed}
              onClick={() => onAction({ type: 'UNMORTGAGE_PROPERTY', tileIndex })}
              className="w-full rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-35"
            >
              {isVi ? 'Chuộc đất' : 'Unmortgage'} {unmortCheck.cost ? `(-$${unmortCheck.cost})` : ''}
            </button>
          )}
          {!buildCheck.allowed && buildCheck.reason && tile.type === 'property' && (
            <p className="text-[11px] text-slate-400">• {buildCheck.reason}</p>
          )}
        </div>
      )}
    </div>
  );
}
