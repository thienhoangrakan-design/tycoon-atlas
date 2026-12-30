'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, Grid2x2, LocateFixed, RotateCcw } from 'lucide-react';
import type { GameState } from '@/engine/types';
import { Board3DEngine, type CameraPreset } from './Board3DEngine';
import { Board2DFallback } from './Board2DFallback';

interface Board3DProps {
  state: GameState;
  themeId: string;
  isVi: boolean;
  onTileClick: (tileIndex: number) => void;
}

export function Board3D({ state, themeId, isVi, onTileClick }: Board3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Board3DEngine | null>(null);
  const [mode2D, setMode2D] = useState(false);
  const [preset, setPreset] = useState<CameraPreset>('isometric');
  const [webglError, setWebglError] = useState(false);

  useEffect(() => {
    if (mode2D || !containerRef.current) return;
    try {
      const engine = new Board3DEngine(containerRef.current, onTileClick);
      engineRef.current = engine;
      engine.syncState(state, themeId, isVi);
      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(true);
      setMode2D(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode2D]);

  useEffect(() => {
    if (engineRef.current) {
      engineRef.current.syncState(state, themeId, isVi);
    }
  }, [state, themeId, isVi]);

  const applyPreset = (p: CameraPreset) => {
    setPreset(p);
    setMode2D(false);
    engineRef.current?.setCameraPreset(p);
  };

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-700/60 bg-[#070b14]">
      {mode2D || webglError ? (
        <Board2DFallback state={state} isVi={isVi} onTileClick={onTileClick} />
      ) : (
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Camera Control Pills */}
      <div className="pointer-events-auto absolute top-3 left-3 flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-950/80 p-1 backdrop-blur-md">
        <button
          onClick={() => applyPreset('isometric')}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            !mode2D && preset === 'isometric'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
          title="3D Isometric"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 3D
        </button>
        <button
          onClick={() => applyPreset('topdown')}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            !mode2D && preset === 'topdown'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
          title="Top Down"
        >
          <Camera className="h-3.5 w-3.5" /> Top
        </button>
        <button
          onClick={() => applyPreset('follow')}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            !mode2D && preset === 'follow'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
          title="Follow Turn"
        >
          <LocateFixed className="h-3.5 w-3.5" /> Follow
        </button>
        <button
          onClick={() => setMode2D((v) => !v)}
          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
            mode2D ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
          }`}
          title="2D Tactical View"
        >
          <Grid2x2 className="h-3.5 w-3.5" /> 2D
        </button>
      </div>
    </div>
  );
}
