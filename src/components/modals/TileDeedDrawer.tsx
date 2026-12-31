'use client';

import React from 'react';
import { Building2, FileSignature, ShieldAlert, X } from 'lucide-react';
import { ECONOMIC_TAG_META, getMapById } from '@/data/maps';
import {
  calculateElasticityFactor,
  canBuildOnTile,
  canMortgageTile,
  canSellHouseOnTile,
  canUnmortgageTile,
  getActiveOptionForTile,
  getRemainingBankShares,
  getTileSharesMap,
  SHARES_PER_TILE,
} from '@/engine/rules';
import type { ClientGameAction, GameState } from '@/engine/types';

interface TileDeedDrawerProps {
  state: GameState;
  tileIndex: number | null;
  myPlayerId: string | null;
  isVi: boolean;
  onClose: () => void;
  onAction: (action: ClientGameAction) => void;
}

export function TileDeedDrawer({
  state,
  tileIndex,
  myPlayerId,
  isVi,
  onClose,
  onAction,
}: TileDeedDrawerProps) {
  if (tileIndex === null) return null;
  const map = getMapById(state.mapId);
  const tile = map.tiles[tileIndex];
  if (!tile) return null;

  const prop = state.properties[tileIndex];
  const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
  const me = state.players.find((p) => p.id === myPlayerId);
  const isOwner = Boolean(me && prop && prop.ownerId === me.id);
  const activeOption = getActiveOptionForTile(state, tileIndex);
  const optionHolder = activeOption
    ? state.players.find((p) => p.id === activeOption.holderId)
    : null;

  const buildCheck = isOwner && me ? canBuildOnTile(state, me, tileIndex) : { allowed: false };
  const sellCheck = isOwner && me ? canSellHouseOnTile(state, me, tileIndex) : { allowed: false };
  const mortCheck = isOwner && me ? canMortgageTile(state, me, tileIndex) : { allowed: false };
  const unmortCheck = isOwner && me ? canUnmortgageTile(state, me, tileIndex) : { allowed: false };
  const curMarkup = state.econ?.tileRentMarkup?.[tileIndex] ?? 1;
  const elInfo = calculateElasticityFactor(curMarkup);
  const shareEntries = state.settings.mode === 'equity' ? Object.entries(getTileSharesMap(state, tileIndex)) : [];
  const bankRemShares = state.settings.mode === 'equity' ? getRemainingBankShares(state, tileIndex) : 0;
  const isIndustrial = state.econ?.tileBuildingKind?.[tileIndex] === 'industrial';

  return (
    <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-xs flex-col overflow-y-auto border-l-4 border-[#141414] bg-[#faf8f3] p-4 shadow-[-8px_0_0_rgba(20,20,20,0.18)]">
      <div className="flex items-center justify-between border-b-2 border-[#141414] pb-2.5">
        <span className="font-mono-num text-xs font-extrabold uppercase tracking-wider text-[#141414]">
          {isVi ? 'Thông tin ô đất' : 'Title Deed'} #{tile.index}
        </span>
        <button
          onClick={onClose}
          className="border-2 border-[#141414] bg-[#f2eee3] p-1 text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-4 border-2 border-[#141414] bg-[#f2eee3]">
        <div
          className="h-4 w-full border-b-2 border-[#141414]"
          style={{ backgroundColor: tile.groupColor ?? '#141414' }}
        />
        <div className="p-4">
          <h3 className="font-display text-lg font-extrabold text-[#141414]">
            {isVi ? tile.nameVi ?? tile.name : tile.name}
          </h3>
          {tile.country && (
            <p className="text-xs font-medium text-[#52504a]">
              {isVi ? tile.countryVi ?? tile.country : tile.country}
            </p>
          )}

          {tile.tags && tile.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {tile.tags.map((tag) => {
                const meta = ECONOMIC_TAG_META[tag];
                return (
                  <span
                    key={tag}
                    className="border border-[#141414] bg-[#faf8f3] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#141414]"
                  >
                    #{isVi ? meta.labelVi : meta.labelEn}
                  </span>
                );
              })}
            </div>
          )}

          {owner && (
            <div className="mt-3 flex items-center gap-2 border-2 border-[#141414] bg-[#faf8f3] px-2.5 py-1.5 text-xs">
              <span
                className="h-3.5 w-3.5 border border-[#141414]"
                style={{ backgroundColor: owner.cosmetics.tokenColor }}
              />
              <span className="font-bold text-[#141414]">{owner.name}</span>
              {prop?.mortgaged && (
                <span className="ml-auto bg-[#e3000f] px-1.5 py-0.5 text-[9px] font-extrabold text-[#faf8f3]">
                  MORTGAGED
                </span>
              )}
            </div>
          )}

          {activeOption && (
            <div className="mt-3 border-2 border-[#141414] bg-[#ffd300] p-2.5 text-[11px]">
              <div className="flex items-center gap-1 font-extrabold uppercase text-[#141414]">
                <FileSignature className="h-3.5 w-3.5" />
                {isVi ? 'Đang khóa bởi Quyền chọn' : 'Active Call Option'}
              </div>
              <p className="mt-1 font-mono-num text-[#141414]">
                {optionHolder?.name ?? activeOption.holderId} · {isVi ? 'Giá chốt' : 'Strike'} ${activeOption.strikePrice} · {isVi ? `Hết V${activeOption.expiresAtRound}` : `Exp R${activeOption.expiresAtRound}`}
              </p>
              {me && activeOption.holderId === me.id && (
                <button
                  disabled={me.cash < activeOption.strikePrice}
                  onClick={() => onAction({ type: 'EXERCISE_OPTION', contractId: activeOption.id })}
                  className="bauhaus-btn mt-2 w-full bg-[#0057a8] py-1.5 text-[11px] text-[#faf8f3] disabled:opacity-40"
                >
                  {isVi
                    ? `Thực hiện quyền mua ($${activeOption.strikePrice})`
                    : `Exercise Option ($${activeOption.strikePrice})`}
                </button>
              )}
            </div>
          )}

          {tile.price && (
            <div className="mt-3 flex justify-between border-t-2 border-[#141414] pt-2 text-xs">
              <span className="font-semibold text-[#52504a]">{isVi ? 'Giá mua' : 'Price'}</span>
              <span className="font-mono-num font-extrabold text-[#141414]">${tile.price}</span>
            </div>
          )}
          {prop && (
            <div className="mt-1 flex justify-between text-xs">
              <span className="font-semibold text-[#52504a]">
                {isVi ? 'Tổng thuê đã thu' : 'Total rent earned'}
              </span>
              <span className="font-mono-num font-extrabold text-[#146c43]">
                ${prop.totalRentEarned.toLocaleString()}
              </span>
            </div>
          )}

          {tile.rentTiers && (
            <div className="mt-3 space-y-1 border-t-2 border-[#141414] pt-2 text-xs">
              {[
                [isVi ? 'Đất trống' : 'Base rent', `$${tile.rentTiers[0]}`],
                [isVi ? 'Đủ bộ màu (×2)' : 'Full set (×2)', `$${tile.rentTiers[0] * 2}`],
                [isVi ? '1 Nhà' : '1 House', `$${tile.rentTiers[1]}`],
                [isVi ? '2 Nhà' : '2 Houses', `$${tile.rentTiers[2]}`],
                [isVi ? '3 Nhà' : '3 Houses', `$${tile.rentTiers[3]}`],
                [isVi ? '4 Nhà' : '4 Houses', `$${tile.rentTiers[4]}`],
                [isVi ? 'Khách sạn' : 'Hotel', `$${tile.rentTiers[5]}`],
              ].map(([label, val]) => (
                <div key={label} className="flex justify-between">
                  <span className="text-[#52504a]">{label}</span>
                  <span className="font-mono-num font-bold text-[#141414]">{val}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t border-[#141414]/40 pt-1.5">
                <span className="font-semibold text-[#52504a]">
                  {isVi ? 'Chi phí xây nhà' : 'House cost'}
                </span>
                <span className="font-mono-num font-extrabold text-[#141414]">${tile.houseCost}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {state.settings.mode === 'equity' && (
        <div className="mt-3 border-2 border-[#141414] bg-[#f2eee3] p-3 text-xs">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#0057a8]">
            {isVi ? 'Cơ cấu Cổ phần (4 phần)' : 'Share Ownership (4 total)'}
          </p>
          <div className="mt-1.5 space-y-1 font-mono-num text-[11px]">
            {shareEntries.map(([pid, qty]) => (
              <div key={pid} className="flex justify-between">
                <span>{state.players.find((p) => p.id === pid)?.name ?? pid}</span>
                <strong>{qty}/{SHARES_PER_TILE}</strong>
              </div>
            ))}
            <div className="flex justify-between text-[#52504a]">
              <span>{isVi ? 'Ngân hàng' : 'Bank'}</span>
              <strong>{bankRemShares}/{SHARES_PER_TILE}</strong>
            </div>
          </div>
        </div>
      )}

      {isOwner && state.settings.mode === 'antitrust' && (
        <div className="mt-3 border-2 border-[#141414] bg-[#ffd300]/45 p-3 text-xs">
          <div className="flex justify-between font-bold">
            <span>{isVi ? 'Hệ số giá thuê' : 'Rent Markup'}</span>
            <span className="font-mono-num">{curMarkup.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.7}
            max={1.8}
            step={0.05}
            value={curMarkup}
            onChange={(e) =>
              onAction({ type: 'SET_TILE_MARKUP', tileIndex, markup: Number(e.target.value) })
            }
            className="mt-1.5 w-full accent-[#e3000f]"
          />
          <p className={`mt-1 text-[10px] font-bold ${elInfo.bypassed ? 'text-[#e3000f]' : 'text-[#141414]'}`}>
            {elInfo.bypassed
              ? isVi
                ? '⚠ Quá cao (>1.4×)! Khách đi đường vòng (thu thực tế ×0.42).'
                : '⚠ Too high (>1.4×)! Bypass detour triggered (0.42×).'
              : isVi
                ? `Hiệu suất thu thực tế: ×${elInfo.effectiveMultiplier.toFixed(2)}`
                : `Effective revenue mult: ×${elInfo.effectiveMultiplier.toFixed(2)}`}
          </p>
        </div>
      )}

      {isOwner && state.settings.mode === 'externalities' && tile.type === 'property' && (
        <div className="mt-3">
          {isIndustrial ? (
            <div className="border-2 border-[#141414] bg-[#141414] px-3 py-2 text-center text-[11px] font-bold text-[#ffd300]">
              {isVi ? 'Xưởng Công nghiệp (+60% thuê)' : 'Industrial Facility (+60% rent)'}
            </div>
          ) : (
            <button
              disabled={!me || me.cash < 150}
              onClick={() => onAction({ type: 'BUILD_INDUSTRIAL', tileIndex })}
              className="bauhaus-btn w-full bg-[#e3000f] py-2 text-[11px] text-[#faf8f3] disabled:opacity-40"
            >
              {isVi
                ? 'Xây Xưởng CN ($150 · +60% thuê / -6 MT)'
                : 'Build Industrial ($150 · +60% rent / -6 Env)'}
            </button>
          )}
        </div>
      )}

      {isOwner && (
        <div className="mt-4 space-y-2">
          {tile.type === 'property' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                disabled={!buildCheck.allowed}
                onClick={() => onAction({ type: 'BUILD_HOUSE', tileIndex })}
                className="bauhaus-btn flex min-h-[42px] items-center justify-center gap-1 bg-[#146c43] py-2 text-xs text-[#faf8f3] disabled:opacity-35"
              >
                <Building2 className="h-3.5 w-3.5" />
                {prop?.houses === 4 ? (isVi ? 'Lên KS' : 'Hotel') : isVi ? 'Xây nhà' : 'Build'}
              </button>
              <button
                disabled={!sellCheck.allowed}
                onClick={() => onAction({ type: 'SELL_HOUSE', tileIndex })}
                className="bauhaus-btn min-h-[42px] bg-[#ffd300] py-2 text-xs text-[#141414] disabled:opacity-35"
              >
                {isVi ? 'Bán (+50%)' : 'Sell (+50%)'}
              </button>
            </div>
          )}
          {!prop?.mortgaged ? (
            <button
              disabled={!mortCheck.allowed}
              onClick={() => onAction({ type: 'MORTGAGE_PROPERTY', tileIndex })}
              className="bauhaus-btn flex min-h-[42px] w-full items-center justify-center gap-1.5 bg-[#f2eee3] py-2 text-xs text-[#e3000f] hover:bg-[#e3000f] hover:text-[#faf8f3] disabled:opacity-35"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {isVi ? 'Cầm cố đất' : 'Mortgage'} {mortCheck.value ? `(+$${mortCheck.value})` : ''}
            </button>
          ) : (
            <button
              disabled={!unmortCheck.allowed}
              onClick={() => onAction({ type: 'UNMORTGAGE_PROPERTY', tileIndex })}
              className="bauhaus-btn min-h-[42px] w-full bg-[#0057a8] py-2 text-xs text-[#faf8f3] disabled:opacity-35"
            >
              {isVi ? 'Chuộc đất' : 'Unmortgage'} {unmortCheck.cost ? `(-$${unmortCheck.cost})` : ''}
            </button>
          )}
          {!buildCheck.allowed && buildCheck.reason && tile.type === 'property' && (
            <p className="text-[11px] font-medium text-[#52504a]">• {buildCheck.reason}</p>
          )}
        </div>
      )}
    </div>
  );
}
