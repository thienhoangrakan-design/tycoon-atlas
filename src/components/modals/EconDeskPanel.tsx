'use client';

import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Coins,
  EyeOff,
  Globe2,
  Landmark,
  Leaf,
  Megaphone,
  TrendingUp,
} from 'lucide-react';
import { getMapById } from '@/data/maps';
import { getMacroModifiers, getMaxLoanAvailable } from '@/engine/rules';
import type { ClientGameAction, CurrencyCode, GameState, MacroCyclePhase } from '@/engine/types';

interface EconDeskPanelProps {
  state: GameState;
  myPlayerId: string | null;
  isVi: boolean;
  onAction: (action: ClientGameAction) => void;
}

const CURRENCY_META: Record<CurrencyCode, { name: string; sideVi: string; sideEn: string }> = {
  AUR: { name: 'Aureus', sideVi: 'Cạnh Dưới (0–9)', sideEn: 'Bottom Side (0–9)' },
  DUC: { name: 'Ducato', sideVi: 'Cạnh Trái (10–19)', sideEn: 'Left Side (10–19)' },
  DRA: { name: 'Drachma', sideVi: 'Cạnh Trên (20–29)', sideEn: 'Top Side (20–29)' },
  DEN: { name: 'Denar', sideVi: 'Cạnh Phải (30–39)', sideEn: 'Right Side (30–39)' },
};

const MACRO_ORDER: MacroCyclePhase[] = ['growth', 'boom', 'bust', 'recovery'];

