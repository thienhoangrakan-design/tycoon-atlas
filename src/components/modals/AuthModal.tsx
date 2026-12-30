'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore } from '@/store/gameStore';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const { session, setSession, locale } = useAppStore();
  const isVi = locale === 'vi';
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(session?.displayName ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const url = tab === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body = tab === 'login' ? { email, password } : { email, username, displayName, password };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Error');
      } else {
        setSession(data.session);
        onClose();
      }
    } catch {
      setError(isVi ? 'Lỗi kết nối máy chủ' : 'Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">
            {tab === 'login' ? (isVi ? 'Đăng nhập tài khoản' : 'Sign In') : isVi ? 'Tạo tài khoản mới' : 'Create Account'}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {isVi
            ? 'Không bắt buộc để chơi — đăng nhập giúp lưu điểm ELO, lịch sử ván đấu và tùy biến vĩnh viễn.'
            : 'Optional — sign in to save your ELO rating, match history, and cosmetics permanently.'}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-950 p-1">
          <button
            onClick={() => setTab('login')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${tab === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
          >
            {isVi ? 'Đăng nhập' : 'Sign In'}
          </button>
          <button
            onClick={() => setTab('register')}
            className={`rounded-lg py-2 text-xs font-semibold transition ${tab === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'}`}
          >
            {isVi ? 'Đăng ký' : 'Register'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <input
            required
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
          />
          {tab === 'register' && (
            <>
              <input
                required
                placeholder="Username (a-z, 0-9)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
              <input
                required
                placeholder={isVi ? 'Tên hiển thị' : 'Display name'}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
              />
            </>
          )}
          <input
            required
            type="password"
            placeholder={isVi ? 'Mật khẩu (tối thiểu 6 ký tự)' : 'Password (min 6 chars)'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none focus:border-amber-500"
          />
          {error && <p className="text-xs font-medium text-red-400">{error}</p>}
          <button
            disabled={loading}
            type="submit"
            className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
          >
            {loading ? '...' : tab === 'login' ? (isVi ? 'Đăng nhập' : 'Sign In') : isVi ? 'Đăng ký' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
