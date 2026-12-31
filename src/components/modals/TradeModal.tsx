'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, FileSignature, X } from 'lucide-react';
import { getMapById } from '@/data/maps';
import { areTeammates } from '@/engine/rules';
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
  const incoming =
    state.activeTrade && state.activeTrade.status === 'pending' && state.activeTrade.toPlayerId === myPlayerId
      ? state.activeTrade
      : null;
  const incomingOption =
    state.pendingOptionOffer && state.pendingOptionOffer.toPlayerId === myPlayerId
      ? state.pendingOptionOffer
      : null;

  const [mode, setMode] = useState<'trade' | 'option'>('trade');
  const [targetId, setTargetId] = useState(rivals[0]?.id ?? '');
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerTiles, setOfferTiles] = useState<number[]>([]);
  const [requestTiles, setRequestTiles] = useState<number[]>([]);
  const [offerJail, setOfferJail] = useState(0);
  const [requestJail, setRequestJail] = useState(0);
  const [counterMode, setCounterMode] = useState(false);

  // Option contract composer fields
  const [optTileIndex, setOptTileIndex] = useState<number | null>(null);
  const [optStrike, setOptStrike] = useState(200);
  const [optPremium, setOptPremium] = useState(40);
  const [optRounds, setOptRounds] = useState(3);

  const effectiveTargetId =
    counterMode && incoming
      ? incoming.fromPlayerId
      : rivals.some((r) => r.id === targetId)
        ? targetId
        : rivals[0]?.id ?? '';
  const target = state.players.find((p) => p.id === effectiveTargetId);

  const myTradable = useMemo(
    () => Object.values(state.properties).filter((p) => p.ownerId === myPlayerId && p.houses === 0),
    [state.properties, myPlayerId],
  );
  const targetTradable = useMemo(
    () => Object.values(state.properties).filter((p) => p.ownerId === effectiveTargetId && p.houses === 0),
    [state.properties, effectiveTargetId],
  );

  if (!open && !incoming && !incomingOption) return null;
  if (!me) return null;

  // Incoming Call Option Offer view
  if (incomingOption) {
    const buyer = state.players.find((p) => p.id === incomingOption.fromPlayerId);
    const tile = map.tiles[incomingOption.tileIndex];
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-4">
        <div className="bauhaus-card w-full max-w-md p-6">
          <h3 className="font-display flex items-center gap-2 text-lg font-extrabold text-[#141414]">
            <FileSignature className="h-5 w-5 text-[#0057a8]" />
            {isVi ? 'Đề nghị Hợp đồng Quyền chọn' : 'Incoming Call Option Offer'}
          </h3>
          <p className="mt-2 text-xs text-[#141414]">
            <strong>{buyer?.name}</strong>{' '}
            {isVi ? 'muốn mua quyền chọn đối với ô:' : 'wants a Call Option on:'}{' '}
            <strong>{isVi ? tile.nameVi ?? tile.name : tile.name}</strong>
          </p>
          <div className="mt-4 grid grid-cols-3 border-2 border-[#141414] bg-[#f2eee3] text-center">
            <div className="border-r-2 border-[#141414] p-2.5">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">{isVi ? 'Bạn nhận ngay' : 'Premium'}</div>
              <div className="font-mono-num text-sm font-extrabold text-[#146c43]">+${incomingOption.premium}</div>
            </div>
            <div className="border-r-2 border-[#141414] p-2.5">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">{isVi ? 'Giá chốt bán' : 'Strike'}</div>
              <div className="font-mono-num text-sm font-extrabold text-[#141414]">${incomingOption.strikePrice}</div>
            </div>
            <div className="p-2.5">
              <div className="text-[9px] font-bold uppercase text-[#52504a]">{isVi ? 'Thời hạn' : 'Term'}</div>
              <div className="font-mono-num text-sm font-extrabold text-[#0057a8]">
                {incomingOption.durationRounds} {isVi ? 'vòng' : 'rnd'}
              </div>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => onAction({ type: 'ACCEPT_OPTION' })}
              className="bauhaus-btn bg-[#146c43] py-2.5 text-xs text-[#faf8f3]"
            >
              {isVi ? 'Đồng ý bán quyền' : 'Accept Option'}
            </button>
            <button
              onClick={() => onAction({ type: 'REJECT_OPTION' })}
              className="bauhaus-btn bg-[#f2eee3] py-2.5 text-xs text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3]"
            >
              {isVi ? 'Từ chối' : 'Reject'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const toggleTile = (list: number[], setList: (v: number[]) => void, idx: number) => {
    setList(list.includes(idx) ? list.filter((i) => i !== idx) : [...list, idx]);
  };

  // Incoming Trade Offer view
  if (incoming && !counterMode) {
    const sender = state.players.find((p) => p.id === incoming.fromPlayerId);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-4">
        <div className="bauhaus-card w-full max-w-lg p-6">
          <h3 className="font-display flex items-center gap-2 text-lg font-extrabold text-[#141414]">
            <ArrowLeftRight className="h-5 w-5 text-[#0057a8]" />
            {isVi ? `Đề nghị giao dịch từ ${sender?.name}` : `Trade Offer from ${sender?.name}`}
          </h3>
          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div className="border-2 border-[#141414] bg-[#f2eee3] p-3">
              <p className="font-extrabold uppercase text-[#146c43]">{isVi ? 'Bạn nhận được' : 'You Receive'}</p>
              <p className="font-mono-num mt-1.5 text-sm font-extrabold text-[#141414]">${incoming.offerCash}</p>
              {incoming.offerJailCards > 0 && <p className="mt-1">Jail Card ×{incoming.offerJailCards}</p>}
              <ul className="mt-1.5 space-y-1">
                {incoming.offerTiles.map((idx) => (
                  <li key={idx} className="font-semibold text-[#141414]">
                    • {isVi ? map.tiles[idx].nameVi ?? map.tiles[idx].name : map.tiles[idx].name}
                    {state.properties[idx]?.mortgaged && <span className="ml-1 text-[#e3000f]">(M)</span>}
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-2 border-[#141414] bg-[#ffd300]/35 p-3">
              <p className="font-extrabold uppercase text-[#e3000f]">{isVi ? 'Bạn giao ra' : 'You Give'}</p>
              <p className="font-mono-num mt-1.5 text-sm font-extrabold text-[#141414]">${incoming.requestCash}</p>
              {incoming.requestJailCards > 0 && <p className="mt-1">Jail Card ×{incoming.requestJailCards}</p>}
              <ul className="mt-1.5 space-y-1">
                {incoming.requestTiles.map((idx) => (
                  <li key={idx} className="font-semibold text-[#141414]">
                    • {isVi ? map.tiles[idx].nameVi ?? map.tiles[idx].name : map.tiles[idx].name}
                    {state.properties[idx]?.mortgaged && <span className="ml-1 text-[#e3000f]">(M)</span>}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <button
              onClick={() => onAction({ type: 'ACCEPT_TRADE' })}
              className="bauhaus-btn bg-[#146c43] py-2.5 text-xs text-[#faf8f3]"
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
              className="bauhaus-btn bg-[#ffd300] py-2.5 text-xs text-[#141414]"
            >
              {isVi ? 'Phản đề nghị' : 'Counter'}
            </button>
            <button
              onClick={() => onAction({ type: 'REJECT_TRADE' })}
              className="bauhaus-btn bg-[#f2eee3] py-2.5 text-xs text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3]"
            >
              {isVi ? 'Từ chối' : 'Reject'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const submitTrade = () => {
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

  const submitOption = () => {
    if (!effectiveTargetId || optTileIndex === null) return;
    onAction({
      type: 'PROPOSE_OPTION',
      toPlayerId: effectiveTargetId,
      tileIndex: optTileIndex,
      strikePrice: optStrike,
      premium: optPremium,
      durationRounds: optRounds,
    });
    onClose();
  };

  const isTeammate = Boolean(target && myPlayerId && areTeammates(state, myPlayerId, target.id));
  const isMyTurn = state.players[state.currentPlayerIndex]?.id === myPlayerId;
  const submitTeamTransfer = () => {
    if (!target || !isTeammate) return;
    onAction({
      type: 'TEAM_TRANSFER',
      toPlayerId: target.id,
      cash: offerCash,
      tileIndices: offerTiles,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-3">
      <div className="bauhaus-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-3">
          <div>
            <h3 className="font-display flex items-center gap-2 text-lg font-extrabold text-[#141414]">
              {mode === 'option' ? (
                <FileSignature className="h-5 w-5 text-[#0057a8]" />
              ) : (
                <ArrowLeftRight className="h-5 w-5 text-[#e3000f]" />
              )}
              {counterMode
                ? isVi
                  ? 'Phản đề nghị Giao dịch'
                  : 'Counter-Offer'
                : isVi
                  ? 'Thương lượng & Hợp đồng'
                  : 'Trade & Option Desk'}
            </h3>
            <p className="font-mono-num text-[11px] font-medium text-[#52504a]">
              {isVi
                ? `Còn ${Math.max(0, state.settings.maxTradesPerTurn - me.tradesThisTurn)}/${state.settings.maxTradesPerTurn} lượt đề nghị`
                : `${Math.max(0, state.settings.maxTradesPerTurn - me.tradesThisTurn)}/${state.settings.maxTradesPerTurn} offers left`}
            </p>
          </div>
          <button
            onClick={() => {
              setCounterMode(false);
              onClose();
            }}
            className="border-2 border-[#141414] bg-[#f2eee3] p-1 hover:bg-[#e3000f] hover:text-[#faf8f3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Tabs (Trade vs Option Contract) */}
        {!counterMode && state.settings.optionContracts && (
          <div className="mt-4 grid grid-cols-2 border-2 border-[#141414] bg-[#e5dfd0]">
            <button
              onClick={() => setMode('trade')}
              className={`py-2 text-xs font-extrabold uppercase ${
                mode === 'trade' ? 'bg-[#ffd300] text-[#141414]' : 'text-[#52504a]'
              }`}
            >
              {isVi ? 'Trao đổi trực tiếp' : 'Direct Trade'}
            </button>
            <button
              onClick={() => setMode('option')}
              className={`border-l-2 border-[#141414] py-2 text-xs font-extrabold uppercase ${
                mode === 'option' ? 'bg-[#0057a8] text-[#faf8f3]' : 'text-[#52504a]'
              }`}
            >
              {isVi ? 'Hợp đồng Quyền chọn' : 'Call Option'}
            </button>
          </div>
        )}

        {!counterMode && (
          <div className="mt-4">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Đối tác' : 'Partner'}
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {rivals.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    setTargetId(r.id);
                    setRequestTiles([]);
                    setOptTileIndex(null);
                  }}
                  className={`border-2 border-[#141414] px-3 py-1.5 text-xs font-bold transition ${
                    effectiveTargetId === r.id
                      ? 'bg-[#141414] text-[#ffd300]'
                      : 'bg-[#f2eee3] text-[#141414]'
                  }`}
                >
                  {r.name} (${r.cash})
                </button>
              ))}
            </div>
          </div>
        )}

        {mode === 'option' && !counterMode ? (
          <div className="mt-4 space-y-4">
            <div>
              <label className="text-[11px] font-bold uppercase text-[#52504a]">
                {isVi ? 'Chọn ô đất muốn khóa quyền mua' : 'Select Target Tile'}
              </label>
              <div className="mt-1.5 grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {targetTradable.length === 0 ? (
                  <p className="col-span-full text-xs text-[#52504a]">
                    {isVi ? 'Đối tác chưa có ô đất trống nào để viết quyền chọn.' : 'No unimproved tiles available.'}
                  </p>
                ) : (
                  targetTradable.map((prop) => {
                    const t = map.tiles[prop.tileIndex];
                    const selected = optTileIndex === prop.tileIndex;
                    return (
                      <button
                        key={prop.tileIndex}
                        onClick={() => {
                          setOptTileIndex(prop.tileIndex);
                          setOptStrike(t.price ?? 200);
                          setOptPremium(Math.max(20, Math.round((t.price ?? 200) * 0.2)));
                        }}
                        className={`flex items-center justify-between border-2 border-[#141414] px-2.5 py-2 text-left text-xs font-bold ${
                          selected ? 'bg-[#ffd300] text-[#141414]' : 'bg-[#f2eee3] text-[#141414]'
                        }`}
                      >
                        <span className="truncate">{isVi ? t.nameVi ?? t.name : t.name}</span>
                        <span className="font-mono-num text-[10px]">${t.price}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="text-[11px] font-bold text-[#141414]">
                  {isVi ? 'Phí quyền chọn trả trước' : 'Upfront Premium'} (${optPremium})
                </label>
                <input
                  type="range"
                  min={10}
                  max={Math.max(20, me.cash)}
                  step={10}
                  value={Math.min(optPremium, Math.max(20, me.cash))}
                  onChange={(e) => setOptPremium(Number(e.target.value))}
                  className="mt-1 w-full accent-[#0057a8]"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#141414]">
                  {isVi ? 'Giá chốt mua cố định' : 'Strike Price'} (${optStrike})
                </label>
                <input
                  type="number"
                  min={10}
                  step={10}
                  value={optStrike}
                  onChange={(e) => setOptStrike(Math.max(10, Number(e.target.value)))}
                  className="mt-1 w-full border-2 border-[#141414] bg-[#f2eee3] px-2 py-1 font-mono-num text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#141414]">
                  {isVi ? 'Thời hạn' : 'Duration'}: {optRounds} {isVi ? 'vòng' : 'rnd'}
                </label>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={optRounds}
                  onChange={(e) => setOptRounds(Number(e.target.value))}
                  className="mt-1 w-full accent-[#e3000f]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="bauhaus-btn bg-[#f2eee3] px-4 py-2 text-xs text-[#141414]">
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              <button
                disabled={optTileIndex === null || me.cash < optPremium}
                onClick={submitOption}
                className="bauhaus-btn bg-[#0057a8] px-5 py-2 text-xs text-[#faf8f3] disabled:opacity-40"
              >
                {isVi ? 'Gửi đề nghị Quyền chọn' : 'Send Option Offer'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="border-2 border-[#141414] bg-[#f2eee3] p-3">
                <p className="text-xs font-extrabold uppercase text-[#e3000f]">
                  {isVi ? 'Bạn đưa ra' : 'Your Offer'}
                </p>
                <div className="mt-2">
                  <label className="font-mono-num text-[11px] font-bold text-[#141414]">
                    ${offerCash} / ${me.cash}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={me.cash}
                    step={10}
                    value={offerCash}
                    onChange={(e) => setOfferCash(Number(e.target.value))}
                    className="w-full accent-[#e3000f]"
                  />
                </div>
                {me.jailFreeCards > 0 && (
                  <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#141414]">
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
                        className={`flex w-full items-center justify-between border-2 border-[#141414] px-2 py-1.5 text-left text-xs font-bold ${
                          checked ? 'bg-[#ffd300] text-[#141414]' : 'bg-[#faf8f3] text-[#141414]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="h-2.5 w-2.5 border border-[#141414]" style={{ backgroundColor: t.groupColor ?? '#52504a' }} />
                          {isVi ? t.nameVi ?? t.name : t.name}
                        </span>
                        <span className="font-mono-num text-[10px]">${t.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-2 border-[#141414] bg-[#f2eee3] p-3">
                <p className="text-xs font-extrabold uppercase text-[#0057a8]">
                  {target ? (isVi ? `Yêu cầu từ ${target.name}` : `Request from ${target.name}`) : '—'}
                </p>
                <div className="mt-2">
                  <label className="font-mono-num text-[11px] font-bold text-[#141414]">
                    ${requestCash} / ${target?.cash ?? 0}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={target?.cash ?? 0}
                    step={10}
                    value={requestCash}
                    onChange={(e) => setRequestCash(Number(e.target.value))}
                    className="w-full accent-[#0057a8]"
                  />
                </div>
                {(target?.jailFreeCards ?? 0) > 0 && (
                  <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#141414]">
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
                        className={`flex w-full items-center justify-between border-2 border-[#141414] px-2 py-1.5 text-left text-xs font-bold ${
                          checked ? 'bg-[#0057a8] text-[#faf8f3]' : 'bg-[#faf8f3] text-[#141414]'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          <span className="h-2.5 w-2.5 border border-[#141414]" style={{ backgroundColor: t.groupColor ?? '#52504a' }} />
                          {isVi ? t.nameVi ?? t.name : t.name}
                        </span>
                        <span className="font-mono-num text-[10px]">${t.price}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                onClick={() => {
                  setCounterMode(false);
                  onClose();
                }}
                className="bauhaus-btn bg-[#f2eee3] px-4 py-2 text-xs text-[#141414]"
              >
                {isVi ? 'Hủy' : 'Cancel'}
              </button>
              {isTeammate && isMyTurn && !counterMode && (
                <button
                  disabled={offerCash <= 0 && offerTiles.length === 0}
                  onClick={submitTeamTransfer}
                  className="bauhaus-btn bg-[#0057a8] px-4 py-2 text-xs text-[#faf8f3] disabled:opacity-40"
                >
                  {isVi ? 'Chuyển thẳng cho Đồng đội' : 'Instant Team Transfer'}
                </button>
              )}
              <button
                onClick={submitTrade}
                className="bauhaus-btn bg-[#e3000f] px-5 py-2 text-xs text-[#faf8f3]"
              >
                {isVi ? 'Gửi đề nghị' : 'Send Offer'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
