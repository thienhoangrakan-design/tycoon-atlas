'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bot,
  Globe2,
  LogIn,
  Palette,
  Play,
  Plus,
  Trophy,
  Zap,
} from 'lucide-react';
import { ALL_MAPS, type MapRegion } from '@/data/maps';
import { ALL_TYCOONS } from '@/data/tycoons';
import { ALL_GLOBAL_EVENTS } from '@/data/global-events';
import { getDict, SUPPORTED_LOCALES, type Locale } from '@/i18n';
import { useAppStore } from '@/store/gameStore';
import { BauhausBrand } from '@/components/BauhausBrand';
import { AuthModal } from '@/components/modals/AuthModal';
import { CosmeticsModal } from '@/components/modals/CosmeticsModal';

interface PublicRoomSummary {
  code: string;
  name: string;
  mapId: string;
  mode: string;
  status: string;
  playerCount: number;
  maxPlayers: number;
  spectatorCount: number;
  cardMode: boolean;
}

interface MatchSummary {
  id: string;
  roomCode: string;
  mapId: string;
  winnerName: string | null;
  totalRounds: number;
  endedAt: number;
}

interface LeaderRow {
  id: string;
  displayName: string;
  eloRating: number;
  gamesPlayed: number;
  gamesWon: number;
}

