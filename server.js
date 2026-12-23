const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET','POST'] } });
const PORT = process.env.PORT || 3000;
const rooms = new Map();
const QUESTION_TIME_MS = 15000;
const QUESTIONS = [
 {q:'What is 7 × 8?',o:['54','56','64','58'],a:1},
 {q:'Complete the pattern: 3, 6, 12, 24, ?',o:['36','42','48','52'],a:2},
 {q:'Which is the odd one out?',o:['Triangle','Square','Circle','Cube'],a:3},
 {q:'If 15 + 9 = 24, then 24 − 7 = ?',o:['15','16','17','18'],a:2},
 {q:'How many sides does a hexagon have?',o:['5','6','7','8'],a:1},
 {q:'What is 9 × 6?',o:['45','54','56','63'],a:1},
 {q:'Which number is prime?',o:['21','27','29','33'],a:2},
 {q:'What is half of 3/4?',o:['1/8','3/8','1/2','2/3'],a:1}
];
app.get('/', (_req,res) => res.json({game:'Brain IQ Arena',status:'Online',server:'Socket.IO',phase:4}));
app.get('/health', (_req,res) => res.json({ok:true,rooms:rooms.size}));
function publicQuestion(room){const q=room.questions[room.index];return {id:room.index,q:q.q,o:q.o,index:room.index+1,total:room.questions.length,timeLimit:15};}
function emitScores(room,message){for(const id of room.players){const p=room.scores.get(id)||0;const opponent=room.players.find(x=>x!==id);io.to(id).emit('match-score',{yourScore:p,opponentScore:opponent?(room.scores.get(opponent)||0):0,message});}}
function endMatch(room){if(room.timer)clearTimeout(room.timer);room.status='finished';for(const id of room.players){const opponent=room.players.find(x=>x!==id);io.to(id).emit('match-ended',{yourScore:room.scores.get(id)||0,opponentScore:opponent?(room.scores.get(opponent)||0):0});}}
function nextQuestion(room){if(room.timer)clearTimeout(room.timer);room.index++;room.answers.clear();if(room.index>=room.questions.length){endMatch(room);return;}const q=publicQuestion(room);for(const id of room.players)io.to(id).emit('match-question',q);room.timer=setTimeout(()=>{if(room.status!=='playing')return;emitScores(room,'Time is up.');nextQuestion(room);},QUESTION_TIME_MS);}
io.on('connection',socket=>{
 socket.on('join-room',(payload)=>{
  const roomCode=String(typeof payload==='string'?payload:payload?.roomCode||'').trim().toUpperCase();
  const name=String(payload?.name||'Player').trim().slice(0,16)||'Player';
  if(!/^[A-Z0-9-]{3,20}$/.test(roomCode)){socket.emit('room-error',{message:'Invalid room code.'});return;}
  let room=rooms.get(roomCode);if(!room){room={code:roomCode,players:[],names:new Map(),scores:new Map(),answers:new Map(),questions:QUESTIONS.map(q=>({...q})),index:0,status:'waiting',timer:null};rooms.set(roomCode,room);}
  if(room.status!=='waiting'||room.players.length>=2){socket.emit('room-error',{message:'This room is full or the match has already started.'});return;}
  if(room.players.includes(socket.id))return;
  room.players.push(socket.id);room.names.set(socket.id,name);room.scores.set(socket.id,0);socket.join(roomCode);socket.data.roomCode=roomCode;
  socket.emit('room-joined',{roomCode,playerCount:room.players.length});
  if(room.players.length===2){for(const id of room.players)io.to(id).emit('player-joined');room.status='playing';const q=publicQuestion(room);for(const id of room.players)io.to(id).emit('match-start',{question:q,total:room.questions.length});room.timer=setTimeout(()=>{if(room.status==='playing'){emitScores(room,'Time is up.');nextQuestion(room);}},QUESTION_TIME_MS);}
  else socket.to(roomCode).emit('player-joined');
 });
 socket.on('match-answer',payload=>{
  const room=rooms.get(socket.data.roomCode);if(!room||room.status!=='playing'||!payload)return;
  const id=socket.id;if(!room.players.includes(id)||room.answers.has(id))return;
  if(Number(payload.questionId)!==room.index)return;
  const answer=Number(payload.answerIndex);if(!Number.isInteger(answer)||answer<0||answer>3)return;
  room.answers.set(id,answer);if(answer===room.questions[room.index].a)room.scores.set(id,(room.scores.get(id)||0)+10);
  const opponent=room.players.find(x=>x!==id);
  for(const playerId of room.players){const otherId=room.players.find(x=>x!==playerId);io.to(playerId).emit('match-score',{yourScore:room.scores.get(playerId)||0,opponentScore:otherId?(room.scores.get(otherId)||0):0,message:playerId===id?(answer===room.questions[room.index].a?'Correct! +10':'Answer submitted.'):'Opponent answered.'});}
  if(room.answers.size===2)nextQuestion(room);
 });
 socket.on('disconnect',()=>{const code=socket.data.roomCode;if(!code)return;const room=rooms.get(code);if(!room)return;if(room.timer)clearTimeout(room.timer);for(const id of room.players){if(id!==socket.id)io.to(id).emit('opponent-left');}rooms.delete(code);});
});
server.listen(PORT,()=>console.log(`Brain IQ Arena server listening on ${PORT}`));
