import { useEffect, useRef, useState } from "react";
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "./messenger/user-avatar";
import type { CallState } from "@/hooks/use-call";
import { useLanguage } from "@/lib/i18n";

interface CallModalProps {
  callState: CallState;
  callType: 'audio' | 'video';
  remoteUserId: string | null;
  remoteUserName: string;
  mediaError?: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  localStreamRef?: React.RefObject<MediaStream | null>;
  onAccept: () => void;
  onReject: () => void;
  onEnd: () => void;
}

function useRingTone(active: boolean) {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!active) {
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
      try { audioCtxRef.current?.close(); } catch {}
      audioCtxRef.current = null;
      return;
    }

    const playRing = () => {
      try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        audioCtxRef.current = ctx;
        const playTone = (freq: number, start: number, duration: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.frequency.value = freq; osc.type = 'sine';
          gain.gain.setValueAtTime(0, ctx.currentTime + start);
          gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + start + 0.02);
          gain.gain.linearRampToValueAtTime(0, ctx.currentTime + start + duration - 0.02);
          osc.start(ctx.currentTime + start); osc.stop(ctx.currentTime + start + duration);
        };
        playTone(440, 0, 0.4); playTone(480, 0.1, 0.3);
        playTone(440, 0.5, 0.4); playTone(480, 0.6, 0.3);
        setTimeout(() => { try { ctx.close(); } catch {} audioCtxRef.current = null; }, 1200);
      } catch {}
    };

    playRing();
    intervalRef.current = setInterval(playRing, 3000);
    return () => {
      if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
      try { audioCtxRef.current?.close(); } catch {}
      audioCtxRef.current = null;
    };
  }, [active]);
}

export function CallModal({
  callState,
  callType,
  remoteUserId,
  remoteUserName,
  mediaError,
  localStream,
  remoteStream,
  localStreamRef,
  onAccept,
  onReject,
  onEnd,
}: CallModalProps) {
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const { t } = useLanguage();

  const localRef = useRef<HTMLVideoElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);

  useRingTone(callState === 'incoming');

  // Apply local stream to video element whenever stream or element changes
  useEffect(() => {
    if (localRef.current && localStream) {
      localRef.current.srcObject = localStream;
    }
  }, [localStream, callState]);

  // Apply remote stream to video element whenever stream or element changes
  useEffect(() => {
    if (remoteRef.current && remoteStream) {
      remoteRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, callState]);

  const toggleMute = () => {
    setIsMuted(m => {
      const newMuted = !m;
      if (localStreamRef?.current) {
        localStreamRef.current.getAudioTracks().forEach(tr => { tr.enabled = !newMuted; });
      }
      return newMuted;
    });
  };

  const toggleVideo = () => {
    setIsVideoOff(v => {
      const newOff = !v;
      if (localStreamRef?.current) {
        localStreamRef.current.getVideoTracks().forEach(tr => { tr.enabled = !newOff; });
      }
      return newOff;
    });
  };

  if (callState === 'idle') return null;

  const isVideo = callType === 'video';
  const hasLocalVideo = isVideo && !!localStream?.getVideoTracks().length;

  const statusText = () => {
    if (callState === 'outgoing') return isVideo ? t('call.outgoing_video') : t('call.outgoing_audio');
    if (callState === 'incoming') return isVideo ? t('call.incoming_video') : t('call.incoming_audio');
    return isVideo ? t('call.active_video') : t('call.active_audio');
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75">
      <div className="bg-card rounded-md shadow-xl flex flex-col items-center gap-5 p-8 w-full max-w-sm mx-4">

        {/* Video area — shown during active video call */}
        {callState === 'active' && isVideo ? (
          <div className="w-full aspect-video bg-muted rounded-md overflow-hidden relative">
            <video ref={remoteRef} autoPlay playsInline className="w-full h-full object-cover" />
            {hasLocalVideo && (
              <div className="absolute bottom-2 right-2 w-28 aspect-video bg-black rounded-md overflow-hidden border border-border">
                <video ref={localRef} autoPlay playsInline muted className="w-full h-full object-cover" />
              </div>
            )}
          </div>
        ) : isVideo && (callState === 'outgoing' || callState === 'incoming') && hasLocalVideo ? (
          /* Show local preview while waiting */
          <div className="w-full aspect-video bg-black rounded-md overflow-hidden relative">
            <video ref={localRef} autoPlay playsInline muted className="w-full h-full object-cover" />
            <div className="absolute inset-0 flex items-end justify-center pb-3">
              <span className="text-white/70 text-xs bg-black/40 px-2 py-0.5 rounded-full">
                {callState === 'outgoing' ? 'Ваша камера' : 'Предпросмотр'}
              </span>
            </div>
          </div>
        ) : (
          <div className="pt-2">
            <UserAvatar userId={remoteUserId || ''} displayName={remoteUserName} size="lg" />
          </div>
        )}

        <div className="text-center">
          <div className="text-lg font-semibold text-foreground">{remoteUserName}</div>
          <div className="text-sm text-muted-foreground mt-1">{statusText()}</div>
          {mediaError && (
            <div className="flex items-center justify-center gap-1 mt-2 text-xs text-amber-600 dark:text-amber-400">
              <AlertCircle className="h-3 w-3" />
              <span>{mediaError}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-4">
          {callState === 'incoming' && (
            <Button
              size="icon"
              className="h-14 w-14 rounded-full bg-green-600"
              onClick={onAccept}
              data-testid="button-accept-call"
            >
              <Phone className="h-6 w-6 text-white" />
            </Button>
          )}

          {callState === 'active' && (
            <>
              <Button
                size="icon"
                variant={isMuted ? "default" : "secondary"}
                className="h-12 w-12 rounded-full"
                onClick={toggleMute}
                data-testid="button-toggle-mute"
              >
                {isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </Button>
              {isVideo && (
                <Button
                  size="icon"
                  variant={isVideoOff ? "default" : "secondary"}
                  className="h-12 w-12 rounded-full"
                  onClick={toggleVideo}
                  data-testid="button-toggle-video"
                >
                  {isVideoOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
                </Button>
              )}
            </>
          )}

          <Button
            size="icon"
            className="h-14 w-14 rounded-full bg-destructive"
            onClick={callState === 'incoming' ? onReject : onEnd}
            data-testid="button-end-call"
          >
            <PhoneOff className="h-6 w-6 text-white" />
          </Button>
        </div>
      </div>
    </div>
  );
}
