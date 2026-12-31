'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Globe,
  Layers,
  Lock,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { ALL_MAPS, getMapById } from '@/data/maps';
import { ALL_TYCOONS, TYCOON_ARCHETYPE_META, type TycoonArchetype } from '@/data/tycoons';
import type { BotArchetype, GameMode, GameState, RoomSettings } from '@/engine/types';
import type { RoomMeta } from '@/server/room-actor';
import { getDict, type Locale } from '@/i18n';
import { BauhausBrand } from '@/components/BauhausBrand';

interface RoomLobbyProps {
  state: GameState;
  meta: RoomMeta;
  myPlayerId: string | null;
  mySessionId?: string;
  locale: Locale;
  onUpdateLobby: (payload: {
    settings?: Partial<RoomSettings>;
    mapId?: string;
    visibility?: 'public' | 'private';
    tycoonId?: string | null;
    swapTeamPlayerId?: string;
  }) => void;
  onBotOp: (op: 'add' | 'remove', archetype?: BotArchetype, botPlayerId?: string) => void;
  onStart: () => void;
  onKick: (targetId: string) => void;
}

interface ModeOption {
  id: GameMode;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  accent: string;
  group: 'core' | 'board' | 'econ';
}

const ALL_PLAYABLE_MODES: ModeOption[] = [
  {
    id: 'classic',
    titleVi: 'Cơ bản (Normal)',
    titleEn: 'Normal (Classic)',
    descVi: 'Luật chuẩn cân bằng, mặc định.',
    descEn: 'Balanced standard rules.',
    accent: '#ffd300',
    group: 'core',
  },
  {
    id: 'speed',
    titleVi: 'Tốc chiến (Speed)',
    titleEn: 'Speed Mode',
    descVi: 'Chia sẵn 2 ô đất, tối đa 20 vòng.',
    descEn: '2 starting tiles, 20-round cap.',
    accent: '#146c43',
    group: 'core',
  },
  {
    id: 'pure_auction',
    titleVi: 'Đấu Giá Toàn Tập',
    titleEn: 'Pure Auction',
    descVi: 'Mọi ô đất trống đều đấu giá công khai.',
    descEn: 'Unowned tiles go straight to auction.',
    accent: '#e3000f',
    group: 'board',
  },
  {
    id: 'cataclysm',
    titleVi: 'Đại Hồng Thủy',
    titleEn: 'Cataclysm Shrink',
    descVi: 'Cứ 5 vòng chìm 4 ô rẻ nhất, đền bù 50%.',
    descEn: '4 cheapest tiles seal every 5 rounds.',
    accent: '#0057a8',
    group: 'board',
  },
  {
    id: 'chaos',
    titleVi: 'Hỗn Loạn / Thần Ý',
    titleEn: 'Chaos / Trickster',
    descVi: 'Đổi chiều, x2 thuê, hoán đổi vị trí.',
    descEn: 'Reverse turns, 2× rent, random swaps.',
    accent: '#7c3aed',
    group: 'board',
  },
  {
    id: 'team',
    titleVi: 'Liên Minh (2v2 / 3v3)',
    titleEn: 'Pantheon Teams',
    descVi: 'ALPHA vs BETA, chung bộ màu, miễn thuê.',
    descEn: 'Shared sets & $0 teammate rent.',
    accent: '#e3000f',
    group: 'board',
  },
  {
    id: 'gold_rush',
    titleVi: 'Cơn Mưa Vàng',
    titleEn: 'Gold Rush',
    descVi: 'GO ×2, Quỹ $500+, xây ngay không cần bộ.',
    descEn: '2× GO, $500 pot, instant building.',
    accent: '#d97706',
    group: 'board',
  },
  {
    id: 'boom_bust',
    titleVi: 'Chu Kỳ Kinh Tế',
    titleEn: 'Boom & Bust',
    descVi: 'Tăng trưởng → Đỉnh → Suy thoái → Phục hồi.',
    descEn: 'Macro cycles, dynamic rates & loans.',
    accent: '#e3000f',
    group: 'econ',
  },
  {
    id: 'equity',
    titleVi: 'Cổ Phần Hóa & Sàn GD',
    titleEn: 'Equity & Exchange',
    descVi: '4 cổ phần/ô, chia cổ tức & khớp lệnh.',
    descEn: '4 shares/tile, dividends & exchange.',
    accent: '#0057a8',
    group: 'econ',
  },
  {
    id: 'antitrust',
    titleVi: 'Cạnh Tranh & Độc Quyền',
    titleEn: 'Elasticity & Antitrust',
    descVi: 'Tự đặt giá thuê, co giãn cầu & thuế >40%.',
    descEn: 'Dynamic markup, bypass & >40% tax.',
    accent: '#141414',
    group: 'econ',
  },
  {
    id: 'externalities',
    titleVi: 'Ngoại Tác & Tài Nguyên',
    titleEn: 'Externalities & Goods',
    descVi: 'Xưởng ô nhiễm, thuế Pigou & dự án công.',
    descEn: 'Industrial trade-offs & public goods.',
    accent: '#146c43',
    group: 'econ',
  },
  {
    id: 'fx_trade',
    titleVi: 'Đa Tiền Tệ (FX)',
    titleEn: 'FX & Trade',
    descVi: '4 cạnh 4 đồng tiền thả nổi (AUR/DUC/DRA/DEN).',
    descEn: '4 floating regional currencies.',
    accent: '#0057a8',
    group: 'econ',
  },
  {
    id: 'speculation',
    titleVi: 'Bong Bóng & Tin Mật',
    titleEn: 'Speculation & Info',
    descVi: 'Tin đồn thật/nhiễu bất đối xứng (bảo mật SSE).',
    descEn: 'Private rumors & asset bubbles.',
    accent: '#e3000f',
    group: 'econ',
  },
  {
    id: 'monetary_policy',
    titleVi: 'Quốc Khố & Chính Sách',
    titleEn: 'Monetary & Fiscal',
    descVi: 'Thống đốc chỉnh lãi suất, bơm tiền & thuế.',
    descEn: 'Governor sets rates, QE & wealth tax.',
    accent: '#141414',
    group: 'econ',
  },
];

