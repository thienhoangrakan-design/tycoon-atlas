'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Dice5,
  FileSignature,
  Headphones,
  Lightbulb,
  MessageSquare,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  ScrollText,
  Send,
  Shield,
  Sparkles,
  UserX,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getMapById } from '@/data/maps';
import { getGlobalEventById } from '@/data/global-events';
import { getTycoonById } from '@/data/tycoons';
import {
  areTeammates,
  calculateBuyPrice,
  calculateJailFine,
  calculateMortgagedTransferKeepFee,
  calculateNetWorth,
  calculateTeamNetWorth,
  calculateUnmortgageCost,
  getMacroModifiers,
} from '@/engine/rules';
import type { ClientGameAction, EconomicInsight, GameState } from '@/engine/types';
import { getDict, type Locale } from '@/i18n';
import type { ChatItem, FloatingEmote } from '@/store/gameStore';
import { BauhausBrand } from '@/components/BauhausBrand';
import { Board3D } from '../board/Board3D';
import { AuctionModal } from '../modals/AuctionModal';
import { TradeModal } from '../modals/TradeModal';
import { TileDeedDrawer } from '../modals/TileDeedDrawer';
import { PropertyDecisionModal } from '../modals/PropertyDecisionModal';
import { EconDeskPanel } from '../modals/EconDeskPanel';

const EMOTES = ['🎉', '😂', '😭', '🔥', '💰', '🤝', '👑', '💀'];

