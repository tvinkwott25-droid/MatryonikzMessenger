import { useState, useRef } from "react";
import { Check, CheckCheck, CornerUpRight, Mic, BarChart2, Reply, Clock3, AlertCircle } from "lucide-react";
import { formatFullTime } from "@/lib/avatar-utils";
import type { MessageWithSender, StickerPackWithStickers } from "@shared/schema";
import { UserDisplayName } from "./user-display-name";
import { useLanguage } from "@/lib/i18n";

interface MessageBubbleProps {
  message: MessageWithSender;
  isSent: boolean;
  showSenderName?: boolean;
  currentUserId?: string;
  onVotePoll?: (messageId: string, optionIndex: number) => void;
  onForward?: (message: MessageWithSender) => void;
  onReply?: (message: MessageWithSender) => void;
  onAddStickerPack?: (pack: StickerPackWithStickers) => void;
  isSearchHighlighted?: boolean;
}

interface PollData {
  question: string;
  options: { text: string; votes: string[] }[];
}

function parsePoll(pollData: string | null | undefined): PollData | null {
  if (!pollData) return null;
  try { return JSON.parse(pollData); } catch { return null; }
}

function parseStickerPack(data: string | null | undefined): StickerPackWithStickers | null {
  if (!data) return null;
  try {
    const parsed = JSON.parse(data);
    if (!parsed?.name || !Array.isArray(parsed.stickers)) return null;
    return parsed as StickerPackWithStickers;
  } catch { return null; }
}

interface StickerMessageData {
  stickerId: string;
  pack: StickerPackWithStickers;
}

function parseStickerMessage(data: string | null | undefined): StickerMessageData | null {
  if (!data) return null;
  try {
    const parsed = JSON.parse(data);
    if (!parsed?.stickerId || !parsed?.pack?.name || !Array.isArray(parsed.pack.stickers)) return null;
    return parsed as StickerMessageData;
  } catch { return null; }
}

function PackAuthor({ pack }: { pack: StickerPackWithStickers }) {
  if (pack.authorName) {
    return <span>{pack.authorName}</span>;
  }
  if (pack.author) {
    return (
      <a
        href={`/account/${pack.author.id}`}
        className="text-primary hover:underline"
        onClick={e => e.stopPropagation()}
      >
        @{pack.author.username}
      </a>
    );
  }
  return <span>неизвестен</span>;
}

function StickerPackBubble({ pack }: { pack: StickerPackWithStickers }) {
  return (
    <div className="p-3 min-w-[230px] max-w-[280px]">
      <div className="flex items-center gap-2 mb-2">
        <span className="text-lg">📦</span>
        <div className="font-semibold text-sm truncate">{pack.name}</div>
      </div>
      <div className="text-xs opacity-75 mb-2">Автор: <PackAuthor pack={pack} /></div>
      <div className="grid grid-cols-4 gap-1.5">
        {pack.stickers.map(sticker => (
          <img
            key={sticker.id}
            src={sticker.imageUrl}
            alt={sticker.emoji || 'Стикер'}
            className="aspect-square rounded-md object-cover bg-background/20"
          />
        ))}
      </div>
      <div className="text-xs opacity-70 mt-2">
        {pack.stickers.length} {pack.stickers.length === 1 ? 'стикер' : 'стикеров'}
      </div>
    </div>
  );
}

function StickerBubble({
  message,
  sticker,
  onAddStickerPack,
}: {
  message: MessageWithSender;
  sticker: StickerMessageData;
  onAddStickerPack?: (pack: StickerPackWithStickers) => void;
}) {
  const selectedSticker = sticker.pack.stickers.find(item => item.id === sticker.stickerId)
    || sticker.pack.stickers[0];
  if (!selectedSticker) return null;

  return (
    <div className="p-2 flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => onAddStickerPack?.(sticker.pack)}
        title="Нажмите, чтобы добавить стикер-пак"
        className="rounded-xl hover:bg-background/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        data-testid={`button-add-sticker-pack-${message.id}`}
      >
        <img
          src={selectedSticker.imageUrl}
          alt={selectedSticker.emoji || 'Стикер'}
          className="block max-h-[220px] max-w-[220px] object-contain"
        />
      </button>
      <div className="text-[11px] opacity-75">
        {sticker.pack.name} · <PackAuthor pack={sticker.pack} />
      </div>
      <div className="text-[10px] opacity-60">Нажмите, чтобы добавить пак</div>
    </div>
  );
}

