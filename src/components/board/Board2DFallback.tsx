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
    <div className="flex h-full w-full items-center justify-center p-2">
      <div
        className="relative grid h-full max-h-[760px] w-full max-w-[760px] gap-[2px] rounded-xl border border-amber-500/40 bg-slate-950 p-1.5"
        style={{
          gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${N}, minmax(0, 1fr))`,
        }}
      >
        {/* Center Panel */}
        <div
          className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950 p-4 text-center"
          style={{ gridColumn: `2 / ${N}`, gridRow: `2 / ${N}` }}
        >
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-400">
            Tycoon Atlas • 2D Tactical
          </span>
          <h2 className="mt-1 text-xl font-bold text-white md:text-2xl">
            {isVi ? map.nameVi : map.nameEn}
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {isVi ? 'Vòng' : 'Round'} {state.round} • {map.boardSize} {isVi ? 'ô' : 'tiles'}
          </p>
          {state.vacationPot > 0 && (
            <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
              Vacation Pot: ${state.vacationPot.toLocaleString()}
            </div>
          )}
          {state.lastDice && (
            <div className="mt-3 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-lg font-extrabold text-slate-950">
                {state.lastDice.d1}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-lg font-extrabold text-slate-950">
                {state.lastDice.d2}
              </span>
            </div>
          )}
          {evt && (
            <div className="mt-3 max-w-sm rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs">
              <span className="font-bold text-amber-300">
                ⚡ {map.era === 'ancient' ? (isVi ? evt.ancientTitleVi : evt.ancientTitleEn) : isVi ? evt.titleVi : evt.titleEn}
              </span>
            </div>
          )}
        </div>

        {map.tiles.map((tile) => {
          const { row, col } = getGridPos(tile.index);
          const prop = state.properties[tile.index];
          const owner = prop?.ownerId ? state.players.find((p) => p.id === prop.ownerId) : null;
          const occupants = state.players.filter((p) => !p.bankrupt && p.position === tile.index);

          return (
            <button
              key={tile.index}
              onClick={() => onTileClick(tile.index)}
              style={{
                gridRow: row,
                gridColumn: col,
                boxShadow: owner ? `inset 0 0 0 2px ${owner.cosmetics.tokenColor}` : undefined,
              }}
              className={`relative flex flex-col justify-between overflow-hidden rounded-[4px] border border-slate-700/70 p-0.5 text-left transition hover:z-10 hover:scale-105 ${
                prop?.mortgaged ? 'bg-slate-800/70 opacity-70' : 'bg-slate-900'
              }`}
            >
              {tile.groupColor && (
                <div className="h-1.5 w-full rounded-xs" style={{ backgroundColor: tile.groupColor }} />
              )}
              <span className="line-clamp-2 text-[8px] font-semibold leading-tight text-slate-200 md:text-[9px]">
                {isVi ? tile.nameVi ?? tile.name : tile.name}
              </span>
              <div className="flex items-center justify-between">
                <span className="text-[7px] text-slate-400">
                  {tile.price ? `$${tile.price}` : ''}
                </span>
                {prop && prop.houses > 0 && (
                  <span className={`text-[7px] font-bold ${prop.houses === 5 ? 'text-red-400' : 'text-emerald-400'}`}>
                    {prop.houses === 5 ? 'H' : prop.houses}
                  </span>
                )}
              </div>
              {occupants.length > 0 && (
                <div className="absolute right-0.5 bottom-0.5 flex flex-wrap gap-0.5">
                  {occupants.map((o) => (
                    <span
                      key={o.id}
                      className="h-2.5 w-2.5 rounded-full border border-white/80 shadow"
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