type RailTab = 'chat' | 'props' | 'log' | 'codex';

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

  const isEconOrSpecial =
    state.settings.mode !== 'classic' &&
    state.settings.mode !== 'speed' &&
    state.settings.mode !== 'pure_auction' &&
    state.settings.mode !== 'gold_rush' &&
    state.settings.mode !== 'team';

  const [rightTab, setRightTab] = useState<RailTab>(isEconOrSpecial ? 'codex' : 'chat');
  const [mobileSheetTab, setMobileSheetTab] = useState<RailTab | 'voice' | null>(null);
  const openCodexPanel = () => {
    setRightTab('codex');
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetTab('codex');
    }
  };
  const [tradeOpen, setTradeOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [now, setNow] = useState(Date.now());
  const [lastRevealedCardId, setLastRevealedCardId] = useState<string | null>(null);
  const [showCardPopup, setShowCardPopup] = useState(false);
  const [seenInsightIds, setSeenInsightIds] = useState<string[]>([]);
  const [activeInsight, setActiveInsight] = useState<EconomicInsight | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (
      state.lastCardDrawn &&
      `${state.lastCardDrawn.cardId}-${state.lastCardDrawn.drawnAt}` !== lastRevealedCardId
    ) {
      setLastRevealedCardId(`${state.lastCardDrawn.cardId}-${state.lastCardDrawn.drawnAt}`);
      setShowCardPopup(true);
      const timer = setTimeout(() => setShowCardPopup(false), 4500);
      return () => clearTimeout(timer);
    }
  }, [state.lastCardDrawn, lastRevealedCardId]);

  // Feel-First Economic Micro-Insight Toast (#8b)
  useEffect(() => {
    if (!state.settings.economicInsights) return;
    const myInsights = (state.insights ?? []).filter(
      (ins) =>
        (ins.playerId === null || ins.playerId === myPlayerId) &&
        !seenInsightIds.includes(ins.id),
    );
    if (myInsights.length > 0) {
      const latest = myInsights[myInsights.length - 1];
      setActiveInsight(latest);
      setSeenInsightIds((prev) => [...prev, ...myInsights.map((x) => x.id)]);
      const timer = setTimeout(() => {
        setActiveInsight((curr) => (curr?.id === latest.id ? null : curr));
      }, 6500);
      return () => clearTimeout(timer);
    }
  }, [state.insights, state.settings.economicInsights, myPlayerId, seenInsightIds]);

  const timerLeft = state.phaseDeadlineAt
    ? Math.max(0, Math.ceil((state.phaseDeadlineAt - now) / 1000))
    : null;
  const activeEvt = state.activeGlobalEvent ? getGlobalEventById(state.activeGlobalEvent.eventId) : null;
  const buyTile = state.pendingBuyTile !== null ? map.tiles[state.pendingBuyTile] : null;
  const buyPrice = buyTile && me ? calculateBuyPrice(state, buyTile, me) : 0;

  const myActiveOptions = (state.optionContracts ?? []).filter(
    (c) => c.status === 'active' && c.holderId === myPlayerId,
  );
  const myVisibleInsights = (state.insights ?? []).filter(
    (i) => i.playerId === null || i.playerId === myPlayerId,
  );
  const alphaNW = state.settings.mode === 'team' ? calculateTeamNetWorth(state, 'alpha') : 0;
  const betaNW = state.settings.mode === 'team' ? calculateTeamNetWorth(state, 'beta') : 0;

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

  const renderPanelContent = (tab: RailTab) => {
    if (tab === 'chat') {
      return (
        <div className="flex h-full flex-col justify-between gap-2">
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
            {chat.length === 0 && (
              <p className="py-6 text-center text-xs font-medium text-[#52504a]">
                {isVi ? 'Chưa có tin nhắn. Gửi biểu cảm!' : 'No messages yet.'}
              </p>
            )}
            {chat.map((c) => (
              <div
                key={c.id}
                className="border border-[#141414] bg-[#f2eee3] px-2.5 py-1.5 text-xs"
              >
                <span className="font-bold text-[#0057a8]">{c.senderName}: </span>
                <span className="text-[#141414]">{c.emote ? `${c.emote} ${c.text}` : c.text}</span>
              </div>
            ))}
          </div>
          <div>
            <div className="mb-1.5 flex justify-between gap-0.5">
              {EMOTES.map((em) => (
                <button
                  key={em}
                  onClick={() => onSendChat('', em)}
                  className="border border-[#141414]/40 bg-[#f2eee3] p-1 text-base transition hover:bg-[#ffd300]"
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
                className="min-h-[40px] min-w-0 flex-1 border-2 border-[#141414] bg-[#faf8f3] px-2.5 py-1.5 text-xs font-medium text-[#141414]"
              />
              <button
                type="submit"
                className="bauhaus-btn flex min-h-[40px] min-w-[40px] items-center justify-center bg-[#0057a8] text-[#faf8f3]"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      );
    }

    if (tab === 'props') {
      const ownedProps = Object.values(state.properties).filter((p) => p.ownerId === myPlayerId);
      return (
        <div className="space-y-3">
          {/* Active Call Options Section */}
          {myActiveOptions.length > 0 && (
            <div className="space-y-1.5 border-2 border-[#141414] bg-[#ffd300]/35 p-2.5">
              <p className="flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
                <FileSignature className="h-3.5 w-3.5" />
                {isVi ? 'Hợp đồng Quyền chọn của bạn' : 'Your Option Contracts'}
              </p>
              {myActiveOptions.map((c) => {
                const tile = map.tiles[c.tileIndex];
                const canExercise = Boolean(me && me.cash >= c.strikePrice);
                return (
                  <div
                    key={c.id}
                    className="border border-[#141414] bg-[#faf8f3] p-2 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[#141414]">
                      <span className="truncate">{isVi ? tile.nameVi ?? tile.name : tile.name}</span>
                      <span className="font-mono-num text-[#e3000f]">
                        {isVi ? `Hết V${c.expiresAtRound}` : `Exp R${c.expiresAtRound}`}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="font-mono-num text-[#52504a]">
                        {isVi ? 'Giá chốt' : 'Strike'}: <strong>${c.strikePrice}</strong>
                      </span>
                      <button
                        disabled={!canExercise}
                        onClick={() => onAction({ type: 'EXERCISE_OPTION', contractId: c.id })}
                        className="border border-[#141414] bg-[#0057a8] px-2 py-0.5 text-[10px] font-bold text-[#faf8f3] disabled:opacity-40"
                      >
                        {isVi ? 'Mua theo chốt' : 'Exercise'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {ownedProps.length === 0 ? (
            <p className="py-6 text-center text-xs font-medium text-[#52504a]">
              {isVi ? 'Bạn chưa sở hữu ô đất nào.' : 'No properties owned yet.'}
            </p>
          ) : (
            <div className="space-y-1.5">
              {ownedProps.map((prop) => {
                const tile = map.tiles[prop.tileIndex];
                return (
                  <button
                    key={prop.tileIndex}
                    onClick={() => {
                      onSelectTile(prop.tileIndex);
                      setMobileSheetTab(null);
                    }}
                    className="flex w-full items-center justify-between border-2 border-[#141414] bg-[#f2eee3] p-2.5 text-left transition hover:bg-[#ffd300]/50"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-5 w-2.5 border border-[#141414]"
                        style={{ backgroundColor: tile.groupColor ?? '#52504a' }}
                      />
                      <div>
                        <p className="text-xs font-bold text-[#141414]">
                          {isVi ? tile.nameVi ?? tile.name : tile.name}
                        </p>
                        <p className="font-mono-num text-[10px] font-semibold text-[#52504a]">
                          {prop.mortgaged
                            ? isVi
                              ? 'ĐANG CẦM CỐ'
                              : 'MORTGAGED'
                            : prop.houses === 5
                              ? isVi
                                ? 'KHÁCH SẠN'
                                : 'HOTEL'
                              : `${prop.houses} ${isVi ? 'NHÀ' : 'HOUSE(S)'}`}
                        </p>
                      </div>
                    </div>
                    <Building2 className="h-4 w-4 text-[#141414]" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    if (tab === 'log') {
      return (
        <div className="space-y-1.5">
          {[...state.logs].reverse().map((l) => (
            <div
              key={l.seq}
              className="border-l-4 border-[#141414] bg-[#f2eee3] px-2.5 py-1.5 text-[11px] leading-snug text-[#141414]"
            >
              {isVi ? l.messageVi : l.messageEn}
            </div>
          ))}
        </div>
      );
    }

    // codex / insights
    return (
      <div className="space-y-3">
        <EconDeskPanel state={state} myPlayerId={myPlayerId} isVi={isVi} onAction={onAction} />

        {state.settings.mode === 'chaos' && state.activeChaosDecree && (
          <div className="border-2 border-[#141414] bg-[#7c3aed] p-3 text-[#faf8f3]">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#ffd300]">
              {isVi ? 'Thần Ý đang hiệu lực' : 'Active Divine Decree'}
            </p>
            <h4 className="font-display mt-1 text-sm font-extrabold">
              {state.activeChaosDecree.reverseDirection ? '↺ ' : ''}
              {isVi ? state.activeChaosDecree.titleVi : state.activeChaosDecree.titleEn}
            </h4>
            <p className="mt-1 text-xs leading-snug">
              {isVi ? state.activeChaosDecree.descVi : state.activeChaosDecree.descEn}
            </p>
            <p className="mt-2 font-mono-num text-[10px] font-bold">
              {isVi
                ? `Hết hiệu lực sau Vòng ${state.activeChaosDecree.endsAtRound}`
                : `Active through Round ${state.activeChaosDecree.endsAtRound}`}
            </p>
          </div>
        )}

        {state.settings.mode === 'cataclysm' && (
          <div className="border-2 border-[#141414] bg-[#141414] p-3 text-[#faf8f3]">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#ffd300]">
              {isVi ? 'Đại Hồng Thủy / Bo Thu Hẹp' : 'Cataclysm Shrink'}
            </p>
            <p className="mt-1 font-mono-num text-xs font-bold">
              {isVi
                ? `Đã nhấn chìm: ${state.sealedTiles?.length ?? 0} ô · Đợt kế: Vòng ${state.nextCataclysmRound ?? '-'}`
                : `Sealed: ${state.sealedTiles?.length ?? 0} tiles · Next: Round ${state.nextCataclysmRound ?? '-'}`}
            </p>
          </div>
        )}

        {activeEvt && (
          <div className="border-2 border-[#141414] bg-[#ffd300] p-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
              {t.activeEvent}
            </p>
            <h4 className="font-display mt-1 text-sm font-extrabold text-[#141414]">
              {map.era === 'ancient'
                ? isVi
                  ? activeEvt.ancientTitleVi
                  : activeEvt.ancientTitleEn
                : isVi
                  ? activeEvt.titleVi
                  : activeEvt.titleEn}
            </h4>
            <p className="mt-1 text-xs leading-snug text-[#141414]">
              {map.era === 'ancient'
                ? isVi
                  ? activeEvt.ancientDescVi
                  : activeEvt.ancientDescEn
                : isVi
                  ? activeEvt.descVi
                  : activeEvt.descEn}
            </p>
            <p className="mt-2 font-mono-num text-[10px] font-bold text-[#141414]">
              {isVi
                ? `Hiệu lực đến hết Vòng ${state.activeGlobalEvent?.endsAtRound}`
                : `Active through Round ${state.activeGlobalEvent?.endsAtRound}`}
            </p>
          </div>
        )}

        {me && getTycoonById(me.tycoonId) && (
          <div className="border-2 border-[#141414] bg-[#f2eee3] p-3">
            <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0057a8]">
              <Shield className="h-3.5 w-3.5" />
              {isVi ? 'Ông trùm của bạn' : 'Your Tycoon Passive'}
            </div>
            <h4 className="font-display mt-1 text-sm font-extrabold text-[#141414]">
              {isVi ? getTycoonById(me.tycoonId)!.nameVi : getTycoonById(me.tycoonId)!.name}
            </h4>
            <p className="mt-1 text-xs text-[#141414]">
              {isVi ? getTycoonById(me.tycoonId)!.passiveVi : getTycoonById(me.tycoonId)!.passiveEn}
            </p>
          </div>
        )}

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
            <Lightbulb className="h-3.5 w-3.5 text-[#e3000f]" />
            {isVi ? 'Bài học kinh tế vừa trải nghiệm' : 'Unlocked Economic Insights'}
          </p>
          {myVisibleInsights.length === 0 ? (
            <p className="border border-dashed border-[#141414]/50 bg-[#f2eee3] p-3 text-[11px] text-[#52504a]">
              {isVi
                ? 'Khi gặp tình huống thực tế (đấu giá, cầm cố, độc quyền, nợ nần...), chú thích kinh tế ngắn sẽ xuất hiện ở đây.'
                : 'Short insights unlock automatically after real moments (auctions, monopolies, mortgages, liquidity crunches).'}
            </p>
          ) : (
            [...myVisibleInsights].reverse().map((ins) => (
              <div key={ins.id} className="border-2 border-[#141414] bg-[#faf8f3] p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-extrabold text-[#e3000f]">
                    {isVi ? ins.conceptVi : ins.conceptEn}
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-[#52504a]">
                    R{ins.round}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#141414]">
                  {isVi ? ins.bodyVi : ins.bodyEn}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    );
  };

  const renderVoiceControls = () => (
    <div className="border-2 border-[#141414] bg-[#f2eee3] p-3">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
          {t.voiceChat} (WebRTC)
        </span>
        <span
          className={`h-2.5 w-2.5 border border-[#141414] ${
            voiceJoined ? 'bg-[#146c43]' : 'bg-[#faf8f3]'
          }`}
        />
      </div>
      <div className="mt-2 flex items-center gap-1.5">
        <button
          onClick={onToggleVoice}
          className={`bauhaus-btn flex min-h-[38px] flex-1 items-center justify-center gap-1.5 py-1.5 text-xs ${
            voiceJoined ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#0057a8] text-[#faf8f3]'
          }`}
        >
          {voiceJoined ? <PhoneOff className="h-3.5 w-3.5" /> : <PhoneCall className="h-3.5 w-3.5" />}
          {voiceJoined ? t.leaveVoice : t.joinVoice}
        </button>
        {voiceJoined && (
          <>
            <button
              onClick={onToggleMute}
              className={`border-2 border-[#141414] p-2 ${
                voiceMuted ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#faf8f3] text-[#141414]'
              }`}
              title={voiceMuted ? t.unmute : t.mute}
            >
              {voiceMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={onToggleDeafen}
              className={`border-2 border-[#141414] p-2 ${
                voiceDeafened ? 'bg-[#ffd300] text-[#141414]' : 'bg-[#faf8f3] text-[#141414]'
              }`}
              title={t.deafen}
            >
              <Headphones className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#f2eee3] text-[#141414]">
      {/* Compact Bauhaus Top HUD */}
      <header className="flex shrink-0 items-center justify-between gap-2 border-b-2 border-[#141414] bg-[#faf8f3] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <BauhausBrand compact />
          <span className="border border-[#141414] bg-[#ffd300] px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-[#141414]">
            {state.roomCode}
          </span>
          <span className="hidden truncate text-xs font-semibold text-[#52504a] sm:inline">
            {isVi ? map.nameVi : map.nameEn}
          </span>
          <span className="border border-[#141414] bg-[#f2eee3] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#141414]">
            R{state.round}
            {state.settings.maxRounds > 0 ? `/${state.settings.maxRounds}` : ''}
          </span>
          {state.settings.mode === 'pure_auction' && (
            <span className="hidden border border-[#141414] bg-[#e3000f] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#faf8f3] md:inline">
              {isVi ? 'Đấu Giá Toàn Tập' : 'Pure Auction'}
            </span>
          )}
          {state.settings.mode === 'cataclysm' && (
            <span className="hidden border border-[#141414] bg-[#141414] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#ffd300] md:inline">
              {isVi
                ? `BO: V${state.nextCataclysmRound ?? '-'} · ${state.sealedTiles?.length ?? 0} CHÌM`
                : `SHRINK R${state.nextCataclysmRound ?? '-'} · ${state.sealedTiles?.length ?? 0}`}
            </span>
          )}
          {state.settings.mode === 'chaos' && state.activeChaosDecree && (
            <span className="hidden items-center gap-1 border border-[#141414] bg-[#7c3aed] px-2 py-0.5 text-[10px] font-extrabold text-[#faf8f3] md:flex">
              {state.activeChaosDecree.reverseDirection ? '↺ ' : '✦ '}
              {isVi ? state.activeChaosDecree.titleVi : state.activeChaosDecree.titleEn}
            </span>
          )}
          {state.settings.mode === 'team' && (
            <span className="hidden items-center gap-1 border border-[#141414] bg-[#faf8f3] px-2 py-0.5 font-mono-num text-[10px] font-extrabold md:flex">
              <span className="text-[#e3000f]">A:${alphaNW}</span>
              <span className="text-[#52504a]">·</span>
              <span className="text-[#0057a8]">B:${betaNW}</span>
            </span>
          )}
          {state.settings.mode === 'gold_rush' && (
            <span className="hidden border border-[#141414] bg-[#ffd300] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#141414] md:inline">
              GOLD RUSH · POT ${state.vacationPot}
            </span>
          )}
          {state.settings.mode === 'boom_bust' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#e3000f] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#faf8f3] md:inline"
            >
              {isVi ? getMacroModifiers(state.econ.macroPhase).labelVi.toUpperCase() : getMacroModifiers(state.econ.macroPhase).labelEn.toUpperCase()} · {Math.round(state.econ.baseInterestRate * 100)}%
            </button>
          )}
          {state.settings.mode === 'equity' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#0057a8] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#faf8f3] md:inline"
            >
              {isVi ? `SÀN CP · ${state.econ.equityOffers.length} LỆNH` : `EXCHANGE · ${state.econ.equityOffers.length}`}
            </button>
          )}
          {state.settings.mode === 'antitrust' && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#141414] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#ffd300] md:inline"
            >
              {isVi ? 'CHỐNG ĐỘC QUYỀN · 40%' : 'ANTITRUST · 40%'}
            </button>
          )}
          {state.settings.mode === 'externalities' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#146c43] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#faf8f3] md:inline"
            >
              {isVi ? `MÔI TRƯỜNG: ${state.econ.prosperityIndex}/100` : `PROSPERITY: ${state.econ.prosperityIndex}/100`}
            </button>
          )}
          {state.settings.mode === 'fx_trade' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#faf8f3] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#141414] md:inline"
            >
              A:{state.econ.fxRates.AUR.toFixed(1)} D:{state.econ.fxRates.DUC.toFixed(1)} R:{state.econ.fxRates.DRA.toFixed(1)} N:{state.econ.fxRates.DEN.toFixed(1)}
            </button>
          )}
          {state.settings.mode === 'speculation' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#ffd300] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#141414] md:inline"
            >
              {isVi
                ? `TIN MẬT: ${state.econ.rumors.filter((r) => !r.resolved).length}`
                : `RUMORS: ${state.econ.rumors.filter((r) => !r.resolved).length}`}
            </button>
          )}
          {state.settings.mode === 'monetary_policy' && state.econ && (
            <button
              onClick={openCodexPanel}
              className="hidden border border-[#141414] bg-[#141414] px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#faf8f3] md:inline"
            >
              {isVi
                ? `LÃI ${Math.round(state.econ.baseInterestRate * 100)}% · CPI ${state.econ.priceLevelIndex}`
                : `RATE ${Math.round(state.econ.baseInterestRate * 100)}% · CPI ${state.econ.priceLevelIndex}`}
            </button>
          )}
          {activeEvt && (
            <span
              className="hidden items-center gap-1 border border-[#141414] px-2 py-0.5 text-[10px] font-bold text-[#faf8f3] md:flex"
              style={{ backgroundColor: activeEvt.color }}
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

        <div className="flex shrink-0 items-center gap-1.5">
          {state.settings.supplyLimit && (
            <span className="hidden border border-[#141414] bg-[#f2eee3] px-2 py-1 font-mono-num text-[10px] font-bold md:inline">
              H:{state.housesRemaining} · HT:{state.hotelsRemaining}
            </span>
          )}
          {timerLeft !== null && (
            <span
              className={`border-2 border-[#141414] px-2 py-0.5 font-mono-num text-xs font-extrabold ${
                timerLeft <= 10
                  ? 'bg-[#e3000f] text-[#faf8f3]'
                  : 'bg-[#ffd300] text-[#141414]'
              }`}
            >
              {timerLeft}s
            </span>
          )}
          <button
            onClick={onToggleSound}
            className="border-2 border-[#141414] bg-[#f2eee3] p-1.5 hover:bg-[#ffd300]"
            title="Sound"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#141414]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#52504a]" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile Horizontal Scrollable Player Strip */}
      <div className="no-scrollbar flex shrink-0 gap-1.5 overflow-x-auto border-b-2 border-[#141414] bg-[#e5dfd0] px-2.5 py-1.5 lg:hidden">
        {state.players.map((p) => {
          const isTurn = activePlayer?.id === p.id && state.status === 'playing';
          return (
            <div
              key={p.id}
              className={`flex shrink-0 items-center gap-2 border-2 border-[#141414] px-2.5 py-1 text-xs ${
                p.bankrupt
                  ? 'bg-[#faf8f3]/50 opacity-45'
                  : isTurn
                    ? 'bg-[#ffd300] shadow-[2px_2px_0_#141414]'
                    : 'bg-[#faf8f3]'
              }`}
            >
              <span
                className="h-3.5 w-3.5 shrink-0 border border-[#141414]"
                style={{ backgroundColor: p.cosmetics.tokenColor }}
              />
              <span className="max-w-[78px] truncate font-bold">{p.name}</span>
              {state.settings.mode === 'team' && p.teamId && (
                <span
                  className={`px-1 text-[8px] font-extrabold text-[#faf8f3] ${
                    p.teamId === 'alpha' ? 'bg-[#e3000f]' : 'bg-[#0057a8]'
                  }`}
                >
                  {p.teamId === 'alpha' ? 'A' : 'B'}
                </span>
              )}
              <span className="font-mono-num font-extrabold text-[#146c43]">
                ${p.cash.toLocaleString()}
              </span>
              {p.inJail && (
                <span className="bg-[#e3000f] px-1 text-[9px] font-bold text-[#faf8f3]">J</span>
              )}
            </div>
          );
        })}
      </div>

      {/* Compact Mobile Mode Bar (taps straight into Economics Desk / Codex) */}
      {state.settings.mode !== 'classic' && (
        <button
          type="button"
          onClick={openCodexPanel}
          className="flex shrink-0 items-center justify-between border-b-2 border-[#141414] bg-[#ffd300] px-3 py-1 text-left font-mono-num text-[10px] font-extrabold text-[#141414] md:hidden"
        >
          <span>
            {state.settings.mode === 'pure_auction'
              ? isVi ? 'ĐẤU GIÁ TOÀN TẬP' : 'PURE AUCTION'
              : state.settings.mode === 'cataclysm'
                ? isVi ? `BO: V${state.nextCataclysmRound ?? '-'} · ${state.sealedTiles?.length ?? 0} CHÌM` : `SHRINK R${state.nextCataclysmRound ?? '-'} · ${state.sealedTiles?.length ?? 0}`
                : state.settings.mode === 'chaos' && state.activeChaosDecree
                  ? `${state.activeChaosDecree.reverseDirection ? '↺ ' : '✦ '}${isVi ? state.activeChaosDecree.titleVi : state.activeChaosDecree.titleEn}`
                  : state.settings.mode === 'team'
                    ? `TEAM A:$${alphaNW} · B:$${betaNW}`
                    : state.settings.mode === 'gold_rush'
                      ? `GOLD RUSH · POT $${state.vacationPot}`
                      : state.settings.mode === 'boom_bust'
                        ? `${isVi ? getMacroModifiers(state.econ.macroPhase).labelVi.toUpperCase() : getMacroModifiers(state.econ.macroPhase).labelEn.toUpperCase()} · ${Math.round(state.econ.baseInterestRate * 100)}%`
                        : state.settings.mode === 'equity'
                          ? isVi ? `SÀN CP · ${state.econ.equityOffers.length} LỆNH` : `EXCHANGE · ${state.econ.equityOffers.length}`
                          : state.settings.mode === 'antitrust'
                            ? isVi ? 'CHỐNG ĐỘC QUYỀN · 40%' : 'ANTITRUST · 40%'
                            : state.settings.mode === 'externalities'
                              ? isVi ? `MÔI TRƯỜNG: ${state.econ.prosperityIndex}/100` : `PROSPERITY: ${state.econ.prosperityIndex}/100`
                              : state.settings.mode === 'fx_trade'
                                ? `A:${state.econ.fxRates.AUR.toFixed(1)} D:${state.econ.fxRates.DUC.toFixed(1)} R:${state.econ.fxRates.DRA.toFixed(1)} N:${state.econ.fxRates.DEN.toFixed(1)}`
                                : state.settings.mode === 'speculation'
                                  ? isVi ? `TIN MẬT: ${state.econ.rumors.filter((r) => !r.resolved).length}` : `RUMORS: ${state.econ.rumors.filter((r) => !r.resolved).length}`
                                  : state.settings.mode === 'monetary_policy'
                                    ? `LÃI ${Math.round(state.econ.baseInterestRate * 100)}% · CPI ${state.econ.priceLevelIndex}`
                                    : state.settings.mode.toUpperCase()}
          </span>
          <span className="underline">{isVi ? 'Mở bảng →' : 'Open →'}</span>
        </button>
      )}

      {/* Main Responsive Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[260px_1fr_310px]">
        {/* Desktop Left Rail: Players + Voice */}
        <aside className="hidden flex-col justify-between overflow-y-auto border-r-2 border-[#141414] bg-[#faf8f3] p-3 lg:flex">
          <div className="space-y-2">
            <div className="border-b-2 border-[#141414] pb-1.5 font-mono-num text-[10px] font-extrabold uppercase tracking-widest text-[#52504a]">
              {t.players} ({state.players.length})
            </div>
            {state.players.map((p) => {
              const isTurn = activePlayer?.id === p.id && state.status === 'playing';
              const ty = getTycoonById(p.tycoonId);
              const worth = calculateNetWorth(state, p);
              return (
                <div
                  key={p.id}
                  className={`relative border-2 border-[#141414] p-2.5 transition ${
                    p.bankrupt
                      ? 'bg-[#e5dfd0] opacity-45'
                      : isTurn
                        ? 'bg-[#ffd300] shadow-[3px_3px_0_#141414]'
                        : 'bg-[#f2eee3]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#141414] font-mono-num text-[11px] font-extrabold text-[#faf8f3]"
                      style={{ backgroundColor: p.cosmetics.tokenColor }}
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-extrabold text-[#141414]">
                          {p.name}
                        </span>
                        {state.settings.mode === 'team' && p.teamId && (
                          <span
                            className={`border border-[#141414] px-1 text-[8px] font-extrabold text-[#faf8f3] ${
                              p.teamId === 'alpha' ? 'bg-[#e3000f]' : 'bg-[#0057a8]'
                            }`}
                          >
                            {p.teamId === 'alpha' ? 'A' : 'B'}
                          </span>
                        )}
                        {p.isBot && (
                          <span className="border border-[#141414] bg-[#0057a8] px-1 text-[9px] font-bold text-[#faf8f3]">
                            AI
                          </span>
                        )}
                        {p.inJail && (
                          <span className="bg-[#e3000f] px-1 text-[9px] font-bold text-[#faf8f3]">
                            JAIL
                          </span>
                        )}
                      </div>
                      {state.settings.cardMode && ty && (
                        <p className="truncate text-[10px] font-bold text-[#52504a]">
                          {isVi ? ty.nameVi : ty.name}
                        </p>
                      )}
                    </div>
                    {!p.isBot && p.id !== myPlayerId && !p.bankrupt && (
                      <button
                        onClick={() => onVoteKick(p.id)}
                        title={t.voteKick}
                        className="p-1 text-[#52504a] hover:bg-[#e3000f] hover:text-[#faf8f3]"
                      >
                        <UserX className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex items-baseline justify-between border-t border-[#141414]/30 pt-1.5 text-xs">
                    <span className="font-mono-num font-extrabold text-[#146c43]">
                      ${p.cash.toLocaleString()}
                    </span>
                    <span className="font-mono-num text-[10px] font-bold text-[#52504a]">
                      {state.settings.mode === 'team' && areTeammates(state, myPlayerId ?? '', p.id)
                        ? isVi
                          ? 'ĐỒNG ĐỘI'
                          : 'MATE'
                        : `NW $${worth.toLocaleString()}`}
                    </span>
                  </div>
                  {(p.bankDebt ?? 0) > 0 && (
                    <span className="mt-1 ml-1 inline-block border border-[#141414] bg-[#e3000f] px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-[#faf8f3]">
                      DEBT ${p.bankDebt}
                    </span>
                  )}
                  {p.jailFreeCards > 0 && (
                    <span className="mt-1 inline-block border border-[#141414] bg-[#faf8f3] px-1.5 py-0.5 text-[9px] font-bold text-[#0057a8]">
                      JAIL FREE ×{p.jailFreeCards}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-3">{renderVoiceControls()}</div>
        </aside>

        {/* Center Stage: 3D/2D Board + Overlays + Thumb-Zone Dock */}
        <main className="relative flex min-h-0 flex-col p-2 sm:p-3">
          <div className="relative min-h-0 flex-1">
            <Board3D
              state={state}
              themeId={themeId}
              isVi={isVi}
              onTileClick={(idx) => onSelectTile(idx)}
            />

            {/* Floating Emote Reactions */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {floatingEmotes.map((em) => (
                <div
                  key={em.id}
                  style={{ left: `${em.x}%`, bottom: '18%' }}
                  className="animate-emote-float absolute flex flex-col items-center"
                >
                  <span className="text-4xl">{em.emote}</span>
                  <span className="border border-[#141414] bg-[#faf8f3] px-1.5 text-[10px] font-bold text-[#141414]">
                    {em.senderName}
                  </span>
                </div>
              ))}
            </div>

            {/* Feel-First Micro-Insight Toast (#8b) */}
            {activeInsight && (
              <div className="animate-card-reveal pointer-events-auto absolute left-2 top-14 z-30 w-[min(320px,calc(100%-16px))] border-2 border-[#141414] bg-[#ffd300] p-3 shadow-[4px_4px_0_#141414]">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#141414]">
                    <Lightbulb className="h-3.5 w-3.5" />
                    {isVi ? activeInsight.conceptVi : activeInsight.conceptEn}
                  </div>
                  <button
                    onClick={() => setActiveInsight(null)}
                    className="border border-[#141414] bg-[#faf8f3] p-0.5 text-[#141414]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <p className="mt-1 text-[11px] font-medium leading-snug text-[#141414]">
                  {isVi ? activeInsight.bodyVi : activeInsight.bodyEn}
                </p>
              </div>
            )}

            {/* Card Drawn Overlay */}
            {showCardPopup && state.lastCardDrawn && (
              <div className="pointer-events-none absolute right-2 top-2 z-30 max-w-[260px]">
                <div
                  className={`animate-card-reveal border-2 border-[#141414] p-3.5 shadow-[5px_5px_0_#141414] ${
                    state.lastCardDrawn.isNegative ? 'bg-[#e3000f] text-[#faf8f3]' : 'bg-[#faf8f3] text-[#141414]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest">
                    <Sparkles className="h-3.5 w-3.5" />
                    {state.lastCardDrawn.deck.toUpperCase()}
                  </div>
                  <h4 className="font-display mt-1 text-sm font-extrabold">
                    {isVi ? state.lastCardDrawn.titleVi : state.lastCardDrawn.titleEn}
                  </h4>
                  <p className="mt-1 text-[11px] leading-snug">
                    {isVi ? state.lastCardDrawn.descVi : state.lastCardDrawn.descEn}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Contextual Action Dock (Roll / End Turn / Debt — Buy is in its own modal!) */}
          <div className="mt-2 shrink-0 border-2 border-[#141414] bg-[#faf8f3] p-2 shadow-[3px_3px_0_#141414] sm:px-3.5 sm:py-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="h-3.5 w-3.5 shrink-0 border-2 border-[#141414]"
                  style={{ backgroundColor: activePlayer?.cosmetics.tokenColor ?? '#52504a' }}
                />
                <span className="font-display font-extrabold text-[#141414]">
                  {isMyTurn ? t.yourTurn : `${t.waitingFor} ${activePlayer?.name ?? '...'}`}
                </span>
                {state.lastDice && (
                  <span className="border border-[#141414] bg-[#f2eee3] px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#141414]">
                    {state.lastDice.d1}+{state.lastDice.d2}={state.lastDice.total}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Debt Resolution */}
                {state.phase === 'debt_resolution' &&
                  state.pendingDebt?.debtorId === myPlayerId &&
                  me && (
                    <>
                      <span className="flex items-center gap-1 border-2 border-[#141414] bg-[#e3000f] px-2 py-1 text-xs font-bold text-[#faf8f3]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        ${state.pendingDebt.amount}
                      </span>
                      <button
                        disabled={me.cash < state.pendingDebt.amount}
                        onClick={() => onAction({ type: 'PAY_DEBT' })}
                        className="bauhaus-btn min-h-[40px] bg-[#146c43] px-3 py-1.5 text-xs text-[#faf8f3] disabled:opacity-40"
                      >
                        {t.payDebt}
                      </button>
                      <button
                        onClick={() => onAction({ type: 'DECLARE_BANKRUPTCY' })}
                        className="bauhaus-btn min-h-[40px] bg-[#e3000f] px-3 py-1.5 text-xs text-[#faf8f3]"
                      >
                        {t.declareBankruptcy}
                      </button>
                    </>
                  )}

                {/* Astor ±1 Adjustment */}
                {isMyTurn && state.phase === 'astor_adjust' && state.pendingAstorMove && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-extrabold text-[#0057a8]">Astor:</span>
                    {([-1, 0, 1] as const).map((d) => (
                      <button
                        key={d}
                        onClick={() => onAction({ type: 'ASTOR_ADJUST_DICE', delta: d })}
                        className="bauhaus-btn min-h-[38px] bg-[#ffd300] px-2.5 py-1 text-xs text-[#141414]"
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
                          className="bauhaus-btn min-h-[40px] bg-[#ffd300] px-3 py-1.5 text-xs text-[#141414] disabled:opacity-40"
                        >
                          {t.payJailFine} (${calculateJailFine(state, me)})
                        </button>
                        {me.jailFreeCards > 0 && (
                          <button
                            onClick={() => onAction({ type: 'USE_JAIL_CARD' })}
                            className="bauhaus-btn min-h-[40px] bg-[#0057a8] px-3 py-1.5 text-xs text-[#faf8f3]"
                          >
                            {t.useJailCard}
                          </button>
                        )}
                      </>
                    )}
                    <button
                      onClick={() => onAction({ type: 'ROLL_DICE' })}
                      className="bauhaus-btn flex min-h-[42px] items-center gap-1.5 bg-[#e3000f] px-5 py-2 text-xs text-[#faf8f3]"
                    >
                      <Dice5 className="h-4 w-4" /> {t.rollDice}
                    </button>
                  </>
                )}

                {/* Indicator when awaiting_buy (actual purchase is inside PropertyDecisionModal) */}
                {isMyTurn && state.phase === 'awaiting_buy' && buyTile && (
                  <span className="border-2 border-[#141414] bg-[#ffd300] px-3 py-1.5 text-xs font-extrabold text-[#141414]">
                    {isVi
                      ? `Chọn Mua / Bỏ qua: ${buyTile.nameVi ?? buyTile.name} ($${buyPrice})`
                      : `Decide: ${buyTile.name} ($${buyPrice})`}
                  </span>
                )}

                {/* End Turn */}
                {isMyTurn && state.phase === 'post_roll' && (
                  <button
                    onClick={() => onAction({ type: 'END_TURN' })}
                    className="bauhaus-btn min-h-[42px] bg-[#ffd300] px-5 py-2 text-xs text-[#141414]"
                  >
                    {t.endTurn}
                  </button>
                )}

                {/* Tycoon Active Abilities */}
                {state.settings.cardMode && me?.tycoonId === 'rothschild' && !me.rothschildLoanUsed && (
                  <button
                    onClick={() => onAction({ type: 'ROTHSCHILD_LOAN' })}
                    className="bauhaus-btn min-h-[40px] bg-[#ffd300] px-3 py-1.5 text-xs text-[#141414]"
                  >
                    +$250 Loan
                  </button>
                )}
                {canVanderbiltTeleport && (
                  <button
                    onClick={() => {
                      const other = ownedStations.find((st) => st.index !== me?.position);
                      if (other)
                        onAction({ type: 'VANDERBILT_TELEPORT', targetTileIndex: other.index });
                    }}
                    className="bauhaus-btn min-h-[40px] bg-[#0057a8] px-3 py-1.5 text-xs text-[#faf8f3]"
                  >
                    Teleport
                  </button>
                )}

                {/* Desktop Trade Button */}
                {me && !me.bankrupt && (
                  <button
                    onClick={() => setTradeOpen(true)}
                    className="bauhaus-btn hidden min-h-[40px] items-center gap-1 bg-[#f2eee3] px-3 py-1.5 text-xs text-[#141414] lg:flex"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" /> {t.trade}
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Quick Drawer Bar */}
            <div className="mt-2 grid grid-cols-5 gap-1 border-t-2 border-[#141414] pt-2 lg:hidden">
              {(
                [
                  { id: 'props', icon: Building2, label: t.properties },
                  { id: 'trade', icon: ArrowLeftRight, label: t.trade },
                  { id: 'chat', icon: MessageSquare, label: t.chat },
                  { id: 'log', icon: ScrollText, label: t.log },
                  { id: 'codex', icon: Lightbulb, label: isVi ? 'Bài học' : 'Insights' },
                ] as const
              ).map(({ id, icon: Icon, label }) => (
                <button
                  key={id}
                  onClick={() => {
                    if (id === 'trade') {
                      setTradeOpen(true);
                    } else {
                      setMobileSheetTab((curr) => (curr === id ? null : id));
                    }
                  }}
                  className={`flex min-h-[40px] flex-col items-center justify-center border border-[#141414] py-1 text-[10px] font-bold ${
                    mobileSheetTab === id ? 'bg-[#ffd300] text-[#141414]' : 'bg-[#f2eee3] text-[#141414]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="mt-0.5 truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </main>

        {/* Desktop Right Rail */}
        <aside className="hidden min-h-0 flex-col border-l-2 border-[#141414] bg-[#faf8f3] lg:flex">
          <div className="grid shrink-0 grid-cols-4 border-b-2 border-[#141414] bg-[#e5dfd0] p-1 text-[10px] font-extrabold uppercase">
            {(
              [
                ['chat', t.chat],
                ['props', t.properties],
                ['log', t.log],
                ['codex', isVi ? 'Kiến thức' : 'Insights'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setRightTab(id)}
                className={`py-2 transition ${
                  rightTab === id
                    ? 'border-2 border-[#141414] bg-[#ffd300] text-[#141414]'
                    : 'text-[#52504a] hover:text-[#141414]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {renderPanelContent(rightTab)}
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileSheetTab && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-[#141414]/50 lg:hidden">
          <div className="flex max-h-[74dvh] flex-col border-t-4 border-[#141414] bg-[#faf8f3]">
            <div className="flex items-center justify-between border-b-2 border-[#141414] bg-[#e5dfd0] px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="font-display text-sm font-extrabold uppercase text-[#141414]">
                  {mobileSheetTab === 'chat'
                    ? t.chat
                    : mobileSheetTab === 'props'
                      ? t.properties
                      : mobileSheetTab === 'log'
                        ? t.log
                        : mobileSheetTab === 'voice'
                          ? t.voiceChat
                          : isVi
                            ? 'Kiến thức & Sự kiện'
                            : 'Insights & Events'}
                </span>
                <button
                  onClick={() => setMobileSheetTab(mobileSheetTab === 'voice' ? 'chat' : 'voice')}
                  className="border border-[#141414] bg-[#faf8f3] px-2 py-0.5 text-[10px] font-bold"
                >
                  {mobileSheetTab === 'voice' ? t.chat : 'Voice'}
                </button>
              </div>
              <button
                onClick={() => setMobileSheetTab(null)}
                className="border-2 border-[#141414] bg-[#faf8f3] p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3">
              {mobileSheetTab === 'voice'
                ? renderVoiceControls()
                : renderPanelContent(mobileSheetTab)}
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Property Decision Modal (Fixes Bug #5) */}
      <PropertyDecisionModal
        state={state}
        myPlayerId={myPlayerId}
        isVi={isVi}
        onAction={onAction}
      />

      {/* Live Auction Modal */}
      <AuctionModal state={state} myPlayerId={myPlayerId} isVi={isVi} onAction={onAction} />

      {/* Trade & Call Option Modal */}
      <TradeModal
        open={tradeOpen}
        onClose={() => setTradeOpen(false)}
        state={state}
        myPlayerId={myPlayerId}
        isVi={isVi}
        onAction={onAction}
      />

      {/* Tile Inspection Drawer */}
      <TileDeedDrawer
        state={state}
        tileIndex={selectedTileIndex}
        myPlayerId={myPlayerId}
        isVi={isVi}
        onClose={() => onSelectTile(null)}
        onAction={onAction}
      />

      {/* Mortgaged Property Transfer Decision Modal */}
      {state.phase === 'mortgaged_transfer' &&
        state.pendingMortgagedTransfer?.playerId === myPlayerId &&
        me && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-4">
            {(() => {
              const tile = map.tiles[state.pendingMortgagedTransfer!.tileIndex];
              const keepFee = calculateMortgagedTransferKeepFee(state, tile, me);
              const unmortCost = calculateUnmortgageCost(state, tile, me);
              return (
                <div className="bauhaus-card w-full max-w-md p-6">
                  <h3 className="font-display text-lg font-extrabold text-[#141414]">
                    {isVi ? 'Nhận đất đang cầm cố' : 'Mortgaged Property Transfer'}
                  </h3>
                  <p className="mt-1 text-xs text-[#52504a]">
                    {isVi
                      ? `Bạn vừa nhận ô "${tile.nameVi ?? tile.name}" đang thế chấp. Hãy chọn cách xử lý:`
                      : `You received mortgaged "${tile.name}". Choose how to handle it:`}
                  </p>
                  <div className="mt-4 space-y-2">
                    <button
                      onClick={() =>
                        onAction({ type: 'RESOLVE_MORTGAGED_TRANSFER', choice: 'keep_mortgaged' })
                      }
                      className="bauhaus-btn w-full bg-[#ffd300] py-2.5 text-xs text-[#141414]"
                    >
                      {isVi
                        ? `Đóng phí chuyển nhượng 10% ($${keepFee}) — Giữ cầm cố`
                        : `Pay 10% fee ($${keepFee}) — Keep mortgaged`}
                    </button>
                    <button
                      disabled={me.cash < unmortCost}
                      onClick={() =>
                        onAction({ type: 'RESOLVE_MORTGAGED_TRANSFER', choice: 'unmortgage_now' })
                      }
                      className="bauhaus-btn w-full bg-[#0057a8] py-2.5 text-xs text-[#faf8f3] disabled:opacity-40"
                    >
                      {isVi ? `Chuộc đất ngay ($${unmortCost})` : `Unmortgage now ($${unmortCost})`}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

      {/* Crassus First-Refusal 75% Buyout Modal */}
      {state.phase === 'crassus_buyout' && state.crassusBuyout?.playerId === myPlayerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-4">
          {(() => {
            const tile = map.tiles[state.crassusBuyout!.tileIndex];
            return (
              <div className="bauhaus-card w-full max-w-md p-6">
                <h3 className="font-display text-lg font-extrabold text-[#141414]">
                  Crassus — {isVi ? 'Quyền ưu tiên mua 75%' : '75% Buyout Right'}
                </h3>
                <p className="mt-2 font-mono-num text-xs font-bold text-[#52504a]">
                  {isVi ? tile.nameVi ?? tile.name : tile.name} — ${state.crassusBuyout!.buyoutPrice}
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onAction({ type: 'CRASSUS_BUY_FORFEITED', buy: true })}
                    className="bauhaus-btn bg-[#0057a8] py-2.5 text-xs text-[#faf8f3]"
                  >
                    {isVi ? 'Mua đứt' : 'Buy 75%'}
                  </button>
                  <button
                    onClick={() => onAction({ type: 'CRASSUS_BUY_FORFEITED', buy: false })}
                    className="bauhaus-btn bg-[#f2eee3] py-2.5 text-xs text-[#141414]"
                  >
                    {isVi ? 'Đấu giá' : 'Auction'}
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
