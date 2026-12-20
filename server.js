const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.get("/", (req, res) => {
  res.json({
    game: "Brain IQ Arena",
    status: "Online",
    server: "Socket.IO"
  });
});

io.on("connection", (socket) => {
  console.log("Player connected:", socket.id);

  socket.on("join-room", (roomCode) => {
    if (typeof roomCode !== "string" || !/^[A-Za-z0-9-]{3,20}$/.test(roomCode)) return;

    const room = io.sockets.adapter.rooms.get(roomCode);

    if (room && room.size >= 2) {
      socket.emit("room-full");
      return;
    }

    socket.join(roomCode);
    socket.emit("room-joined", roomCode);
    socket.to(roomCode).emit("player-joined", socket.id);
  });

  socket.on("disconnect", () => {
    console.log("Player disconnected:", socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Brain IQ Arena server running on port ${PORT}`);
});
