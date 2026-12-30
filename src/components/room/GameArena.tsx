'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Dice5,
  Headphones,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Shield,
  Sparkles,
  UserX,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { getMapById } from '@/data/maps';
import { getGlobalEventById } from '@/data/global-events';
import { getTycoonById } from '@/data/tycoons';
import { calculateBuyPrice, calculateJailFine, calculateMortgagedTransferKeepFee, calculateNetWorth, calculateUnmortgageCost } from '@/engine/rules';
import type { ClientGameAction, GameState } from '@/engine/types';
import { getDict, type Locale } from '@/i18n';
import type { ChatItem, FloatingEmote } from '@/store/gameStore';
import { Board3D } from '../board/Board3D';
import { AuctionModal } from '../modals/AuctionModal';
import { TradeModal } from '../modals/TradeModal';
import { TileDeedDrawer } from '../modals/TileDeedDrawer';

const EMOTES = ['🎉', '😂', '😭', '🔥', '💰', '🤝', '👑', '💀'];

interface GameArenaProps {
  state: GameState;
  myPlayerId: string | null;
  locale: Locale;
  themeId: string;
  soundEnabled: boolean;
  onToggleSound: () => void;
  chat: ChatItem[];
  floatingEmotes: FloatingEmote[];
  selectedTileIndex: number | null;
  onSelectTile: (idx: number | null) => void;
  onAction: (action: ClientGameAction) => void;
  onSendChat: (text: string, emote?: string) => void;
  onVoteKick: (targetPlayerId: string) => void;
  voiceJoined: boolean;
  voiceMuted: boolean;
  voiceDeafened: boolean;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
}

