'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import type { BotArchetype, ClientGameAction, RoomSettings } from '@/engine/types';
import { useAppStore } from '@/store/gameStore';
import { soundEngine } from '@/lib/sound';
import { VoiceChatManager } from '@/lib/voice';
import { RoomLobby } from '@/components/room/RoomLobby';
import { GameArena } from '@/components/room/GameArena';
import { PostGameView } from '@/components/PostGameView';

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = String(params.code ?? '').toUpperCase();

  const {
    locale,
    session,
    setSession,
    soundEnabled,
    toggleSound,
    roomState,
    roomMeta,
    myPlayerId,
    chat,
    floatingEmotes,
    selectedTileIndex,
    setSelectedTile,
    setRoomSnapshot,
    pushChat,
    clearRoom,
  } = useAppStore();

  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [voiceDeafened, setVoiceDeafened] = useState(false);

  const voiceRef = useRef<VoiceChatManager | null>(null);
  const lastLogSeqRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }, []);

  // Ensure session & join room with reconnectToken
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const meRes = await fetch('/api/auth/me');
        const meData = await meRes.json();
        if (meData.session) {
          if (active) setSession(meData.session);
        } else {
          const gRes = await fetch('/api/auth/guest', { method: 'POST' });
          const gData = await gRes.json();
          if (active && gData.session) setSession(gData.session);
        }

        const reconnectToken = localStorage.getItem(`ta_reconnect_${code}`) ?? undefined;
        const jRes = await fetch(`/api/rooms/${code}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reconnectToken }),
        });
        const jData = await jRes.json();
        if (!jRes.ok) {
          if (active) setError(jData.error ?? 'Room not found');
          return;
        }
        if (jData.reconnectToken) {
          localStorage.setItem(`ta_reconnect_${code}`, jData.reconnectToken);
        }
        if (active) {
          setRoomSnapshot({
            state: jData.state,
            roomMeta: jData.roomMeta,
            myPlayerId: jData.playerId,
            chat: jData.chat,
          });
          lastLogSeqRef.current = jData.state.logSeq;
        }
      } catch {
        if (active) setError('Failed to connect to room server');
      }
    })();

    return () => {
      active = false;
      voiceRef.current?.leave();
      clearRoom();
    };
  }, [code, setSession, setRoomSnapshot, clearRoom]);

  // Connect SSE stream with automatic reconnect & catch-up
  useEffect(() => {
    if (!roomState) return;
    let closed = false;
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const v = useAppStore.getState().roomState?.version ?? -1;
      es = new EventSource(`/api/rooms/${code}/stream?sinceVersion=${v}`);

      es.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === 'state') {
            setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
            // Trigger procedural SFX for newly arrived logs
            const logs = data.state.logs ?? [];
            for (const l of logs) {
              if (l.seq > lastLogSeqRef.current) {
                lastLogSeqRef.current = l.seq;
                if (soundEnabled) {
                  if (l.type === 'move') soundEngine.playDiceRoll();
                  else if (l.type === 'buy') soundEngine.playBuy();
                  else if (l.type === 'rent' || l.type === 'pass_go' || l.type === 'vacation_pot') soundEngine.playCoin();
                  else if (l.type === 'build') soundEngine.playBuild();
                  else if (l.type === 'jail') soundEngine.playJail();
                  else if (l.type === 'auction_win' || l.type === 'auction_start') soundEngine.playAuctionBid();
                  else if (l.type === 'card_drawn' || l.type === 'global_event') soundEngine.playCardFlip();
                  else if (l.type === 'game_over') soundEngine.playVictory();
                }
              }
            }
          } else if (data.type === 'chat') {
            pushChat(data);
          } else if (data.type === 'signal' && voiceRef.current && data.toPlayerId === useAppStore.getState().myPlayerId) {
            void voiceRef.current.handleSignal(data.fromPlayerId, data.signal);
          } else if (data.type === 'recycle') {
            es?.close();
            retryTimer = setTimeout(connect, 250);
          }
        } catch {
          // ignore malformed SSE chunk
        }
      };

      es.onerror = () => {
        es?.close();
        if (!closed) {
          retryTimer = setTimeout(connect, 1200);
        }
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      es?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, Boolean(roomState), soundEnabled]);

  useEffect(() => {
    soundEngine.setEnabled(soundEnabled);
  }, [soundEnabled]);

  const handleUpdateLobby = async (payload: {
    settings?: Partial<RoomSettings>;
    mapId?: string;
    visibility?: 'public' | 'private';
    tycoonId?: string | null;
    swapTeamPlayerId?: string;
  }) => {
    const res = await fetch(`/api/rooms/${code}/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) showToast(data.error ?? 'Error');
    else setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
  };

  const handleBotOp = async (op: 'add' | 'remove', archetype?: BotArchetype, botPlayerId?: string) => {
    const res = await fetch(`/api/rooms/${code}/bot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ op, archetype, botPlayerId }),
    });
    const data = await res.json();
    if (!res.ok) showToast(data.error ?? 'Error');
    else setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
  };

  const handleStart = async () => {
    const res = await fetch(`/api/rooms/${code}/start`, { method: 'POST' });
    const data = await res.json();
    if (!res.ok) showToast(data.error ?? 'Cannot start');
    else setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
  };

  const handleAction = async (action: ClientGameAction) => {
    const res = await fetch(`/api/rooms/${code}/action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    });
    const data = await res.json();
    if (!res.ok) showToast(data.error ?? 'Action rejected');
    else setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
  };

  const handleKick = async (targetPlayerId: string) => {
    const res = await fetch(`/api/rooms/${code}/kick`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetPlayerId }),
    });
    const data = await res.json();
    if (res.ok) setRoomSnapshot({ state: data.state, roomMeta: data.roomMeta });
  };

  const handleSendChat = async (text: string, emote?: string) => {
    await fetch(`/api/rooms/${code}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, emote }),
    });
  };

  const handleToggleVoice = async () => {
    if (voiceJoined) {
      voiceRef.current?.leave();
      voiceRef.current = null;
      setVoiceJoined(false);
      return;
    }
    if (!myPlayerId || !roomState) return;
    const mgr = new VoiceChatManager(code, myPlayerId);
    const peerIds = roomState.players.filter((p) => !p.isBot && p.id !== myPlayerId).map((p) => p.id);
    const ok = await mgr.join(peerIds);
    if (ok) {
      voiceRef.current = mgr;
      setVoiceJoined(true);
    } else {
      showToast(locale === 'vi' ? 'Không thể truy cập micro' : 'Microphone permission denied');
    }
  };

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f2eee3] p-6 text-center">
        <div className="bauhaus-card max-w-md p-8">
          <p className="font-display text-lg font-extrabold text-[#e3000f]">{error}</p>
          <Link href="/" className="bauhaus-btn mt-4 inline-flex items-center gap-2 bg-[#ffd300] px-5 py-2.5 text-sm text-[#141414]">
            <ArrowLeft className="h-4 w-4" /> {locale === 'vi' ? 'Về Sảnh chính' : 'Back to Lobby'}
          </Link>
        </div>
      </div>
    );
  }

  if (!roomState || !roomMeta) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f2eee3]">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin border-4 border-[#141414] border-t-[#e3000f]" />
          <p className="mt-3 font-mono-num text-xs font-bold uppercase tracking-wider text-[#141414]">
            {locale === 'vi' ? `Đang kết nối phòng ${code}...` : `Connecting to room ${code}...`}
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 border-2 border-[#141414] bg-[#ffd300] px-4 py-2 text-xs font-extrabold text-[#141414] shadow-[4px_4px_0_#141414]">
          {toast}
        </div>
      )}

      {roomState.status === 'waiting' && (
        <RoomLobby
          state={roomState}
          meta={roomMeta}
          myPlayerId={myPlayerId}
          mySessionId={session?.sessionId}
          locale={locale}
          onUpdateLobby={handleUpdateLobby}
          onBotOp={handleBotOp}
          onStart={handleStart}
          onKick={handleKick}
        />
      )}

      {roomState.status === 'playing' && (
        <GameArena
          state={roomState}
          myPlayerId={myPlayerId}
          locale={locale}
          themeId={session?.cosmetics.boardTheme ?? 'bauhaus-studio'}
          soundEnabled={soundEnabled}
          onToggleSound={toggleSound}
          chat={chat}
          floatingEmotes={floatingEmotes}
          selectedTileIndex={selectedTileIndex}
          onSelectTile={setSelectedTile}
          onAction={handleAction}
          onSendChat={handleSendChat}
          onVoteKick={handleKick}
          voiceJoined={voiceJoined}
          voiceMuted={voiceMuted}
          voiceDeafened={voiceDeafened}
          onToggleVoice={handleToggleVoice}
          onToggleMute={() => {
            const next = !voiceMuted;
            setVoiceMuted(next);
            voiceRef.current?.setMuted(next);
          }}
          onToggleDeafen={() => {
            const next = !voiceDeafened;
            setVoiceDeafened(next);
            voiceRef.current?.setDeafened(next);
          }}
        />
      )}

      {roomState.status === 'finished' && (
        <PostGameView
          state={roomState}
          isVi={locale === 'vi'}
          onPlayAgain={() => router.push('/')}
        />
      )}
    </>
  );
}
