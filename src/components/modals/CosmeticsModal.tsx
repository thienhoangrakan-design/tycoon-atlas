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
      tokenColor: '#0057a8',
      diceSkin: 'ivory',
      boardTheme: 'bauhaus-studio',
      avatarFrame: 'gold',
    },
  );
  const [name, setName] = useState(session?.displayName ?? 'Moneta');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-3">
      <div className="bauhaus-card max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-5 sm:p-6">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-3">
          <h3 className="font-display flex items-center gap-2 text-lg font-extrabold text-[#141414]">
            <Palette className="h-5 w-5 text-[#e3000f]" />
            {isVi ? 'Tùy biến Quân cờ, Xúc xắc & Bàn cờ' : 'Customize Token, Dice & Board'}
          </h3>
          <button
            onClick={onClose}
            className="border-2 border-[#141414] bg-[#f2eee3] p-1 hover:bg-[#e3000f] hover:text-[#faf8f3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Tên hiển thị' : 'Display Name'}
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              className="mt-1.5 w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2 text-sm font-bold text-[#141414]"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Quân cờ 3D (8 mẫu)' : '3D Token Model'}
            </label>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {TOKEN_MODELS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setDraft((d) => ({ ...d, tokenModel: m.id }))}
                  className={`flex flex-col items-center border-2 border-[#141414] p-2 text-xs font-bold transition ${
                    draft.tokenModel === m.id
                      ? 'bg-[#ffd300] text-[#141414] shadow-[2px_2px_0_#141414]'
                      : 'bg-[#f2eee3] text-[#141414]'
                  }`}
                >
                  <span className="text-xl">{m.emoji}</span>
                  <span className="mt-1 truncate text-[11px]">{isVi ? m.labelVi : m.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Màu quân cờ' : 'Token Color'}
            </label>
            <div className="mt-2 flex flex-wrap gap-2.5">
              {TOKEN_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setDraft((d) => ({ ...d, tokenColor: c }))}
                  style={{ backgroundColor: c }}
                  className={`h-8 w-8 border-2 border-[#141414] transition ${
                    draft.tokenColor === c ? 'scale-110 shadow-[3px_3px_0_#141414]' : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Skin Xúc xắc 3D' : 'Dice Skin'}
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DICE_SKINS.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setDraft((d) => ({ ...d, diceSkin: s.id }))}
                  className={`flex items-center gap-2 border-2 border-[#141414] p-2 text-xs font-bold ${
                    draft.diceSkin === s.id ? 'bg-[#ffd300]' : 'bg-[#f2eee3]'
                  }`}
                >
                  <span className="h-5 w-5 border border-[#141414]" style={{ backgroundColor: s.bg }} />
                  <span className="truncate">{isVi ? s.labelVi : s.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Chủ đề Bàn cờ 3D' : 'Board Theme'}
            </label>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {BOARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setDraft((d) => ({ ...d, boardTheme: t.id }))}
                  className={`flex items-center gap-3 border-2 border-[#141414] p-2.5 text-left text-xs font-bold ${
                    draft.boardTheme === t.id ? 'bg-[#ffd300] shadow-[2px_2px_0_#141414]' : 'bg-[#f2eee3]'
                  }`}
                >
                  <div className="flex h-8 w-8 border border-[#141414]">
                    <span className="w-1/2" style={{ backgroundColor: t.surface }} />
                    <span className="w-1/2" style={{ backgroundColor: t.center }} />
                  </div>
                  <span>{isVi ? t.labelVi : t.labelEn}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#52504a]">
              {isVi ? 'Khung đại diện' : 'Avatar Frame'}
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {AVATAR_FRAMES.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setDraft((d) => ({ ...d, avatarFrame: f.id }))}
                  className={`border-2 border-[#141414] py-2 text-xs font-bold ${
                    draft.avatarFrame === f.id ? 'bg-[#0057a8] text-[#faf8f3]' : 'bg-[#f2eee3] text-[#141414]'
                  }`}
                >
                  {isVi ? f.labelVi : f.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button onClick={onClose} className="bauhaus-btn bg-[#f2eee3] px-4 py-2 text-xs text-[#141414]">
            {isVi ? 'Đóng' : 'Close'}
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="bauhaus-btn bg-[#0057a8] px-5 py-2 text-xs text-[#faf8f3]"
          >
            {saving ? '...' : isVi ? 'Lưu tùy biến' : 'Save Style'}
          </button>
        </div>
      </div>
    </div>
  );
}
