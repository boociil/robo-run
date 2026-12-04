import { Press_Start_2P } from "next/font/google";
import GameCanvas from "@/components/GameCanvas";

const pixelFont = Press_Start_2P({ weight: "400", subsets: ["latin"], display: "block" });

export default function Home() {
  return (
    <main className={pixelFont.className}>
      <h1 className="sr-only">Robo Run</h1>
      <GameCanvas fontFamily={pixelFont.style.fontFamily} />
    </main>
  );
}