function VoicePlayer({ audioUrl }: { audioUrl: string }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useState<HTMLAudioElement | null>(null);

  const toggle = () => {
    let audio = audioRef[0];
    if (!audio) {
      audio = new Audio(audioUrl);
      (audioRef as any)[0] = audio;
      audio.onended = () => setPlaying(false);
    }
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.play();
      setPlaying(true);
    }
  };

  return (
    <div className="flex items-center gap-3 px-3 py-2 min-w-[160px]">
      <button
        onClick={toggle}
        type="button"
        className="h-8 w-8 rounded-full bg-current/20 flex items-center justify-center flex-shrink-0"
        data-testid="button-voice-play"
      >
        {playing ? (
          <span className="flex gap-0.5 items-center h-4">
            <span className="voice-bar" />
            <span className="voice-bar" />
            <span className="voice-bar" />
            <span className="voice-bar" />
            <span className="voice-bar" />
          </span>
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </button>
      <div className="flex gap-0.5 items-center">
        {playing ? (
          Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="voice-bar opacity-70" style={{ animationDelay: `${i * 0.07}s` }} />
          ))
        ) : (
          Array.from({ length: 12 }).map((_, i) => (
            <span key={i} className="inline-block w-[3px] rounded-sm bg-current opacity-50"
              style={{ height: `${4 + Math.sin(i * 1.3) * 6 + 6}px` }} />
          ))
        )}
      </div>
    </div>
  );
}

