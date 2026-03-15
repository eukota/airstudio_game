import { useEffect, useRef, useState, FormEvent } from "react";
import { io, Socket } from "socket.io-client";
import { motion, AnimatePresence } from "motion/react";
import { Users, Zap, Trophy, Shield, MessageSquare, Send } from "lucide-react";

interface Player {
  id: string;
  x: number;
  y: number;
  color: string;
  name: string;
  score: number;
}

interface Message {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  color: string;
}

interface Collectible {
  x: number;
  y: number;
  color: string;
}

export default function App() {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [myId, setMyId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [collectible, setCollectible] = useState<Collectible | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Handle resizing
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener("resize", updateDimensions);
    updateDimensions();
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  useEffect(() => {
    const newSocket = io();
    setSocket(newSocket);

    newSocket.on("connect", () => {
      setMyId(newSocket.id || null);
    });

    newSocket.on("currentPlayers", (serverPlayers: Record<string, Player>) => {
      setPlayers(serverPlayers);
    });

    newSocket.on("newPlayer", (player: Player) => {
      setPlayers((prev) => ({ ...prev, [player.id]: player }));
    });

    newSocket.on("playerMoved", (player: Player) => {
      setPlayers((prev) => ({ ...prev, [player.id]: player }));
    });

    newSocket.on("playerDisconnected", (id: string) => {
      setPlayers((prev) => {
        const newPlayers = { ...prev };
        delete newPlayers[id];
        return newPlayers;
      });
    });

    newSocket.on("chatMessage", (message: Message) => {
      setMessages((prev) => [...prev.slice(-49), message]);
    });

    newSocket.on("scoreUpdate", ({ id, score }: { id: string; score: number }) => {
      setPlayers((prev) => {
        if (!prev[id]) return prev;
        return { ...prev, [id]: { ...prev[id], score } };
      });
    });

    newSocket.on("collectibleSpawn", (data: Collectible) => {
      setCollectible(data);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // Movement handling
  useEffect(() => {
    if (!socket || !myId) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      setPlayers((prev) => {
        if (!prev[myId]) return prev;
        return {
          ...prev,
          [myId]: { ...prev[myId], x, y },
        };
      });

      socket.emit("playerMovement", { x, y });
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, [socket, myId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    if (socket && chatInput.trim()) {
      socket.emit("sendMessage", chatInput);
      setChatInput("");
    }
  };

  // Canvas rendering
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;

    const render = () => {
      ctx.clearRect(0, 0, dimensions.width, dimensions.height);

      // Draw grid
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < dimensions.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, dimensions.height);
        ctx.stroke();
      }
      for (let y = 0; y < dimensions.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(dimensions.width, y);
        ctx.stroke();
      }

      // Draw collectible
      if (collectible) {
        ctx.shadowBlur = 20;
        ctx.shadowColor = collectible.color;
        ctx.fillStyle = collectible.color;
        ctx.beginPath();
        ctx.arc(collectible.x, collectible.y, 8, 0, Math.PI * 2);
        ctx.fill();

        // Inner pulse
        const pulse = Math.sin(Date.now() / 200) * 2 + 4;
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(collectible.x, collectible.y, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Draw players
      (Object.values(players) as Player[]).forEach((player) => {
        const isMe = player.id === myId;

        // Glow effect
        ctx.shadowBlur = 15;
        ctx.shadowColor = player.color;

        // Player body
        ctx.fillStyle = player.color;
        ctx.beginPath();
        ctx.arc(player.x, player.y, isMe ? 12 : 10, 0, Math.PI * 2);
        ctx.fill();

        // Reset shadow
        ctx.shadowBlur = 0;

        // Player name
        ctx.fillStyle = "white";
        ctx.font = "12px Inter";
        ctx.textAlign = "center";
        ctx.fillText(player.name, player.x, player.y - 20);

        if (isMe) {
          ctx.strokeStyle = "white";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(player.x, player.y, 16, 0, Math.PI * 2);
          ctx.stroke();
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationFrameId);
  }, [players, myId, dimensions]);

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans overflow-hidden flex flex-col">
      {/* Header */}
      <header className="p-6 flex justify-between items-center border-b border-white/10 bg-black/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-500 rounded-lg flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Zap className="text-black fill-current" size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight uppercase italic">Neon Arena</h1>
            <p className="text-xs text-white/40 font-mono">Real-time Multiplayer Demo</p>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-full border border-white/10">
            <Users size={16} className="text-emerald-400" />
            <span className="font-mono text-sm">{Object.keys(players).length} Players</span>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <Shield size={16} className="text-white/40" />
            <span className="text-xs text-white/40 uppercase tracking-widest">Secure Session</span>
          </div>
        </div>
      </header>

      {/* Main Game Area */}
      <main className="flex-1 relative" ref={containerRef}>
        <canvas
          ref={canvasRef}
          width={dimensions.width}
          height={dimensions.height}
          className="absolute inset-0 cursor-none"
        />

        {/* Overlay UI */}
        <div className="absolute bottom-8 left-8 pointer-events-none flex flex-col gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-black/80 backdrop-blur-xl p-6 rounded-2xl border border-white/10 shadow-2xl max-w-xs"
          >
            <h2 className="text-sm font-bold uppercase tracking-tighter mb-2 flex items-center gap-2">
              <Trophy size={14} className="text-yellow-400" />
              How to Play
            </h2>
            <p className="text-xs text-white/60 leading-relaxed">
              Move your mouse to control your neon spark. Collect the <span className="text-yellow-400 font-bold">Golden Cores</span> to earn points!
            </p>
          </motion.div>

          {/* Chat UI */}
          <div className="pointer-events-auto w-80 bg-black/60 backdrop-blur-xl rounded-2xl border border-white/10 flex flex-col h-64 shadow-2xl overflow-hidden">
            <div className="p-3 border-b border-white/10 flex items-center gap-2 bg-white/5">
              <MessageSquare size={14} className="text-emerald-400" />
              <span className="text-[10px] font-bold uppercase tracking-widest">Global Chat</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2 scrollbar-hide">
              {messages.map((msg) => (
                <div key={msg.id} className="text-[11px] leading-tight">
                  <span className="font-bold mr-1" style={{ color: msg.color }}>{msg.playerName}:</span>
                  <span className="text-white/80">{msg.text}</span>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={handleSendMessage} className="p-2 border-t border-white/10 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-[11px] focus:outline-none focus:border-emerald-500/50 transition-colors"
                maxLength={100}
              />
              <button
                type="submit"
                className="p-1.5 bg-emerald-500 rounded-lg text-black hover:bg-emerald-400 transition-colors"
              >
                <Send size={14} />
              </button>
            </form>
          </div>
        </div>

        {/* Leaderboard */}
        <div className="absolute top-8 right-8 w-64 pointer-events-none">
          <div className="bg-black/40 backdrop-blur-md rounded-xl border border-white/10 overflow-hidden">
            <div className="p-3 border-b border-white/10 flex justify-between items-center bg-white/5">
              <div className="flex items-center gap-2">
                <Trophy size={14} className="text-yellow-400" />
                <span className="text-[10px] font-bold uppercase tracking-widest">Leaderboard</span>
              </div>
            </div>
            <div className="p-2 space-y-1">
              <AnimatePresence>
                {(Object.values(players) as Player[])
                  .sort((a, b) => b.score - a.score)
                  .map((player) => (
                    <motion.div
                      key={player.id}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className={`p-2 rounded-lg flex items-center justify-between ${
                        player.id === myId ? "bg-white/10 border border-white/20" : "bg-white/5"
                      }`}
                    >
                      <div className="flex items-center gap-3 truncate">
                        <div
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: player.color, boxShadow: `0 0 8px ${player.color}` }}
                        />
                        <span className="text-[10px] font-mono truncate">
                          {player.name} {player.id === myId && "(You)"}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-emerald-400 font-mono">
                        {player.score.toLocaleString()}
                      </span>
                    </motion.div>
                  ))}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="p-4 border-t border-white/10 bg-black/50 backdrop-blur-md flex justify-between items-center text-[10px] text-white/30 uppercase tracking-[0.2em]">
        <span>Engine: Express + Socket.io</span>
        <div className="flex gap-4">
          <span>Latency: ~20ms</span>
          <span>Status: Operational</span>
        </div>
      </footer>
    </div>
  );
}
