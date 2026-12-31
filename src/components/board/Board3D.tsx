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
    <div className="relative h-full w-full overflow-hidden border-2 border-[#141414] bg-[#e8e2d4] shadow-[4px_4px_0_#141414]">
      {mode2D || webglError ? (
        <Board2DFallback state={state} isVi={isVi} onTileClick={onTileClick} />
      ) : (
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Bauhaus Camera Control Bar */}
      <div className="pointer-events-auto absolute left-2 top-2 flex items-center border-2 border-[#141414] bg-[#faf8f3] shadow-[2px_2px_0_#141414]">
        <button
          onClick={() => applyPreset('isometric')}
          className={`flex items-center gap-1 border-r border-[#141414] px-2.5 py-1.5 text-[11px] font-bold transition ${
            !mode2D && preset === 'isometric'
              ? 'bg-[#ffd300] text-[#141414]'
              : 'text-[#141414] hover:bg-[#f2eee3]'
          }`}
          title="3D Isometric"
        >
          <RotateCcw className="h-3 w-3" /> 3D
        </button>
        <button
          onClick={() => applyPreset('topdown')}
          className={`flex items-center gap-1 border-r border-[#141414] px-2.5 py-1.5 text-[11px] font-bold transition ${
            !mode2D && preset === 'topdown'
              ? 'bg-[#ffd300] text-[#141414]'
              : 'text-[#141414] hover:bg-[#f2eee3]'
          }`}
          title="Top Down"
        >
          <Camera className="h-3 w-3" /> Top
        </button>
        <button
          onClick={() => applyPreset('follow')}
          className={`flex items-center gap-1 border-r border-[#141414] px-2.5 py-1.5 text-[11px] font-bold transition ${
            !mode2D && preset === 'follow'
              ? 'bg-[#ffd300] text-[#141414]'
              : 'text-[#141414] hover:bg-[#f2eee3]'
          }`}
          title="Follow Turn"
        >
          <LocateFixed className="h-3 w-3" /> Follow
        </button>
        <button
          onClick={() => setMode2D((v) => !v)}
          className={`flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold transition ${
            mode2D ? 'bg-[#0057a8] text-[#faf8f3]' : 'text-[#141414] hover:bg-[#f2eee3]'
          }`}
          title="2D Tactical View"
        >
          <Grid2x2 className="h-3 w-3" /> 2D
        </button>
      </div>
    </div>
  );
}
