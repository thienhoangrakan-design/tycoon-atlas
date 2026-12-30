'use client';

import React, { useState } from 'react';
import { Bot, Check, Copy, Crown, Globe, Lock, Play, Plus, Trash2 } from 'lucide-react';
import { ALL_MAPS, getMapById } from '@/data/maps';
import { ALL_TYCOONS, TYCOON_ARCHETYPE_META, type TycoonArchetype } from '@/data/tycoons';
import type { BotArchetype, GameState, RoomSettings } from '@/engine/types';
import type { RoomMeta } from '@/server/room-actor';
import { getDict, type Locale } from '@/i18n';

interface RoomLobbyProps {
  state: GameState;
  meta: RoomMeta;
  myPlayerId: string | null;
  mySessionId?: string;
  locale: Locale;
  onUpdateLobby: (payload: { settings?: Partial<RoomSettings>; mapId?: string; visibility?: 'public' | 'private'; tycoonId?: string | null }) => void;
  onBotOp: (op: 'add' | 'remove', archetype?: BotArchetype, botPlayerId?: string) => void;
  onStart: () => void;
  onKick: (targetId: string) => void;
}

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

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold tracking-widest text-amber-400">
              {meta.code}
            </span>
            <span className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
              {meta.visibility === 'public' ? <Globe className="h-3 w-3 text-emerald-400" /> : <Lock className="h-3 w-3 text-amber-400" />}
              {meta.visibility.toUpperCase()}
            </span>
            <span className="text-xs text-slate-400">
              {state.players.length}/{s.maxPlayers} {t.players}
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-white">{meta.name}</h1>
          <p className="text-xs text-slate-400">
            {isVi ? map.nameVi : map.nameEn} • {map.boardSize} {isVi ? 'ô' : 'tiles'} • {map.era === 'ancient' ? (isVi ? 'Cổ đại' : 'Ancient Era') : isVi ? 'Hiện đại' : 'Modern'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={copyInvite}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-700"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            {copied ? t.copied : t.copyInvite}
          </button>
          {isHost && (
            <button
              disabled={state.players.length < 2}
              onClick={onStart}
              className="flex items-center gap-2 rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-slate-950" />
              {t.startGame}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Players & Bot AI Manager */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <h2 className="text-sm font-bold text-white">
              {t.players} ({state.players.length}/{s.maxPlayers})
            </h2>
            <div className="mt-3 space-y-2">
              {state.players.map((p, i) => {
                const ty = ALL_TYCOONS.find((x) => x.id === p.tycoonId);
                return (
                  <div
                    key={p.id}
                    className={`flex items-center gap-3 rounded-xl border p-3 ${
                      p.id === myPlayerId ? 'border-amber-500/50 bg-amber-500/10' : 'border-slate-800 bg-slate-950'
                    }`}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40 text-xs font-extrabold text-white"
                      style={{ backgroundColor: p.cosmetics.tokenColor }}
                    >
                      {p.isBot ? <Bot className="h-4 w-4" /> : p.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-white">{p.name}</span>
                        {i === 0 && <Crown className="h-3.5 w-3.5 text-amber-400" />}
                        {p.isBot && (
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                            {p.botArchetype}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-400">
                        {s.cardMode && ty ? (isVi ? ty.nameVi : ty.name) : isVi ? 'Chế độ chuẩn' : 'Standard'}
                      </p>
                    </div>
                    {isHost && p.id !== myPlayerId && (
                      <button
                        onClick={() => (p.isBot ? onBotOp('remove', undefined, p.id) : onKick(p.id))}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-red-500/15 hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {isHost && state.players.length < s.maxPlayers && (
              <div className="mt-4 space-y-2 border-t border-slate-800 pt-4">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isVi ? 'Chiến thuật Bot AI kinh tế' : 'Smart Bot AI Archetype'}
                </label>
                <div className="flex gap-2">
                  <select
                    value={botArch}
                    onChange={(e) => setBotArch(e.target.value as BotArchetype)}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                  >
                    <option value="value_investor">{isVi ? 'Đầu tư Giá trị (NPV)' : 'Value Investor'}</option>
                    <option value="monopolist">{isVi ? 'Thâu tóm Độc quyền' : 'Monopolist'}</option>
                    <option value="macro_opportunist">{isVi ? 'Đầu cơ Vĩ mô' : 'Macro Opportunist'}</option>
                  </select>
                  <button
                    onClick={() => onBotOp('add', botArch)}
                    className="flex items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400"
                  >
                    <Plus className="h-4 w-4" /> {t.addBot}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center/Right: Settings Studio & Tycoon Selector */}
        <div className="space-y-6 lg:col-span-8">
          {/* Room Settings Studio */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
            <h2 className="text-sm font-bold text-white">{t.roomSettings}</h2>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-400">{t.mapLabel} (19)</label>
                <select
                  disabled={!isHost}
                  value={state.mapId}
                  onChange={(e) => onUpdateLobby({ mapId: e.target.value })}
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white disabled:opacity-60"
                >
                  {ALL_MAPS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {String(m.order).padStart(2, '0')}. {isVi ? `${m.nameVi} (${m.nameEn})` : m.nameEn} [{m.boardSize} tiles]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-400">{t.modeLabel}</label>
                <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                  {(['classic', 'speed', 'card'] as const).map((m) => (
                    <button
                      key={m}
                      disabled={!isHost}
                      onClick={() =>
                        onUpdateLobby({
                          settings: {
                            mode: m,
                            cardMode: m === 'card',
                            speedInitialTiles: m === 'speed' ? 2 : 0,
                            maxRounds: m === 'speed' ? 20 : 0,
                          },
                        })
                      }
                      className={`rounded-xl border py-2 text-xs font-bold transition ${
                        s.mode === m
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : 'border-slate-700 bg-slate-950 text-slate-300'
                      }`}
                    >
                      {m === 'classic' ? t.modeClassic : m === 'speed' ? 'Speed' : 'Card Mode'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-400">
                  {t.startingCash}: <strong className="text-amber-400">${s.startingCash}</strong>
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={500}
                  max={5000}
                  step={100}
                  value={s.startingCash}
                  onChange={(e) => onUpdateLobby({ settings: { startingCash: Number(e.target.value) } })}
                  className="mt-2 w-full accent-amber-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400">
                  {t.turnTimer}: <strong className="text-amber-400">{s.turnTimerSeconds}s</strong>
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={15}
                  max={120}
                  step={5}
                  value={s.turnTimerSeconds}
                  onChange={(e) => onUpdateLobby({ settings: { turnTimerSeconds: Number(e.target.value) } })}
                  className="mt-2 w-full accent-amber-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400">
                  {t.speedTiles}: <strong className="text-emerald-400">{s.speedInitialTiles}</strong>
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={s.speedInitialTiles}
                  onChange={(e) => onUpdateLobby({ settings: { speedInitialTiles: Number(e.target.value) } })}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400">
                  {t.maxRounds}: <strong className="text-emerald-400">{s.maxRounds || '∞'}</strong>
                </label>
                <input
                  disabled={!isHost}
                  type="range"
                  min={0}
                  max={50}
                  step={5}
                  value={s.maxRounds}
                  onChange={(e) => onUpdateLobby({ settings: { maxRounds: Number(e.target.value) } })}
                  className="mt-2 w-full accent-emerald-500"
                />
              </div>
            </div>

            {/* Toggle Rules Grid */}
            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {[
                { key: 'vacationCash', label: t.vacationCash },
                { key: 'liveAuction', label: t.liveAuction },
                { key: 'evenBuild', label: t.evenBuild },
                { key: 'supplyLimit', label: t.supplyLimit },
                { key: 'rentInJail', label: t.rentInJail },
                { key: 'doubleGoBonus', label: t.doubleGo },
                { key: 'cardMode', label: t.modeCard },
              ].map((opt) => {
                const active = Boolean(s[opt.key as keyof RoomSettings]);
                return (
                  <button
                    key={opt.key}
                    disabled={!isHost}
                    onClick={() => onUpdateLobby({ settings: { [opt.key]: !active } })}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <span className="pr-2">{opt.label}</span>
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${active ? 'bg-emerald-400' : 'bg-slate-700'}`} />
                  </button>
                );
              })}

              <button
                disabled={!isHost}
                onClick={() =>
                  onUpdateLobby({
                    settings: { bankruptcyPolicy: s.bankruptcyPolicy === 'auction' ? 'return' : 'auction' },
                  })
                }
                className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-left text-xs text-amber-200"
              >
                <span>{s.bankruptcyPolicy === 'auction' ? t.bankAuction : t.bankReturn}</span>
              </button>
            </div>
          </div>

          {/* 20 Historical Tycoons Selector (Card Mode) */}
          {s.cardMode && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-white">{t.chooseTycoon} (20)</h2>
                <div className="flex flex-wrap gap-1">
                  <button
                    onClick={() => setTycoonFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${tycoonFilter === 'all' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
                  >
                    All (20)
                  </button>
                  {(['builder', 'financier', 'trade', 'tactician'] as const).map((arch) => (
                    <button
                      key={arch}
                      onClick={() => setTycoonFilter(arch)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${tycoonFilter === arch ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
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
                      className={`rounded-xl border p-3 text-left transition ${
                        selected
                          ? 'border-amber-500 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                          : 'border-slate-800 bg-slate-950 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{isVi ? ty.nameVi : ty.name}</span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-extrabold text-slate-950"
                          style={{ backgroundColor: ty.accentColor }}
                        >
                          {ty.shortTag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-400">{ty.era}</p>
                      <p className="mt-1 text-[11px] leading-snug text-slate-300">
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
  );
}
