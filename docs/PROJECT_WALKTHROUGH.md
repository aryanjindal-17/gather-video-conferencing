# Gather — beginner project walkthrough

## 1. What does the app do?

Gather lets a small group join the same room and talk through their browsers. Each person can turn their microphone or camera on/off, share their screen, send chat messages and raise a hand. The raised hands appear in a shared **Speak Queue** ordered by the time each person raised their hand.

## 2. What does each part do?

### React (frontend)

React displays the room, video tiles, buttons, chat and queue. When state changes—for example, a participant joins or a message arrives—React updates the screen.

### Node.js (runtime)

Node.js runs JavaScript on the server. In this project it runs the meeting server.

### Express (HTTP server framework)

Express is used for a simple `/api/health` endpoint. That endpoint lets you check whether the backend is running. Socket.IO attaches to the same HTTP server.

### Socket.IO (real-time event messages)

Socket.IO sends small event messages between a browser and the server. Gather uses it for:

- `room:join`: ask to join a room.
- `participant:joined` / `participant:left`: tell everyone when someone enters or leaves.
- `webrtc:signal`: relay WebRTC setup information between two browsers.
- `chat:send` / `chat:new`: send and distribute room chat messages.
- `hand:raise` / `hand:lower` / `queue:update`: maintain and broadcast the Speak Queue.

Socket.IO does **not** carry the live audio/video in this design.

### WebRTC (real-time media)

WebRTC is the browser technology that sends live audio and video between participants. `getUserMedia()` asks for microphone/camera access. `RTCPeerConnection` manages a connection to another participant. `getDisplayMedia()` asks the browser to share a screen or window.

## 3. Socket.IO vs WebRTC — the key distinction

Think of Socket.IO as the meeting's coordinator and WebRTC as the media connection:

- Socket.IO helps two browsers exchange the information needed to connect.
- WebRTC carries the audio/video after the connection is established.

The exchange of setup information is called **signaling**. In this app, the server relays WebRTC offers, answers and ICE candidates but does not receive or forward the actual media stream.

## 4. What are offer, answer and ICE candidate?

- **Offer:** the first browser's proposed connection description. It describes its media capabilities and connection setup.
- **Answer:** the other browser's response describing how it will communicate.
- **ICE candidate:** a possible network route that may allow the two browsers to reach each other.

The browsers exchange these messages through Socket.IO. After setup succeeds, WebRTC attempts the direct media connection.

## 5. How a participant joins

1. The user enters a display name and room code.
2. The browser asks for camera and microphone permission.
3. The frontend connects to the Socket.IO server and emits `room:join`.
4. The server validates the room code/name, checks the room capacity and returns the existing participants.
5. The new browser creates a peer connection and sends an offer to each existing participant.
6. Existing browsers receive the offer, set it as their remote description and send an answer.
7. Both sides exchange ICE candidates.
8. When media arrives, React displays it in a video tile.

## 6. How the Speak Queue works

1. A participant clicks **Raise my hand**.
2. The frontend emits `hand:raise` to the server.
3. The server marks that participant as having a raised hand and records the time.
4. The server sorts raised hands by that time and broadcasts `queue:update` to the room.
5. Everyone sees the same order. Lowering a hand removes that person from the queue.

The server keeps this queue in memory, so all connected participants see one shared order. If the server restarts, the active room and queue are lost.

## 7. Why is the room limited to six people?

This demo uses a **mesh** design. In a mesh, every browser sends its media to every other browser. As more people join, each browser must upload and download more media streams. A small room limit keeps the demo manageable. Larger real-world meetings often use a media server architecture such as an SFU (Selective Forwarding Unit).

## 8. What is STUN and TURN?

- **STUN** helps a browser discover its public-facing network address so peers may connect through NAT/firewalls.
- **TURN** relays media when a direct peer-to-peer path cannot be established.

This starter uses a public STUN server only. For reliable use across restrictive networks, add a TURN server. Never claim that STUN alone guarantees connectivity everywhere.

## 9. Files to know

| File | Purpose |
|---|---|
| `server/index.js` | Express server, Socket.IO events, room state and Speak Queue logic. |
| `client/src/App.jsx` | React interface, media controls, peer connections, chat and queue. |
| `client/src/styles.css` | Layout and visual design. |
| `client/src/main.jsx` | Mounts the React app. |

## 10. A sensible way to describe your own work

After you have run the app, understood it and made your own changes, describe only what you actually did. For example, if you personally implemented and tested the Speak Queue, you can explain its event flow and why you added it. If you used a starter implementation or AI assistance, be transparent if asked. Interviewers may ask you to modify the code live, so understanding matters more than memorizing a description.