export default function HomePage() {
  const router = useRouter();
  const { locale, setLocale, session, setSession } = useAppStore();
  const t = getDict(locale);
  const isVi = locale === 'vi';

  const [tab, setTab] = useState<'rooms' | 'maps' | 'leaderboard'>('rooms');
  const [regionFilter, setRegionFilter] = useState<MapRegion | 'all'>('all');
  const [rooms, setRooms] = useState<PublicRoomSummary[]>([]);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderRow[]>([]);
  const [joinCode, setJoinCode] = useState('');
  const [authOpen, setAuthOpen] = useState(false);
  const [cosmeticsOpen, setCosmeticsOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const meRes = await fetch('/api/auth/me');
      const meData = await meRes.json();
      if (meData.session) {
        setSession(meData.session);
      } else {
        const gRes = await fetch('/api/auth/guest', { method: 'POST' });
        const gData = await gRes.json();
        if (gData.session) setSession(gData.session);
      }
    })();

    const loadLobby = async () => {
      const [rRes, mRes] = await Promise.all([fetch('/api/rooms'), fetch('/api/matches')]);
      const rData = await rRes.json().catch(() => ({ rooms: [] }));
      const mData = await mRes.json().catch(() => ({ matches: [], leaderboard: [] }));
      setRooms(rData.rooms ?? []);
      setMatches(mData.matches ?? []);
      setLeaderboard(mData.leaderboard ?? []);
    };
    void loadLobby();
    const timer = setInterval(loadLobby, 8000);
    return () => clearInterval(timer);
  }, [setSession]);

  const handleCreateRoom = async (options?: {
    mapId?: string;
    addBots?: number;
    visibility?: 'public' | 'private';
    mode?: 'classic' | 'speed';
  }) => {
    setBusy('create');
    try {
      const mode = options?.mode ?? 'classic';
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mapId: options?.mapId ?? 'global-powers',
          visibility: options?.visibility ?? 'public',
          addBots: options?.addBots ?? 0,
          settings: {
            mode,
            cardMode: false,
            speedInitialTiles: mode === 'speed' ? 2 : 0,
            maxRounds: mode === 'speed' ? 20 : 0,
            optionContracts: false,
            economicInsights: true,
          },
        }),
      });
      const data = await res.json();
      if (data.code) {
        if (data.reconnectToken) {
          localStorage.setItem(`ta_reconnect_${data.code}`, data.reconnectToken);
        }
        router.push(`/room/${data.code}`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleQuickMatch = async () => {
    setBusy('quick');
    try {
      const res = await fetch('/api/rooms/quick-match', { method: 'POST' });
      const data = await res.json();
      if (data.code) {
        if (data.reconnectToken) {
          localStorage.setItem(`ta_reconnect_${data.code}`, data.reconnectToken);
        }
        router.push(`/room/${data.code}`);
      }
    } finally {
      setBusy(null);
    }
  };

  const handleJoinCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length >= 4) {
      router.push(`/room/${cleaned}`);
    }
  };

  const filteredMaps =
    regionFilter === 'all' ? ALL_MAPS : ALL_MAPS.filter((m) => m.region === regionFilter);

  return (
    <div className="min-h-screen bg-[#f2eee3] text-[#141414]">
      {/* Architectural Top Bar */}
      <header className="sticky top-0 z-20 border-b-2 border-[#141414] bg-[#faf8f3]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BauhausBrand subtitle={t.brandTagline} />

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label="Language"
              className="min-h-[38px] border-2 border-[#141414] bg-[#f2eee3] px-2.5 py-1.5 text-xs font-bold text-[#141414]"
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.flag} {loc.label}
                </option>
              ))}
            </select>

            <button
              onClick={() => setCosmeticsOpen(true)}
              className="bauhaus-btn flex min-h-[38px] items-center gap-1.5 bg-[#f2eee3] px-3 py-1.5 text-xs text-[#141414]"
            >
              <Palette className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.cosmetics}</span>
            </button>

            <button
              onClick={() => setAuthOpen(true)}
              className="bauhaus-btn flex min-h-[38px] items-center gap-1.5 bg-[#141414] px-3 py-1.5 text-xs text-[#faf8f3] hover:bg-[#e3000f]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span className="max-w-[140px] truncate">
                {session ? `${session.displayName}${session.isGuest ? ` · ${t.guest}` : ''}` : t.signIn}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
        {/* Asymmetric Bauhaus + Swiss 12-column Hero */}
        <section className="bauhaus-card overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Typography Column */}
            <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7 lg:border-r-2 lg:border-[#141414] lg:p-10">
              <div>
                <div className="inline-flex items-center gap-2 border-2 border-[#141414] bg-[#ffd300] px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#141414]">
                  <span>01</span>
                  <span className="h-3 w-0.5 bg-[#141414]" />
                  <span>{isVi ? 'Chế độ mặc định: Cơ bản (Normal)' : 'Default Mode: Normal (Classic)'}</span>
                </div>

                <h1 className="font-display mt-5 text-4xl font-extrabold leading-[0.98] tracking-tight text-[#141414] sm:text-5xl lg:text-6xl">
                  {t.heroTitle}
                </h1>
                <div className="bauhaus-rule mt-5 w-24 bg-[#e3000f]" />
                <p className="mt-5 max-w-xl text-sm font-medium leading-relaxed text-[#52504a] sm:text-base">
                  {t.heroSubtitle}
                </p>
              </div>

              {/* Action Blocks */}
              <div className="mt-8 space-y-4">
                <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap">
                  <button
                    disabled={busy !== null}
                    onClick={handleQuickMatch}
                    className="bauhaus-btn flex min-h-[48px] items-center justify-center gap-2 bg-[#e3000f] px-6 py-3 text-sm text-[#faf8f3] disabled:opacity-50"
                  >
                    <Zap className="h-4 w-4 fill-current" />
                    {t.quickMatch}
                  </button>
                  <button
                    disabled={busy !== null}
                    onClick={() => handleCreateRoom({ mapId: 'global-powers', visibility: 'public', mode: 'classic' })}
                    className="bauhaus-btn flex min-h-[48px] items-center justify-center gap-2 bg-[#0057a8] px-6 py-3 text-sm text-[#faf8f3] disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {t.createRoom}
                  </button>
                  <button
                    disabled={busy !== null}
                    onClick={() => handleCreateRoom({ mapId: 'vietnam', addBots: 3, visibility: 'private', mode: 'classic' })}
                    className="bauhaus-btn flex min-h-[48px] items-center justify-center gap-2 bg-[#ffd300] px-5 py-3 text-sm text-[#141414] disabled:opacity-50"
                  >
                    <Bot className="h-4 w-4" />
                    {t.soloVsBots}
                  </button>
                </div>

                {/* Join by code */}
                <form onSubmit={handleJoinCode} className="flex max-w-sm gap-2">
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder={t.enterRoomCode}
                    maxLength={8}
                    className="min-h-[44px] flex-1 border-2 border-[#141414] bg-[#f2eee3] px-3 py-2 font-mono-num text-xs font-bold uppercase tracking-widest text-[#141414] placeholder:font-sans placeholder:tracking-normal placeholder:text-[#78746a]"
                  />
                  <button
                    type="submit"
                    className="bauhaus-btn min-h-[44px] bg-[#141414] px-4 py-2 text-xs text-[#faf8f3] hover:bg-[#0057a8]"
                  >
                    {t.join}
                  </button>
                </form>
              </div>
            </div>

            {/* Right Bauhaus Poster Composition & Swiss Metric Grid */}
            <div className="flex flex-col border-t-2 border-[#141414] bg-[#f2eee3] lg:col-span-5 lg:border-t-0">
              {/* Geometric Poster Art */}
              <div className="relative h-48 overflow-hidden border-b-2 border-[#141414] bg-[#faf8f3] sm:h-56">
                {/* Diagonal ink bar */}
                <div
                  className="absolute bg-[#141414]"
                  style={{ width: '140%', height: '8px', top: '48%', left: '-20%', transform: 'rotate(-14deg)' }}
                />
                {/* Large blue circle */}
                <div className="absolute -right-8 top-4 h-44 w-44 rounded-full border-2 border-[#141414] bg-[#0057a8]" />
                {/* Red square */}
                <div className="absolute left-8 top-8 h-28 w-28 border-2 border-[#141414] bg-[#e3000f]" />
                {/* Yellow triangle */}
                <svg viewBox="0 0 140 120" className="absolute bottom-3 left-24 h-28 w-32">
                  <polygon points="70,4 136,116 4,116" fill="#ffd300" stroke="#141414" strokeWidth="3" />
                </svg>
                {/* Index label */}
                <div className="absolute left-4 bottom-3 border border-[#141414] bg-[#faf8f3] px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#141414]">
                  FIG. 01 — MONETA SYSTEM
                </div>
              </div>

              {/* 2×2 Swiss Metric Grid */}
              <div className="grid flex-1 grid-cols-2">
                <div className="border-b-2 border-r-2 border-[#141414] bg-[#faf8f3] p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#52504a]">01 / MAPS</span>
                    <Globe2 className="h-4 w-4 text-[#0057a8]" />
                  </div>
                  <p className="font-mono-num mt-2 text-3xl font-extrabold text-[#141414]">{ALL_MAPS.length}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#52504a]">
                    {isVi ? 'Bản đồ (40 & 48 ô)' : 'Curated boards (40 & 48)'}
                  </p>
                </div>

                <div className="border-b-2 border-[#141414] bg-[#ffd300] p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#141414]">02 / TYCOONS</span>
                    <Trophy className="h-4 w-4 text-[#141414]" />
                  </div>
                  <p className="font-mono-num mt-2 text-3xl font-extrabold text-[#141414]">{ALL_TYCOONS.length}</p>
                  <p className="mt-0.5 text-xs font-semibold text-[#141414]">
                    {isVi ? 'Tùy chọn ở Card Mode' : 'Optional Card Mode'}
                  </p>
                </div>

                <div className="border-r-2 border-[#141414] bg-[#0057a8] p-4 text-[#faf8f3] sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#ffd300]">03 / EVENTS</span>
                    <Zap className="h-4 w-4 text-[#ffd300]" />
                  </div>
                  <p className="font-mono-num mt-2 text-3xl font-extrabold">{ALL_GLOBAL_EVENTS.length}</p>
                  <p className="mt-0.5 text-xs font-medium text-[#f2eee3]">
                    {isVi ? 'Sự kiện vĩ mô' : 'Global macro events'}
                  </p>
                </div>

                <div className="bg-[#faf8f3] p-4 sm:p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#52504a]">04 / VIEW</span>
                    <span className="h-2.5 w-2.5 rounded-full bg-[#e3000f]" />
                  </div>
                  <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#141414]">3D + 2D</p>
                  <p className="mt-0.5 text-xs font-medium text-[#52504a]">
                    {isVi ? 'Desktop & Mobile' : 'Desktop & Mobile ready'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Directory Tabs */}
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-[#141414] pb-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['rooms', `${t.publicRooms} (${rooms.length})`],
                  ['maps', `${t.mapGallery} (${ALL_MAPS.length})`],
                  ['leaderboard', t.leaderboard],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`bauhaus-btn min-h-[40px] px-4 py-2 text-xs ${
                    tab === id
                      ? 'bg-[#141414] text-[#ffd300]'
                      : 'bg-[#faf8f3] text-[#141414] hover:bg-[#ffd300]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              INDEX · {tab.toUpperCase()}
            </span>
          </div>

          {tab === 'rooms' && (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rooms.length === 0 ? (
                <div className="col-span-full border-2 border-dashed border-[#141414] bg-[#faf8f3] p-10 text-center text-sm font-medium text-[#52504a]">
                  {t.noPublicRooms}
                </div>
              ) : (
                rooms.map((r) => {
                  const m = ALL_MAPS.find((x) => x.id === r.mapId);
                  return (
                    <Link
                      key={r.code}
                      href={`/room/${r.code}`}
                      className="bauhaus-card group block p-5 transition hover:-translate-y-0.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="border-2 border-[#141414] bg-[#ffd300] px-2 py-0.5 font-mono-num text-xs font-extrabold tracking-widest text-[#141414]">
                          {r.code}
                        </span>
                        <span
                          className={`border border-[#141414] px-2 py-0.5 text-[10px] font-bold uppercase ${
                            r.status === 'waiting'
                              ? 'bg-[#0057a8] text-[#faf8f3]'
                              : 'bg-[#e3000f] text-[#faf8f3]'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <h3 className="font-display mt-3 text-lg font-extrabold text-[#141414] group-hover:text-[#0057a8]">
                        {r.name}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-[#52504a]">
                        {m ? (isVi ? m.nameVi : m.nameEn) : r.mapId} · {r.mode.toUpperCase()}
                        {r.cardMode ? ' + CARD' : ''}
                      </p>
                      <div className="mt-4 flex items-center justify-between border-t-2 border-[#141414] pt-2.5 text-xs font-bold">
                        <span className="font-mono-num">
                          {r.playerCount}/{r.maxPlayers} {t.players}
                        </span>
                        <span className="flex items-center gap-1 text-[#e3000f]">
                          <Play className="h-3.5 w-3.5 fill-current" /> {t.join}
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          )}

          {tab === 'maps' && (
            <div className="mt-5 space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(
                  ['all', 'global', 'americas', 'europe', 'africa', 'middle-east', 'asia', 'oceania', 'national', 'ancient'] as const
                ).map((reg) => (
                  <button
                    key={reg}
                    onClick={() => setRegionFilter(reg)}
                    className={`border-2 border-[#141414] px-3 py-1.5 text-xs font-bold uppercase transition ${
                      regionFilter === reg
                        ? 'bg-[#0057a8] text-[#faf8f3]'
                        : 'bg-[#faf8f3] text-[#141414] hover:bg-[#ffd300]'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMaps.map((m) => (
                  <div key={m.id} className="bauhaus-card-flat flex flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="border border-[#141414] px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#faf8f3]"
                          style={{ backgroundColor: m.themeAccent }}
                        >
                          MAP {String(m.order).padStart(2, '0')} · {m.boardSize}
                        </span>
                        {m.era === 'ancient' && (
                          <span className="border border-[#141414] bg-[#ffd300] px-2 py-0.5 text-[10px] font-bold text-[#141414]">
                            ANCIENT
                          </span>
                        )}
                      </div>
                      <h3 className="font-display mt-3 text-lg font-extrabold text-[#141414]">
                        {isVi ? m.nameVi : m.nameEn}
                      </h3>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#52504a]">
                        {isVi ? m.nameEn : m.nameVi}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-[#141414]/85">
                        {isVi ? m.descriptionVi : m.descriptionEn}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {m.groups.map((g) => (
                          <span
                            key={g.id}
                            className="inline-flex items-center gap-1 border border-[#141414]/40 bg-[#f2eee3] px-1.5 py-0.5 text-[10px] font-semibold text-[#141414]"
                          >
                            <span className="h-2 w-2 border border-[#141414]" style={{ backgroundColor: g.color }} />
                            {isVi ? g.nameVi : g.name}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCreateRoom({ mapId: m.id, addBots: 2, mode: 'classic' })}
                      className="bauhaus-btn mt-4 min-h-[40px] w-full bg-[#141414] py-2 text-xs text-[#faf8f3] hover:bg-[#e3000f]"
                    >
                      {isVi ? 'Tạo phòng trên bản đồ này' : 'Host on this map'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'leaderboard' && (
            <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="bauhaus-card p-5">
                <h3 className="font-display text-base font-extrabold uppercase text-[#141414]">
                  {t.leaderboard} (ELO)
                </h3>
                {leaderboard.length === 0 ? (
                  <p className="mt-4 text-xs text-[#52504a]">
                    {isVi
                      ? 'Đăng ký tài khoản và hoàn thành trận đấu để lên bảng xếp hạng.'
                      : 'Register and finish matches to rank here.'}
                  </p>
                ) : (
                  <div className="mt-3 divide-y-2 divide-[#141414] border-2 border-[#141414]">
                    {leaderboard.map((u, i) => (
                      <div key={u.id} className="flex items-center justify-between bg-[#faf8f3] px-3 py-2.5 text-xs">
                        <span className="font-bold text-[#141414]">
                          <span className="mr-2 font-mono-num text-[#e3000f]">#{i + 1}</span>
                          {u.displayName}
                        </span>
                        <span className="font-mono-num font-bold text-[#0057a8]">
                          {u.eloRating} ELO · {u.gamesWon}W/{u.gamesPlayed}G
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bauhaus-card p-5">
                <h3 className="font-display text-base font-extrabold uppercase text-[#141414]">
                  {isVi ? 'Lịch sử trận gần đây' : 'Recent Matches'}
                </h3>
                {matches.length === 0 ? (
                  <p className="mt-4 text-xs text-[#52504a]">
                    {isVi ? 'Chưa có trận nào hoàn tất.' : 'No finished matches yet.'}
                  </p>
                ) : (
                  <div className="mt-3 divide-y-2 divide-[#141414] border-2 border-[#141414]">
                    {matches.map((m) => (
                      <Link
                        key={m.id}
                        href={`/matches/${m.id}`}
                        className="flex items-center justify-between bg-[#faf8f3] px-3 py-2.5 text-xs hover:bg-[#ffd300]"
                      >
                        <span className="font-bold text-[#141414]">
                          {m.winnerName ?? '—'} · {m.totalRounds} {t.round}
                        </span>
                        <span className="flex items-center gap-1 font-bold text-[#0057a8]">
                          {isVi ? 'Báo cáo' : 'Report'} <ArrowUpRight className="h-3.5 w-3.5" />
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <CosmeticsModal open={cosmeticsOpen} onClose={() => setCosmeticsOpen(false)} />
    </div>
  );
}
