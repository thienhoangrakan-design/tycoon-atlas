'use client';

import { create } from 'zustand';
import type { PlayerCosmetics } from '@/db/schema';
import type { GameState } from '@/engine/types';
import type { Locale } from '@/i18n';
import type { RoomMeta } from '@/server/room-actor';

export interface ClientSession {
  sessionId?: string;
  isGuest: boolean;
  userId: string | null;
  displayName: string;
  email: string | null;
  username: string | null;
  eloRating: number;
  gamesPlayed: number;
  gamesWon: number;
  cosmetics: PlayerCosmetics;
}

export interface ChatItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  emote?: string;
  at: number;
}

export interface FloatingEmote {
  id: string;
  emote: string;
  senderName: string;
  x: number;
}

interface AppStore {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  soundEnabled: boolean;
  toggleSound: () => void;
  session: ClientSession | null;
  setSession: (s: ClientSession | null) => void;
  roomState: GameState | null;
  roomMeta: RoomMeta | null;
  myPlayerId: string | null;
  myRole: 'player' | 'spectator' | null;
  chat: ChatItem[];
  floatingEmotes: FloatingEmote[];
  selectedTileIndex: number | null;
  setRoomSnapshot: (payload: {
    state: GameState;
    roomMeta: RoomMeta;
    myPlayerId?: string | null;
    myRole?: 'player' | 'spectator' | null;
    chat?: ChatItem[];
  }) => void;
  pushChat: (entry: ChatItem) => void;
  setSelectedTile: (idx: number | null) => void;
  clearRoom: () => void;
}

export const useAppStore = create<AppStore>((set) => ({
  locale: 'vi',
  setLocale: (locale) => set({ locale }),
  soundEnabled: true,
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
  session: null,
  setSession: (session) => set({ session }),
  roomState: null,
  roomMeta: null,
  myPlayerId: null,
  myRole: null,
  chat: [],
  floatingEmotes: [],
  selectedTileIndex: null,
  setRoomSnapshot: ({ state, roomMeta, myPlayerId, myRole, chat }) =>
    set((prev) => ({
      roomState: state,
      roomMeta,
      myPlayerId: myPlayerId !== undefined ? myPlayerId : prev.myPlayerId,
      myRole: myRole !== undefined ? myRole : prev.myRole,
      chat: chat ?? prev.chat,
    })),
  pushChat: (entry) =>
    set((prev) => {
      const nextChat = [...prev.chat, entry].slice(-120);
      let nextEmotes = prev.floatingEmotes;
      if (entry.emote) {
        const id = `${entry.id}-em`;
        nextEmotes = [
          ...prev.floatingEmotes,
          { id, emote: entry.emote, senderName: entry.senderName, x: 20 + Math.random() * 60 },
        ].slice(-8);
        setTimeout(() => {
          useAppStore.setState((s) => ({
            floatingEmotes: s.floatingEmotes.filter((e) => e.id !== id),
          }));
        }, 2800);
      }
      return { chat: nextChat, floatingEmotes: nextEmotes };
    }),
  setSelectedTile: (selectedTileIndex) => set({ selectedTileIndex }),
  clearRoom: () =>
    set({
      roomState: null,
      roomMeta: null,
      myPlayerId: null,
      myRole: null,
      chat: [],
      selectedTileIndex: null,
    }),
}));
