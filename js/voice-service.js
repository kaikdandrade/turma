import {
  db,
  ref,
  get,
  set,
  remove,
  push,
  onValue,
  onDisconnect,
  serverTimestamp
} from "./firebase-service.js";

const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" }
];

function humanMicError(error) {
  if (!error) return "Não foi possível acessar o microfone.";
  if (["NotAllowedError", "PermissionDeniedError", "SecurityError"].includes(error.name)) {
    return "O acesso ao microfone foi bloqueado pelo navegador.";
  }
  if (["NotFoundError", "DevicesNotFoundError"].includes(error.name)) {
    return "Nenhum microfone foi encontrado neste dispositivo.";
  }
  if (error.name === "NotReadableError") {
    return "O microfone está sendo usado por outro aplicativo ou não pôde ser iniciado.";
  }
  return error.message || "Não foi possível acessar o microfone.";
}

export class QlashVoiceChat {
  constructor({ onStateChange = () => {}, onSpeakingChange = () => {} } = {}) {
    this.onStateChange = onStateChange;
    this.onSpeakingChange = onSpeakingChange;
    this.roomCode = "";
    this.playerId = "";
    this.nickname = "";
    this.localStream = null;
    this.rawStream = null;
    this.noiseContext = null;
    this.noiseGateFrame = 0;
    this.noiseNodes = null;
    this.active = false;
    this.micEnabled = true;
    this.participants = {};
    this.peers = new Map();
    this.remoteAudios = new Map();
    this.remoteMuted = new Set();
    this.masterMuted = false;
    this.pendingCandidates = new Map();
    this.processedSignals = new Set();
    this.participantsUnsub = null;
    this.inboxUnsub = null;
    this.connectedUnsub = null;
    this.disconnectTask = null;
    this.audioContainer = null;
    this.speakingMonitors = new Map();
    this.analyserContext = null;
  }

  async createBaseNoiseSuppressedStream(rawStream) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return rawStream;

