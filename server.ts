import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import { createServer as createViteServer } from "vite";
import path from "path";

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
    },
  });

  const PORT = 3000;

  // Game state
  const players: Record<string, { id: string; x: number; y: number; color: string; name: string; score: number }> = {};
  let collectible = { x: Math.random() * 600 + 100, y: Math.random() * 400 + 100, color: "#FFD700" };

  const colors = ["#FF5733", "#33FF57", "#3357FF", "#F333FF", "#FF33A8", "#33FFF5"];

  io.on("connection", (socket) => {
    console.log("User connected:", socket.id);

    // Initialize player
    players[socket.id] = {
      id: socket.id,
      x: Math.random() * 600 + 100,
      y: Math.random() * 400 + 100,
      color: colors[Math.floor(Math.random() * colors.length)],
      name: `Player ${socket.id.substring(0, 4)}`,
      score: 0,
    };

    // Send current state to the new player
    socket.emit("currentPlayers", players);
    socket.emit("collectibleSpawn", collectible);

    // Broadcast new player to others
    socket.broadcast.emit("newPlayer", players[socket.id]);

    socket.on("playerMovement", (movementData) => {
      if (players[socket.id]) {
        players[socket.id].x = movementData.x;
        players[socket.id].y = movementData.y;
        socket.broadcast.emit("playerMoved", players[socket.id]);

        // Check for collision with collectible (simple distance check)
        const dist = Math.sqrt(Math.pow(players[socket.id].x - collectible.x, 2) + Math.pow(players[socket.id].y - collectible.y, 2));
        if (dist < 20) {
          players[socket.id].score += 10;
          // Respawn collectible
          collectible = {
            x: Math.random() * 700 + 50,
            y: Math.random() * 500 + 50,
            color: "#FFD700",
          };
          io.emit("scoreUpdate", { id: socket.id, score: players[socket.id].score });
          io.emit("collectibleSpawn", collectible);
        }
      }
    });

    socket.on("sendMessage", (messageText) => {
      if (players[socket.id] && messageText.trim()) {
        const chatMessage = {
          id: Date.now().toString(),
          playerId: socket.id,
          playerName: players[socket.id].name,
          text: messageText.substring(0, 100),
          color: players[socket.id].color,
        };
        io.emit("chatMessage", chatMessage);
      }
    });

    socket.on("disconnect", () => {
      console.log("User disconnected:", socket.id);
      delete players[socket.id];
      io.emit("playerDisconnected", socket.id);
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