export function GameArena({
  state,
  myPlayerId,
  locale,
  themeId,
  soundEnabled,
  onToggleSound,
  chat,
  floatingEmotes,
  selectedTileIndex,
  onSelectTile,
  onAction,
  onSendChat,
  onVoteKick,
  voiceJoined,
  voiceMuted,
  voiceDeafened,
  onToggleVoice,
  onToggleMute,
  onToggleDeafen,
}: GameArenaProps) {
  const t = getDict(locale);
  const isVi = locale === 'vi';
  const map = getMapById(state.mapId);
  const activePlayer = state.players[state.currentPlayerIndex];
  const me = state.players.find((p) => p.id === myPlayerId) ?? null;
  const isMyTurn = Boolean(me && activePlayer?.id === me.id && !me.bankrupt);

  const [rightTab, setRightTab] = useState<'chat' | 'props' | 'log' | 'codex'>('chat');
  const [tradeOpen, setTradeOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [now, setNow] = useState(Date.now());
  const [lastRevealedCardId, setLastRevealedCardId] = useState<string | null>(null);
  const [showCardPopup, setShowCardPopup] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (state.lastCardDrawn && `${state.lastCardDrawn.cardId}-${state.lastCardDrawn.drawnAt}` !== lastRevealedCardId) {
      setLastRevealedCardId(`${state.lastCardDrawn.cardId}-${state.lastCardDrawn.drawnAt}`);
      setShowCardPopup(true);
      const timer = setTimeout(() => setShowCardPopup(false), 4500);
      return () => clearTimeout(timer);
    }
  }, [state.lastCardDrawn, lastRevealedCardId]);

  const timerLeft = state.phaseDeadlineAt ? Math.max(0, Math.ceil((state.phaseDeadlineAt - now) / 1000)) : null;
  const activeEvt = state.activeGlobalEvent ? getGlobalEventById(state.activeGlobalEvent.eventId) : null;
  const buyTile = state.pendingBuyTile !== null ? map.tiles[state.pendingBuyTile] : null;
  const buyPrice = buyTile && me ? calculateBuyPrice(state, buyTile, me) : 0;

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  // Vanderbilt teleport target stations
  const ownedStations = me
    ? map.tiles.filter((tl) => tl.type === 'station' && state.properties[tl.index]?.ownerId === me.id)
    : [];
  const canVanderbiltTeleport =
    isMyTurn &&
    state.phase === 'pre_roll' &&
    state.settings.cardMode &&
    me?.tycoonId === 'vanderbilt' &&
    state.round >= (me?.vanderbiltCooldownRound ?? 0) &&
    ownedStations.length >= 2 &&
    map.tiles[me.position]?.type === 'station' &&
    state.properties[me.position]?.ownerId === me.id;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#070b14]">
      {/* Top Compact HUD */}
      <header className="flex shrink-0 items-center justify-between border-b border-slate-800/90 bg-slate-950/90 px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="font-bold tracking-tight text-amber-400">TYCOON ATLAS</span>
          <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
            {state.roomCode}
          </span>
          <span className="hidden text-xs text-slate-400 sm:inline">
            {isVi ? map.nameVi : map.nameEn} • {t.round} {state.round}
            {state.settings.maxRounds > 0 ? `/${state.settings.maxRounds}` : ''}
          </span>
          {activeEvt && (
            <span
              className="hidden items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white md:flex"
              style={{ backgroundColor: `${activeEvt.color}cc` }}
            >
              <Zap className="h-3 w-3" />
              {map.era === 'ancient'
                ? isVi
                  ? activeEvt.ancientTitleVi
                  : activeEvt.ancientTitleEn
                : isVi
                  ? activeEvt.titleVi
                  : activeEvt.titleEn}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {state.settings.supplyLimit && (
            <span className="hidden rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 md:inline">
              🏠 {state.housesRemaining} • 🏨 {state.hotelsRemaining}
            </span>
          )}
          {timerLeft !== null && (
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                timerLeft <= 10 ? 'bg-red-500/20 text-red-300' : 'bg-slate-800 text-amber-300'
              }`}
            >
              ⏱ {timerLeft}s
            </span>
          )}
          <button
            onClick={onToggleSound}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800"
            title="Sound"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
          </button>
        </div>
      </header>

      {/* Main 3-Column Desktop-First Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_1fr_300px]">
        {/* Left Rail: Players + Voice Chat */}
        <aside className="flex flex-col justify-between overflow-y-auto border-r border-slate-800/80 bg-slate-950/60 p-3">
          <div className="space-y-2">
            {state.players.map((p) => {
              const isTurn = activePlayer?.id === p.id && state.status === 'playing';
              const ty = getTycoonById(p.tycoonId);
              const worth = calculateNetWorth(state, p);
              return (
                <div
                  key={p.id}
                  className={`relative rounded-xl border p-2.5 transition ${
                    p.bankrupt
                      ? 'border-slate-800 bg-slate-950/40 opacity-45'
                      : isTurn
                        ? 'border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10'
                        : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/50 text-[11px] font-extrabold text-white"
                      style={{ backgroundColor: p.cosmetics.tokenColor }}
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-bold text-white">{p.name}</span>
                        {p.isBot && <span className="rounded bg-sky-500/20 px-1 text-[9px] font-bold text-sky-300">AI</span>}
                        {p.inJail && <span className="rounded bg-red-500/20 px-1 text-[9px] font-bold text-red-300">JAIL</span>}
                      </div>
                      {ty && (
                        <p className="truncate text-[10px] text-amber-300/90">
                          {isVi ? ty.nameVi : ty.name}
                        </p>
                      )}
                    </div>
                    {!p.isBot && p.id !== myPlayerId && !p.bankrupt && (
                      <button
                        onClick={() => onVoteKick(p.id)}
                        title={t.voteKick}
                        className="rounded p-1 text-slate-600 hover:bg-red-500/15 hover:text-red-400"
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between text-xs">
                    <span className="font-extrabold text-emerald-400">${p.cash.toLocaleString()}</span>
                    <span className="text-[10px] text-slate-400">
                      NW ${worth.toLocaleString()}
                    </span>
                  </div>
                  {p.jailFreeCards > 0 && (
                    <span className="mt-1 inline-block rounded bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
                      🎫 x{p.jailFreeCards}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* WebRTC Voice Chat Bar */}
          <div className="mt-3 rounded-xl border border-slate-800 bg-slate-900/90 p-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {t.voiceChat} (WebRTC)
              </span>
              <span className={`h-2 w-2 rounded-full ${voiceJoined ? 'bg-emerald-400' : 'bg-slate-600'}`} />
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <button
                onClick={onToggleVoice}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  voiceJoined ? 'bg-red-500/20 text-red-300 hover:bg-red-500/30' : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {voiceJoined ? <PhoneOff className="h-3.5 w-3.5" /> : <PhoneCall className="h-3.5 w-3.5" />}
                {voiceJoined ? t.leaveVoice : t.joinVoice}
              </button>
              {voiceJoined && (
                <>
                  <button
                    onClick={onToggleMute}
                    className={`rounded-lg p-2 ${voiceMuted ? 'bg-red-500/20 text-red-300' : 'bg-slate-800 text-slate-200'}`}
                    title={voiceMuted ? t.unmute : t.mute}
                  >
                    {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    onClick={onToggleDeafen}
                    className={`rounded-lg p-2 ${voiceDeafened ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-200'}`}
                    title={t.deafen}
                  >
                    <Headphones className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>

        {/* Center Stage: 3D Board + Floating Emotes + Bottom Action Dock */}
        <main className="relative flex min-h-0 flex-col p-3">
          <div className="relative min-h-0 flex-1">
            <Board3D state={state} themeId={themeId} isVi={isVi} onTileClick={(idx) => onSelectTile(idx)} />

            {/* Floating Emote Reactions */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {floatingEmotes.map((em) => (
                <div
                  key={em.id}
                  style={{ left: `${em.x}%`, bottom: '18%' }}
                  className="animate-emote-float absolute flex flex-col items-center"
                >
                  <span className="text-4xl drop-shadow-lg">{em.emote}</span>
                  <span className="rounded bg-slate-950/80 px-1.5 text-[10px] font-bold text-white">
                    {em.senderName}
                  </span>
                </div>
              ))}
            </div>

            {/* 3D Flip Card Drawn Reveal Overlay */}
            {showCardPopup && state.lastCardDrawn && (
              <div className="pointer-events-none absolute top-4 right-4 z-30 max-w-xs">
                <div
                  className={`animate-card-reveal rounded-2xl border p-4 shadow-2xl backdrop-blur-md ${
                    state.lastCardDrawn.isNegative
                      ? 'border-red-500/60 bg-slate-950/92'
                      : 'border-amber-500/60 bg-slate-950/92'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    {state.lastCardDrawn.deck.toUpperCase()}
                  </div>
                  <h4 className="mt-1 text-sm font-extrabold text-white">
                    {isVi ? state.lastCardDrawn.titleVi : state.lastCardDrawn.titleEn}
                  </h4>
                  <p className="mt-1 text-xs leading-snug text-slate-300">
                    {isVi ? state.lastCardDrawn.descVi : state.lastCardDrawn.descEn}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Contextual Bottom Action Dock */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/95 px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: activePlayer?.cosmetics.tokenColor ?? '#64748b' }}
              />
              <span className="font-bold text-white">
                {isMyTurn ? t.yourTurn : `${t.waitingFor} ${activePlayer?.name ?? '...'}`}
              </span>
              {state.lastDice && (
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                  🎲 {state.lastDice.d1}+{state.lastDice.d2}={state.lastDice.total}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Debt Resolution Banner Controls */}
              {state.phase === 'debt_resolution' && state.pendingDebt?.debtorId === myPlayerId && me && (
                <div className="flex items-center gap-2">
                  <span className="flex items-center gap-1 rounded-lg bg-red-500/20 px-2.5 py-1.5 text-xs font-bold text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {isVi ? 'Nợ' : 'Debt'}: ${state.pendingDebt.amount}
                  </span>
                  <button
                    disabled={me.cash < state.pendingDebt.amount}
                    onClick={() => onAction({ type: 'PAY_DEBT' })}
                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-40"
                  >
                    {t.payDebt}
                  </button>
                  <button
                    onClick={() => onAction({ type: 'DECLARE_BANKRUPTCY' })}
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white"
                  >
                    {t.declareBankruptcy}
                  </button>
                </div>
              )}

              {/* Astor ±1 Adjustment */}
              {isMyTurn && state.phase === 'astor_adjust' && state.pendingAstorMove && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-violet-300">Astor ±1:</span>
                  {([-1, 0, 1] as const).map((d) => (
                    <button
                      key={d}
                      onClick={() => onAction({ type: 'ASTOR_ADJUST_DICE', delta: d })}
                      className="rounded-xl bg-violet-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-400"
                    >
                      {state.pendingAstorMove!.rawSteps + d} ({d === 0 ? '0' : d > 0 ? '+1' : '-1'})
                    </button>
                  ))}
                </div>
              )}

              {/* Pre-roll controls */}
              {isMyTurn && state.phase === 'pre_roll' && (
                <>
                  {me?.inJail && (
                    <>
                      <button
                        disabled={me.cash < calculateJailFine(state, me)}
                        onClick={() => onAction({ type: 'PAY_JAIL_FINE' })}
                        className="rounded-xl bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/30 disabled:opacity-40"
                      >
                        {t.payJailFine} (${calculateJailFine(state, me)})
                      </button>
                      {me.jailFreeCards > 0 && (
                        <button
                          onClick={() => onAction({ type: 'USE_JAIL_CARD' })}
                          className="rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/30"
                        >
                          {t.useJailCard}
                        </button>
                      )}
                    </>
                  )}
                  <button
                    onClick={() => onAction({ type: 'ROLL_DICE' })}
                    className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400"
                  >
                    <Dice5 className="h-4 w-4" /> {t.rollDice}
                  </button>
                </>
              )}

              {/* Buy or Pass -> Auction */}
              {isMyTurn && state.phase === 'awaiting_buy' && buyTile && (
                <>
                  <button
                    disabled={(me?.cash ?? 0) < buyPrice}
                    onClick={() => onAction({ type: 'BUY_PROPERTY' })}
                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                  >
                    {t.buyProperty} ({isVi ? buyTile.nameVi ?? buyTile.name : buyTile.name} • ${buyPrice})
                  </button>
                  <button
                    onClick={() => onAction({ type: 'PASS_PROPERTY' })}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                  >
                    {t.passToAuction}
                  </button>
                </>
              )}

              {/* End Turn */}
              {isMyTurn && state.phase === 'post_roll' && (
                <button
                  onClick={() => onAction({ type: 'END_TURN' })}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                >
                  {t.endTurn}
                </button>
              )}

              {/* Special Tycoon Active Abilities */}
              {state.settings.cardMode && me?.tycoonId === 'rothschild' && !me.rothschildLoanUsed && (
                <button
                  onClick={() => onAction({ type: 'ROTHSCHILD_LOAN' })}
                  className="rounded-xl border border-amber-500/50 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-300"
                >
                  +$250 Loan
                </button>
              )}
              {canVanderbiltTeleport && (
                <button
                  onClick={() => {
                    const other = ownedStations.find((st) => st.index !== me?.position);
                    if (other) onAction({ type: 'VANDERBILT_TELEPORT', targetTileIndex: other.index });
                  }}
                  className="rounded-xl border border-sky-500/50 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-300"
                >
                  🚆 Teleport
                </button>
              )}

              {/* Trade button */}
              {me && !me.bankrupt && (
                <button
                  onClick={() => setTradeOpen(true)}
                  className="flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" /> {t.trade}
                </button>
              )}
            </div>
          </div>
        </main>

        {/* Right Rail: Tabbed Chat / Properties / Log / Card Codex */}
        <aside className="flex min-h-0 flex-col border-l border-slate-800/80 bg-slate-950/60">
          <div className="grid shrink-0 grid-cols-4 border-b border-slate-800 p-1.5 text-[11px] font-bold">
            {(
              [
                ['chat', t.chat],
                ['props', t.properties],
                ['log', t.log],
                ['codex', t.codex],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`rounded-lg py-1.5 transition ${
                  rightTab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {rightTab === 'chat' && (
              <div className="flex h-full flex-col justify-between gap-2">
                <div className="flex-1 space-y-2 overflow-y-auto">
                  {chat.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-500">
                      {isVi ? 'Chưa có tin nhắn. Gửi biểu cảm để khuấy động bàn cờ!' : 'No messages yet.'}
                    </p>
                  )}
                  {chat.map((c) => (
                    <div key={c.id} className="rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-xs">
                      <span className="font-bold text-amber-400">{c.senderName}: </span>
                      <span className="text-slate-200">{c.emote ? `${c.emote} ${c.text}` : c.text}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-1.5 flex justify-between gap-1">
                    {EMOTES.map((em) => (
                      <button
                        key={em}
                        onClick={() => onSendChat('', em)}
                        className="rounded-lg bg-slate-900 p-1 text-base transition hover:scale-125 hover:bg-slate-800"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={submitChat} className="flex gap-1.5">
                    <input
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder={t.typeMessage}
                      className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                    />
                    <button type="submit" className="rounded-xl bg-amber-500 p-2 text-slate-950 hover:bg-amber-400">
                      <Send className="h-4 w-4" />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {rightTab === 'props' && (
              <div className="space-y-2">
                {Object.values(state.properties)
                  .filter((p) => p.ownerId === myPlayerId)
                  .map((prop) => {
                    const tile = map.tiles[prop.tileIndex];
                    return (
                      <button
                        key={prop.tileIndex}
                        onClick={() => onSelectTile(prop.tileIndex)}
                        className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-900 p-2.5 text-left hover:border-amber-500/50"
                      >
                        <div className="flex items-center gap-2">
                          <span className="h-4 w-2 rounded-sm" style={{ backgroundColor: tile.groupColor ?? '#64748b' }} />
                          <div>
                            <p className="text-xs font-bold text-white">{isVi ? tile.nameVi ?? tile.name : tile.name}</p>
                            <p className="text-[10px] text-slate-400">
                              {prop.mortgaged ? 'MORTGAGED' : prop.houses === 5 ? '🏨 Hotel' : `🏠 ${prop.houses}`}
                            </p>
                          </div>
                        </div>
                        <Building2 className="h-4 w-4 text-slate-500" />
                      </button>
                    );
                  })}
              </div>
            )}

            {rightTab === 'log' && (
              <div className="space-y-1.5">
                {[...state.logs].reverse().map((l) => (
                  <div key={l.seq} className="rounded-lg border border-slate-800/70 bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-snug text-slate-300">
                    {isVi ? l.messageVi : l.messageEn}
                  </div>
                ))}
              </div>
            )}

            {rightTab === 'codex' && (
              <div className="space-y-3">
                {activeEvt ? (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">{t.activeEvent}</p>
                    <h4 className="mt-1 text-sm font-bold text-white">
                      {map.era === 'ancient'
                        ? isVi
                          ? activeEvt.ancientTitleVi
                          : activeEvt.ancientTitleEn
                        : isVi
                          ? activeEvt.titleVi
                          : activeEvt.titleEn}
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">
                      {map.era === 'ancient'
                        ? isVi
                          ? activeEvt.ancientDescVi
                          : activeEvt.ancientDescEn
                        : isVi
                          ? activeEvt.descVi
                          : activeEvt.descEn}
                    </p>
                    <p className="mt-2 text-[10px] text-slate-400">
                      {isVi ? `Hiệu lực đến hết vòng ${state.activeGlobalEvent?.endsAtRound}` : `Active through Round ${state.activeGlobalEvent?.endsAtRound}`}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">{isVi ? 'Chưa có Sự kiện Toàn cầu đang hoạt động.' : 'No active Global Event.'}</p>
                )}

                {me && getTycoonById(me.tycoonId) && (
                  <div className="rounded-xl border border-slate-700 bg-slate-900 p-3">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-400">
                      <Shield className="h-3.5 w-3.5" /> {isVi ? 'Kỹ năng Ông trùm của bạn' : 'Your Tycoon Passive'}
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-white">
                      {isVi ? getTycoonById(me.tycoonId)!.nameVi : getTycoonById(me.tycoonId)!.name}
                    </h4>
                    <p className="mt-1 text-xs text-slate-300">
                      {isVi ? getTycoonById(me.tycoonId)!.passiveVi : getTycoonById(me.tycoonId)!.passiveEn}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Live Auction Modal */}
      <AuctionModal state={state} myPlayerId={myPlayerId} isVi={isVi} onAction={onAction} />

      {/* Trade & Counter-Offer Modal */}
      <TradeModal
        open={tradeOpen}
        onClose={() => setTradeOpen(false)}
        state={state}
        myPlayerId={myPlayerId}
        isVi={isVi}
        onAction={onAction}
      />

      {/* Tile Inspection & Build/Sell/Mortgage Drawer */}
      <TileDeedDrawer
        state={state}
        tileIndex={selectedTileIndex}
        myPlayerId={myPlayerId}
        isVi={isVi}
        onClose={() => onSelectTile(null)}
        onAction={onAction}
      />

      {/* Mortgaged Property Transfer Decision Modal */}
      {state.phase === 'mortgaged_transfer' && state.pendingMortgagedTransfer?.playerId === myPlayerId && me && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          {(() => {
            const tile = map.tiles[state.pendingMortgagedTransfer!.tileIndex];
            const keepFee = calculateMortgagedTransferKeepFee(state, tile, me);
            const unmortCost = calculateUnmortgageCost(state, tile, me);
            return (
              <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-slate-900 p-6">
                <h3 className="text-lg font-bold text-white">
                  {isVi ? 'Nhận đất đang cầm cố' : 'Mortgaged Property Transfer'}
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  {isVi
                    ? `Bạn vừa nhận ô "${tile.nameVi ?? tile.name}" đang thế chấp. Hãy chọn cách xử lý:`
                    : `You received mortgaged "${tile.name}". Choose how to handle it:`}
                </p>
                <div className="mt-4 space-y-2">
                  <button
                    onClick={() => onAction({ type: 'RESOLVE_MORTGAGED_TRANSFER', choice: 'keep_mortgaged' })}
                    className="w-full rounded-xl border border-amber-500/50 bg-amber-500/15 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                  >
                    {isVi ? `Đóng 10% phí chuyển nhượng ($${keepFee}) — Giữ cầm cố` : `Pay 10% transfer fee ($${keepFee}) — Keep mortgaged`}
                  </button>
                  <button
                    disabled={me.cash < unmortCost}
                    onClick={() => onAction({ type: 'RESOLVE_MORTGAGED_TRANSFER', choice: 'unmortgage_now' })}
                    className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                  >
                    {isVi ? `Chuộc đất ngay ($${unmortCost})` : `Unmortgage immediately ($${unmortCost})`}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Crassus First-Refusal 75% Buyout Modal */}
      {state.phase === 'crassus_buyout' && state.crassusBuyout?.playerId === myPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          {(() => {
            const tile = map.tiles[state.crassusBuyout!.tileIndex];
            return (
              <div className="w-full max-w-md rounded-2xl border border-violet-500/50 bg-slate-900 p-6">
                <h3 className="text-lg font-bold text-violet-300">
                  Crassus — {isVi ? 'Quyền ưu tiên mua 75%' : '75% Buyout Right'}
                </h3>
                <p className="mt-2 text-xs text-slate-300">
                  {isVi ? tile.nameVi ?? tile.name : tile.name} — ${state.crassusBuyout!.buyoutPrice}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onAction({ type: 'CRASSUS_BUY_FORFEITED', buy: true })}
                    className="rounded-xl bg-violet-500 py-2.5 text-xs font-bold text-white"
                  >
                    {isVi ? 'Mua đứt' : 'Buy 75%'}
                  </button>
                  <button
                    onClick={() => onAction({ type: 'CRASSUS_BUY_FORFEITED', buy: false })}
                    className="rounded-xl bg-slate-800 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    {isVi ? 'Đưa ra đấu giá' : 'Send to Auction'}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
