import { useState, useRef, useEffect } from "react";
import { Phone, Video, MoreVertical, Send, ChevronLeft, Archive, ArchiveX, ImagePlus, Users, Mic, BarChart2, Sparkles, CornerUpRight, X, Plus, Trash2, Search, Paperclip, FileIcon, VideoIcon, Smile, Circle, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "./user-avatar";
import { UserDisplayName } from "./user-display-name";
import { MessageBubble } from "./message-bubble";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { ChatWithDetails, MessageWithSender, Sticker, StickerPackWithStickers } from "@shared/schema";
import { useLanguage } from "@/lib/i18n";

interface MessageViewProps {
  chat: ChatWithDetails | null;
  messages: MessageWithSender[];
  currentUserId: string;
  currentUserBalance?: number;
  allChats?: ChatWithDetails[];
  onSendMessage: (content: string, imageUrl?: string, style?: string, forwardedFromName?: string, audioUrl?: string, pollData?: string, replyToId?: string, replyToContent?: string, replyToSenderName?: string, stickerPackData?: string, stickerData?: string) => void;
  onForwardToChat?: (targetChatId: string, message: MessageWithSender) => void;
  onBack?: () => void;
  onCall?: (type: 'audio' | 'video') => void;
  onArchive?: () => void;
  onGroupSettings?: () => void;
  onVotePoll?: (messageId: string, optionIndex: number) => void;
  onAddStickerPack?: (pack: StickerPackWithStickers) => void;
  isLoading?: boolean;
  focusMessageId?: string | null;
  onFocusMessageHandled?: (messageId: string) => void;
}

function formatLastSeen(lastSeen: string | Date, lang: string): string {
  const date = new Date(lastSeen);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');

  if (lang === 'en') {
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin} min ago`;
    if (diffHr < 24) return `today at ${h}:${m}`;
    if (diffDay === 1) return `yesterday at ${h}:${m}`;
    return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
  }
  if (diffMin < 1) return 'только что';
  if (diffMin < 60) return `${diffMin} мин. назад`;
  if (diffHr < 24) return `сегодня в ${h}:${m}`;
  if (diffDay === 1) return `вчера в ${h}:${m}`;
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function stickerFileToBase64(file: File, maxSize = 500): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxSize / image.naturalWidth, maxSize / image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        reject(new Error('Canvas is not supported'));
        return;
      }
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/webp', 0.9));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Invalid image'));
    };
    image.src = objectUrl;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

const MESSAGE_STYLE_IDS = ['fire', 'ice', 'gold', 'rainbow'] as const;

const STYLE_PREVIEW_CLASSES: Record<string, string> = {
  fire: 'bg-gradient-to-r from-orange-500 via-red-400 to-orange-500 text-white',
  ice: 'bg-gradient-to-r from-blue-300 via-cyan-100 to-blue-300 text-blue-900',
  gold: 'bg-gradient-to-r from-yellow-600 via-yellow-300 to-yellow-600 text-yellow-900',
  rainbow: 'bg-gradient-to-r from-pink-400 via-yellow-300 to-blue-400 text-white',
};

export function MessageView({
  chat,
  messages,
  currentUserId,
  currentUserBalance = 0,
  allChats = [],
  onSendMessage,
  onForwardToChat,
  onBack,
  onCall,
  onArchive,
  onGroupSettings,
  onVotePoll,
  onAddStickerPack,
  isLoading,
  focusMessageId,
  onFocusMessageHandled,
}: MessageViewProps) {
  const { t, lang } = useLanguage();
  const [messageText, setMessageText] = useState('');
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<string | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [stickerPacks, setStickerPacks] = useState<StickerPackWithStickers[]>([]);
  const [stickerPacksLoading, setStickerPacksLoading] = useState(false);
  const [newPackName, setNewPackName] = useState('');
  const [newPackAuthorName, setNewPackAuthorName] = useState('');
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);
  const [stickerUploadEmoji, setStickerUploadEmoji] = useState('');
  const stickerFileInputRef = useRef<HTMLInputElement>(null);

  // Voice recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout>();
  const speechRecognitionRef = useRef<any>(null);
  const speechTranscriptRef = useRef('');

  // Video circle recording
  const [isRecordingVideo, setIsRecordingVideo] = useState(false);
  const [videoRecordingTime, setVideoRecordingTime] = useState(0);
  const videoRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const videoTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [videoPreviewStream, setVideoPreviewStream] = useState<MediaStream | null>(null);
  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);

  // Emoji picker
  const [emojiOpen, setEmojiOpen] = useState(false);

  // Poll creation
  const [showPollDialog, setShowPollDialog] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  // Reply to message
  const [replyTo, setReplyTo] = useState<MessageWithSender | null>(null);

  // Forward message
  const [forwardMsg, setForwardMsg] = useState<MessageWithSender | null>(null);
  const [showForwardDialog, setShowForwardDialog] = useState(false);
  const [forwardSearch, setForwardSearch] = useState('');
  const [selectedForwardChatId, setSelectedForwardChatId] = useState<string | null>(null);

  const messagesAreaRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const handledSearchFocusRef = useRef<string | null>(null);
  const [highlightedSearchMessageId, setHighlightedSearchMessageId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusMessageId) {
      const targetIsLoaded = messages.some(message => message.id === focusMessageId);
      if (!targetIsLoaded) {
        const messagesBelongToCurrentChat = messages.length === 0
          || messages.every(message => message.chatId === chat?.id);
        if (!isLoading && messagesBelongToCurrentChat) onFocusMessageHandled?.(focusMessageId);
        return;
      }
      if (handledSearchFocusRef.current === focusMessageId) return;

      handledSearchFocusRef.current = focusMessageId;
      setHighlightedSearchMessageId(focusMessageId);
      const target = Array.from(
        messagesAreaRef.current?.querySelectorAll<HTMLElement>('[data-message-id]') ?? [],
      ).find(element => element.dataset.messageId === focusMessageId);
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onFocusMessageHandled?.(focusMessageId);
      return;
    }

    if (handledSearchFocusRef.current) {
      handledSearchFocusRef.current = null;
      return;
    }

    bottomRef.current?.scrollIntoView({ behavior: 'instant' });
  }, [messages, focusMessageId, isLoading, onFocusMessageHandled]);

  useEffect(() => {
    if (!highlightedSearchMessageId) return;
    const timeout = window.setTimeout(() => setHighlightedSearchMessageId(null), 2500);
    return () => window.clearTimeout(timeout);
  }, [highlightedSearchMessageId]);

  // Cleanup recording on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      mediaRecorderRef.current?.stream?.getTracks().forEach(t => t.stop());
    };
  }, []);

  const handleSend = (opts?: { audioUrl?: string; pollData?: string; forwardedFromName?: string; content?: string; imageUrl?: string; stickerPackData?: string; stickerData?: string }) => {
    if (!chat) return;
    const content = opts?.content ?? messageText.trim();
    const imgUrl = opts?.imageUrl ?? pendingImage ?? undefined;
    if (!content && !imgUrl && !opts?.audioUrl && !opts?.pollData && !opts?.stickerPackData && !opts?.stickerData) return;

    onSendMessage(
      content || (imgUrl ? (imgUrl.startsWith('data:video/') ? '[Видеокружок]' : '[Изображение]') : opts?.audioUrl ? '[Голосовое]' : opts?.pollData ? '[Опрос]' : ''),
      imgUrl,
      selectedStyle ?? undefined,
      opts?.forwardedFromName,
      opts?.audioUrl,
      opts?.pollData,
      replyTo?.id,
      replyTo ? (replyTo.audioUrl ? '[Голосовое сообщение]' : replyTo.pollData ? '[Опрос]' : replyTo.imageUrl ? '[Изображение]' : replyTo.content) : undefined,
      replyTo?.sender.displayName,
      opts?.stickerPackData,
      opts?.stickerData,
    );

    setMessageText('');
    setPendingImage(null);
    setSelectedStyle(null);
    setReplyTo(null);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessageText(e.target.value);
    e.target.style.height = 'auto';
    const newHeight = Math.min(e.target.scrollHeight, 120);
    e.target.style.height = `${newHeight}px`;
  };

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    try {
      const base64 = await fileToBase64(file);
      setPendingImage(base64);
      setPendingFileName(null);
    } catch {}
    e.target.value = '';
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    try {
      const base64 = await fileToBase64(file);
      setPendingImage(base64);
      setPendingFileName(file.name);
    } catch {}
    e.target.value = '';
  };

  const loadStickerPacks = async () => {
    setStickerPacksLoading(true);
    try {
      const response = await fetch(`/api/sticker-packs?ownerId=${encodeURIComponent(currentUserId)}`);
      if (!response.ok) throw new Error('Failed to fetch sticker packs');
      setStickerPacks(await response.json());
    } catch {
      setStickerPacks([]);
    } finally {
      setStickerPacksLoading(false);
    }
  };

  const openStickerPicker = () => {
    setAttachOpen(false);
    setStickerPickerOpen(true);
    void loadStickerPacks();
  };

  const createStickerPack = async () => {
    const name = newPackName.trim();
    if (!name) return;
    const response = await fetch('/api/sticker-packs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerId: currentUserId, name, authorName: newPackAuthorName.trim() || null }),
    });
    if (!response.ok) return;
    setNewPackName('');
    setNewPackAuthorName('');
    await loadStickerPacks();
  };

  const uploadStickerToPack = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedPackId || !file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) return;
    const imageUrl = await stickerFileToBase64(file);
    const response = await fetch(`/api/sticker-packs/${selectedPackId}/stickers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerId: currentUserId, imageUrl, emoji: stickerUploadEmoji.trim() || null }),
    });
    if (response.ok) {
      setStickerUploadEmoji('');
      await loadStickerPacks();
    }
  };

  const shareSticker = (pack: StickerPackWithStickers, sticker: Sticker) => {
    handleSend({
      content: '[Стикер]',
      imageUrl: sticker.imageUrl,
      stickerData: JSON.stringify({ stickerId: sticker.id, pack }),
    });
    setStickerPickerOpen(false);
  };

  const shareStickerPack = (pack: StickerPackWithStickers) => {
    if (pack.stickers.length === 0) return;
    handleSend({
      content: `[Стикер-пак] ${pack.name}`,
      stickerPackData: JSON.stringify(pack),
    });
    setStickerPickerOpen(false);
  };

  // Voice recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const base64 = await blobToBase64(blob);
        stream.getTracks().forEach(t => t.stop());
        const recognition = speechRecognitionRef.current;
        if (recognition) {
          try { recognition.stop(); } catch {}
          speechRecognitionRef.current = null;
        }
        setTimeout(() => {
          handleSend({ audioUrl: base64, content: speechTranscriptRef.current.trim() || '[Голосовое]' });
          speechTranscriptRef.current = '';
        }, 150);
        setRecordingTime(0);
      };

      speechTranscriptRef.current = '';
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.lang = lang === 'ru' ? 'ru-RU' : lang === 'zh' ? 'zh-CN' : lang === 'es' ? 'es-ES' : 'en-US';
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.onresult = (event: any) => {
          const parts = Array.from(event.results as ArrayLike<any>)
            .filter((result: any) => result.isFinal)
            .map((result: any) => result[0]?.transcript || '');
          if (parts.length) speechTranscriptRef.current = `${speechTranscriptRef.current} ${parts.join(' ')}`.trim();
        };
        recognition.onerror = () => {};
        speechRecognitionRef.current = recognition;
        try { recognition.start(); } catch {}
      }

      recorder.start(100);
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => setRecordingTime(t => t + 1), 1000);
    } catch (err) {
      console.error('Microphone error:', err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.ondataavailable = null;
      mediaRecorderRef.current.onstop = null;
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream?.getTracks().forEach(t => t.stop());
      try { speechRecognitionRef.current?.stop(); } catch {}
      speechRecognitionRef.current = null;
      speechTranscriptRef.current = '';
      setIsRecording(false);
      setRecordingTime(0);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    }
  };

  const startVideoRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 480, height: 480 }, audio: true });
      setVideoPreviewStream(stream);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : 'video/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      videoRecorderRef.current = recorder;
      videoChunksRef.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) videoChunksRef.current.push(e.data); };
      recorder.onstop = async () => {
        const blob = new Blob(videoChunksRef.current, { type: mimeType.split(';')[0] });
        stream.getTracks().forEach(t => t.stop());
        setVideoPreviewStream(null);
        const base64 = await blobToBase64(blob);
        handleSend({ imageUrl: base64, content: '[Видеокружок]' });
        setVideoRecordingTime(0);
      };
      recorder.start(100);
      setIsRecordingVideo(true);
      setVideoRecordingTime(0);
      videoTimerRef.current = setInterval(() => {
        setVideoRecordingTime(t => {
          if (t >= 59) { stopVideoRecording(); return t; }
          return t + 1;
        });
      }, 1000);
      setAttachOpen(false);
    } catch (err) { console.error('Video error:', err); }
  };

  const stopVideoRecording = () => {
    if (videoRecorderRef.current && isRecordingVideo) {
      videoRecorderRef.current.stop();
      setIsRecordingVideo(false);
      if (videoTimerRef.current) clearInterval(videoTimerRef.current);
    }
  };

  const cancelVideoRecording = () => {
    if (videoRecorderRef.current) {
      videoRecorderRef.current.ondataavailable = null;
      videoRecorderRef.current.onstop = null;
      try { videoRecorderRef.current.stop(); } catch {}
    }
    videoPreviewStream?.getTracks().forEach(t => t.stop());
    setVideoPreviewStream(null);
    setIsRecordingVideo(false);
    setVideoRecordingTime(0);
    if (videoTimerRef.current) clearInterval(videoTimerRef.current);
  };

  const formatRecordingTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Poll creation
  const handleCreatePoll = () => {
    const q = pollQuestion.trim();
    const opts = pollOptions.map(o => o.trim()).filter(Boolean);
    if (!q || opts.length < 2) return;
    const pollData = JSON.stringify({
      question: q,
      options: opts.map(text => ({ text, votes: [] })),
    });
    handleSend({ pollData, content: '[Опрос]' });
    setShowPollDialog(false);
    setPollQuestion('');
    setPollOptions(['', '']);
  };

  // Forward message
  const handleForwardMessage = (msg: MessageWithSender) => {
    setForwardMsg(msg);
    setSelectedForwardChatId(chat?.id ?? null);
    setForwardSearch('');
    setShowForwardDialog(true);
  };

  const handleConfirmForward = () => {
    if (!forwardMsg || !selectedForwardChatId) return;
    if (onForwardToChat) {
      onForwardToChat(selectedForwardChatId, forwardMsg);
    } else if (selectedForwardChatId === chat?.id) {
      const forwardContent = forwardMsg.pollData ? '[Опрос]'
        : forwardMsg.audioUrl ? '[Голосовое]'
        : forwardMsg.imageUrl ? '[Изображение]'
        : forwardMsg.content;
      onSendMessage(
        forwardContent,
        forwardMsg.imageUrl ?? undefined,
        undefined,
        forwardMsg.sender.displayName,
        forwardMsg.audioUrl ?? undefined,
        forwardMsg.pollData ?? undefined,
      );
    }
    setShowForwardDialog(false);
    setForwardMsg(null);
    setSelectedForwardChatId(null);
  };

  if (!chat) {
    return (
      <div className="hidden md:flex flex-1 items-center justify-center bg-background">
        <div className="text-center">
          <div className="text-muted-foreground text-lg mb-2">{t('msg.select_chat')}</div>
          <div className="text-sm text-muted-foreground">{t('msg.select_chat_hint')}</div>
        </div>
      </div>
    );
  }

  const displayName = chat.isGroup ? (chat.name || t('msg.group_fallback')) : (chat.otherUser?.displayName || chat.name || t('msg.unknown_user'));
  const otherUser = chat.otherUser;
  const memberCount = chat.members?.length;

  return (
    <div className="flex flex-col h-full min-h-0 bg-background">
      {/* Header */}
      <div className="h-14 border-b border-border flex items-center justify-between px-3 md:px-4 gap-2 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <Button variant="ghost" size="icon" className="md:hidden flex-shrink-0" onClick={onBack} data-testid="button-back">
              <ChevronLeft className="h-5 w-5" />
            </Button>
          )}
          {chat.isGroup ? (
            <div
              className={`flex-shrink-0 ${onGroupSettings ? 'cursor-pointer' : ''}`}
              onClick={onGroupSettings}
            >
              <div className="h-10 w-10 rounded-full bg-primary/20 flex items-center justify-center">
                {chat.groupAvatarUrl ? (
                  <img src={chat.groupAvatarUrl} alt={displayName} className="h-10 w-10 rounded-full object-cover" />
                ) : (
                  <Users className="h-5 w-5 text-primary" />
                )}
              </div>
            </div>
          ) : otherUser && (
            <UserAvatar userId={otherUser.id} displayName={displayName} avatarUrl={otherUser.avatarUrl} status={displayName === 'Избранное' ? undefined : otherUser.status as any} size="sm" />
          )}
          <div className="min-w-0">
            <div className="font-semibold truncate text-sm">
              {!chat.isGroup ? (
                <UserDisplayName
                  displayName={displayName}
                  nameColor={otherUser?.nameColor}
                  nameEmoji={otherUser?.nameEmoji}
                />
              ) : displayName}
            </div>
            <div className="text-xs text-muted-foreground">
              {chat.isGroup
                ? `${memberCount ?? 0} ${t('msg.members')}`
                : displayName === 'Избранное'
                  ? null
                  : otherUser?.status === 'online'
                    ? t('msg.online')
                    : otherUser?.lastSeen
                      ? `${t('msg.last_seen')} ${formatLastSeen(otherUser.lastSeen, lang)}`
                      : t('msg.offline')}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {onCall && !chat.isGroup && (
            <>
              <Button variant="ghost" size="icon" onClick={() => onCall('audio')} data-testid="button-call-audio">
                <Phone className="h-5 w-5" />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => onCall('video')} data-testid="button-call-video">
                <Video className="h-5 w-5" />
              </Button>
            </>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" data-testid="button-more-options">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {chat.isGroup && onGroupSettings && (
                <DropdownMenuItem onClick={onGroupSettings} data-testid="menu-item-group-settings">
                  <Users className="h-4 w-4 mr-2" />{t('msg.group_settings')}
                </DropdownMenuItem>
              )}
              {onArchive && (
                <DropdownMenuItem onClick={onArchive} data-testid="menu-item-archive">
                  {chat.isArchived ? (
                    <><ArchiveX className="h-4 w-4 mr-2" />{t('msg.unarchive')}</>
                  ) : (
                    <><Archive className="h-4 w-4 mr-2" />{t('msg.archive')}</>
                  )}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Messages */}
      <div ref={messagesAreaRef} className="flex-1 overflow-y-auto min-h-0 px-4 md:px-6 py-4">
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(5)].map((_, i) => (
              <div key={i} className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}>
                <div className="space-y-2">
                  <Skeleton className={`h-12 ${i % 2 === 0 ? 'w-48' : 'w-64'} rounded-2xl`} />
                  <Skeleton className="h-3 w-12" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center text-muted-foreground">
              <div className="mb-2">{t('msg.no_messages')}</div>
              <div className="text-sm">{t('msg.no_messages_hint')}</div>
            </div>
          </div>
        ) : (
          <>
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isSent={message.senderId === currentUserId}
                showSenderName={chat.isGroup && message.senderId !== currentUserId}
                currentUserId={currentUserId}
                onVotePoll={onVotePoll}
                onAddStickerPack={onAddStickerPack}
                onForward={handleForwardMessage}
                isSearchHighlighted={highlightedSearchMessageId === message.id}
                onReply={(msg) => {
                  setReplyTo(msg);
                  textareaRef.current?.focus();
                }}
              />
            ))}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Input area */}
      <div className="border-t border-border p-3 bg-background flex-shrink-0">
        {/* Reply preview */}
        {replyTo && (
          <div className="mb-2 flex items-center gap-2 bg-muted/50 rounded-lg px-3 py-2">
            <div className="w-0.5 h-8 bg-primary rounded-full flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-primary truncate">{replyTo.sender.displayName}</div>
              <div className="text-xs text-muted-foreground truncate">
                {replyTo.audioUrl ? t('msg.voice_label')
                  : replyTo.pollData ? t('msg.poll_label')
                  : replyTo.imageUrl ? t('msg.image_label')
                  : replyTo.content}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="flex-shrink-0 text-muted-foreground hover:text-foreground"
              data-testid="button-cancel-reply"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Selected style preview */}
        {selectedStyle && (
          <div className="mb-2 flex items-center gap-2">
            <span className={`text-xs px-2 py-1 rounded-full font-medium ${STYLE_PREVIEW_CLASSES[selectedStyle]}`}>
              {selectedStyle ? t(`style.${selectedStyle}` as any) : ''}
            </span>
            <span className="text-xs text-muted-foreground">{t('msg.style_cost')}</span>
            <button type="button" onClick={() => setSelectedStyle(null)} className="text-muted-foreground hover:text-foreground">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Image preview */}
        {pendingImage && (
          <div className="mb-2 relative inline-block">
            <img
              src={pendingImage}
              alt="Предпросмотр"
              className="h-20 rounded-md border border-border object-cover"
            />
            <button
              className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full h-5 w-5 flex items-center justify-center text-xs"
              onClick={() => setPendingImage(null)}
              type="button"
            >
              ×
            </button>
          </div>
        )}

        {/* Hidden file inputs */}
        <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageSelect} data-testid="input-image-file" />
        <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelect} data-testid="input-any-file" />

        {/* Video circle recording UI */}
        {isRecordingVideo && (
          <div className="flex flex-col gap-2 mb-2">
            <div className="flex items-center justify-center">
              <div className="relative">
                <video
                  ref={el => {
                    videoPreviewRef.current = el;
                    if (el && videoPreviewStream) {
                      el.srcObject = videoPreviewStream;
                      el.play().catch(() => {});
                    }
                  }}
                  muted
                  playsInline
                  className="h-32 w-32 rounded-full object-cover border-4 border-destructive"
                />
                <div className="absolute top-1 right-1 bg-destructive text-white text-xs rounded-full px-1.5 py-0.5 font-mono">
                  {formatRecordingTime(videoRecordingTime)}
                </div>
                <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-destructive animate-pulse" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" onClick={cancelVideoRecording} title="Отмена" data-testid="button-cancel-video-recording">
                <Trash2 className="h-5 w-5 text-muted-foreground" />
              </Button>
              <div className="flex-1 text-center text-sm text-muted-foreground">Видеокружок {formatRecordingTime(videoRecordingTime)}</div>
              <Button size="icon" onClick={stopVideoRecording} className="rounded-full bg-destructive text-destructive-foreground" title="Остановить и отправить" data-testid="button-stop-video-recording">
                <Send className="h-5 w-5" />
              </Button>
            </div>
          </div>
        )}

        {/* Recording state */}
        {isRecording ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 flex-1 bg-destructive/10 rounded-full px-4 py-2">
              <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-sm font-mono text-destructive">{formatRecordingTime(recordingTime)}</span>
              <span className="text-xs text-muted-foreground ml-2">{t('msg.recording')}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={cancelRecording} title="Отмена" data-testid="button-cancel-recording">
              <Trash2 className="h-5 w-5 text-muted-foreground" />
            </Button>
            <Button size="icon" onClick={stopRecording} className="rounded-full bg-destructive text-destructive-foreground" title="Остановить и отправить" data-testid="button-stop-recording">
              <Send className="h-5 w-5" />
            </Button>
          </div>
        ) : !isRecordingVideo && (
          <div className="flex items-end gap-1.5">
            {/* Text input */}
            <Textarea
              ref={textareaRef}
              placeholder={t('msg.input_placeholder')}
              value={messageText}
              onChange={handleTextareaChange}
              onKeyDown={handleKeyDown}
              className="resize-none min-h-[40px] max-h-[120px] text-[15px] flex-1"
              rows={1}
              data-testid="input-message"
            />

            {/* Voice button. Speech recognition runs together with recording when supported. */}
            <Button
              size="icon"
              variant="ghost"
              onClick={startRecording}
              className="flex-shrink-0"
              title={t('msg.voice_btn')}
              data-testid="button-voice-record"
            >
              <Mic className="h-5 w-5" />
            </Button>
            {/* Emoji picker */}
            <Popover open={emojiOpen} onOpenChange={setEmojiOpen}>
              <PopoverTrigger asChild>
                <Button size="icon" variant="ghost" className="flex-shrink-0" title="Эмодзи" data-testid="button-emoji-picker">
                  <Smile className="h-5 w-5" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-72 p-2" align="end" side="top">
                <div className="grid grid-cols-10 gap-0.5">
                  {['😀','😁','😂','🤣','😊','😇','😍','🥰','😘','😋',
                    '😎','🤔','🥺','😢','😡','😤','🥳','🤩','😴','🤗',
                    '😱','🙄','😏','😒','🤯','😷','🤒','🤧','🥵','🥶',
                    '👍','👎','👋','🤝','🙏','🤙','💪','🤞','👌','🫡',
                    '❤️','🧡','💛','💚','💙','💜','🖤','💕','💯','✅',
                    '🌟','⭐','🔥','💫','✨','🌈','🌺','🍀','🌊','☀️',
                    '🌙','⚡','🎉','🎊','🎈','🎁','🎵','🎶','🏆','🎯',
                    '🍕','🍔','🍦','🍰','🎂','🍭','🍎','🍓','🍉','🫐',
                    '🐶','🐱','🦊','🐻','🐼','🦋','🐝','🐬','🦁','🐸',
                    '🚀','🏠','💡','📱','💻','🎓','📚','✏️','💎','🔑'].map(emoji => (
                    <button
                      key={emoji}
                      type="button"
                      className="text-lg w-7 h-7 flex items-center justify-center rounded hover-elevate"
                      onClick={() => { setMessageText(prev => prev + emoji); setEmojiOpen(false); textareaRef.current?.focus(); }}
                      data-testid={`button-emoji-${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>

            {/* Paperclip popover */}
            <Popover open={attachOpen} onOpenChange={setAttachOpen}>
              <PopoverTrigger asChild>
                <Button
                  size="icon"
                  variant="ghost"
                  className="flex-shrink-0"
                  title={t('msg.attach_btn')}
                  data-testid="button-attach"
                >
                  <Paperclip className={`h-5 w-5 ${pendingImage ? 'text-primary' : ''}`} />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-48 p-1" align="end" side="top">
                {/* Image */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                  onClick={() => { imageInputRef.current?.click(); setAttachOpen(false); }}
                  data-testid="button-attach-image"
                >
                  <ImagePlus className="h-4 w-4 text-muted-foreground" />
                  {t('msg.attach_image')}
                </button>
                {/* File */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                  onClick={() => { fileInputRef.current?.click(); setAttachOpen(false); }}
                  data-testid="button-attach-file"
                >
                  <FileIcon className="h-4 w-4 text-muted-foreground" />
                  {t('msg.attach_file')}
                </button>
                {/* Sticker packs */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                  onClick={openStickerPicker}
                  data-testid="button-attach-stickers"
                >
                  <Package className="h-4 w-4 text-muted-foreground" />
                  Стикеры
                </button>
                {/* Poll */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                  onClick={() => { setShowPollDialog(true); setAttachOpen(false); }}
                  data-testid="button-attach-poll"
                >
                  <BarChart2 className="h-4 w-4 text-muted-foreground" />
                  {t('msg.attach_poll')}
                </button>
                {/* Style */}
                <Popover open={styleOpen} onOpenChange={setStyleOpen}>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                      data-testid="button-attach-style"
                    >
                      <Sparkles className={`h-4 w-4 ${selectedStyle ? 'text-amber-500' : 'text-muted-foreground'}`} />
                      {t('msg.attach_style')}
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-52 p-2" align="end" side="left">
                    <div className="text-xs text-muted-foreground mb-2 px-1">
                      {t('msg.style_header')}
                      <span className="ml-1 font-semibold text-amber-500">({currentUserBalance})</span>
                    </div>
                    <div className="space-y-1">
                      {MESSAGE_STYLE_IDS.map(id => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => { setSelectedStyle(selectedStyle === id ? null : id); setStyleOpen(false); setAttachOpen(false); }}
                          data-testid={`button-style-${id}`}
                          className={`w-full text-left rounded-md px-3 py-1.5 text-sm font-medium transition-opacity ${STYLE_PREVIEW_CLASSES[id]} ${selectedStyle === id ? 'ring-2 ring-foreground/50' : ''} ${currentUserBalance < 3 ? 'opacity-50 cursor-not-allowed' : ''}`}
                          disabled={currentUserBalance < 3}
                        >
                          {t(`style.${id}` as any)}
                        </button>
                      ))}
                      {selectedStyle && (
                        <button
                          type="button"
                          onClick={() => { setSelectedStyle(null); setStyleOpen(false); setAttachOpen(false); }}
                          className="w-full text-left rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
                        >
                          {t('msg.no_style')}
                        </button>
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
                {/* Video circle */}
                <button
                  type="button"
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm hover-elevate text-left"
                  onClick={startVideoRecording}
                  data-testid="button-attach-video"
                >
                  <Circle className="h-4 w-4 text-muted-foreground" />
                  {t('msg.attach_video')}
                </button>
              </PopoverContent>
            </Popover>

            {/* Send button — only when there is text or attachment */}
            {(messageText.trim() || pendingImage) && (
              <Button
                size="icon"
                onClick={() => handleSend()}
                className="flex-shrink-0 rounded-full"
                data-testid="button-send"
              >
                <Send className="h-5 w-5" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Sticker packs dialog */}
      <Dialog open={stickerPickerOpen} onOpenChange={setStickerPickerOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Мои стикер-паки</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newPackName}
                onChange={e => setNewPackName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') void createStickerPack(); }}
                placeholder="Название нового пака"
                data-testid="input-sticker-pack-name"
              />
              <Button type="button" onClick={() => void createStickerPack()} disabled={!newPackName.trim()} data-testid="button-create-sticker-pack">
                <Plus className="h-4 w-4 mr-1" /> Создать
              </Button>
            </div>
            <Input
              value={newPackAuthorName}
              onChange={e => setNewPackAuthorName(e.target.value)}
              placeholder="Имя автора (необязательно)"
              maxLength={80}
              data-testid="input-sticker-pack-author"
            />

            {stickerPacksLoading ? (
              <div className="text-sm text-muted-foreground">Загрузка паков…</div>
            ) : stickerPacks.length === 0 ? (
              <div className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Паков пока нет. Создай пак и добавь в него изображения.
              </div>
            ) : (
              <div className="max-h-[min(55vh,420px)] overflow-y-auto space-y-3">
                {stickerPacks.map(pack => (
                  <div key={pack.id} className={`rounded-lg border p-3 ${selectedPackId === pack.id ? 'border-primary bg-primary/5' : ''}`}>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="font-medium truncate">{pack.name}</div>
                      <div className="text-xs text-muted-foreground flex-shrink-0">{pack.stickers.length} шт.</div>
                    </div>
                    <div className="text-xs text-muted-foreground mb-2">
                      Автор: {pack.author ? (
                        pack.authorName ? pack.authorName : (
                          <a href={`/account/${pack.author.id}`} className="text-primary hover:underline">
                            @{pack.author.username}
                          </a>
                        )
                      ) : (pack.authorName || 'неизвестен')}
                    </div>
                    {pack.stickers.length > 0 && (
                      <div className="grid grid-cols-6 gap-1.5 mb-3">
                        {pack.stickers.slice(0, 12).map(sticker => (
                          <button
                            key={sticker.id}
                            type="button"
                            onClick={() => shareSticker(pack, sticker)}
                            title="Отправить стикер"
                            className="aspect-square rounded overflow-hidden bg-muted hover:ring-2 hover:ring-primary transition"
                            data-testid={`button-send-sticker-${sticker.id}`}
                          >
                            <img src={sticker.imageUrl} alt={sticker.emoji || 'Стикер'} className="h-full w-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => { setSelectedPackId(pack.id); stickerFileInputRef.current?.click(); }} data-testid={`button-add-sticker-${pack.id}`}>
                        <ImagePlus className="h-3.5 w-3.5 mr-1" /> Добавить
                      </Button>
                      <Input
                        value={selectedPackId === pack.id ? stickerUploadEmoji : ''}
                        onChange={e => { setSelectedPackId(pack.id); setStickerUploadEmoji(e.target.value); }}
                        placeholder="Эмодзи"
                        className="h-8 w-20 text-center"
                        maxLength={8}
                        aria-label={`Эмодзи для пака ${pack.name}`}
                      />
                      <Button type="button" size="sm" className="ml-auto" disabled={pack.stickers.length === 0} onClick={() => shareStickerPack(pack)} data-testid={`button-share-sticker-pack-${pack.id}`}>
                        <Send className="h-3.5 w-3.5 mr-1" /> Поделиться
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <input ref={stickerFileInputRef} type="file" accept="image/*" className="hidden" onChange={uploadStickerToPack} />
            <p className="text-xs text-muted-foreground">
              Пак отправится сообщением в открытый чат. Управлять паками также можно командами бота «Стикеры»: /createpack, /addsticker, /mypacks.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Poll creation dialog */}
      <Dialog open={showPollDialog} onOpenChange={setShowPollDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('msg.poll_title')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div>
              <Label className="text-xs text-muted-foreground">{t('msg.poll_question')}</Label>
              <Input
                value={pollQuestion}
                onChange={e => setPollQuestion(e.target.value)}
                placeholder={t('msg.poll_question_placeholder')}
                data-testid="input-poll-question"
              />
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">{t('msg.poll_options')}</Label>
              {pollOptions.map((opt, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={opt}
                    onChange={e => {
                      const copy = [...pollOptions];
                      copy[i] = e.target.value;
                      setPollOptions(copy);
                    }}
                    placeholder={`${t('msg.poll_option')} ${i + 1}`}
                    data-testid={`input-poll-option-${i}`}
                  />
                  {pollOptions.length > 2 && (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => setPollOptions(pollOptions.filter((_, j) => j !== i))}
                      type="button"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {pollOptions.length < 6 && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setPollOptions([...pollOptions, ''])}
                  className="w-full text-muted-foreground"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  {t('msg.poll_add_option')}
                </Button>
              )}
            </div>
            <Button
              onClick={handleCreatePoll}
              disabled={!pollQuestion.trim() || pollOptions.filter(o => o.trim()).length < 2}
              className="w-full"
              data-testid="button-submit-poll"
            >
              {t('msg.poll_create')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Forward dialog */}
      <Dialog open={showForwardDialog} onOpenChange={(open) => {
        setShowForwardDialog(open);
        if (!open) { setForwardSearch(''); setSelectedForwardChatId(null); }
      }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('msg.forward_title')}</DialogTitle>
          </DialogHeader>
          <div className="pt-1 space-y-3">
            {/* Message preview */}
            {forwardMsg && (
              <div className="bg-muted/40 rounded-md px-3 py-2 text-sm">
                <div className="text-xs text-muted-foreground mb-1 flex items-center gap-1">
                  <CornerUpRight className="h-3 w-3" />
                  {t('msg.forward_from')}: {forwardMsg.sender.displayName}
                </div>
                <p className="line-clamp-2 text-foreground">
                  {forwardMsg.audioUrl ? t('msg.voice_label')
                    : forwardMsg.pollData ? t('msg.poll_label')
                    : forwardMsg.imageUrl ? t('msg.image_label')
                    : forwardMsg.content}
                </p>
              </div>
            )}

            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                value={forwardSearch}
                onChange={e => setForwardSearch(e.target.value)}
                placeholder={t('msg.forward_search')}
                className="pl-9"
                data-testid="input-forward-search"
              />
            </div>

            {/* Chat list */}
            <div className="max-h-56 overflow-y-auto space-y-1 -mx-1 px-1">
              {allChats
                .filter(c => {
                  const name = c.isGroup
                    ? (c.name || t('msg.group_fallback'))
                    : (c.otherUser?.displayName || '');
                  return name.toLowerCase().includes(forwardSearch.toLowerCase());
                })
                .map(c => {
                  const name = c.isGroup ? (c.name || t('msg.group_fallback')) : (c.otherUser?.displayName || t('msg.chat_fallback'));
                  const isSelected = selectedForwardChatId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedForwardChatId(c.id)}
                      data-testid={`button-forward-chat-${c.id}`}
                      className={`w-full flex items-center gap-3 rounded-md px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'hover-elevate'
                      }`}
                    >
                      {c.isGroup ? (
                        <div className="h-8 w-8 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0">
                          {c.groupAvatarUrl
                            ? <img src={c.groupAvatarUrl} alt={name} className="h-8 w-8 rounded-full object-cover" />
                            : <Users className="h-4 w-4 text-primary" />}
                        </div>
                      ) : (
                        <UserAvatar
                          userId={c.otherUser?.id || c.id}
                          displayName={name}
                          avatarUrl={c.otherUser?.avatarUrl}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <div className={`text-sm font-medium truncate ${isSelected ? 'text-primary-foreground' : ''}`}>
                          {name}
                        </div>
                        {c.lastMessage && (
                          <div className={`text-xs truncate ${isSelected ? 'text-primary-foreground/70' : 'text-muted-foreground'}`}>
                            {c.lastMessage.imageUrl ? t('msg.image_label')
                              : c.lastMessage.audioUrl ? t('msg.voice_short')
                              : c.lastMessage.pollData ? t('msg.poll_label')
                              : c.lastMessage.content}
                          </div>
                        )}
                      </div>
                      {isSelected && (
                        <div className="ml-auto flex-shrink-0 h-5 w-5 rounded-full bg-primary-foreground/20 flex items-center justify-center">
                          <svg className="h-3 w-3 text-primary-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                      )}
                    </button>
                  );
                })}
              {allChats.filter(c => {
                const name = c.isGroup ? (c.name || t('msg.group_fallback')) : (c.otherUser?.displayName || '');
                return name.toLowerCase().includes(forwardSearch.toLowerCase());
              }).length === 0 && (
                <div className="text-sm text-muted-foreground text-center py-4">{t('msg.forward_no_chats')}</div>
              )}
            </div>

            <Button
              onClick={handleConfirmForward}
              disabled={!selectedForwardChatId}
              className="w-full"
              data-testid="button-confirm-forward"
            >
              <CornerUpRight className="h-4 w-4 mr-2" />
              {t('msg.forward_btn')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