    let context;
    try {
      context = new AudioContextClass({ latencyHint: "interactive" });
      await context.resume?.();
      if (context.state !== "running") {
        await context.close?.().catch(() => {});
        return rawStream;
      }

      const source = context.createMediaStreamSource(rawStream);
      const highpass = context.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 95;
      highpass.Q.value = 0.72;

      const lowpass = context.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 9000;
      lowpass.Q.value = 0.55;

      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -30;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.2;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.22;

      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.62;

      const gate = context.createGain();
      gate.gain.value = 0;
      const destination = context.createMediaStreamDestination();

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(compressor);
      compressor.connect(analyser);
      compressor.connect(gate);
      gate.connect(destination);

      const samples = new Float32Array(analyser.fftSize);
      let gateOpen = false;
      let quietSince = performance.now();
      const OPEN_RMS = 0.016;
      const CLOSE_RMS = 0.009;
      const CLOSE_HOLD_MS = 190;

      const tick = () => {
        if (!this.noiseContext || this.noiseContext !== context) return;
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const now = performance.now();

        if (gateOpen) {
          if (rms < CLOSE_RMS) {
            if (!quietSince) quietSince = now;
            if (now - quietSince >= CLOSE_HOLD_MS) gateOpen = false;
          } else {
            quietSince = 0;
          }
        } else if (rms >= OPEN_RMS) {
          gateOpen = true;
          quietSince = 0;
        }

        const target = gateOpen ? 1 : 0;
        gate.gain.setTargetAtTime(target, context.currentTime, gateOpen ? 0.012 : 0.045);
        this.noiseGateFrame = requestAnimationFrame(tick);
      };

      this.noiseContext = context;
      this.noiseNodes = { source, highpass, lowpass, compressor, analyser, gate, destination };
      this.noiseGateFrame = requestAnimationFrame(tick);

      const processed = destination.stream;
      if (!processed.getAudioTracks().length) throw new Error("processed-audio-unavailable");
      return processed;
    } catch {
      try { await context?.close?.(); } catch {}
      this.noiseContext = null;
      this.noiseNodes = null;
      if (this.noiseGateFrame) cancelAnimationFrame(this.noiseGateFrame);
      this.noiseGateFrame = 0;
      return rawStream;
    }
  }

  async stopBaseNoiseSuppressor() {
    if (this.noiseGateFrame) cancelAnimationFrame(this.noiseGateFrame);
    this.noiseGateFrame = 0;
    if (this.noiseNodes) {
      for (const node of Object.values(this.noiseNodes)) {
        try { node?.disconnect?.(); } catch {}
      }
    }
    this.noiseNodes = null;
    try { await this.noiseContext?.close?.(); } catch {}
    this.noiseContext = null;
  }

  snapshot() {
    return {
      active: this.active,
      micEnabled: this.micEnabled,
      participants: { ...this.participants },
      remoteMuted: new Set(this.remoteMuted),
      masterMuted: this.masterMuted,
      connectedPeers: new Set([...this.peers.entries()].filter(([, item]) => ["connected", "completed"].includes(item.pc.connectionState)).map(([id]) => id))
    };
  }

  emitState() {
    this.onStateChange(this.snapshot());
  }

  async join({ roomCode, playerId, nickname }) {
    if (this.active && this.roomCode === roomCode && this.playerId === playerId) return;
    await this.leave();
    if (!navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) {
      throw new Error("Este navegador não oferece suporte ao canal de voz do Qlashh.");
    }

    let rawStream;
    try {
      rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: { ideal: true },
          noiseSuppression: { ideal: true },
          autoGainControl: { ideal: true },
          channelCount: { ideal: 1 },
          sampleRate: { ideal: 48000 }
        },
        video: false
      });

      for (const track of rawStream.getAudioTracks()) {
        try { track.contentHint = "speech"; } catch {}
        try {
          const supported = navigator.mediaDevices.getSupportedConstraints?.() || {};
          const constraints = {};
          if (supported.echoCancellation) constraints.echoCancellation = true;
          if (supported.noiseSuppression) constraints.noiseSuppression = true;
          if (supported.autoGainControl) constraints.autoGainControl = true;
          if (Object.keys(constraints).length) await track.applyConstraints(constraints);
        } catch {}
      }
    } catch (error) {
      throw new Error(humanMicError(error));
    }

    const processedStream = await this.createBaseNoiseSuppressedStream(rawStream);
    for (const track of processedStream.getAudioTracks()) {
      try { track.contentHint = "speech"; } catch {}
    }

    this.roomCode = roomCode;
    this.playerId = playerId;
    this.nickname = nickname;
    this.rawStream = rawStream;
    this.localStream = processedStream;
    this.active = true;
    this.micEnabled = true;
    this.ensureAudioContainer();
    this.monitorSpeaking(playerId, processedStream);

    const participantRef = ref(db, `voiceRooms/${roomCode}/participants/${playerId}`);
    const participantData = {
      nickname,
      micEnabled: true,
      joinedAt: serverTimestamp()
    };
    this.disconnectTask = onDisconnect(participantRef);
    await this.disconnectTask.remove();
    await set(participantRef, participantData);

    this.connectedUnsub = onValue(ref(db, ".info/connected"), async (snap) => {
      if (snap.val() !== true || !this.active) return;
      try { await this.disconnectTask?.cancel?.(); } catch {}
      this.disconnectTask = onDisconnect(participantRef);
      try {
        await this.disconnectTask.remove();
        await set(participantRef, {
          nickname: this.nickname,
          micEnabled: this.micEnabled,
          joinedAt: serverTimestamp()
        });
      } catch {}
    });

    this.listenInbox();
    this.listenParticipants();
    this.emitState();
  }

  ensureAudioContainer() {
    let container = document.getElementById("voiceAudioContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "voiceAudioContainer";
      container.hidden = true;
      document.body.appendChild(container);
    }
    this.audioContainer = container;
  }

  listenParticipants() {
    this.participantsUnsub?.();
    this.participantsUnsub = onValue(ref(db, `voiceRooms/${this.roomCode}/participants`), async (snap) => {
      const next = snap.val() || {};
      const previousIds = new Set(Object.keys(this.participants));
      this.participants = next;

      for (const remoteId of Object.keys(next)) {
        if (remoteId === this.playerId) continue;
        previousIds.delete(remoteId);
        if (!this.peers.has(remoteId) && this.playerId.localeCompare(remoteId) < 0) {
          await this.createOffer(remoteId).catch(() => {});
        }
      }

      for (const removedId of previousIds) {
        if (removedId !== this.playerId) this.closePeer(removedId);
      }
      this.emitState();
    });
  }

  listenInbox() {
    this.inboxUnsub?.();
    const inboxRef = ref(db, `voiceRooms/${this.roomCode}/signals/${this.playerId}`);
    this.inboxUnsub = onValue(inboxRef, async (snap) => {
      const messages = snap.val() || {};
      for (const [signalId, message] of Object.entries(messages)) {
        if (this.processedSignals.has(signalId)) continue;
        this.processedSignals.add(signalId);
        try {
          await this.handleSignal(message);
        } catch (error) {
          console.warn("Qlashh voice signal error", error);
        } finally {
          remove(ref(db, `voiceRooms/${this.roomCode}/signals/${this.playerId}/${signalId}`)).catch(() => {});
        }
      }
    });
  }

  async sendSignal(targetId, payload) {
    if (!this.roomCode || !this.playerId) return;
    const signalRef = push(ref(db, `voiceRooms/${this.roomCode}/signals/${targetId}`));
    await set(signalRef, {
      from: this.playerId,
      ...payload,
      createdAt: serverTimestamp()
    });
  }

  ensurePeer(remoteId) {
    const existing = this.peers.get(remoteId);
    if (existing && existing.pc.signalingState !== "closed") return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const peer = { pc, remoteId, offerStarted: false };
    this.peers.set(remoteId, peer);

    for (const track of this.localStream?.getAudioTracks?.() || []) {
      pc.addTrack(track, this.localStream);
    }

    pc.onicecandidate = (event) => {
      if (!event.candidate) return;
      this.sendSignal(remoteId, { type: "candidate", candidate: event.candidate.toJSON() }).catch(() => {});
    };

    pc.ontrack = (event) => {
      const stream = event.streams?.[0] || new MediaStream([event.track]);
      this.attachRemoteStream(remoteId, stream);
    };

    pc.onconnectionstatechange = () => {
      if (["failed", "closed"].includes(pc.connectionState)) {
        this.detachRemoteAudio(remoteId);
      }
      this.emitState();
    };

    return peer;
  }

  async createOffer(remoteId) {
    const peer = this.ensurePeer(remoteId);
    if (peer.offerStarted || peer.pc.signalingState !== "stable") return;
    peer.offerStarted = true;
    const offer = await peer.pc.createOffer({ offerToReceiveAudio: true });
    await peer.pc.setLocalDescription(offer);
    await this.sendSignal(remoteId, { type: "offer", sdp: peer.pc.localDescription.toJSON() });
  }

  async handleSignal(message) {
    const remoteId = String(message?.from || "");
    if (!remoteId || remoteId === this.playerId) return;
    const peer = this.ensurePeer(remoteId);
    const pc = peer.pc;

    if (message.type === "offer" && message.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(message.sdp));
      await this.flushCandidates(remoteId);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this.sendSignal(remoteId, { type: "answer", sdp: pc.localDescription.toJSON() });
      return;
    }

    if (message.type === "answer" && message.sdp) {
      if (pc.signalingState === "have-local-offer") {
        await pc.setRemoteDescription(new RTCSessionDescription(message.sdp));
        await this.flushCandidates(remoteId);
      }
      return;
    }

    if (message.type === "candidate" && message.candidate) {
      if (pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(message.candidate));
      } else {
        const queue = this.pendingCandidates.get(remoteId) || [];
        queue.push(message.candidate);
        this.pendingCandidates.set(remoteId, queue);
      }
    }
  }

  async flushCandidates(remoteId) {
    const peer = this.peers.get(remoteId);
    if (!peer?.pc.remoteDescription) return;
    const queue = this.pendingCandidates.get(remoteId) || [];
    this.pendingCandidates.delete(remoteId);
    for (const candidate of queue) {
      try { await peer.pc.addIceCandidate(new RTCIceCandidate(candidate)); } catch {}
    }
  }

  attachRemoteStream(remoteId, stream) {
    this.ensureAudioContainer();
    let audio = this.remoteAudios.get(remoteId);
    if (!audio) {
      audio = document.createElement("audio");
      audio.autoplay = true;
      audio.playsInline = true;
      audio.dataset.voicePlayer = remoteId;
      this.audioContainer.appendChild(audio);
      this.remoteAudios.set(remoteId, audio);
    }
    audio.srcObject = stream;
    audio.muted = this.masterMuted || this.remoteMuted.has(remoteId);
    audio.play().catch(() => {});
    this.monitorSpeaking(remoteId, stream);
    this.emitState();
  }

  monitorSpeaking(playerId, stream) {
    this.stopSpeakingMonitor(playerId);
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!this.analyserContext || this.analyserContext.state === "closed") this.analyserContext = new AudioContextClass();
      this.analyserContext.resume?.().catch(() => {});
      const source = this.analyserContext.createMediaStreamSource(stream);
      const analyser = this.analyserContext.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      let previous = false;
      let frame = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const value of data) {
          const centered = (value - 128) / 128;
          sum += centered * centered;
        }
        const rms = Math.sqrt(sum / data.length);
        const speaking = rms > 0.035;
        if (speaking !== previous) {
          previous = speaking;
          this.onSpeakingChange(playerId, speaking);
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      this.speakingMonitors.set(playerId, { frame, source, analyser });
    } catch {}
  }

  stopSpeakingMonitor(playerId) {
    const monitor = this.speakingMonitors.get(playerId);
    if (!monitor) return;
    cancelAnimationFrame(monitor.frame);
    try { monitor.source.disconnect(); } catch {}
    try { monitor.analyser.disconnect(); } catch {}
    this.speakingMonitors.delete(playerId);
    this.onSpeakingChange(playerId, false);
  }

  setMicEnabled(enabled) {
    this.micEnabled = Boolean(enabled);
    for (const track of this.localStream?.getAudioTracks?.() || []) track.enabled = this.micEnabled;
    if (this.active) {
      set(ref(db, `voiceRooms/${this.roomCode}/participants/${this.playerId}/micEnabled`), this.micEnabled).catch(() => {});
    }
    this.emitState();
  }

  toggleMic() {
    this.setMicEnabled(!this.micEnabled);
    return this.micEnabled;
  }

  setRemoteMuted(remoteId, muted) {
    if (muted) this.remoteMuted.add(remoteId);
    else this.remoteMuted.delete(remoteId);
    const audio = this.remoteAudios.get(remoteId);
    if (audio) audio.muted = this.masterMuted || Boolean(muted);
    this.emitState();
  }

  toggleRemoteMuted(remoteId) {
    const next = !this.remoteMuted.has(remoteId);
    this.setRemoteMuted(remoteId, next);
    return next;
  }

  resumePlayback() {
    for (const audio of this.remoteAudios.values()) {
      audio.play?.().catch(() => {});
    }
    this.analyserContext?.resume?.().catch(() => {});
  }

  setMasterMuted(muted) {
    this.masterMuted = Boolean(muted);
    for (const [remoteId, audio] of this.remoteAudios.entries()) {
      audio.muted = this.masterMuted || this.remoteMuted.has(remoteId);
    }
    this.emitState();
  }

  toggleMasterMuted() {
    this.setMasterMuted(!this.masterMuted);
    return this.masterMuted;
  }

  detachRemoteAudio(remoteId) {
    const audio = this.remoteAudios.get(remoteId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      audio.remove();
      this.remoteAudios.delete(remoteId);
    }
    this.stopSpeakingMonitor(remoteId);
  }

  closePeer(remoteId) {
    const peer = this.peers.get(remoteId);
    if (peer) {
      try { peer.pc.close(); } catch {}
      this.peers.delete(remoteId);
    }
    this.pendingCandidates.delete(remoteId);
    this.detachRemoteAudio(remoteId);
    this.emitState();
  }

  async leave() {
    if (!this.roomCode && !this.localStream) return;
    const roomCode = this.roomCode;
    const playerId = this.playerId;
    this.participantsUnsub?.();
    this.inboxUnsub?.();
    this.connectedUnsub?.();
    this.participantsUnsub = null;
    this.inboxUnsub = null;
    this.connectedUnsub = null;
    try { await this.disconnectTask?.cancel?.(); } catch {}
    this.disconnectTask = null;

    for (const remoteId of [...this.peers.keys()]) this.closePeer(remoteId);
    for (const track of this.localStream?.getTracks?.() || []) track.stop();
    if (this.rawStream && this.rawStream !== this.localStream) {
      for (const track of this.rawStream.getTracks?.() || []) track.stop();
    }
    await this.stopBaseNoiseSuppressor();
    this.stopSpeakingMonitor(playerId);
    this.localStream = null;
    this.rawStream = null;

    if (roomCode && playerId) {
      await Promise.allSettled([
        remove(ref(db, `voiceRooms/${roomCode}/participants/${playerId}`)),
        remove(ref(db, `voiceRooms/${roomCode}/signals/${playerId}`))
      ]);
      try {
        const participants = (await get(ref(db, `voiceRooms/${roomCode}/participants`))).val() || {};
        if (!Object.keys(participants).length) await remove(ref(db, `voiceRooms/${roomCode}`));
      } catch {}
    }

    this.roomCode = "";
    this.playerId = "";
    this.nickname = "";
    this.participants = {};
    this.remoteMuted.clear();
    this.masterMuted = false;
    this.processedSignals.clear();
    this.active = false;
    this.micEnabled = true;
    this.emitState();
  }
}
