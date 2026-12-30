'use client';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export class VoiceChatManager {
  private roomCode: string;
  private myPlayerId: string;
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioEls = new Map<string, HTMLAudioElement>();
  private muted = false;
  private deafened = false;

  constructor(roomCode: string, myPlayerId: string) {
    this.roomCode = roomCode;
    this.myPlayerId = myPlayerId;
  }

  async join(peerPlayerIds: string[]): Promise<boolean> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      for (const peerId of peerPlayerIds) {
        if (peerId !== this.myPlayerId) {
          await this.createOffer(peerId);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  private async sendSignal(toPlayerId: string, signal: unknown) {
    await fetch(`/api/rooms/${this.roomCode}/signal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toPlayerId, signal }),
    }).catch(() => {});
  }

  private getOrCreatePeer(peerId: string): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        void this.sendSignal(peerId, { type: 'ice', candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0];
      if (!stream) return;
      let audio = this.audioEls.get(peerId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        this.audioEls.set(peerId, audio);
      }
      audio.srcObject = stream;
      audio.muted = this.deafened;
    };

    this.peers.set(peerId, pc);
    return pc;
  }

  private async createOffer(peerId: string) {
    const pc = this.getOrCreatePeer(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.sendSignal(peerId, { type: 'sdp', sdp: offer });
  }

  async handleSignal(fromPlayerId: string, rawSignal: unknown) {
    if (!this.localStream || fromPlayerId === this.myPlayerId) return;
    const sig = rawSignal as { type?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
    const pc = this.getOrCreatePeer(fromPlayerId);
    if (sig.type === 'sdp' && sig.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(sig.sdp));
      if (sig.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await this.sendSignal(fromPlayerId, { type: 'sdp', sdp: answer });
      }
    } else if (sig.type === 'ice' && sig.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
    }
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.localStream) {
      for (const t of this.localStream.getAudioTracks()) t.enabled = !m;
    }
  }

  setDeafened(d: boolean) {
    this.deafened = d;
    for (const audio of this.audioEls.values()) {
      audio.muted = d;
    }
  }

  isMuted() {
    return this.muted;
  }

  isDeafened() {
    return this.deafened;
  }

  leave() {
    if (this.localStream) {
      for (const t of this.localStream.getTracks()) t.stop();
      this.localStream = null;
    }
    for (const pc of this.peers.values()) pc.close();
    this.peers.clear();
    for (const el of this.audioEls.values()) {
      el.pause();
      el.srcObject = null;
    }
    this.audioEls.clear();
  }
}