export function EconDeskPanel({ state, myPlayerId, isVi, onAction }: EconDeskPanelProps) {
  const mode = state.settings.mode;
  const econ = state.econ;
  const map = getMapById(state.mapId);
  const me = state.players.find((p) => p.id === myPlayerId) ?? null;

  // Equity listing form
  const [listTile, setListTile] = useState<number>(0);
  const [listQty, setListQty] = useState(1);
  const [listPrice, setListPrice] = useState(60);

  // Monetary Policy Governor levers
  const [polRate, setPolRate] = useState<number>(0.1);
  const [polStim, setPolStim] = useState<number>(0);
  const [polTax, setPolTax] = useState<number>(0);

  if (!econ) return null;

  // 1. Boom & Bust Cycle
  if (mode === 'boom_bust') {
    const mods = getMacroModifiers(econ.macroPhase);
    const maxLoan = me ? getMaxLoanAvailable(state, me) : 0;
    return (
      <div className="space-y-3 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <Activity className="h-3.5 w-3.5 text-[#e3000f]" />
            {isVi ? 'Chu Kỳ Kinh Tế' : 'Boom & Bust Cycle'}
          </span>
          <span className="font-mono-num text-[10px] font-bold text-[#52504a]">
            {isVi ? `Đến V${econ.macroPhaseEndsAtRound}` : `Thru R${econ.macroPhaseEndsAtRound}`}
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1">
          {MACRO_ORDER.map((ph) => {
            const m = getMacroModifiers(ph);
            const active = econ.macroPhase === ph;
            return (
              <div
                key={ph}
                className={`border border-[#141414] p-1 text-center text-[9px] font-bold ${
                  active
                    ? ph === 'bust'
                      ? 'bg-[#e3000f] text-[#faf8f3]'
                      : ph === 'boom'
                        ? 'bg-[#ffd300] text-[#141414]'
                        : 'bg-[#0057a8] text-[#faf8f3]'
                    : 'bg-[#f2eee3] text-[#52504a]'
                }`}
              >
                {isVi ? m.labelVi : m.labelEn}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-1 border border-[#141414] bg-[#f2eee3] p-2 text-center font-mono-num text-[10px]">
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Lãi vay' : 'Rate'}</div>
            <div className="font-extrabold text-[#e3000f]">{Math.round(mods.interestRate * 100)}%</div>
          </div>
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Giá đất' : 'Buy'}</div>
            <div className="font-extrabold">×{mods.buyMult}</div>
          </div>
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Thuê' : 'Rent'}</div>
            <div className="font-extrabold text-[#146c43]">×{mods.rentMult}</div>
          </div>
        </div>

        {me && !me.bankrupt && (
          <div className="space-y-1.5 border-t border-[#141414]/30 pt-2">
            <div className="flex justify-between font-mono-num text-[10px] font-bold">
              <span>{isVi ? 'Dư nợ:' : 'Debt:'} ${me.bankDebt ?? 0}</span>
              <span className="text-[#0057a8]">{isVi ? 'Hạn mức:' : 'Limit:'} ${maxLoan}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                disabled={maxLoan < 100}
                onClick={() => onAction({ type: 'TAKE_LOAN', amount: 100 })}
                className="bauhaus-btn bg-[#ffd300] py-1 text-[10px] text-[#141414] disabled:opacity-40"
              >
                {isVi ? 'Vay +$100' : 'Borrow $100'}
              </button>
              <button
                disabled={maxLoan < 250}
                onClick={() => onAction({ type: 'TAKE_LOAN', amount: 250 })}
                className="bauhaus-btn bg-[#ffd300] py-1 text-[10px] text-[#141414] disabled:opacity-40"
              >
                {isVi ? 'Vay +$250' : 'Borrow $250'}
              </button>
            </div>
            {(me.bankDebt ?? 0) > 0 && (
              <button
                disabled={me.cash <= 0}
                onClick={() => onAction({ type: 'REPAY_LOAN', amount: Math.min(me.bankDebt, me.cash) })}
                className="bauhaus-btn w-full bg-[#146c43] py-1 text-[10px] text-[#faf8f3] disabled:opacity-40"
              >
                {isVi ? `Trả nợ (${Math.min(me.bankDebt, me.cash)}$)` : `Repay ($${Math.min(me.bankDebt, me.cash)})`}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // 2. Equity & Stock Exchange
  if (mode === 'equity') {
    const myHoldings = Object.entries(econ.tileShares ?? {})
      .map(([idxStr, mapH]) => ({ idx: Number(idxStr), qty: mapH[myPlayerId ?? ''] ?? 0 }))
      .filter((h) => h.qty > 0);
    const activeListTile = myHoldings.some((h) => h.idx === listTile) ? listTile : myHoldings[0]?.idx ?? -1;

    return (
      <div className="space-y-3 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <TrendingUp className="h-3.5 w-3.5 text-[#0057a8]" />
            {isVi ? 'Sàn Giao Dịch Cổ Phần' : 'Equity Exchange'}
          </span>
          <span className="font-mono-num text-[10px] font-bold text-[#0057a8]">
            {econ.equityOffers.length} {isVi ? 'lệnh' : 'asks'}
          </span>
        </div>

        {/* Open Listings */}
        <div className="space-y-1.5">
          {econ.equityOffers.length === 0 ? (
            <p className="text-[11px] text-[#52504a]">
              {isVi ? 'Chưa có cổ phần rao bán trên sàn.' : 'No active share listings.'}
            </p>
          ) : (
            econ.equityOffers.map((o) => {
              const t = map.tiles[o.tileIndex];
              const isMine = o.sellerId === myPlayerId;
              const total = o.shares * o.pricePerShare;
              return (
                <div key={o.id} className="border border-[#141414] bg-[#f2eee3] p-2 text-[11px]">
                  <div className="flex justify-between font-bold">
                    <span className="truncate">{isVi ? t?.nameVi ?? t?.name : t?.name}</span>
                    <span className="font-mono-num text-[#e3000f]">{o.shares} cp · ${o.pricePerShare}</span>
                  </div>
                  <div className="mt-1 flex justify-end gap-1">
                    {isMine ? (
                      <button
                        onClick={() => onAction({ type: 'CANCEL_SHARE_LISTING', offerId: o.id })}
                        className="border border-[#141414] bg-[#faf8f3] px-2 py-0.5 text-[10px] font-bold"
                      >
                        {isVi ? 'Hủy lệnh' : 'Cancel'}
                      </button>
                    ) : (
                      <button
                        disabled={!me || me.cash < total}
                        onClick={() => onAction({ type: 'BUY_LISTED_SHARES', offerId: o.id })}
                        className="border border-[#141414] bg-[#0057a8] px-2 py-0.5 text-[10px] font-bold text-[#faf8f3] disabled:opacity-40"
                      >
                        {isVi ? `Mua ($${total})` : `Buy ($${total})`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* List my shares */}
        {myHoldings.length > 0 && (
          <div className="space-y-1.5 border-t border-[#141414]/30 pt-2 text-[11px]">
            <p className="text-[10px] font-extrabold uppercase text-[#52504a]">
              {isVi ? 'Rao bán cổ phần của bạn' : 'List Your Shares'}
            </p>
            <select
              value={activeListTile}
              onChange={(e) => setListTile(Number(e.target.value))}
              className="w-full border border-[#141414] bg-[#f2eee3] px-2 py-1 text-[11px] font-bold"
            >
              {myHoldings.map((h) => (
                <option key={h.idx} value={h.idx}>
                  {isVi ? map.tiles[h.idx].nameVi ?? map.tiles[h.idx].name : map.tiles[h.idx].name} ({h.qty}/4)
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={1}
                max={4}
                value={listQty}
                onChange={(e) => setListQty(Math.max(1, Math.min(4, Number(e.target.value))))}
                className="border border-[#141414] bg-[#f2eee3] px-2 py-1 font-mono-num text-[11px]"
                title={isVi ? 'Số lượng cổ phần' : 'Quantity'}
              />
              <input
                type="number"
                min={10}
                step={10}
                value={listPrice}
                onChange={(e) => setListPrice(Math.max(10, Number(e.target.value)))}
                className="border border-[#141414] bg-[#f2eee3] px-2 py-1 font-mono-num text-[11px]"
                title={isVi ? 'Giá mỗi cổ phần' : 'Price per share'}
              />
            </div>
            <button
              onClick={() =>
                onAction({
                  type: 'LIST_SHARES',
                  tileIndex: activeListTile,
                  shares: listQty,
                  pricePerShare: listPrice,
                })
              }
              className="bauhaus-btn w-full bg-[#ffd300] py-1 text-[10px] text-[#141414]"
            >
              {isVi ? 'Đăng lệnh bán lên sàn' : 'Post Sell Order'}
            </button>
          </div>
        )}
      </div>
    );
  }

  // 3. Antitrust & Elasticity
  if (mode === 'antitrust') {
    const totalRent = state.players.reduce((a, p) => a + p.stats.rentCollected, 0);
    return (
      <div className="space-y-2.5 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <BarChart3 className="h-3.5 w-3.5 text-[#e3000f]" />
            {isVi ? 'Thị phần Doanh thu (Ngưỡng 40%)' : 'Market Rent Share (40% Cap)'}
          </span>
        </div>
        <div className="space-y-1.5">
          {state.players.map((p) => {
            const share = totalRent > 0 ? Math.round((p.stats.rentCollected / totalRent) * 100) : 0;
            const over = share > 40;
            return (
              <div key={p.id}>
                <div className="flex justify-between text-[10px] font-bold">
                  <span className="truncate">{p.name}</span>
                  <span className={`font-mono-num ${over ? 'text-[#e3000f]' : 'text-[#141414]'}`}>
                    {share}% {over ? '⚠' : ''}
                  </span>
                </div>
                <div className="relative mt-0.5 h-2.5 w-full border border-[#141414] bg-[#e5dfd0]">
                  <div
                    className="h-full"
                    style={{
                      width: `${Math.min(100, share)}%`,
                      backgroundColor: over ? '#e3000f' : p.cosmetics.tokenColor,
                    }}
                  />
                  <div className="absolute bottom-0 top-0 w-0.5 bg-[#141414]" style={{ left: '40%' }} />
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-[10px] text-[#52504a]">
          {isVi
            ? 'Bấm vào ô đất bạn sở hữu để chỉnh hệ số giá thuê (0.7×–1.8×). Vượt 1.4× khách sẽ đi đường vòng!'
            : 'Click any owned deed to tune rent markup (0.7×–1.8×). Above 1.4× triggers bypass!'}
        </p>
      </div>
    );
  }

  // 4. Externalities & Public Goods
  if (mode === 'externalities') {
    const prosp = econ.prosperityIndex;
    return (
      <div className="space-y-3 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <Leaf className="h-3.5 w-3.5 text-[#146c43]" />
            {isVi ? 'Thịnh Vượng / Môi Trường' : 'Shared Prosperity'}
          </span>
          <span
            className={`font-mono-num text-xs font-extrabold ${
              prosp < 50 ? 'text-[#e3000f]' : prosp >= 80 ? 'text-[#146c43]' : 'text-[#141414]'
            }`}
          >
            {prosp}/100
          </span>
        </div>
        <div className="h-3 w-full border-2 border-[#141414] bg-[#e5dfd0]">
          <div
            className="h-full"
            style={{
              width: `${Math.min(100, prosp)}%`,
              backgroundColor: prosp < 50 ? '#e3000f' : prosp >= 80 ? '#146c43' : '#ffd300',
            }}
          />
        </div>
        <div className="space-y-2">
          {econ.publicProjects.map((pr) => {
            const pct = Math.min(100, Math.round((pr.funded / pr.targetCost) * 100));
            return (
              <div key={pr.id} className="border border-[#141414] bg-[#f2eee3] p-2 text-[11px]">
                <div className="flex justify-between font-bold">
                  <span className="truncate">{isVi ? pr.nameVi : pr.nameEn}</span>
                  <span className="font-mono-num">
                    {pr.completed ? '✓ DONE' : `$${pr.funded}/$${pr.targetCost}`}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full border border-[#141414] bg-[#faf8f3]">
                  <div className="h-full bg-[#0057a8]" style={{ width: `${pct}%` }} />
                </div>
                {!pr.completed && me && (
                  <div className="mt-1.5 grid grid-cols-2 gap-1">
                    <button
                      disabled={me.cash < 50}
                      onClick={() => onAction({ type: 'CONTRIBUTE_PUBLIC_GOOD', projectId: pr.id, amount: 50 })}
                      className="border border-[#141414] bg-[#ffd300] py-0.5 text-[10px] font-bold disabled:opacity-40"
                    >
                      +$50
                    </button>
                    <button
                      disabled={me.cash < 100}
                      onClick={() => onAction({ type: 'CONTRIBUTE_PUBLIC_GOOD', projectId: pr.id, amount: 100 })}
                      className="border border-[#141414] bg-[#0057a8] py-0.5 text-[10px] font-bold text-[#faf8f3] disabled:opacity-40"
                    >
                      +$100
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. FX & Multi-Currency Trade
  if (mode === 'fx_trade') {
    const codes: CurrencyCode[] = ['AUR', 'DUC', 'DRA', 'DEN'];
    return (
      <div className="space-y-2.5 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <Globe2 className="h-3.5 w-3.5 text-[#0057a8]" />
            {isVi ? 'Tỷ Giá Thả Nổi 4 Vùng' : 'Floating FX Rates'}
          </span>
          <Coins className="h-3.5 w-3.5 text-[#141414]" />
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {codes.map((c) => {
            const rate = econ.fxRates[c] ?? 1;
            const up = rate > 1;
            return (
              <div key={c} className="border border-[#141414] bg-[#f2eee3] p-2">
                <div className="flex items-center justify-between font-mono-num text-xs font-extrabold">
                  <span>{c}</span>
                  <span className={up ? 'text-[#146c43]' : rate < 1 ? 'text-[#e3000f]' : 'text-[#141414]'}>
                    {up ? '▲ ' : rate < 1 ? '▼ ' : ''}
                    {rate.toFixed(2)}×
                  </span>
                </div>
                <p className="mt-0.5 text-[9px] font-semibold text-[#52504a]">
                  {CURRENCY_META[c].name} · {isVi ? CURRENCY_META[c].sideVi : CURRENCY_META[c].sideEn}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 6. Speculation & Asymmetric Rumors
  if (mode === 'speculation') {
    const myRumors = econ.rumors;
    return (
      <div className="space-y-2.5 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <EyeOff className="h-3.5 w-3.5 text-[#e3000f]" />
            {isVi ? 'Tin Đồn Thị Trường (Mật)' : 'Confidential Market Rumors'}
          </span>
        </div>
        {myRumors.length === 0 ? (
          <p className="text-[11px] text-[#52504a]">
            {isVi ? 'Bạn không nhận được tin mật nào vòng này.' : 'No confidential rumors received.'}
          </p>
        ) : (
          <div className="space-y-2">
            {myRumors.map((r) => (
              <div
                key={r.id}
                className={`border-2 border-[#141414] p-2 text-[11px] ${
                  r.resolved ? 'bg-[#e5dfd0]' : 'bg-[#ffd300]'
                }`}
              >
                <div className="flex justify-between font-mono-num text-[9px] font-extrabold uppercase">
                  <span>{r.resolved ? (r.isTrue ? 'TRUE' : 'NOISE') : 'CONFIDENTIAL'}</span>
                  <span>R{r.resolvesAtRound}</span>
                </div>
                <p className="mt-1 font-bold text-[#141414]">
                  {isVi ? r.headlineVi : r.headlineEn}
                </p>
                {!r.resolved && (
                  <button
                    onClick={() => onAction({ type: 'SPREAD_RUMOR', rumorId: r.id })}
                    className="bauhaus-btn mt-1.5 flex w-full items-center justify-center gap-1 bg-[#141414] py-1 text-[10px] text-[#faf8f3]"
                  >
                    <Megaphone className="h-3 w-3" />
                    {isVi ? 'Tung tin ra cả bàn (Thổi giá)' : 'Broadcast Rumor'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 7. Monetary & Fiscal Policy
  if (mode === 'monetary_policy') {
    const gov = state.players[econ.governorIndex];
    const isGov = Boolean(gov && gov.id === myPlayerId);
    const alreadyChanged = econ.policyChangedAtRound === state.round;
    const maxLoan = me ? getMaxLoanAvailable(state, me) : 0;

    return (
      <div className="space-y-3 border-2 border-[#141414] bg-[#faf8f3] p-3">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-1.5">
          <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <Landmark className="h-3.5 w-3.5 text-[#0057a8]" />
            {isVi ? 'Quốc Khố & Chính Sách' : 'Treasury Policy'}
          </span>
          <span className="font-mono-num text-[10px] font-bold text-[#e3000f]">
            CPI {econ.priceLevelIndex}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 border border-[#141414] bg-[#f2eee3] p-2 text-center font-mono-num text-[10px]">
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Thống đốc' : 'Gov.'}</div>
            <div className="truncate font-extrabold">{gov?.name ?? '—'}</div>
          </div>
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Lãi suất' : 'Rate'}</div>
            <div className="font-extrabold text-[#e3000f]">{Math.round(econ.baseInterestRate * 100)}%</div>
          </div>
          <div>
            <div className="text-[9px] text-[#52504a]">{isVi ? 'Thuế TS' : 'Tax'}</div>
            <div className="font-extrabold text-[#0057a8]">{Math.round(econ.wealthTaxRate * 100)}%</div>
          </div>
        </div>

        {isGov && !alreadyChanged && (
          <div className="space-y-2 border-2 border-[#141414] bg-[#ffd300]/45 p-2 text-[10px]">
            <p className="font-extrabold uppercase">{isVi ? 'Bạn đang là Thống đốc!' : 'You are Governor!'}</p>
            <div className="grid grid-cols-3 gap-1">
              {[0.04, 0.1, 0.18].map((r) => (
                <button
                  key={r}
                  onClick={() => setPolRate(r)}
                  className={`border border-[#141414] py-1 font-mono-num font-bold ${
                    polRate === r ? 'bg-[#141414] text-[#ffd300]' : 'bg-[#faf8f3]'
                  }`}
                >
                  {Math.round(r * 100)}%
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[0, 150, 300].map((st) => (
                <button
                  key={st}
                  onClick={() => setPolStim(st)}
                  className={`border border-[#141414] py-1 font-mono-num font-bold ${
                    polStim === st ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#faf8f3]'
                  }`}
                >
                  +${st}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[0, 0.05, 0.1].map((tx) => (
                <button
                  key={tx}
                  onClick={() => setPolTax(tx)}
                  className={`border border-[#141414] py-1 font-mono-num font-bold ${
                    polTax === tx ? 'bg-[#0057a8] text-[#faf8f3]' : 'bg-[#faf8f3]'
                  }`}
                >
                  Tax {Math.round(tx * 100)}%
                </button>
              ))}
            </div>
            <button
              onClick={() =>
                onAction({
                  type: 'SET_MONETARY_POLICY',
                  interestRate: polRate,
                  stimulusAmount: polStim,
                  wealthTaxRate: polTax,
                })
              }
              className="bauhaus-btn w-full bg-[#141414] py-1.5 text-[10px] text-[#ffd300]"
            >
              {isVi ? 'Ban hành Chính sách' : 'Enact Policy'}
            </button>
          </div>
        )}

        {me && !me.bankrupt && (
          <div className="space-y-1.5 border-t border-[#141414]/30 pt-2">
            <div className="flex justify-between font-mono-num text-[10px] font-bold">
              <span>{isVi ? 'Nợ:' : 'Debt:'} ${me.bankDebt ?? 0}</span>
              <span>{isVi ? 'Hạn mức:' : 'Limit:'} ${maxLoan}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                disabled={maxLoan < 150}
                onClick={() => onAction({ type: 'TAKE_LOAN', amount: 150 })}
                className="bauhaus-btn bg-[#ffd300] py-1 text-[10px] text-[#141414] disabled:opacity-40"
              >
                {isVi ? 'Vay +$150' : 'Borrow $150'}
              </button>
              <button
                disabled={(me.bankDebt ?? 0) <= 0 || me.cash <= 0}
                onClick={() => onAction({ type: 'REPAY_LOAN', amount: Math.min(me.bankDebt, me.cash) })}
                className="bauhaus-btn bg-[#146c43] py-1 text-[10px] text-[#faf8f3] disabled:opacity-40"
              >
                {isVi ? 'Trả nợ' : 'Repay'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
