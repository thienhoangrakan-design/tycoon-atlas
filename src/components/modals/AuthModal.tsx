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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141414]/65 p-4">
      <div className="bauhaus-card w-full max-w-md p-6">
        <div className="flex items-center justify-between border-b-2 border-[#141414] pb-3">
          <h3 className="font-display text-lg font-extrabold text-[#141414]">
            {tab === 'login'
              ? isVi
                ? 'Đăng nhập Moneta'
                : 'Sign In to Moneta'
              : isVi
                ? 'Tạo tài khoản Moneta'
                : 'Create Moneta Account'}
          </h3>
          <button
            onClick={onClose}
            className="border-2 border-[#141414] bg-[#f2eee3] p-1 hover:bg-[#e3000f] hover:text-[#faf8f3]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-xs text-[#52504a]">
          {isVi
            ? 'Không bắt buộc để chơi — đăng nhập giúp lưu điểm ELO, lịch sử ván đấu và tùy biến vĩnh viễn.'
            : 'Optional — sign in to save your ELO rating, match history, and cosmetics permanently.'}
        </p>

        <div className="mt-4 grid grid-cols-2 border-2 border-[#141414] bg-[#e5dfd0]">
          <button
            onClick={() => setTab('login')}
            className={`py-2 text-xs font-extrabold uppercase ${
              tab === 'login' ? 'bg-[#ffd300] text-[#141414]' : 'text-[#52504a]'
            }`}
          >
            {isVi ? 'Đăng nhập' : 'Sign In'}
          </button>
          <button
            onClick={() => setTab('register')}
            className={`border-l-2 border-[#141414] py-2 text-xs font-extrabold uppercase ${
              tab === 'register' ? 'bg-[#0057a8] text-[#faf8f3]' : 'text-[#52504a]'
            }`}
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
            className="w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2.5 text-sm font-medium text-[#141414]"
          />
          {tab === 'register' && (
            <>
              <input
                required
                placeholder="Username (a-z, 0-9)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2.5 text-sm font-medium text-[#141414]"
              />
              <input
                required
                placeholder={isVi ? 'Tên hiển thị' : 'Display name'}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2.5 text-sm font-medium text-[#141414]"
              />
            </>
          )}
          <input
            required
            type="password"
            placeholder={isVi ? 'Mật khẩu (tối thiểu 6 ký tự)' : 'Password (min 6 chars)'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full border-2 border-[#141414] bg-[#f2eee3] px-3 py-2.5 text-sm font-medium text-[#141414]"
          />
          {error && <p className="text-xs font-bold text-[#e3000f]">{error}</p>}
          <button
            disabled={loading}
            type="submit"
            className="bauhaus-btn w-full bg-[#e3000f] py-2.5 text-sm text-[#faf8f3] disabled:opacity-60"
          >
            {loading
              ? '...'
              : tab === 'login'
                ? isVi
                  ? 'Đăng nhập'
                  : 'Sign In'
                : isVi
                  ? 'Đăng ký'
                  : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
