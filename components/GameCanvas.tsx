"use client";

import { useEffect, useRef } from "react";
import { Game } from "@/lib/game/engine";

export default function GameCanvas({ fontFamily }: { fontFamily: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Game(canvas, fontFamily);
    return () => game.destroy();
  }, [fontFamily]);

  return <canvas ref={canvasRef} className="game-canvas" aria-label="Game Robo Run" />;
}
