import { useRef, useState, useCallback, useEffect } from 'react';

const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:openrelay.metered.ca:80' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export type CallState = 'idle' | 'outgoing' | 'incoming' | 'active';

export interface IncomingCallData {
  from: string;
  fromName: string;
  callType: 'audio' | 'video';
  offer: RTCSessionDescriptionInit;
}

interface UseCallOptions {
  currentUserId: string;
  currentUserName?: string;
  sendRaw: (data: object) => void;
  onCallEvent: (handler: (event: any) => void) => () => void;
}

export function useCall({ currentUserId, currentUserName, sendRaw, onCallEvent }: UseCallOptions) {
  const [callState, setCallState] = useState<CallState>('idle');
  const [callType, setCallType] = useState<'audio' | 'video'>('audio');
  const [remoteUserId, setRemoteUserId] = useState<string | null>(null);
  const [remoteUserName, setRemoteUserName] = useState<string>('');
  const [incomingOffer, setIncomingOffer] = useState<RTCSessionDescriptionInit | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Streams as state so React re-renders and video elements get updated
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const cleanup = useCallback(() => {
    pcRef.current?.close();
    pcRef.current = null;
    localStreamRef.current?.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setCallState('idle');
    setRemoteUserId(null);
    setRemoteUserName('');
    setIncomingOffer(null);
    setMediaError(null);
  }, []);

  const iceCandidateQueue = useRef<RTCIceCandidate[]>([]);

  const createPC = useCallback((targetUserId: string) => {
    iceCandidateQueue.current = [];
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        sendRaw({ type: 'call_ice_candidate', targetUserId, candidate: e.candidate });
      }
    };

    pc.ontrack = (e) => {
      const stream = e.streams[0] ?? new MediaStream([e.track]);
      setRemoteStream(stream);
    };

    pc.onconnectionstatechange = () => {
      if (['disconnected', 'failed', 'closed'].includes(pc.connectionState)) {
        cleanup();
      }
    };

    pcRef.current = pc;
    return pc;
  }, [sendRaw, cleanup]);

  const getMedia = useCallback(async (type: 'audio' | 'video'): Promise<MediaStream | null> => {
    try {
      const constraints = type === 'video'
        ? { audio: true, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } } }
        : { audio: true, video: false };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      localStreamRef.current = stream;
      setLocalStream(stream);
      return stream;
    } catch (err: any) {
      console.warn('[call] getUserMedia failed:', err);
      // Try audio-only fallback for video calls
      if (type === 'video') {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          localStreamRef.current = audioOnly;
          setLocalStream(audioOnly);
          setMediaError('Камера недоступна — звонок только с микрофоном');
          return audioOnly;
        } catch {
          setMediaError('Нет доступа к камере и микрофону');
          return null;
        }
      }
      setMediaError('Нет доступа к микрофону');
      return null;
    }
  }, []);

  const startCall = useCallback(async (targetUserId: string, targetName: string, type: 'audio' | 'video') => {
    if (callState !== 'idle') return;

    setCallState('outgoing');
    setRemoteUserId(targetUserId);
    setRemoteUserName(targetName);
    setCallType(type);
    setMediaError(null);

    const stream = await getMedia(type);

    try {
      const pc = createPC(targetUserId);
      if (stream) {
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      sendRaw({ type: 'call_offer', targetUserId, offer, callType: type, fromName: currentUserName });
    } catch (err) {
      console.error('[call] failed to create offer:', err);
      cleanup();
    }
  }, [callState, createPC, sendRaw, cleanup, currentUserName, getMedia]);

  const acceptCall = useCallback(async () => {
    if (callState !== 'incoming' || !incomingOffer || !remoteUserId) return;

    const stream = await getMedia(callType);

    try {
      const pc = createPC(remoteUserId);
      if (stream) {
        stream.getTracks().forEach(track => pc.addTrack(track, stream));
      }

      await pc.setRemoteDescription(new RTCSessionDescription(incomingOffer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      sendRaw({ type: 'call_answer', targetUserId: remoteUserId, answer });
      setCallState('active');
    } catch (err) {
      console.error('[call] failed to accept:', err);
      cleanup();
    }
  }, [callState, incomingOffer, remoteUserId, callType, createPC, sendRaw, cleanup, getMedia]);

  const rejectCall = useCallback(() => {
    if (remoteUserId) sendRaw({ type: 'call_reject', targetUserId: remoteUserId });
    cleanup();
  }, [remoteUserId, sendRaw, cleanup]);

  const endCall = useCallback(() => {
    if (remoteUserId) sendRaw({ type: 'call_end', targetUserId: remoteUserId });
    cleanup();
  }, [remoteUserId, sendRaw, cleanup]);

  useEffect(() => {
    const unsubscribe = onCallEvent(async (event: any) => {
      if (event.type === 'call_offer') {
        setCallState('incoming');
        setRemoteUserId(event.from);
        setRemoteUserName(event.fromName || event.from);
        setCallType(event.callType || 'audio');
        setIncomingOffer(event.offer);
      } else if (event.type === 'call_answer') {
        if (pcRef.current) {
          try {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(event.answer));
            for (const c of iceCandidateQueue.current) {
              try { await pcRef.current.addIceCandidate(c); } catch {}
            }
            iceCandidateQueue.current = [];
            setCallState('active');
          } catch (err) {
            console.error('[call] failed to set remote description:', err);
          }
        }
      } else if (event.type === 'call_ice_candidate') {
        if (pcRef.current && event.candidate) {
          if (!pcRef.current.remoteDescription) {
            iceCandidateQueue.current.push(new RTCIceCandidate(event.candidate));
          } else {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(event.candidate));
            } catch {}
          }
        }
      } else if (event.type === 'call_end' || event.type === 'call_reject') {
        cleanup();
      }
    });
    return unsubscribe;
  }, [onCallEvent, cleanup]);

  return {
    callState,
    callType,
    remoteUserId,
    remoteUserName,
    mediaError,
    localStream,
    remoteStream,
    localStreamRef,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
  };
}
