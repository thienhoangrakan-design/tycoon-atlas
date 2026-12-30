'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Bot,
  Compass,
  Globe2,
  LogIn,
  Palette,
  Play,
  Plus,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { ALL_MAPS, type MapRegion } from '@/data/maps';
import { ALL_TYCOONS } from '@/data/tycoons';
import { ALL_GLOBAL_EVENTS } from '@/data/global-events';
import { getDict, SUPPORTED_LOCALES, type Locale } from '@/i18n';
import { useAppStore } from '@/store/gameStore';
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

  const handleCreateRoom = async (options?: { mapId?: string; addBots?: number; visibility?: 'public' | 'private'; mode?: 'classic' | 'speed' | 'card' }) => {
    setBusy('create');
    try {
      const mode = options?.mode ?? 'card';
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mapId: options?.mapId ?? 'global-powers',
          visibility: options?.visibility ?? 'public',
          addBots: options?.addBots ?? 0,
          settings: {
            mode,
            cardMode: mode === 'card',
            speedInitialTiles: mode === 'speed' ? 2 : 0,
            maxRounds: mode === 'speed' ? 20 : 0,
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
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      {/* Subtle top ambient glow */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-gradient-to-b from-amber-500/10 via-sky-500/5 to-transparent" />

      {/* Navbar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 shadow-lg shadow-amber-500/20">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white">TYCOON ATLAS</span>
              <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-amber-400">
                {t.brandTagline}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 9-Language Switcher */}
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              aria-label="Language"
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 outline-none focus:border-amber-500"
            >
              {SUPPORTED_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.flag} {loc.label}
                </option>
              ))}
            </select>

            <button
              onClick={() => setCosmeticsOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Palette className="h-4 w-4 text-amber-400" /> {t.cosmetics}
            </button>

            <button
              onClick={() => setAuthOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
            >
              <LogIn className="h-4 w-4" />
              {session ? `${session.displayName}${session.isGuest ? ` (${t.guest})` : ''}` : t.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 mx-auto max-w-7xl px-5 py-10">
        <section className="grid grid-cols-1 items-center gap-8 rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900/95 via-[#0c1322] to-slate-950 p-7 shadow-2xl lg:grid-cols-12 md:p-10">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-bold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" />
              19 Maps • 20 Historical Tycoons • 24 Global Events • 9 Languages
            </div>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white md:text-5xl">
              {t.heroTitle}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 md:text-base">
              {t.heroSubtitle}
            </p>

            {/* Primary CTA Buttons */}
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                disabled={busy !== null}
                onClick={handleQuickMatch}
                className="flex items-center gap-2 rounded-2xl bg-amber-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400"
              >
                <Zap className="h-4 w-4 fill-slate-950" /> {t.quickMatch}
              </button>
              <button
                disabled={busy !== null}
                onClick={() => handleCreateRoom({ mapId: 'global-powers', visibility: 'public' })}
                className="flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 transition hover:bg-emerald-400"
              >
                <Plus className="h-4 w-4" /> {t.createRoom}
              </button>
              <button
                disabled={busy !== null}
                onClick={() => handleCreateRoom({ mapId: 'vietnam', addBots: 3, visibility: 'private', mode: 'card' })}
                className="flex items-center gap-2 rounded-2xl border border-sky-500/50 bg-sky-500/15 px-5 py-3.5 text-sm font-bold text-sky-200 transition hover:bg-sky-500/25"
              >
                <Bot className="h-4 w-4" /> {t.soloVsBots}
              </button>
            </div>

            {/* Join By Code */}
            <form onSubmit={handleJoinCode} className="mt-5 flex max-w-sm gap-2">
              <input
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t.enterRoomCode}
                maxLength={8}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
              >
                {t.join}
              </button>
            </form>
          </div>

          {/* Right Highlight Metrics Card */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <Globe2 className="h-6 w-6 text-amber-400" />
              <p className="mt-2 text-2xl font-extrabold text-white">{ALL_MAPS.length}</p>
              <p className="text-xs text-slate-400">{isVi ? 'Bản đồ (40 & 48 ô)' : 'Curated Maps (40 & 48 tiles)'}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <Users className="h-6 w-6 text-emerald-400" />
              <p className="mt-2 text-2xl font-extrabold text-white">{ALL_TYCOONS.length}</p>
              <p className="text-xs text-slate-400">{isVi ? 'Ông trùm lịch sử' : 'Historical Tycoons'}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <Zap className="h-6 w-6 text-sky-400" />
              <p className="mt-2 text-2xl font-extrabold text-white">{ALL_GLOBAL_EVENTS.length}</p>
              <p className="text-xs text-slate-400">{isVi ? 'Sự kiện Toàn cầu' : 'Global Events'}</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <Trophy className="h-6 w-6 text-violet-400" />
              <p className="mt-2 text-2xl font-extrabold text-white">3D + 2D</p>
              <p className="text-xs text-slate-400">{isVi ? 'WebGL Isometric + Voice' : 'WebGL Isometric + Voice'}</p>
            </div>
          </div>
        </section>

        {/* Directory Tabs */}
        <section className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
            <div className="flex gap-2">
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
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                    tab === id ? 'bg-amber-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {tab === 'rooms' && (
            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {rooms.length === 0 ? (
                <div className="col-span-full rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center text-sm text-slate-400">
                  {t.noPublicRooms}
                </div>
              ) : (
                rooms.map((r) => {
                  const m = ALL_MAPS.find((x) => x.id === r.mapId);
                  return (
                    <Link
                      key={r.code}
                      href={`/room/${r.code}`}
                      className="group rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-amber-500/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-amber-500/15 px-2 py-0.5 text-xs font-bold tracking-widest text-amber-400">
                          {r.code}
                        </span>
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${r.status === 'waiting' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-sky-500/15 text-sky-300'}`}>
                          {r.status}
                        </span>
                      </div>
                      <h3 className="mt-2 font-bold text-white group-hover:text-amber-300">{r.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">
                        {m ? (isVi ? m.nameVi : m.nameEn) : r.mapId} • {r.mode.toUpperCase()}
                      </p>
                      <div className="mt-3 flex items-center justify-between text-xs text-slate-300">
                        <span>
                          {r.playerCount}/{r.maxPlayers} {t.players}
                        </span>
                        <span className="flex items-center gap-1 font-bold text-amber-400">
                          <Play className="h-3.5 w-3.5" /> {t.join}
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
                {(['all', 'global', 'americas', 'europe', 'africa', 'middle-east', 'asia', 'oceania', 'national', 'ancient'] as const).map((reg) => (
                  <button
                    key={reg}
                    onClick={() => setRegionFilter(reg)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      regionFilter === reg ? 'bg-emerald-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {reg}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredMaps.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: m.themeAccent }}
                        >
                          MAP {String(m.order).padStart(2, '0')} • {m.boardSize} {isVi ? 'Ô' : 'TILES'}
                        </span>
                        {m.era === 'ancient' && (
                          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            ANCIENT
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2.5 text-base font-bold text-white">{isVi ? m.nameVi : m.nameEn}</h3>
                      <p className="text-[11px] text-slate-400">{isVi ? m.nameEn : m.nameVi}</p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {isVi ? m.descriptionVi : m.descriptionEn}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1">
                        {m.groups.map((g) => (
                          <span
                            key={g.id}
                            className="inline-flex items-center gap-1 rounded bg-slate-950 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: g.color }} />
                            {isVi ? g.nameVi : g.name}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => handleCreateRoom({ mapId: m.id, addBots: 2 })}
                      className="mt-4 w-full rounded-xl bg-slate-800 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500 hover:text-slate-950"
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
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
                <h3 className="text-sm font-bold text-white">{t.leaderboard} (ELO)</h3>
                {leaderboard.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-400">
                    {isVi ? 'Đăng ký tài khoản và hoàn thành trận đấu để lên bảng xếp hạng.' : 'Register and finish matches to rank here.'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {leaderboard.map((u, i) => (
                      <div key={u.id} className="flex items-center justify-between rounded-xl bg-slate-950 px-3 py-2 text-xs">
                        <span className="font-bold text-white">
                          <span className="mr-2 text-amber-400">#{i + 1}</span>
                          {u.displayName}
                        </span>
                        <span className="text-emerald-400 font-bold">{u.eloRating} ELO • {u.gamesWon}W/{u.gamesPlayed}G</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
                <h3 className="text-sm font-bold text-white">{isVi ? 'Lịch sử trận gần đây' : 'Recent Matches'}</h3>
                {matches.length === 0 ? (
                  <p className="mt-4 text-xs text-slate-400">
                    {isVi ? 'Chưa có trận nào hoàn tất.' : 'No finished matches yet.'}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {matches.map((m) => (
                      <Link
                        key={m.id}
                        href={`/matches/${m.id}`}
                        className="flex items-center justify-between rounded-xl bg-slate-950 px-3 py-2 text-xs hover:bg-slate-800"
                      >
                        <span className="font-semibold text-white">
                          {m.winnerName ?? '—'} • {m.totalRounds} {t.round}
                        </span>
                        <span className="text-amber-400">{isVi ? 'Xem thống kê →' : 'View Stats →'}</span>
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