function VideoCirclePlayer({ videoUrl }: { videoUrl: string }) {
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (playing) { v.pause(); setPlaying(false); }
    else { v.play(); setPlaying(true); }
  };

  return (
    <div className="p-1.5 flex items-center justify-center">
      <div className="relative cursor-pointer" onClick={toggle} data-testid="button-video-circle-play">
        <video
          ref={videoRef}
          src={videoUrl}
          className="h-40 w-40 rounded-full object-cover"
          loop
          playsInline
          onEnded={() => setPlaying(false)}
        />
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-12 w-12 rounded-full bg-black/40 flex items-center justify-center">
              <svg className="h-6 w-6 text-white ml-1" fill="currentColor" viewBox="0 0 20 20">
                <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PollBubble({ poll, messageId, currentUserId, onVote }: {
  poll: PollData;
  messageId: string;
  currentUserId?: string;
  onVote?: (messageId: string, optionIndex: number) => void;
}) {
  const { lang } = useLanguage();
  const totalVotes = poll.options.reduce((s, o) => s + (o.votes?.length ?? 0), 0);
  const userVoteIndex = poll.options.findIndex(o => currentUserId && o.votes?.includes(currentUserId));

  const votesLabel = (n: number) => {
    if (lang === 'en') return n === 1 ? 'vote' : 'votes';
    if (n % 10 === 1 && n % 100 !== 11) return 'голос';
    if ([2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100)) return 'голоса';
    return 'голосов';
  };

  return (
    <div className="px-4 py-3 min-w-[220px]">
      <div className="flex items-center gap-2 mb-3">
        <BarChart2 className="h-4 w-4 opacity-80 flex-shrink-0" />
        <span className="font-semibold text-sm leading-tight">{poll.question}</span>
      </div>
      <div className="space-y-2">
        {poll.options.map((opt, i) => {
          const pct = totalVotes > 0 ? Math.round((opt.votes?.length ?? 0) / totalVotes * 100) : 0;
          const isVoted = i === userVoteIndex;
          return (
            <button key={i} type="button" onClick={() => onVote?.(messageId, i)}
              className="relative w-full text-left rounded-md overflow-hidden"
              data-testid={`button-poll-option-${i}`}>
              <div className="absolute inset-0 rounded-md transition-all"
                style={{ width: `${pct}%`, background: isVoted ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.15)' }} />
              <div className="relative flex items-center justify-between px-3 py-1.5 text-sm">
                <span className="flex items-center gap-2">
                  {isVoted && <Check className="h-3.5 w-3.5 flex-shrink-0" />}
                  <span>{opt.text}</span>
                </span>
                <span className="text-xs opacity-80 ml-2">{pct}%</span>
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-2 text-xs opacity-60">
        {totalVotes} {votesLabel(totalVotes)}
      </div>
    </div>
  );
}

export function MessageBubble({ message, isSent, showSenderName, currentUserId, onVotePoll, onForward, onReply, onAddStickerPack, isSearchHighlighted }: MessageBubbleProps) {
  const [imageExpanded, setImageExpanded] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const { t } = useLanguage();

  const poll = parsePoll(message.pollData);
  const stickerPack = parseStickerPack(message.stickerPackData);
  const stickerMessage = parseStickerMessage(message.stickerData);
  const isVoice = !!message.audioUrl;
  const isVideoNote = !!message.imageUrl && message.imageUrl.startsWith('data:video/');
  const hasImage = !!message.imageUrl && !isVoice && !isVideoNote && !stickerMessage;
  const hasText = message.content && message.content !== '[Изображение]' && message.content !== '[Голосовое]' && message.content !== '[Опрос]' && message.content !== '[Видеокружок]' && message.content !== '[Стикер]';
  const style = message.style;
  const hasReply = !!message.replyToId;

  const styleClass = style === 'fire' ? 'msg-style-fire'
    : style === 'ice' ? 'msg-style-ice'
    : style === 'gold' ? 'msg-style-gold'
    : style === 'rainbow' ? 'msg-style-rainbow'
    : '';

  const styleLabel = style === 'fire' ? t('style.fire')
    : style === 'ice' ? t('style.ice')
    : style === 'gold' ? t('style.gold')
    : style === 'rainbow' ? t('style.rainbow')
    : '';

  const renderStatus = () => {
    if (!isSent) return null;
    if (message.status === 'read') return <span title="Прочитано"><CheckCheck className="h-3.5 w-3.5 text-primary" /></span>;
    if (message.status === 'delivered') return <span title="Доставлено"><CheckCheck className="h-3.5 w-3.5 text-muted-foreground" /></span>;
    if (message.status === 'not_delivered') {
      return <span title="Не доставлено"><AlertCircle className="h-3.5 w-3.5 text-destructive" aria-label="Не доставлено" /></span>;
    }
    if (message.status === 'sending') {
      return <span title="Отправляется"><Clock3 className="h-3.5 w-3.5 text-muted-foreground animate-pulse" aria-label="Отправляется" /></span>;
    }
    return <span title="Не доставлено"><Clock3 className="h-3.5 w-3.5 text-muted-foreground" aria-label="Не доставлено" /></span>;
  };

  const bubbleBase = styleClass ||
    (isSent ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground');

  return (
    <div
      className={`flex ${isSent ? 'justify-end' : 'justify-start'} mb-3 group rounded-2xl transition-colors ${isSearchHighlighted ? 'bg-primary/10 ring-2 ring-primary/60 ring-offset-2 ring-offset-background' : ''}`}
      data-testid={`message-${message.id}`}
      data-message-id={message.id}
      onMouseEnter={() => setShowActions(true)}
      onMouseLeave={() => setShowActions(false)}
    >
      <div className={`max-w-sm ${isSent ? 'items-end' : 'items-start'} flex flex-col`}>
        {showSenderName && !isSent && (
          <div className="text-xs font-medium px-1 mb-0.5">
            <UserDisplayName
              displayName={message.sender.displayName}
              nameColor={message.sender.nameColor}
              nameEmoji={message.sender.nameEmoji}
            />
          </div>
        )}

        <div className="flex items-end gap-1">
          {isSent && (
            <div className={`flex gap-0.5 mb-1 transition-opacity ${showActions ? 'opacity-100' : 'opacity-0'}`}>
              <button type="button" onClick={() => onReply?.(message)} title={t('bubble.reply_btn')}
                data-testid="button-reply-message"
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover-elevate">
                <Reply className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => onForward?.(message)} title={t('bubble.forward_btn')}
                data-testid="button-forward-message"
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover-elevate">
                <CornerUpRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <div className={`rounded-2xl overflow-hidden ${bubbleBase}`}>
            {message.forwardedFromName && (
              <div className="px-4 pt-2 pb-0 flex items-center gap-1 opacity-80">
                <CornerUpRight className="h-3 w-3 flex-shrink-0" />
                <span className="text-xs font-medium truncate">{message.forwardedFromName}</span>
              </div>
            )}

            {hasReply && (
              <div className={`mx-2 mt-2 mb-0 rounded-lg px-3 py-1.5 border-l-2 ${
                isSent
                  ? 'bg-primary-foreground/15 border-primary-foreground/50'
                  : 'bg-foreground/8 border-foreground/30'
              }`}>
                <div className="text-xs font-semibold opacity-80 mb-0.5 truncate">
                  {message.replyToSenderName}
                </div>
                <div className="text-xs opacity-70 line-clamp-2 leading-relaxed">
                  {message.replyToContent}
                </div>
              </div>
            )}

            {poll && (
              <PollBubble poll={poll} messageId={message.id} currentUserId={currentUserId} onVote={onVotePoll} />
            )}

            {stickerPack && <StickerPackBubble pack={stickerPack} />}

            {stickerMessage && (
              <StickerBubble
                message={message}
                sticker={stickerMessage}
                onAddStickerPack={onAddStickerPack}
              />
            )}

            {isVoice && <VoicePlayer audioUrl={message.audioUrl!} />}

            {isVideoNote && <VideoCirclePlayer videoUrl={message.imageUrl!} />}

            {hasImage && (
              <div className="cursor-pointer" onClick={() => setImageExpanded(!imageExpanded)}>
                <img src={message.imageUrl!} alt=""
                  className={`block w-full object-cover transition-all ${imageExpanded ? 'max-w-xs max-h-96' : 'max-w-[200px] max-h-48'}`} />
              </div>
            )}

            {hasText && !poll && (
              <p className="px-4 py-2 text-[15px] leading-[1.4] whitespace-pre-wrap break-words">
                {message.content}
              </p>
            )}

            {!hasImage && !hasText && !isVoice && !poll && !isVideoNote && !stickerPack && !stickerMessage && (
              <p className="px-4 py-2 text-[15px] leading-[1.4] italic opacity-70">{message.content}</p>
            )}
          </div>

          {!isSent && (
            <div className={`flex gap-0.5 mb-1 transition-opacity ${showActions ? 'opacity-100' : 'opacity-0'}`}>
              <button type="button" onClick={() => onReply?.(message)} title={t('bubble.reply_btn')}
                data-testid="button-reply-message"
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover-elevate">
                <Reply className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => onForward?.(message)} title={t('bubble.forward_btn')}
                data-testid="button-forward-message"
                className="text-muted-foreground hover:text-foreground p-1 rounded-md hover-elevate">
                <CornerUpRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 mt-1 px-1">
          {style && (
            <span className="text-xs opacity-60">{styleLabel}</span>
          )}
          <span className="text-xs text-muted-foreground font-medium">{formatFullTime(message.createdAt)}</span>
          {renderStatus()}
        </div>
      </div>
    </div>
  );
}
