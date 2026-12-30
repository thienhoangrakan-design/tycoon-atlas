'use client';

import React, { useState } from 'react';
import { Palette, X } from 'lucide-react';
import { AVATAR_FRAMES, BOARD_THEMES, DICE_SKINS, TOKEN_COLORS, TOKEN_MODELS } from '@/data/cosmetics';
import type { PlayerCosmetics } from '@/db/schema';
import { useAppStore } from '@/store/gameStore';

interface CosmeticsModalProps {
  open: boolean;
  onClose: () => void;
}

export function CosmeticsModal({ open, onClose }: CosmeticsModalProps) {
  const { session, setSession, locale } = useAppStore();
  const isVi = locale === 'vi';
  const [draft, setDraft] = useState<PlayerCosmetics>(
    session?.cosmetics ?? {
      tokenModel: 'crown',
      tokenColor: '#3b82f6',
      diceSkin: 'ivory',
      boardTheme: 'obsidian-gold',
      avatarFrame: 'gold',
    },
  );
  const [name, setName] = useState(session?.displayName ?? 'Tycoon');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: name, cosmetics: draft }),
      });
      if (res.ok && session) {
        setSession({ ...session, displayName: name, cosmetics: draft });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <Palette className="h-5 w-5 text-amber-400" />
            {isVi ? 'Tùy biến Quân cờ, Xúc xắc & Bàn cờ 3D' : 'Customize Token, Dice & 3D Board'}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Tên hiển thị' : 'Display Name'}
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Quân cờ 3D (8 mẫu)' : '3D Token Model'}
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {TOKEN_MODELS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setDraft((d) => ({ ...d, tokenModel: m.id }))}
                  className={`flex flex-col items-center rounded-xl border p-2.5 text-xs transition ${
                    draft.tokenModel === m.id
                      ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                      : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <span className="text-xl">{m.emoji}</span>
                  <span className="mt-1 font-medium">{isVi ? m.labelVi : m.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Màu quân cờ' : 'Token Color'}
            </label>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {TOKEN_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setDraft((d) => ({ ...d, tokenColor: c }))}
                  style={{ backgroundColor: c }}
                  className={`h-8 w-8 rounded-full border-2 transition ${
                    draft.tokenColor === c ? 'scale-110 border-white ring-2 ring-amber-400' : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Skin Xúc xắc 3D' : 'Dice Skin'}
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {DICE_SKINS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setDraft((d) => ({ ...d, diceSkin: s.id }))}
                  className={`flex items-center gap-2 rounded-xl border p-2 text-xs transition ${
                    draft.diceSkin === s.id ? 'border-amber-500 bg-amber-500/15 text-white' : 'border-slate-700 bg-slate-950 text-slate-300'
                  }`}
                >
                  <span className="h-5 w-5 rounded border border-slate-500" style={{ backgroundColor: s.bg }} />
                  <span className="truncate">{isVi ? s.labelVi : s.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Chủ đề Bàn cờ 3D' : 'Board Theme'}
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {BOARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDraft((d) => ({ ...d, boardTheme: t.id }))}
                  className={`flex items-center gap-3 rounded-xl border p-2.5 text-left text-xs transition ${
                    draft.boardTheme === t.id ? 'border-amber-500 bg-amber-500/15 text-white' : 'border-slate-700 bg-slate-950 text-slate-300'
                  }`}
                >
                  <div className="flex h-8 w-8 overflow-hidden rounded border border-slate-600">
                    <span className="w-1/2" style={{ backgroundColor: t.surface }} />
                    <span className="w-1/2" style={{ backgroundColor: t.center }} />
                  </div>
                  <span className="font-medium">{isVi ? t.labelVi : t.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isVi ? 'Khung đại diện' : 'Avatar Frame'}
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {AVATAR_FRAMES.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setDraft((d) => ({ ...d, avatarFrame: f.id }))}
                  className={`rounded-xl border py-2 text-xs font-medium transition ${
                    draft.avatarFrame === f.id ? 'border-amber-500 bg-amber-500/15 text-amber-300' : 'border-slate-700 bg-slate-950 text-slate-300'
                  }`}
                >
                  {isVi ? f.labelVi : f.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800">
            {isVi ? 'Đóng' : 'Close'}
          </button>
          <button onClick={save} disabled={saving} className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400">
            {saving ? '...' : isVi ? 'Lưu tùy biến' : 'Save Style'}
          </button>
        </div>
      </div>
    </div>
  );
}
