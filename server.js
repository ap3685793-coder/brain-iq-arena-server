const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
app.use(cors({ origin: "*" }));
app.get("/", (_req, res) => res.json({ game: "Brain IQ Arena", status: "Online", server: "Socket.IO" }));

const io = new Server(server, { cors: { origin: "*" }, transports: ["websocket", "polling"] });
const rooms = new Map();
const QUESTIONS = [
  { id: 0, q: "What is 7 × 8?", o: ["54", "56", "64", "58"], a: 1 },
  { id: 1, q: "Complete the pattern: 3, 6, 12, 24, ?", o: ["36", "42", "48", "52"], a: 2 },
  { id: 2, q: "Which is the odd one out?", o: ["Triangle", "Square", "Circle", "Cube"], a: 3 },
  { id: 3, q: "If 15 + 9 = 24, then 24 − 7 = ?", o: ["15", "16", "17", "18"], a: 2 },
  { id: 4, q: "How many sides does a hexagon have?", o: ["5", "6", "7", "8"], a: 1 }
];

function safeRoom(code) { return typeof code === "string" && /^[A-Z0-9-]{3,20}$/.test(code); }
function publicQuestion(q) { return { id: q.id, q: q.q, o: q.o }; }

io.on("connection", socket => {
  socket.on("join-room", raw => {
    const code = String(raw || "").trim().toUpperCase();
    if (!safeRoom(code)) return socket.emit("room-error", "Invalid room code.");
    let room = rooms.get(code);
    if (!room) { room = { players: [], started: false, scores: {}, answers: {}, questionIndex: 0, timer: null }; rooms.set(code, room); }
    if (room.players.includes(socket.id)) return socket.emit("room-joined", code);
    if (room.players.length >= 2 || room.started) return socket.emit("room-full");
    room.players.push(socket.id); room.scores[socket.id] = 0; room.answers[socket.id] = new Set();
    socket.join(code); socket.data.roomCode = code;
    socket.emit("room-joined", code);
    socket.to(code).emit("player-joined", socket.id);
    if (room.players.length === 2) {
      room.started = true;
      io.to(code).emit("match-start", { question: publicQuestion(QUESTIONS[0]), totalQuestions: QUESTIONS.length, duration: 30 });
      room.timer = setTimeout(() => endMatch(code), 30000);
    }
  });

  socket.on("match-answer", payload => {
    const code = socket.data.roomCode, room = rooms.get(code);
    if (!room || !room.started || !payload || !Number.isInteger(payload.questionId)) return;
    const q = QUESTIONS.find(x => x.id === payload.questionId);
    if (!q || room.answers[socket.id].has(q.id)) return;
    room.answers[socket.id].add(q.id);
    if (payload.correct === true) room.scores[socket.id] += 10;
    room.players.forEach(id => {
      const opponent = room.players.find(other => other !== id);
      io.to(id).emit("match-score", {
        yourScore: room.scores[id] || 0,
        opponentScore: room.scores[opponent] || 0
      });
    });
    if (room.players.every(id => room.answers[id].has(q.id))) {
      room.questionIndex++;
      if (room.questionIndex >= QUESTIONS.length) return endMatch(code);
      const next = publicQuestion(QUESTIONS[room.questionIndex]);
      io.to(code).emit("match-question", next);
    }
  });

  socket.on("match-time-up", () => { const code = socket.data.roomCode; if (code) endMatch(code); });
  socket.on("disconnect", () => {
    const code = socket.data.roomCode, room = rooms.get(code);
    if (!room) return;
    socket.to(code).emit("opponent-left");
    clearTimeout(room.timer);
    rooms.delete(code);
  });
});

function endMatch(code) {
  const room = rooms.get(code); if (!room || !room.started) return;
  room.started = false; clearTimeout(room.timer);
  room.players.forEach(id => {
    const opponent = room.players.find(other => other !== id);
    io.to(id).emit("match-ended", { yourScore: room.scores[id] || 0, opponentScore: room.scores[opponent] || 0 });
  });
  setTimeout(() => rooms.delete(code), 60000);
}
const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => console.log(`Brain IQ Arena server listening on ${PORT}`));
