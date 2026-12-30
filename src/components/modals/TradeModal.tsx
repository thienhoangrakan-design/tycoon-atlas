'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import { getMapById } from '@/data/maps';
import type { ClientGameAction, GameState } from '@/engine/types';

interface TradeModalProps {
  open: boolean;
  onClose: () => void;
  state: GameState;
  myPlayerId: string | null;
  isVi: boolean;
  onAction: (action: ClientGameAction) => void;
}

export function TradeModal({ open, onClose, state, myPlayerId, isVi, onAction }: TradeModalProps) {
  const map = getMapById(state.mapId);
  const me = state.players.find((p) => p.id === myPlayerId);
  const rivals = state.players.filter((p) => !p.bankrupt && p.id !== myPlayerId);
  const incoming = state.activeTrade && state.activeTrade.status === 'pending' && state.activeTrade.toPlayerId === myPlayerId ? state.activeTrade : null;

  const [targetId, setTargetId] = useState(rivals[0]?.id ?? '');
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerTiles, setOfferTiles] = useState<number[]>([]);
  const [requestTiles, setRequestTiles] = useState<number[]>([]);
  const [offerJail, setOfferJail] = useState(0);
  const [requestJail, setRequestJail] = useState(0);
  const [counterMode, setCounterMode] = useState(false);

  const effectiveTargetId = counterMode && incoming ? incoming.fromPlayerId : (rivals.some((r) => r.id === targetId) ? targetId : rivals[0]?.id ?? '');
  const target = state.players.find((p) => p.id === effectiveTargetId);

  const myTradable = useMemo(
    () =>
      Object.values(state.properties).filter(
        (p) => p.ownerId === myPlayerId && p.houses === 0,
      ),
    [state.properties, myPlayerId],
  );
  const targetTradable = useMemo(
    () =>
      Object.values(state.properties).filter(
        (p) => p.ownerId === effectiveTargetId && p.houses === 0,
      ),
    [state.properties, effectiveTargetId],
  );

  if (!open && !incoming) return null;
  if (!me) return null;

  const toggleTile = (list: number[], setList: (v: number[]) => void, idx: number) => {
    setList(list.includes(idx) ? list.filter((i) => i !== idx) : [...list, idx]);
  };

  // Incoming Trade Offer view
  if (incoming && !counterMode) {
    const sender = state.players.find((p) => p.id === incoming.fromPlayerId);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
        <div className="w-full max-w-lg rounded-2xl border border-sky-500/50 bg-slate-900 p-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-lg font-bold text-white">
              <ArrowLeftRight className="h-5 w-5 text-sky-400" />
              {isVi ? `Đề nghị giao dịch từ ${sender?.name}` : `Trade Offer from ${sender?.name}`}
            </h3>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-emerald-500/30 bg-slate-950 p-3">
              <p className="font-bold text-emerald-400">{isVi ? 'Bạn nhận được' : 'You Receive'}</p>
              <p className="mt-1.5 text-sm font-bold text-white">${incoming.offerCash}</p>
              {incoming.offerJailCards > 0 && <p className="mt-1 text-slate-300">🎫 {incoming.offerJailCards} Jail Card</p>}
              <ul className="mt-1.5 space-y-1">
                {incoming.offerTiles.map((idx) => (
                  <li key={idx} className="text-slate-200">
                    • {isVi ? map.tiles[idx].nameVi ?? map.tiles[idx].name : map.tiles[idx].name}
                    {state.properties[idx]?.mortgaged && <span className="ml-1 text-red-400">(M)</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-slate-950 p-3">
              <p className="font-bold text-amber-400">{isVi ? 'Bạn giao ra' : 'You Give'}</p>
              <p className="mt-1.5 text-sm font-bold text-white">${incoming.requestCash}</p>
              {incoming.requestJailCards > 0 && <p className="mt-1 text-slate-300">🎫 {incoming.requestJailCards} Jail Card</p>}
              <ul className="mt-1.5 space-y-1">
                {incoming.requestTiles.map((idx) => (
                  <li key={idx} className="text-slate-200">
                    • {isVi ? map.tiles[idx].nameVi ?? map.tiles[idx].name : map.tiles[idx].name}
                    {state.properties[idx]?.mortgaged && <span className="ml-1 text-red-400">(M)</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <button
              onClick={() => onAction({ type: 'ACCEPT_TRADE' })}
              className="rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
            >
              {isVi ? 'Chấp nhận' : 'Accept'}
            </button>
            <button
              onClick={() => {
                setOfferCash(incoming.requestCash);
                setOfferTiles(incoming.requestTiles);
                setOfferJail(incoming.requestJailCards);
                setRequestCash(incoming.offerCash);
                setRequestTiles(incoming.offerTiles);
                setRequestJail(incoming.offerJailCards);
                setCounterMode(true);
              }}
              className="rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-sky-400"
            >
              {isVi ? 'Phản đề nghị' : 'Counter'}
            </button>
            <button
              onClick={() => onAction({ type: 'REJECT_TRADE' })}
              className="rounded-xl bg-slate-800 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-700"
            >
              {isVi ? 'Từ chối' : 'Reject'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Trade composer / counter-offer composer
  const submit = () => {
    if (counterMode && incoming) {
      onAction({
        type: 'COUNTER_TRADE',
        offerCash,
        offerTiles,
        offerJailCards: offerJail,
        requestCash,
        requestTiles,
        requestJailCards: requestJail,
      });
      setCounterMode(false);
    } else if (effectiveTargetId) {
      onAction({
        type: 'PROPOSE_TRADE',
        toPlayerId: effectiveTargetId,
        offerCash,
        offerTiles,
        offerJailCards: offerJail,
        requestCash,
        requestTiles,
        requestJailCards: requestJail,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="flex items-center gap-2 text-lg font-bold text-white">
              <ArrowLeftRight className="h-5 w-5 text-amber-400" />
              {counterMode ? (isVi ? 'Phản đề nghị Giao dịch' : 'Counter-Offer') : isVi ? 'Thương lượng & Trao đổi' : 'Negotiate Trade'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {isVi
                ? `Còn ${Math.max(0, state.settings.maxTradesPerTurn - me.tradesThisTurn)}/${state.settings.maxTradesPerTurn} lượt đề nghị trong lượt này`
                : `${Math.max(0, state.settings.maxTradesPerTurn - me.tradesThisTurn)}/${state.settings.maxTradesPerTurn} offers left this turn`}
            </p>
          </div>
          <button
            onClick={() => {
              setCounterMode(false);
              onClose();
            }}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!counterMode && (
          <div className="mt-4">
            <label className="text-xs font-semibold text-slate-400">{isVi ? 'Đối tác' : 'Partner'}</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {rivals.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    setTargetId(r.id);
                    setRequestTiles([]);
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    effectiveTargetId === r.id
                      ? 'border-amber-500 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-950 text-slate-300'
                  }`}
                >
                  {r.name} (${r.cash})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
            <p className="text-xs font-bold text-amber-400">{isVi ? 'Bạn đưa ra' : 'Your Offer'}</p>
            <div className="mt-2">
              <label className="text-[11px] text-slate-400">${offerCash} / ${me.cash}</label>
              <input
                type="range"
                min={0}
                max={me.cash}
                step={10}
                value={offerCash}
                onChange={(e) => setOfferCash(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
            {me.jailFreeCards > 0 && (
              <label className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={offerJail > 0}
                  onChange={(e) => setOfferJail(e.target.checked ? 1 : 0)}
                />
                {isVi ? 'Kèm 1 thẻ thoát tù' : 'Include 1 Jail Free card'}
              </label>
            )}
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {myTradable.map((prop) => {
                const t = map.tiles[prop.tileIndex];
                const checked = offerTiles.includes(prop.tileIndex);
                return (
                  <button
                    key={prop.tileIndex}
                    onClick={() => toggleTile(offerTiles, setOfferTiles, prop.tileIndex)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left text-xs ${
                      checked ? 'border-amber-500 bg-amber-500/20 text-white' : 'border-slate-800 bg-slate-900 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: t.groupColor ?? '#64748b' }} />
                      {isVi ? t.nameVi ?? t.name : t.name}
                    </span>
                    <span className="text-[10px] text-slate-400">${t.price}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
            <p className="text-xs font-bold text-emerald-400">
              {target ? (isVi ? `Yêu cầu từ ${target.name}` : `Request from ${target.name}`) : '—'}
            </p>
            <div className="mt-2">
              <label className="text-[11px] text-slate-400">${requestCash} / ${target?.cash ?? 0}</label>
              <input
                type="range"
                min={0}
                max={target?.cash ?? 0}
                step={10}
                value={requestCash}
                onChange={(e) => setRequestCash(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
            {(target?.jailFreeCards ?? 0) > 0 && (
              <label className="mt-2 flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={requestJail > 0}
                  onChange={(e) => setRequestJail(e.target.checked ? 1 : 0)}
                />
                {isVi ? 'Yêu cầu 1 thẻ thoát tù' : 'Request 1 Jail Free card'}
              </label>
            )}
            <div className="mt-2 max-h-40 space-y-1 overflow-y-auto">
              {targetTradable.map((prop) => {
                const t = map.tiles[prop.tileIndex];
                const checked = requestTiles.includes(prop.tileIndex);
                return (
                  <button
                    key={prop.tileIndex}
                    onClick={() => toggleTile(requestTiles, setRequestTiles, prop.tileIndex)}
                    className={`flex w-full items-center justify-between rounded-lg border px-2 py-1.5 text-left text-xs ${
                      checked ? 'border-emerald-500 bg-emerald-500/20 text-white' : 'border-slate-800 bg-slate-900 text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: t.groupColor ?? '#64748b' }} />
                      {isVi ? t.nameVi ?? t.name : t.name}
                    </span>
                    <span className="text-[10px] text-slate-400">${t.price}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={() => {
              setCounterMode(false);
              onClose();
            }}
            className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300"
          >
            {isVi ? 'Hủy' : 'Cancel'}
          </button>
          <button
            onClick={submit}
            className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            {isVi ? 'Gửi đề nghị' : 'Send Offer'}
          </button>
        </div>
      </div>
    </div>
  );
}
