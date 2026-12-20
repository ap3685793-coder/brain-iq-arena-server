const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

app.use(cors());

const io = new Server(server, {
  cors: { origin: "*" }
});

app.get("/", (req, res) => {
  res.json({
    game: "Brain IQ Arena",
    status: "Online",
    server: "Socket.IO"
  });
});

app.get("/test", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Brain IQ Arena Test</title>
<style>
body {
  background:#101020;
  color:white;
  font-family:Arial;
  text-align:center;
  padding:25px;
}
input,button {
  padding:13px;
  margin:8px;
  border-radius:8px;
  border:0;
}
button {
  background:#00d9ff;
  font-weight:bold;
}
#status { color:#00ff9d; }
</style>
</head>
<body>
<h2>Brain IQ Arena</h2>
<h3>Socket.IO Connection Test</h3>
<p id="status">Connecting...</p>
<input id="room" placeholder="Enter Room Code" maxlength="20">
<br>
<button onclick="joinRoom()">Join Room</button>
<p id="result">Waiting...</p>

<script src="/socket.io/socket.io.js"></script>
<script>
const socket = io();

socket.on("connect", () => {
  document.getElementById("status").textContent =
    "Connected: " + socket.id;
});

socket.on("connect_error", () => {
  document.getElementById("status").textContent =
    "Connection failed";
});

socket.on("disconnect", () => {
  document.getElementById("status").textContent =
    "Disconnected";
});

function joinRoom() {
  const code = document.getElementById("room").value.trim();
  if (!code) {
    alert("Enter a room code");
    return;
  }
  socket.emit("join-room", code);
}

socket.on("room-joined", code => {
  document.getElementById("result").textContent =
    "Joined Room: " + code;
});

socket.on("player-joined", id => {
  document.getElementById("result").textContent =
    "Another player joined!";
});

socket.on("room-full", () => {
  document.getElementById("result").textContent =
    "Room is full";
});
</script>
</body>
</html>
  `);
});

io.on("connection", socket => {
  console.log("Player connected:", socket.id);

  socket.on("join-room", code => {
    if (typeof code !== "string" ||
        !/^[A-Za-z0-9-]{3,20}$/.test(code)) return;

    const room = io.sockets.adapter.rooms.get(code);

    if (room && room.size >= 2) {
      socket.emit("room-full");
      return;
    }

    socket.join(code);
    socket.emit("room-joined", code);
    socket.to(code).emit("player-joined", socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port " + PORT);
});
