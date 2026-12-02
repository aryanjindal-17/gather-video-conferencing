import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:5000';
const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

function createRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
}

function VideoTile({ participant, stream, isLocal, handRaised }) {
  const videoRef = useRef(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
  }, [stream]);

  return (
    <article className={`video-tile ${isLocal ? 'local-tile' : ''}`}>
      {stream ? (
        <video ref={videoRef} autoPlay playsInline muted={isLocal} />
      ) : (
        <div className="video-placeholder">
          <span className="avatar">{participant.name.slice(0, 1).toUpperCase()}</span>
          <span>{isLocal ? 'Waiting for your camera…' : 'Connecting video…'}</span>
        </div>
      )}
      <div className="tile-caption">
        <span>{participant.name}{isLocal ? ' (You)' : ''}</span>
        {handRaised && <span className="hand-indicator" title="Hand raised">✋</span>}
      </div>
      {isLocal && <span className="local-badge">YOU</span>}
    </article>
  );
}

function App() {
  const [displayName, setDisplayName] = useState('');
  const [roomInput, setRoomInput] = useState('');
  const [roomId, setRoomId] = useState('');
  const [selfId, setSelfId] = useState('');
  const [participants, setParticipants] = useState([]);
  const [localStream, setLocalStream] = useState(null);
  const [previewStream, setPreviewStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [speakerQueue, setSpeakerQueue] = useState([]);
  const [handRaised, setHandRaised] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [cameraOn, setCameraOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [activePanel, setActivePanel] = useState('speakers');
  const [notice, setNotice] = useState('');
  const [joining, setJoining] = useState(false);
  const [copyLabel, setCopyLabel] = useState('Copy code');

  const socketRef = useRef(null);
  const localStreamRef = useRef(null);
  const peerConnectionsRef = useRef(new Map());
  const pendingCandidatesRef = useRef(new Map());
  const screenStreamRef = useRef(null);
  const cameraTrackRef = useRef(null);
  const joiningRef = useRef(false);

  const sendSignal = useCallback((to, data) => {
    socketRef.current?.emit('webrtc:signal', { to, ...data });
  }, []);

  const createPeerConnection = useCallback((remoteId) => {
    const existing = peerConnectionsRef.current.get(remoteId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const stream = localStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) sendSignal(remoteId, { candidate: event.candidate.toJSON() });
    };

    pc.ontrack = (event) => {
      const incomingStream = event.streams?.[0];
      if (incomingStream) {
        setRemoteStreams((current) => ({ ...current, [remoteId]: incomingStream }));
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        setNotice('A peer connection failed. Try rejoining the room or checking the network.');
      }
    };

    peerConnectionsRef.current.set(remoteId, pc);
    return pc;
  }, [sendSignal]);

  const addPendingCandidates = useCallback(async (remoteId, pc) => {
    const candidates = pendingCandidatesRef.current.get(remoteId) || [];
    for (const candidate of candidates) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.warn('Could not add queued ICE candidate:', error);
      }
    }
    pendingCandidatesRef.current.delete(remoteId);
  }, []);

  const handleSignal = useCallback(async ({ from, description, candidate }) => {
    try {
      const pc = createPeerConnection(from);
      if (description) {
        await pc.setRemoteDescription(new RTCSessionDescription(description));
        await addPendingCandidates(from, pc);

        if (description.type === 'offer') {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal(from, { description: pc.localDescription.toJSON() });
        }
      }
      if (candidate) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          const pending = pendingCandidatesRef.current.get(from) || [];
          pending.push(candidate);
          pendingCandidatesRef.current.set(from, pending);
        }
      }
    } catch (error) {
      console.error('WebRTC signaling error:', error);
      setNotice('A connection could not be established. Please try rejoining.');
    }
  }, [addPendingCandidates, createPeerConnection, sendSignal]);

  const closePeerConnections = useCallback(() => {
    peerConnectionsRef.current.forEach((pc) => pc.close());
    peerConnectionsRef.current.clear();
    pendingCandidatesRef.current.clear();
    setRemoteStreams({});
  }, []);

  const stopLocalMedia = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    cameraTrackRef.current = null;
    setLocalStream(null);
    setPreviewStream(null);
    setScreenSharing(false);
  }, []);

  const leaveMeeting = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    closePeerConnections();
    stopLocalMedia();
    setParticipants([]);
    setSpeakerQueue([]);
    setChatMessages([]);
    setSelfId('');
    setRoomId('');
    setHandRaised(false);
    setMicOn(true);
    setCameraOn(true);
    setNotice('');
    joiningRef.current = false;
  }, [closePeerConnections, stopLocalMedia]);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      peerConnectionsRef.current.forEach((pc) => pc.close());
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const joinMeeting = async (requestedRoomId) => {
    if (joiningRef.current) return;
    const name = displayName.trim();
    const code = requestedRoomId.trim().toUpperCase();

    if (!name) {
      setNotice('Please enter your name first.');
      return;
    }
    if (!/^[A-Z0-9-]{4,12}$/.test(code)) {
      setNotice('Room codes must contain 4–12 letters or numbers.');
      return;
    }

    joiningRef.current = true;
    setJoining(true);
    setNotice('');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Camera and microphone access requires localhost or a secure HTTPS connection.');
      }
      const media = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: { width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      localStreamRef.current = media;
      cameraTrackRef.current = media.getVideoTracks()[0] || null;
      setLocalStream(media);
      setPreviewStream(media);

      const socket = io(SERVER_URL, { autoConnect: false });
      socketRef.current = socket;

      socket.on('participant:joined', (participant) => {
        setParticipants((current) => current.some((person) => person.id === participant.id)
          ? current
          : [...current, participant]);
      });

      socket.on('participant:left', ({ id }) => {
        const pc = peerConnectionsRef.current.get(id);
        pc?.close();
        peerConnectionsRef.current.delete(id);
        pendingCandidatesRef.current.delete(id);
        setRemoteStreams((current) => {
          const next = { ...current };
          delete next[id];
          return next;
        });
        setParticipants((current) => current.filter((person) => person.id !== id));
      });

      socket.on('webrtc:signal', handleSignal);
      socket.on('queue:update', setSpeakerQueue);
      socket.on('chat:new', (message) => setChatMessages((current) => [...current, message].slice(-100)));
      socket.on('connect_error', (error) => setNotice(`Could not connect to the meeting server: ${error.message}`));

      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('The meeting server did not respond. Is the server running?')), 8000);
        socket.once('connect', () => { clearTimeout(timeout); resolve(); });
        socket.once('connect_error', (error) => { clearTimeout(timeout); reject(error); });
        socket.connect();
      });

      const response = await new Promise((resolve) => {
        socket.emit('room:join', { roomId: code, name }, resolve);
      });
      if (!response?.ok) throw new Error(response?.message || 'Could not join this room.');

      setRoomId(response.roomId);
      setSelfId(response.selfId);
      setParticipants([
        { id: response.selfId, name, handRaised: false },
        ...response.participants
      ]);
      setSpeakerQueue(response.queue || []);

      // The new participant creates offers to everyone already in the room.
      for (const participant of response.participants) {
        const pc = createPeerConnection(participant.id);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendSignal(participant.id, { description: pc.localDescription.toJSON() });
      }
    } catch (error) {
      console.error(error);
      setNotice(error.message || 'Unable to join the meeting.');
      socketRef.current?.disconnect();
      socketRef.current = null;
      closePeerConnections();
      stopLocalMedia();
      joiningRef.current = false;
    } finally {
      setJoining(false);
    }
  };

  const toggleMic = () => {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((track) => { track.enabled = next; });
    setMicOn(next);
  };

  const toggleCamera = () => {
    const next = !cameraOn;
    cameraTrackRef.current && (cameraTrackRef.current.enabled = next);
    setCameraOn(next);
  };

  const stopScreenShare = async () => {
    const displayStream = screenStreamRef.current;
    if (!displayStream) return;
    displayStream.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;
    const cameraTrack = cameraTrackRef.current;
    if (cameraTrack) {
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === 'video');
        if (sender) await sender.replaceTrack(cameraTrack);
      }
    }
    setPreviewStream(localStreamRef.current);
    setScreenSharing(false);
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const displayTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;
      for (const pc of peerConnectionsRef.current.values()) {
        const sender = pc.getSenders().find((item) => item.track?.kind === 'video');
        if (sender) await sender.replaceTrack(displayTrack);
      }
      setPreviewStream(displayStream);
      setScreenSharing(true);
      displayTrack.onended = () => { stopScreenShare(); };
    } catch (error) {
      if (error.name !== 'NotAllowedError') setNotice('Screen sharing could not be started.');
    }
  };

  const toggleHand = () => {
    if (!socketRef.current) return;
    socketRef.current.emit(handRaised ? 'hand:lower' : 'hand:raise');
    setHandRaised((value) => !value);
    setParticipants((current) => current.map((person) => person.id === selfId
      ? { ...person, handRaised: !handRaised }
      : person));
  };

  const sendChat = (event) => {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text || !socketRef.current) return;
    socketRef.current.emit('chat:send', { text });
    setChatInput('');
  };

  const copyRoomCode = async () => {
    try {
      await navigator.clipboard.writeText(roomId);
      setCopyLabel('Copied!');
      setTimeout(() => setCopyLabel('Copy code'), 1500);
    } catch {
      setNotice('Clipboard access was blocked by the browser.');
    }
  };

  const createMeeting = () => joinMeeting(createRoomCode());

  if (!roomId) {
    return (
      <main className="landing-shell">
        <nav className="top-nav">
          <div className="brand"><span className="brand-mark">g</span> gather<span className="brand-period">.</span></div>
          <span className="nav-note">Small meetings. Clear conversations.</span>
        </nav>
        <section className="hero-layout">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> VIDEO MEETINGS, WITH A LITTLE MORE FOCUS</div>
            <h1>Make room for<br /><span>good ideas.</span></h1>
            <p className="hero-description">A simple place to meet, share a screen, chat, and keep conversations moving with a shared speaking queue.</p>
            <div className="feature-row">
              <span>◉ Live video</span><span>↗ Screen share</span><span>✋ Speak Queue</span>
            </div>
          </div>
          <section className="join-card">
            <div className="card-kicker">GET TOGETHER</div>
            <h2>Start or join a room</h2>
            <p className="card-subtitle">Enter a name, then create a new room or use a room code.</p>
            <label htmlFor="displayName">Your name</label>
            <input id="displayName" value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={32} placeholder="e.g. Aryan" />
            <button className="primary-button" onClick={createMeeting} disabled={joining}>{joining ? 'Starting…' : '＋ Create a new room'}</button>
            <div className="or-divider"><span /> OR <span /></div>
            <label htmlFor="roomCode">Have a room code?</label>
            <div className="join-row">
              <input id="roomCode" value={roomInput} onChange={(event) => setRoomInput(event.target.value.toUpperCase())} maxLength={12} placeholder="ENTER CODE" />
              <button className="secondary-button" disabled={joining} onClick={() => joinMeeting(roomInput)}>Join</button>
            </div>
            {notice && <div className="notice" role="alert">{notice}</div>}
            <div className="privacy-note">Your browser will ask for camera and microphone permission.</div>
          </section>
        </section>
        <footer className="landing-footer"><span>GATHER / WEBRTC + SOCKET.IO</span><span>Built for focused conversations</span></footer>
      </main>
    );
  }

  const localParticipant = participants.find((person) => person.id === selfId) || { id: selfId, name: displayName };
  const orderedParticipants = [localParticipant, ...participants.filter((person) => person.id !== selfId)];

  return (
    <main className="meeting-shell">
      <header className="meeting-header">
        <div className="brand"><span className="brand-mark">g</span> gather<span className="brand-period">.</span></div>
        <div className="meeting-details"><span className="live-dot" /> LIVE ROOM <strong>{roomId}</strong><button className="copy-button" onClick={copyRoomCode}>{copyLabel}</button></div>
        <div className="participant-count">♙ {participants.length} / 6</div>
      </header>

      {notice && <div className="meeting-notice" role="status">{notice}<button onClick={() => setNotice('')}>×</button></div>}

      <div className="meeting-layout">
        <section className="stage-column">
          <div className="stage-heading">
            <div><span className="stage-kicker">YOUR MEETING SPACE</span><h1>Good conversations happen here.</h1></div>
            <span className="stage-subtitle">{participants.length === 1 ? 'Waiting for others to join' : `${participants.length} people in this room`}</span>
          </div>
          <div className={`video-grid count-${Math.min(orderedParticipants.length, 4)}`}>
            {orderedParticipants.map((participant) => (
              <VideoTile
                key={participant.id}
                participant={participant}
                stream={participant.id === selfId ? previewStream : remoteStreams[participant.id]}
                isLocal={participant.id === selfId}
                handRaised={participant.id === selfId ? handRaised : Boolean(participant.handRaised || speakerQueue.some((person) => person.id === participant.id))}
              />
            ))}
          </div>
          <div className="controls-bar">
            <button className={`control-button ${micOn ? '' : 'control-off'}`} onClick={toggleMic}><span>{micOn ? '🎙' : '🔇'}</span><small>{micOn ? 'Mute' : 'Unmute'}</small></button>
            <button className={`control-button ${cameraOn ? '' : 'control-off'}`} onClick={toggleCamera}><span>{cameraOn ? '▣' : '▧'}</span><small>{cameraOn ? 'Camera' : 'Camera off'}</small></button>
            <button className={`control-button ${screenSharing ? 'control-active' : ''}`} onClick={toggleScreenShare}><span>▱</span><small>{screenSharing ? 'Stop share' : 'Share screen'}</small></button>
            <button className={`control-button ${handRaised ? 'control-active' : ''}`} onClick={toggleHand}><span>✋</span><small>{handRaised ? 'Lower hand' : 'Raise hand'}</small></button>
            <button className="leave-button" onClick={leaveMeeting}><span>↗</span><small>Leave</small></button>
          </div>
          <div className="stage-footnote">Tip: Use headphones to avoid audio feedback when testing with multiple tabs.</div>
        </section>

        <aside className="side-panel">
          <div className="panel-tabs">
            <button className={activePanel === 'speakers' ? 'active' : ''} onClick={() => setActivePanel('speakers')}>Speak Queue</button>
            <button className={activePanel === 'people' ? 'active' : ''} onClick={() => setActivePanel('people')}>People ({participants.length})</button>
            <button className={activePanel === 'chat' ? 'active' : ''} onClick={() => setActivePanel('chat')}>Chat</button>
          </div>

          {activePanel === 'speakers' && (
            <div className="panel-content">
              <div className="panel-title-row"><div><span className="stage-kicker">GATHER FEATURE</span><h2>Speak Queue</h2></div><span className="queue-count">{speakerQueue.length}</span></div>
              <p className="panel-description">Raise your hand to join the list. Everyone sees who wants to speak next.</p>
              <button className={`queue-action ${handRaised ? 'queue-action-lowered' : ''}`} onClick={toggleHand}>{handRaised ? '↓ Lower my hand' : '✋ Raise my hand'}</button>
              {speakerQueue.length ? (
                <ol className="speaker-list">{speakerQueue.map((person, index) => <li key={person.id}><span className="queue-position">{index + 1}</span><span>{person.name}{person.id === selfId ? ' (You)' : ''}</span>{index === 0 && <em>Next</em>}</li>)}</ol>
              ) : <div className="empty-panel"><span>✋</span><strong>No raised hands yet</strong><small>The queue will appear here.</small></div>}
              <div className="queue-explainer"><strong>Why a queue?</strong><span>It gives small teams a simple, visible way to take turns without talking over one another.</span></div>
            </div>
          )}

          {activePanel === 'people' && (
            <div className="panel-content">
              <div className="panel-title-row"><div><span className="stage-kicker">IN THIS ROOM</span><h2>People</h2></div><span className="queue-count">{participants.length}</span></div>
              <div className="people-list">{orderedParticipants.map((person) => <div className="person-row" key={person.id}><span className="person-avatar">{person.name.slice(0, 1).toUpperCase()}</span><span>{person.name}{person.id === selfId ? ' (You)' : ''}</span>{(person.id === selfId ? handRaised : speakerQueue.some((queued) => queued.id === person.id)) && <span className="hand-indicator">✋</span>}</div>)}</div>
              <div className="queue-explainer"><strong>Room code</strong><span>{roomId} — share this code with people you want to invite.</span></div>
            </div>
          )}

          {activePanel === 'chat' && (
            <div className="chat-panel">
              <div className="panel-title-row"><div><span className="stage-kicker">ROOM CONVERSATION</span><h2>Chat</h2></div></div>
              <div className="chat-messages">
                {chatMessages.length === 0 && <div className="empty-panel"><span>✉</span><strong>No messages yet</strong><small>Send a message to everyone in the room.</small></div>}
                {chatMessages.map((message) => <div className={`chat-message ${message.senderId === selfId ? 'mine' : ''}`} key={message.id}><strong>{message.senderId === selfId ? 'You' : message.senderName}</strong><p>{message.text}</p><time>{new Date(message.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>)}
              </div>
              <form className="chat-form" onSubmit={sendChat}><input value={chatInput} onChange={(event) => setChatInput(event.target.value)} maxLength={1000} placeholder="Write a message…" /><button type="submit" disabled={!chatInput.trim()}>Send</button></form>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}

export default App;