export function RoomLobby({
  state,
  meta,
  myPlayerId,
  mySessionId,
  locale,
  onUpdateLobby,
  onBotOp,
  onStart,
  onKick,
}: RoomLobbyProps) {
  const t = getDict(locale);
  const isVi = locale === 'vi';
  const isHost = Boolean(mySessionId && mySessionId === meta.hostSessionId);
  const me = state.players.find((p) => p.id === myPlayerId);
  const [copied, setCopied] = useState(false);
  const [botArch, setBotArch] = useState<BotArchetype>('monopolist');
  const [tycoonFilter, setTycoonFilter] = useState<TycoonArchetype | 'all'>('all');
  const map = getMapById(state.mapId);
  const s = state.settings;

  const copyInvite = () => {
    const url = typeof window !== 'undefined' ? window.location.href : meta.code;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const filteredTycoons =
    tycoonFilter === 'all' ? ALL_TYCOONS : ALL_TYCOONS.filter((ty) => ty.archetype === tycoonFilter);

  const primaryMode: GameMode = s.mode;
  const alphaCount = state.players.filter((p) => p.teamId === 'alpha').length;
  const betaCount = state.players.filter((p) => p.teamId === 'beta').length;
  const teamReady =
    s.mode !== 'team' ||
    ((state.players.length === 4 || state.players.length === 6) && alphaCount === betaCount);

  return (
    <div className="min-h-screen bg-[#f2eee3] pb-24 text-[#141414] lg:pb-10">
      {/* Slim Bauhaus Navbar */}
      <div className="border-b-2 border-[#141414] bg-[#faf8f3] px-4 py-2.5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link href="/" className="hover:opacity-80">
            <BauhausBrand compact />
          </Link>
          <span className="font-mono-num text-[11px] font-bold uppercase tracking-widest text-[#52504a]">
            {t.waitingRoom} · {meta.code}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-5 p-4 md:p-6">
        {/* Room Header Card */}
        <div className="bauhaus-card flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="border-2 border-[#141414] bg-[#ffd300] px-2.5 py-0.5 font-mono-num text-xs font-extrabold tracking-widest text-[#141414]">
                {meta.code}
              </span>
              <span className="flex items-center gap-1 border border-[#141414] bg-[#f2eee3] px-2 py-0.5 text-[11px] font-bold uppercase text-[#141414]">
                {meta.visibility === 'public' ? (
                  <Globe className="h-3 w-3 text-[#0057a8]" />
                ) : (
                  <Lock className="h-3 w-3 text-[#e3000f]" />
                )}
                {meta.visibility}
              </span>
              <span className="font-mono-num text-xs font-bold text-[#52504a]">
                {state.players.length}/{s.maxPlayers} {t.players}
              </span>
            </div>
            <h1 className="font-display mt-2 text-2xl font-extrabold text-[#141414] sm:text-3xl">
              {meta.name}
            </h1>
            <p className="text-xs font-medium text-[#52504a]">
              {isVi ? map.nameVi : map.nameEn} · {map.boardSize} {isVi ? 'ô' : 'tiles'} ·{' '}
              {map.era === 'ancient' ? (isVi ? 'Cổ đại' : 'Ancient Era') : isVi ? 'Hiện đại' : 'Modern'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={copyInvite}
              className="bauhaus-btn flex min-h-[42px] items-center gap-1.5 bg-[#f2eee3] px-4 py-2 text-xs text-[#141414]"
            >
              {copied ? <Check className="h-4 w-4 text-[#146c43]" /> : <Copy className="h-4 w-4" />}
              {copied ? t.copied : t.copyInvite}
            </button>
            {isHost && (
              <button
                disabled={state.players.length < 2 || !teamReady}
                onClick={onStart}
                className="bauhaus-btn hidden min-h-[44px] items-center gap-2 bg-[#e3000f] px-6 py-2.5 text-sm text-[#faf8f3] disabled:opacity-40 lg:flex"
              >
                <Play className="h-4 w-4 fill-current" />
                {t.startGame}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Players & Bot AI */}
          <div className="space-y-4 lg:col-span-4">
            <div className="bauhaus-card p-5">
              <div className="flex items-center justify-between border-b-2 border-[#141414] pb-2">
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#141414]">
                  {t.players}
                </h2>
                <span className="font-mono-num text-xs font-bold text-[#0057a8]">
                  {state.players.length}/{s.maxPlayers}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {state.players.map((p, i) => {
                  const ty = ALL_TYCOONS.find((x) => x.id === p.tycoonId);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center gap-3 border-2 border-[#141414] p-2.5 ${
                        p.id === myPlayerId ? 'bg-[#ffd300]/45' : 'bg-[#f2eee3]'
                      }`}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#141414] font-mono-num text-xs font-extrabold text-[#faf8f3]"
                        style={{ backgroundColor: p.cosmetics.tokenColor }}
                      >
                        {p.isBot ? <Bot className="h-4 w-4" /> : p.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#141414]">{p.name}</span>
                          {i === 0 && <Crown className="h-3.5 w-3.5 text-[#e3000f]" />}
                          {p.isBot && (
                            <span className="border border-[#141414] bg-[#0057a8] px-1 text-[9px] font-bold uppercase text-[#faf8f3]">
                              {p.botArchetype}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] font-medium text-[#52504a]">
                          {s.cardMode && ty
                            ? isVi
                              ? ty.nameVi
                              : ty.name
                            : isVi
                              ? 'Chế độ chuẩn'
                              : 'Standard'}
                        </p>
                      </div>
                      {s.mode === 'team' && (
                        <button
                          type="button"
                          disabled={!isHost && p.id !== myPlayerId}
                          onClick={() => onUpdateLobby({ swapTeamPlayerId: p.id })}
                          className={`border-2 border-[#141414] px-2 py-0.5 text-[10px] font-extrabold text-[#faf8f3] disabled:opacity-70 ${
                            p.teamId === 'alpha' ? 'bg-[#e3000f]' : 'bg-[#0057a8]'
                          }`}
                          title={isVi ? 'Bấm để đổi đội' : 'Click to swap team'}
                        >
                          {p.teamId === 'alpha' ? 'ALPHA' : 'BETA'}
                        </button>
                      )}
                      {isHost && p.id !== myPlayerId && (
                        <button
                          onClick={() => (p.isBot ? onBotOp('remove', undefined, p.id) : onKick(p.id))}
                          className="border border-[#141414] bg-[#faf8f3] p-1.5 text-[#141414] hover:bg-[#e3000f] hover:text-[#faf8f3]"
                          aria-label={isVi ? 'Xóa người chơi' : 'Remove player'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {isHost && state.players.length < s.maxPlayers && (
                <div className="mt-4 space-y-2 border-t-2 border-[#141414] pt-4">
                  <label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#52504a]">
                    {isVi ? 'Chiến thuật Bot AI kinh tế' : 'Smart Bot AI Archetype'}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={botArch}
                      onChange={(e) => setBotArch(e.target.value as BotArchetype)}
                      className="min-h-[40px] flex-1 border-2 border-[#141414] bg-[#f2eee3] px-2 text-xs font-bold text-[#141414]"
                    >
                      <option value="value_investor">{isVi ? 'Đầu tư Giá trị' : 'Value Investor'}</option>
                      <option value="monopolist">{isVi ? 'Thâu tóm Độc quyền' : 'Monopolist'}</option>
                      <option value="macro_opportunist">{isVi ? 'Đầu cơ Vĩ mô' : 'Macro Opportunist'}</option>
                    </select>
                    <button
                      onClick={() => onBotOp('add', botArch)}
                      className="bauhaus-btn flex min-h-[40px] items-center gap-1 bg-[#0057a8] px-3 py-2 text-xs text-[#faf8f3]"
                    >
                      <Plus className="h-4 w-4" /> Bot
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Settings Studio */}
          <div className="space-y-5 lg:col-span-8">
            <div className="bauhaus-card p-5">
              <div className="flex items-center justify-between border-b-2 border-[#141414] pb-2">
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#141414]">
                  {t.roomSettings}
                </h2>
                {!isHost && (
                  <span className="text-[11px] font-bold text-[#52504a]">
                    {isVi ? 'Chỉ chủ phòng chỉnh sửa' : 'Host controls'}
                  </span>
                )}
              </div>

              {s.mode === 'team' && (
                <div
                  className={`mt-3 border-2 border-[#141414] px-3 py-2 text-xs font-bold ${
                    teamReady ? 'bg-[#146c43] text-[#faf8f3]' : 'bg-[#ffd300] text-[#141414]'
                  }`}
                >
                  {teamReady
                    ? isVi
                      ? `Đủ đội hình ${alphaCount}v${betaCount}! Sẵn sàng bắt đầu.`
                      : `Balanced ${alphaCount}v${betaCount}! Ready to start.`
                    : isVi
                      ? `Liên Minh cần 4 (2v2) hoặc 6 (3v3) người chia đều (hiện: Đỏ ${alphaCount} — Xanh ${betaCount}).`
                      : `Team Mode requires 4 (2v2) or 6 (3v3) balanced players (Alpha ${alphaCount} — Beta ${betaCount}).`}
                </div>
              )}

              {/* Map Selector */}
              <div className="mt-4">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
                  {t.mapLabel} (19)
                </label>
                <select
                  disabled={!isHost}
                  value={state.mapId}
                  onChange={(e) => onUpdateLobby({ mapId: e.target.value })}
                  className="mt-1.5 min-h-[42px] w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2 text-sm font-bold text-[#141414] disabled:opacity-60"
                >
                  {ALL_MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {String(m.order).padStart(2, '0')}. {isVi ? `${m.nameVi} (${m.nameEn})` : m.nameEn} [{m.boardSize}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Primary Mode Selector (14 live modes grouped cleanly) */}
              <div className="mt-4 space-y-3">
                {(
                  [
                    ['core', isVi ? 'Cơ bản (2)' : 'Core (2)'],
                    ['board', isVi ? 'Biến thể Bàn cờ (5)' : 'Board Variants (5)'],
                    ['econ', isVi ? 'Kinh tế học Mô phỏng (7)' : 'Economics Simulation (7)'],
                  ] as const
                ).map(([grp, heading]) => (
                  <div key={grp}>
                    <label className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#52504a]">
                      {heading}
                    </label>
                    <div
                      className={`mt-1.5 grid grid-cols-1 gap-2 ${
                        grp === 'core' ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'
                      }`}
                    >
                      {ALL_PLAYABLE_MODES.filter((pm) => pm.group === grp).map((pm) => {
                        const active = primaryMode === pm.id;
                        return (
                          <button
                            key={pm.id}
                            disabled={!isHost}
                            onClick={() =>
                              onUpdateLobby({
                                settings: {
                                  mode: pm.id,
                                  speedInitialTiles: pm.id === 'speed' ? 2 : 0,
                                  maxRounds: pm.id === 'speed' ? 20 : 0,
                                  liveAuction: pm.id === 'pure_auction' ? true : s.liveAuction,
                                  vacationCash: pm.id === 'gold_rush' ? true : s.vacationCash,
                                },
                              })
                            }
                            className={`flex flex-col border-2 border-[#141414] p-2.5 text-left transition disabled:opacity-60 ${
                              active
                                ? 'bg-[#ffd300] shadow-[3px_3px_0_#141414]'
                                : 'bg-[#f2eee3] hover:bg-[#faf8f3]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <span className="font-display text-xs font-extrabold text-[#141414]">
                                {isVi ? pm.titleVi : pm.titleEn}
                              </span>
                              <span
                                className="h-2.5 w-2.5 shrink-0 border border-[#141414]"
                                style={{ backgroundColor: pm.accent }}
                              />
                            </div>
                            <p className="mt-1 text-[10px] font-medium leading-snug text-[#52504a]">
                              {isVi ? pm.descVi : pm.descEn}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Independent Modifier Layers (no duplicate Card Mode button!) */}
              <div className="mt-5 border-2 border-[#141414] bg-[#f2eee3] p-4">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                  <Layers className="h-4 w-4 text-[#e3000f]" />
                  {isVi ? 'Lớp luật bổ trợ (bật/tắt độc lập)' : 'Independent Rule Modifiers'}
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    {
                      key: 'cardMode' as const,
                      title: 'Card Mode',
                      descVi: '20 ông trùm lịch sử & 24 sự kiện toàn cầu',
                      descEn: '20 historical tycoons & 24 global events',
                      color: '#e3000f',
                    },
                    {
                      key: 'optionContracts' as const,
                      title: isVi ? 'Hợp đồng Tùy chọn' : 'Option Contracts',
                      descVi: 'Trả phí giữ quyền mua đất ở giá cố định',
                      descEn: 'Lock a tile purchase price with upfront fee',
                      color: '#0057a8',
                    },
                    {
                      key: 'economicInsights' as const,
                      title: isVi ? 'Cảm nhận → Giải thích' : 'Feel-First Insights',
                      descVi: 'Chú thích kinh tế ngắn sau khi trải nghiệm',
                      descEn: 'Short concept notes after real moments',
                      color: '#146c43',
                    },
                  ].map((mod) => {
                    const active = Boolean(s[mod.key]);
                    return (
                      <button
                        key={mod.key}
                        disabled={!isHost}
                        onClick={() => onUpdateLobby({ settings: { [mod.key]: !active } })}
                        className={`flex flex-col justify-between border-2 border-[#141414] p-3 text-left transition disabled:opacity-60 ${
                          active ? 'bg-[#faf8f3] shadow-[3px_3px_0_#141414]' : 'bg-[#e5dfd0]/60'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="font-display text-xs font-extrabold text-[#141414]">
                            {mod.title}
                          </span>
                          <span
                            className="border border-[#141414] px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold text-[#faf8f3]"
                            style={{ backgroundColor: active ? mod.color : '#52504a' }}
                          >
                            {active ? 'ON' : 'OFF'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-snug text-[#52504a]">
                          {isVi ? mod.descVi : mod.descEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* All 14 modes live badge */}
              <div className="mt-4 border-2 border-[#141414] bg-[#146c43] px-3.5 py-2 text-xs font-extrabold text-[#faf8f3]">
                {isVi
                  ? '✓ Đã mở khóa đầy đủ cả 14 chế độ chơi (2 Cơ bản + 5 Biến thể + 7 Kinh tế học)!'
                  : '✓ All 14 game modes are live (2 Core + 5 Board Variants + 7 Economics)!'}
              </div>

              {/* Numeric Sliders */}
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="flex justify-between text-xs font-bold text-[#141414]">
                    <span>{t.startingCash}</span>
                    <span className="font-mono-num text-[#0057a8]">${s.startingCash}</span>
                  </label>
                  <input
                    disabled={!isHost}
                    type="range"
                    min={500}
                    max={5000}
                    step={100}
                    value={s.startingCash}
                    onChange={(e) => onUpdateLobby({ settings: { startingCash: Number(e.target.value) } })}
                    className="mt-1.5 w-full accent-[#0057a8]"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-xs font-bold text-[#141414]">
                    <span>{t.turnTimer}</span>
                    <span className="font-mono-num text-[#e3000f]">{s.turnTimerSeconds}s</span>
                  </label>
                  <input
                    disabled={!isHost}
                    type="range"
                    min={15}
                    max={120}
                    step={5}
                    value={s.turnTimerSeconds}
                    onChange={(e) => onUpdateLobby({ settings: { turnTimerSeconds: Number(e.target.value) } })}
                    className="mt-1.5 w-full accent-[#e3000f]"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-xs font-bold text-[#141414]">
                    <span>{t.speedTiles}</span>
                    <span className="font-mono-num text-[#141414]">{s.speedInitialTiles}</span>
                  </label>
                  <input
                    disabled={!isHost}
                    type="range"
                    min={0}
                    max={3}
                    step={1}
                    value={s.speedInitialTiles}
                    onChange={(e) => onUpdateLobby({ settings: { speedInitialTiles: Number(e.target.value) } })}
                    className="mt-1.5 w-full accent-[#141414]"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-xs font-bold text-[#141414]">
                    <span>{t.maxRounds}</span>
                    <span className="font-mono-num text-[#141414]">{s.maxRounds || '∞'}</span>
                  </label>
                  <input
                    disabled={!isHost}
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={s.maxRounds}
                    onChange={(e) => onUpdateLobby({ settings: { maxRounds: Number(e.target.value) } })}
                    className="mt-1.5 w-full accent-[#141414]"
                  />
                </div>
              </div>

              {/* Core Toggle Rules Grid */}
              <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                {[
                  { key: 'vacationCash', label: t.vacationCash },
                  { key: 'liveAuction', label: t.liveAuction },
                  { key: 'evenBuild', label: t.evenBuild },
                  { key: 'supplyLimit', label: t.supplyLimit },
                  { key: 'rentInJail', label: t.rentInJail },
                  { key: 'doubleGoBonus', label: t.doubleGo },
                ].map((opt) => {
                  const active = Boolean(s[opt.key as keyof RoomSettings]);
                  return (
                    <button
                      key={opt.key}
                      disabled={!isHost}
                      onClick={() => onUpdateLobby({ settings: { [opt.key]: !active } })}
                      className={`flex min-h-[42px] items-center justify-between border-2 border-[#141414] px-3 py-2 text-left text-xs font-bold transition disabled:opacity-60 ${
                        active ? 'bg-[#ffd300]/50 text-[#141414]' : 'bg-[#f2eee3] text-[#52504a]'
                      }`}
                    >
                      <span className="pr-2">{opt.label}</span>
                      <span
                        className={`h-3 w-3 shrink-0 border border-[#141414] ${
                          active ? 'bg-[#146c43]' : 'bg-[#faf8f3]'
                        }`}
                      />
                    </button>
                  );
                })}

                <button
                  disabled={!isHost}
                  onClick={() =>
                    onUpdateLobby({
                      settings: {
                        bankruptcyPolicy: s.bankruptcyPolicy === 'auction' ? 'return' : 'auction',
                      },
                    })
                  }
                  className="flex min-h-[42px] items-center justify-between border-2 border-[#141414] bg-[#faf8f3] px-3 py-2 text-left text-xs font-bold text-[#141414] disabled:opacity-60"
                >
                  <span>{s.bankruptcyPolicy === 'auction' ? t.bankAuction : t.bankReturn}</span>
                </button>
              </div>
            </div>

            {/* 20 Historical Tycoons Selector (ONLY when Card Mode modifier is ON) */}
            {s.cardMode && (
              <div className="bauhaus-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#141414] pb-3">
                  <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#141414]">
                    {t.chooseTycoon} (20)
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    <button
                      onClick={() => setTycoonFilter('all')}
                      className={`border-2 border-[#141414] px-2.5 py-1 text-[11px] font-bold ${
                        tycoonFilter === 'all'
                          ? 'bg-[#141414] text-[#ffd300]'
                          : 'bg-[#f2eee3] text-[#141414]'
                      }`}
                    >
                      All (20)
                    </button>
                    {(['builder', 'financier', 'trade', 'tactician'] as const).map((arch) => (
                      <button
                        key={arch}
                        onClick={() => setTycoonFilter(arch)}
                        className={`border-2 border-[#141414] px-2.5 py-1 text-[11px] font-bold ${
                          tycoonFilter === arch
                            ? 'bg-[#0057a8] text-[#faf8f3]'
                            : 'bg-[#f2eee3] text-[#141414]'
                        }`}
                      >
                        {isVi ? TYCOON_ARCHETYPE_META[arch].labelVi.split('&')[0] : TYCOON_ARCHETYPE_META[arch].labelEn}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid max-h-80 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                  {filteredTycoons.map((ty) => {
                    const selected = me?.tycoonId === ty.id;
                    return (
                      <button
                        key={ty.id}
                        onClick={() => onUpdateLobby({ tycoonId: ty.id })}
                        className={`border-2 border-[#141414] p-3 text-left transition ${
                          selected
                            ? 'bg-[#ffd300] shadow-[3px_3px_0_#141414]'
                            : 'bg-[#f2eee3] hover:bg-[#faf8f3]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-xs font-extrabold text-[#141414]">
                            {isVi ? ty.nameVi : ty.name}
                          </span>
                          <span
                            className="border border-[#141414] px-1.5 py-0.5 font-mono-num text-[9px] font-extrabold text-[#141414]"
                            style={{ backgroundColor: ty.accentColor }}
                          >
                            {ty.shortTag}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] font-bold text-[#52504a]">{ty.era}</p>
                        <p className="mt-1 text-[11px] leading-snug text-[#141414]">
                          {isVi ? ty.passiveVi : ty.passiveEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Mobile Start Button */}
      {isHost && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-[#141414] bg-[#faf8f3] p-3 lg:hidden">
          <button
            disabled={state.players.length < 2 || !teamReady}
            onClick={onStart}
            className="bauhaus-btn flex min-h-[48px] w-full items-center justify-center gap-2 bg-[#e3000f] px-6 py-3 text-sm text-[#faf8f3] disabled:opacity-40"
          >
            <Play className="h-4 w-4 fill-current" />
            {t.startGame} ({state.players.length}/{s.maxPlayers})
          </button>
        </div>
      )}
    </div>
  );
}
