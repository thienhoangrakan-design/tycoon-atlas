import type { PlayerCosmetics } from '@/db/schema';

export const TOKEN_MODELS: Array<{
  id: PlayerCosmetics['tokenModel'];
  labelVi: string;
  labelEn: string;
  emoji: string;
}> = [
  { id: 'crown', labelVi: 'Vương miện', labelEn: 'Crown', emoji: '👑' },
  { id: 'ship', labelVi: 'Chiến hạm', labelEn: 'Ship', emoji: '🚢' },
  { id: 'tower', labelVi: 'Tháp cao ốc', labelEn: 'Skyscraper', emoji: '🏛️' },
  { id: 'car', labelVi: 'Siêu xe', labelEn: 'Motorcar', emoji: '🏎️' },
  { id: 'rocket', labelVi: 'Tên lửa', labelEn: 'Rocket', emoji: '🚀' },
  { id: 'gem', labelVi: 'Kim cương', labelEn: 'Diamond', emoji: '💎' },
  { id: 'compass', labelVi: 'La bàn', labelEn: 'Compass', emoji: '🧭' },
  { id: 'lion', labelVi: 'Chiến mã / Sư tử', labelEn: 'Monolith', emoji: '🦁' },
];

export const TOKEN_COLORS = [
  '#ef4444', // Crimson
  '#3b82f6', // Royal Blue
  '#10b981', // Emerald
  '#f59e0b', // Amber Gold
  '#8b5cf6', // Violet
  '#ec4899', // Rose
  '#06b6d4', // Cyan
  '#f97316', // Sunset Orange
];

export const DICE_SKINS: Array<{
  id: PlayerCosmetics['diceSkin'];
  labelVi: string;
  labelEn: string;
  bg: string;
  pip: string;
}> = [
  { id: 'ivory', labelVi: 'Ngà cổ điển', labelEn: 'Classic Ivory', bg: '#f8fafc', pip: '#0f172a' },
  { id: 'obsidian', labelVi: 'Hắc diện thạch', labelEn: 'Obsidian', bg: '#1e293b', pip: '#fbbf24' },
  { id: 'emerald', labelVi: 'Ngọc lục bảo', labelEn: 'Emerald', bg: '#065f46', pip: '#fde68a' },
  { id: 'gold', labelVi: 'Hoàng kim', labelEn: 'Imperial Gold', bg: '#d97706', pip: '#ffffff' },
];

export const BOARD_THEMES: Array<{
  id: PlayerCosmetics['boardTheme'];
  labelVi: string;
  labelEn: string;
  surface: string;
  center: string;
  border: string;
  accent: string;
}> = [
  { id: 'bauhaus-studio', labelVi: 'Bauhaus Studio', labelEn: 'Bauhaus Studio', surface: '#faf8f3', center: '#f2eee3', border: '#141414', accent: '#e3000f' },
  { id: 'classic-marble', labelVi: 'Cẩm thạch sáng', labelEn: 'Classic Marble', surface: '#f1f5f9', center: '#1e293b', border: '#b45309', accent: '#eab308' },
  { id: 'obsidian-gold', labelVi: 'Đen vàng xa hoa', labelEn: 'Obsidian Gold', surface: '#1e293b', center: '#0f172a', border: '#ca8a04', accent: '#facc15' },
  { id: 'parchment-atlas', labelVi: 'Bản đồ da cổ', labelEn: 'Parchment Atlas', surface: '#fef3c7', center: '#292524', border: '#92400e', accent: '#f59e0b' },
  { id: 'jade-imperial', labelVi: 'Ngọc bích cung đình', labelEn: 'Jade Imperial', surface: '#ecfdf5', center: '#064e3b', border: '#047857', accent: '#34d399' },
];

export const AVATAR_FRAMES: Array<{
  id: PlayerCosmetics['avatarFrame'];
  labelVi: string;
  labelEn: string;
  ring: string;
}> = [
  { id: 'none', labelVi: 'Mặc định', labelEn: 'None', ring: 'ring-slate-600' },
  { id: 'bronze', labelVi: 'Đồng cổ', labelEn: 'Bronze', ring: 'ring-amber-700' },
  { id: 'silver', labelVi: 'Bạch kim', labelEn: 'Platinum', ring: 'ring-slate-300' },
  { id: 'gold', labelVi: 'Hoàng gia', labelEn: 'Imperial Gold', ring: 'ring-yellow-400' },
];

export const DEFAULT_COSMETICS: PlayerCosmetics = {
  tokenModel: 'crown',
  tokenColor: '#0057a8',
  diceSkin: 'ivory',
  boardTheme: 'bauhaus-studio',
  avatarFrame: 'gold',
};
