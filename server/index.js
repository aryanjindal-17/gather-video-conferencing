import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import { Server } from 'socket.io';

const app = express();
const server = http.createServer(app);
const PORT = Number(process.env.PORT) || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const MAX_PARTICIPANTS = 6;
const MAX_CHAT_LENGTH = 1000;

app.use(cors({ origin: CLIENT_URL }));
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'Gather signaling server' });
});

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL,
    methods: ['GET', 'POST']
  }
});

// Room data lives in memory. Restarting the server clears active rooms.
// Each room maps socket IDs to the participant's public meeting information.
const rooms = new Map();

function cleanText(value, maxLength) {
  return String(value ?? '').trim().replace(/[\u0000-\u001F\u007F]/g, '').slice(0, maxLength);
}

function getRoomParticipants(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return [...room.values()].map(({ id, name, handRaised }) => ({ id, name, handRaised }));
}

function getSpeakerQueue(roomId) {
  const room = rooms.get(roomId);
  if (!room) return [];
  return [...room.values()]
    .filter((participant) => participant.handRaised)
    .sort((a, b) => a.raisedAt - b.raisedAt)
    .map(({ id, name, raisedAt }) => ({ id, name, raisedAt }));
}

function publishQueue(roomId) {
  io.to(roomId).emit('queue:update', getSpeakerQueue(roomId));
}

function removeParticipant(socket) {
  const roomId = socket.data.roomId;
  if (!roomId || !rooms.has(roomId)) return;

  const room = rooms.get(roomId);
  room.delete(socket.id);
  socket.to(roomId).emit('participant:left', { id: socket.id });
  publishQueue(roomId);

  if (room.size === 0) {
    rooms.delete(roomId);
  }
  socket.data.roomId = null;
}

io.on('connection', (socket) => {
  socket.on('room:join', (payload, acknowledge = () => {}) => {
    const roomId = cleanText(payload?.roomId, 12).toUpperCase();
    const name = cleanText(payload?.name, 32);

    if (!/^[A-Z0-9-]{4,12}$/.test(roomId)) {
      acknowledge({ ok: false, message: 'Enter a room code containing 4–12 letters or numbers.' });
      return;
    }
    if (!name) {
      acknowledge({ ok: false, message: 'Please enter your display name.' });
      return;
    }

    let room = rooms.get(roomId);
    if (!room) {
      room = new Map();
      rooms.set(roomId, room);
    }

    if (room.size >= MAX_PARTICIPANTS) {
      acknowledge({ ok: false, message: `This demo room is full (maximum ${MAX_PARTICIPANTS} participants).` });
      if (room.size === 0) rooms.delete(roomId);
      return;
    }

    const existingParticipants = getRoomParticipants(roomId);
    const participant = {
      id: socket.id,
      name,
      handRaised: false,
      raisedAt: 0
    };

    room.set(socket.id, participant);
    socket.data.roomId = roomId;
    socket.join(roomId);

    acknowledge({
      ok: true,
      roomId,
      selfId: socket.id,
      participants: existingParticipants,
      queue: getSpeakerQueue(roomId),
      maxParticipants: MAX_PARTICIPANTS
    });

    socket.to(roomId).emit('participant:joined', {
      id: participant.id,
      name: participant.name,
      handRaised: false
    });
    publishQueue(roomId);
  });

  socket.on('webrtc:signal', (payload) => {
    const roomId = socket.data.roomId;
    const to = cleanText(payload?.to, 80);
    if (!roomId || !to || !rooms.get(roomId)?.has(to)) return;

    const signal = {};
    if (payload?.description && ['offer', 'answer'].includes(payload.description.type)) {
      signal.description = payload.description;
    }
    if (payload?.candidate) {
      signal.candidate = payload.candidate;
    }
    if (!signal.description && !signal.candidate) return;

    io.to(to).emit('webrtc:signal', { from: socket.id, ...signal });
  });

  socket.on('chat:send', (payload) => {
    const roomId = socket.data.roomId;
    if (!roomId || !rooms.has(roomId)) return;

    const text = cleanText(payload?.text, MAX_CHAT_LENGTH);
    if (!text) return;

    const participant = rooms.get(roomId).get(socket.id);
    if (!participant) return;

    io.to(roomId).emit('chat:new', {
      id: `${socket.id}-${Date.now()}`,
      senderId: socket.id,
      senderName: participant.name,
      text,
      sentAt: new Date().toISOString()
    });
  });

  socket.on('hand:raise', () => {
    const roomId = socket.data.roomId;
    const participant = rooms.get(roomId)?.get(socket.id);
    if (!participant || participant.handRaised) return;
    participant.handRaised = true;
    participant.raisedAt = Date.now();
    publishQueue(roomId);
  });

  socket.on('hand:lower', () => {
    const roomId = socket.data.roomId;
    const participant = rooms.get(roomId)?.get(socket.id);
    if (!participant || !participant.handRaised) return;
    participant.handRaised = false;
    participant.raisedAt = 0;
    publishQueue(roomId);
  });

  socket.on('disconnect', () => removeParticipant(socket));
});

server.listen(PORT, () => {
  console.log(`Gather signaling server is running at http://localhost:${PORT}`);
});
