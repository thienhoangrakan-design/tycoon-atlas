'use client';

import React from 'react';
import { getMapById } from '@/data/maps';
import { getGlobalEventById } from '@/data/global-events';
import type { GameState } from '@/engine/types';

interface Board2DFallbackProps {
  state: GameState;
  isVi: boolean;
  onTileClick: (tileIndex: number) => void;
}

export function Board2DFallback({ state, isVi, onTileClick }: Board2DFallbackProps) {
  const map = getMapById(state.mapId);
  const N = map.sideLength;
  const perSide = N - 1;
  const evt = state.activeGlobalEvent ? getGlobalEventById(state.activeGlobalEvent.eventId) : null;

  const getGridPos = (index: number): { row: number; col: number } => {
    const side = Math.floor(index / perSide);
    const offset = index % perSide;
    if (side === 0) return { row: N, col: N - offset };
    if (side === 1) return { row: N - offset, col: 1 };
    if (side === 2) return { row: 1, col: 1 + offset };
    return { row: 1 + offset, col: N };
  };

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#e8e2d4] p-1.5 sm:p-3">
      <div
        className="relative grid aspect-square max-h-full w-full max-w-[740px] gap-[2px] border-4 border-[#141414] bg-[#141414] p-[2px]"
        style={{
          gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${N}, minmax(0, 1fr))`,
        }}
      >
        {/* Bauhaus Center Panel */}
        <div
          className="relative flex flex-col items-center justify-center overflow-hidden bg-[#f2eee3] p-3 text-center"
          style={{ gridColumn: `2 / ${N}`, gridRow: `2 / ${N}` }}
        >
          {/* Decorative geometric accents */}
          <span className="pointer-events-none absolute -left-5 -top-5 h-16 w-16 bg-[#e3000f] border-2 border-[#141414] opacity-90 sm:h-20 sm:w-20" />
          <span className="pointer-events-none absolute -bottom-6 -right-6 h-20 w-20 rounded-full bg-[#0057a8] border-2 border-[#141414] opacity-90 sm:h-24 sm:w-24" />
          <svg
            viewBox="0 0 60 60"
            className="pointer-events-none absolute bottom-3 left-3 h-10 w-10 opacity-90 sm:h-12 sm:w-12"
          >
            <polygon points="30,4 56,56 4,56" fill="#ffd300" stroke="#141414" strokeWidth="3" />
          </svg>

          <span className="relative z-10 border border-[#141414] bg-[#faf8f3] px-2 py-0.5 font-mono-num text-[9px] font-extrabold uppercase tracking-[0.2em] text-[#141414] sm:text-[10px]">
            MONETA · 2D
          </span>
          <h2 className="font-display relative z-10 mt-1.5 text-base font-extrabold leading-tight text-[#141414] sm:text-2xl">
            {isVi ? map.nameVi : map.nameEn}
          </h2>
          <p className="relative z-10 mt-0.5 font-mono-num text-[10px] font-bold text-[#52504a] sm:text-xs">
            {isVi ? 'Vòng' : 'Round'} {state.round} · {map.boardSize} {isVi ? 'ô' : 'tiles'}
          </p>

          {state.vacationPot > 0 && (
            <div className="relative z-10 mt-2 border-2 border-[#141414] bg-[#ffd300] px-2.5 py-0.5 font-mono-num text-[10px] font-extrabold text-[#141414] sm:text-xs">
              POT: ${state.vacationPot.toLocaleString()}
            </div>
          )}

          {state.lastDice && (
            <div className="relative z-10 mt-2.5 flex items-center gap-1.5">
              <span className="flex h-7 w-7 items-center justify-center border-2 border-[#141414] bg-[#faf8f3] font-mono-num text-sm font-extrabold text-[#141414] sm:h-9 sm:w-9 sm:text-lg">
                {state.lastDice.d1}
              </span>
              <span className="flex h-7 w-7 items-center justify-center border-2 border-[#141414] bg-[#faf8f3] font-mono-num text-sm font-extrabold text-[#141414] sm:h-9 sm:w-9 sm:text-lg">
                {state.lastDice.d2}
              </span>
            </div>
          )}

          {state.settings.mode === 'cataclysm' && (state.sealedTiles?.length ?? 0) > 0 && (
            <div className="relative z-10 mt-1.5 border border-[#141414] bg-[#141414] px-2 py-0.5 font-mono-num text-[9px] font-bold text-[#ffd300] sm:text-[10px]">
              {isVi
                ? `${state.sealedTiles.length} ô bị nhấn chìm`
                : `${state.sealedTiles.length} tiles sealed`}
            </div>
          )}

          {state.settings.mode === 'chaos' && state.activeChaosDecree && (
            <div className="relative z-10 mt-2 max-w-[88%] border-2 border-[#141414] bg-[#7c3aed] px-2 py-0.5 text-[10px] font-bold text-[#faf8f3]">
              {state.activeChaosDecree.reverseDirection ? '↺ ' : '✦ '}
              {isVi ? state.activeChaosDecree.titleVi : state.activeChaosDecree.titleEn}
            </div>
          )}

          {evt && (
            <div className="relative z-10 mt-2 max-w-[85%] border-2 border-[#141414] bg-[#e3000f] px-2 py-0.5 text-[10px] font-bold text-[#faf8f3]">
              {map.era === 'ancient'
                ? isVi
                  ? evt.ancientTitleVi
                  : evt.ancientTitleEn
                : isVi
                  ? evt.titleVi
                  : evt.titleEn}
            </div>
          )}
        </div>

        {map.tiles.map((tile) => {
          const { row, col } = getGridPos(tile.index);
          const prop = state.properties[tile.index];
          const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
          const occupants = state.players.filter((p) => !p.bankrupt && p.position === tile.index);
          const sealed = Boolean(state.sealedTiles?.includes(tile.index));

          return (
            <button
              key={tile.index}
              disabled={sealed}
              onClick={() => onTileClick(tile.index)}
              style={{
                gridRow: row,
                gridColumn: col,
                boxShadow:
                  !sealed && owner ? `inset 0 0 0 2px ${owner.cosmetics.tokenColor}` : undefined,
              }}
              className={`relative flex flex-col justify-between overflow-hidden p-[2px] text-left transition ${
                sealed
                  ? 'cursor-not-allowed bg-[#262930] opacity-75'
                  : prop?.mortgaged
                    ? 'bg-[#d4cec0] hover:z-10 hover:bg-[#ffd300]'
                    : 'bg-[#faf8f3] hover:z-10 hover:bg-[#ffd300]'
              }`}
            >
              {tile.groupColor && (
                <div
                  className="h-1.5 w-full shrink-0 border-b border-[#141414] sm:h-2"
                  style={{ backgroundColor: sealed ? '#3f444e' : tile.groupColor }}
                />
              )}
              <span
                className={`line-clamp-2 text-[6px] font-bold leading-[1.1] sm:text-[8px] ${
                  sealed ? 'text-[#9ca3af] line-through' : 'text-[#141414]'
                }`}
              >
                {isVi ? tile.nameVi ?? tile.name : tile.name}
              </span>
              {sealed ? (
                <span className="self-center bg-[#e3000f] px-0.5 font-mono-num text-[5px] font-extrabold text-[#faf8f3] sm:text-[7px]">
                  SEALED
                </span>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[6px] font-bold text-[#52504a] sm:text-[7px]">
                    {tile.price ? `$${tile.price}` : ''}
                  </span>
                  {prop && prop.houses > 0 && (
                    <span
                      className={`font-mono-num text-[6px] font-extrabold sm:text-[7px] ${
                        prop.houses === 5 ? 'text-[#e3000f]' : 'text-[#146c43]'
                      }`}
                    >
                      {prop.houses === 5 ? 'H' : prop.houses}
                    </span>
                  )}
                </div>
              )}
              {occupants.length > 0 && (
                <div className="absolute bottom-0.5 right-0.5 flex flex-wrap gap-[1px]">
                  {occupants.map((o) => (
                    <span
                      key={o.id}
                      className="h-2 w-2 border border-[#141414] sm:h-2.5 sm:w-2.5"
                      style={{ backgroundColor: o.cosmetics.tokenColor }}
                    />
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
