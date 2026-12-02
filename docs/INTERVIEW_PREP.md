# Gather — likely interview questions

Use these to check your understanding. Answer in your own words; do not memorize claims about work you have not personally done.

## 1. Explain your project.

A good structure is: the problem it addresses, the main technologies, the user flow, one feature you personally implemented, and the current limitations.

## 2. What is WebRTC?

WebRTC is a set of browser technologies that enables real-time audio, video and data communication between devices. In Gather it manages the peer-to-peer media connections.

## 3. Why did you use Socket.IO with WebRTC?

WebRTC needs a signaling method so browsers can exchange offers, answers and ICE candidates before media can flow. Socket.IO provides those real-time messages. It also handles room events, chat and the speaker queue. It is not used to transport the audio/video itself.

## 4. What is signaling?

Signaling is the exchange of connection setup information between peers. In this project, Socket.IO relays the WebRTC offer, answer and ICE candidates.

## 5. What is an RTCPeerConnection?

It is a browser WebRTC object that manages a connection to one remote peer, including negotiation and media tracks.

## 6. What are STUN and TURN?

STUN helps peers discover network information that may allow a direct connection. TURN relays media when a direct connection cannot be made. This demo configures STUN only, so some networks may need TURN.

## 7. What is the Speak Queue and why did you add it?

The Speak Queue is a shared list of participants who raised their hands, ordered by when they raised them. It makes turn-taking visible and can reduce people speaking over one another in small meetings. The server maintains the order and broadcasts updates to everyone in the room.

## 8. Where is room data stored?

In this version it is stored in server memory using JavaScript Maps. It is not persistent; restarting the server clears active rooms. A database could be added for persistent meeting history or notes, but live room state does not automatically need a database.

## 9. What is a mesh topology?

In this project each participant has a separate peer connection to every other participant. It is straightforward for a small group, but network and CPU cost grow as participants increase. That is why the demo limits rooms to six people.

## 10. How does screen sharing work?

The browser's `getDisplayMedia()` API asks the user to choose a screen or window. The app replaces the outgoing video track on each peer connection with the display track. When sharing stops, it replaces the display track with the camera track again.

## 11. What happens when someone leaves?

The Socket.IO server detects the disconnect and broadcasts `participant:left`. The other browsers close that peer connection, remove that participant's video and update the participant list and speaker queue.

## 12. What would you improve next?

A realistic answer is to add TURN configuration and connection-quality handling, introduce a waiting room/host role, add persistent meeting notes, and write automated tests. Choose improvements you understand and can discuss.

## 13. What is one limitation?

This is a small mesh demo using STUN only, in-memory room state and no production authentication. It is not ready for large meetings or confidential production use without further engineering.

## 14. What did you personally improve?

Only name a change you actually implemented and tested. A suitable next task is the Speak Queue: implement the raise/lower events, maintain queue order on the server, broadcast the queue and show it in the interface. Be ready to explain each step in the code.
