# Gather — focused video meetings

Gather is a small browser-based video meeting app built with **React, Node.js, Express, Socket.IO and WebRTC**. It is inspired by the general idea of video meetings, but it is not a Zoom clone.

Its differentiating feature is the **Speak Queue**: participants can raise a hand and everyone in the room sees the order in which people asked to speak. The app also includes room codes, live audio/video, screen sharing, a participant list and room chat.

> **Important:** This is a learning project/starter implementation. Run it, understand it, test it with another person, and make your own changes before presenting it as your work in an interview. Do not claim features or testing you have not personally completed.

## Features

- Create a room with a six-character code or join an existing room.
- Live peer-to-peer audio and video using WebRTC.
- Socket.IO signaling to exchange WebRTC offers, answers and ICE candidates.
- Room chat, participant list and disconnect updates.
- Screen sharing during a meeting.
- **Speak Queue:** raise/lower hand; the server broadcasts the queue in the order hands were raised.
- Basic server-side validation and a six-participant limit for this mesh-networking demo.
- Health endpoint at `http://localhost:5000/api/health`.

## Technology used

| Technology | Purpose in Gather |
|---|---|
| React | Builds the browser interface and updates it when meeting state changes. |
| Node.js | Runs the JavaScript server outside the browser. |
| Express | Provides the small HTTP health-check endpoint. |
| Socket.IO | Handles room events, chat, the speaker queue, and WebRTC signaling messages. |
| WebRTC | Sends audio/video media directly between participants' browsers. |
| Vite | Runs and builds the React frontend. |

## Requirements

- Node.js 20.19+ or 22.12+ (required by the current Vite release).
- npm.
- A modern browser such as Chrome or Edge.
- Camera and microphone, or permission to use them.

## Run locally

Open two terminals in the project folder.

### 1. Start the backend

```bash
cd server
npm install
npm run dev
```

The backend starts at `http://localhost:5000`.

### 2. Start the frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`.

You can also create a local environment file if needed:

- Copy `server/.env.example` to `server/.env`.
- Copy `client/.env.example` to `client/.env`.

The defaults work for the standard local setup.

## Test the app

1. Open `http://localhost:5173` in one browser tab.
2. Enter a display name and select **Create a new room**.
3. Copy the room code.
4. Open a second tab or another browser and join with a different display name and the same code.
5. Allow camera and microphone access in both sessions.
6. Check that both video tiles appear. Use headphones to avoid audio feedback.
7. Test mute, camera off, screen sharing, chat and the Speak Queue.
8. Close one tab and verify that the participant disappears from the other tab.

For a two-person local test, use two tabs with headphones. Some browsers may limit camera use across tabs; a second browser or second device on the same network is another option.

## How the connection works

1. A participant asks the Socket.IO server to join a room.
2. The server returns the existing participants in that room.
3. The new participant creates a WebRTC peer connection for each existing participant.
4. Socket.IO relays the WebRTC **offer**, **answer** and **ICE candidates**. These messages are called signaling; they do not carry the meeting's audio/video.
5. Once a peer connection is established, WebRTC carries the audio/video between browsers.
6. Socket.IO continues to handle room events such as chat, participant join/leave and Speak Queue updates.

A more detailed beginner walkthrough is in [`docs/PROJECT_WALKTHROUGH.md`](docs/PROJECT_WALKTHROUGH.md).

## Important limitations

- **Mesh topology:** each participant sends media to each other participant. This is fine for a small demo, but bandwidth and CPU use grow as people join. The app limits a room to six participants.
- **STUN only:** the demo uses Google's public STUN server to help browsers discover network routes. Some networks require a **TURN** relay server for media to connect. A production deployment should configure a reliable TURN service.
- **HTTPS required outside localhost:** browsers generally require a secure context for camera/microphone access. Use HTTPS when deployed.
- **In-memory rooms:** active room information and chat are not stored in a database. Restarting the server clears active rooms. This is intentional for a focused real-time demo.
- **No production authentication:** room codes are for a demo, not a secure identity or access-control system. Do not use this project for confidential meetings.
- **No recording:** the app does not record or store audio/video.

## Useful next improvements for your own contribution

Choose one or two and implement them yourself after the base app runs:

1. Add a host role that can remove a participant or clear the speaker queue.
2. Add a waiting room so the host admits participants.
3. Add persistent meeting notes or chat history using MongoDB.
4. Add connection-quality indicators and clearer reconnect handling.
5. Add a TURN configuration using environment variables.
6. Add automated tests for room capacity, queue order and invalid messages.

## Interview honesty checklist

Before listing or discussing this project, make sure you can personally:

- Start both frontend and backend and explain the commands.
- Explain the difference between WebRTC and Socket.IO.
- Walk through how a new participant joins a room.
- Explain the Speak Queue feature and where its state is maintained.
- Demonstrate screen sharing, chat and participant disconnect handling.
- State the current limitations: mesh networking, STUN/TURN, in-memory rooms and no production authentication.

See [`docs/INTERVIEW_PREP.md`](docs/INTERVIEW_PREP.md) for beginner-friendly project explanations and likely follow-up questions.
