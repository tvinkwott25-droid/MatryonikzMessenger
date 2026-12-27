import { useState, useEffect, useCallback, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ChatList } from "@/components/messenger/chat-list";
import { ContactList } from "@/components/messenger/contact-list";
import { MessageView } from "@/components/messenger/message-view";
import { SettingsPanel } from "@/components/settings-panel";
import { GroupSettings } from "@/components/messenger/group-settings";
import { CreateGroupPanel } from "@/components/messenger/create-group-panel";
import { AdminPanel } from "@/components/messenger/admin-panel";
import { EmergencyPanel } from "@/components/messenger/emergency-panel";
import { CallModal } from "@/components/call-modal";
import { useWebSocket } from "@/hooks/use-websocket";
import { useCall } from "@/hooks/use-call";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ChatWithDetails, MessageWithSender, StickerPackWithStickers } from "@shared/schema";

type ActiveView = 'chats' | 'contacts' | 'settings' | 'archived' | 'create-group' | 'admin' | 'emergency';

interface EmergencyAlert { id: string; fromName: string; city: string; message: string; at: string; }

function sameMessagePayload(a: MessageWithSender, b: MessageWithSender): boolean {
  return a.chatId === b.chatId
    && a.senderId === b.senderId
    && a.content === b.content
    && a.imageUrl === b.imageUrl
    && a.style === b.style
    && a.forwardedFromName === b.forwardedFromName
    && a.audioUrl === b.audioUrl
    && a.pollData === b.pollData
    && a.stickerPackData === b.stickerPackData
    && a.stickerData === b.stickerData
    && a.replyToId === b.replyToId;
}

export default function Messenger() {
  const [activeView, setActiveView] = useState<ActiveView>('chats');
  const [activeChat, setActiveChat] = useState<string | null>(null);
  const [focusMessageId, setFocusMessageId] = useState<string | null>(null);
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [latestNewUserId, setLatestNewUserId] = useState<string | null>(null);
  const [localMessages, setLocalMessages] = useState<MessageWithSender[]>([]);
  const pendingMessagesRef = useRef<Record<string, MessageWithSender[]>>({});
  const [emergencyAlerts, setEmergencyAlerts] = useState<EmergencyAlert[]>([]);
  const { toast } = useToast();
  const { currentUser, setCurrentUser } = useAuth();

  const currentUserId = currentUser?.id ?? '';
  const handleFocusMessageHandled = useCallback((messageId: string) => {
    setFocusMessageId(current => current === messageId ? null : current);
  }, []);

  // Request push notification permission on mount
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const { data: chats = [], isLoading: chatsLoading, error: chatsError, refetch: refetchChats } = useQuery<ChatWithDetails[]>({
    queryKey: ['/api/chats', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/chats?userId=${currentUserId}`);
      if (!res.ok) throw new Error('Failed to fetch chats');
      return res.json();
    },
  });

  const { data: archivedChats = [], refetch: refetchArchived } = useQuery<ChatWithDetails[]>({
    queryKey: ['/api/chats/archived', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/chats/archived?userId=${currentUserId}`);
      if (!res.ok) throw new Error('Failed to fetch archived chats');
      return res.json();
    },
    enabled: !!currentUserId && (activeView === 'archived' || activeView === 'chats'),
  });

  const { data: fetchedMessages = [], isLoading: messagesLoading, error: messagesError, refetch: refetchMessages } = useQuery<MessageWithSender[]>({
    queryKey: ['/api/chats', activeChat, 'messages'],
    enabled: !!activeChat,
    queryFn: async () => {
      if (!activeChat) return [];
      const res = await fetch(`/api/chats/${activeChat}/messages`);
      if (!res.ok) throw new Error('Failed to fetch messages');
      return res.json();
    },
  });

  // Keep localMessages in sync with fetchedMessages while retaining outgoing messages
  // that have not received a server confirmation yet.
  useEffect(() => {
    if (!activeChat) {
      setLocalMessages(fetchedMessages);
      return;
    }
    const pending = pendingMessagesRef.current[activeChat] || [];
    const stillPending = pending.filter(message =>
      !fetchedMessages.some(serverMessage => sameMessagePayload(message, serverMessage))
    );
    pendingMessagesRef.current[activeChat] = stillPending;
    setLocalMessages([...fetchedMessages, ...stillPending]);
  }, [fetchedMessages, activeChat]);

  const { isConnected, sendMessage: wsSendMessage, markAsRead, sendRaw, sendPollVote, onCallEvent, onCustomEvent, newMessage, messageStatus, userStatus, newChat, newUser } = useWebSocket(currentUserId);

  const archiveMutation = useMutation({
    mutationFn: async ({ chatId, archive }: { chatId: string; archive: boolean }) => {
      const endpoint = archive ? 'archive' : 'unarchive';
      await apiRequest('POST', `/api/chats/${chatId}/${endpoint}`, { userId: currentUserId });
    },
    onSuccess: (_, { chatId, archive }) => {
      queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      queryClient.invalidateQueries({ queryKey: ['/api/chats/archived', currentUserId] });
      if (archive && activeChat === chatId) setActiveChat(null);
      toast({ title: archive ? 'Чат архивирован' : 'Чат разархивирован' });
    },
  });

  const { callState, callType, remoteUserId, remoteUserName, mediaError, localStream, remoteStream, localStreamRef, startCall, acceptCall, rejectCall, endCall } =
    useCall({ currentUserId, currentUserName: currentUser?.displayName, sendRaw, onCallEvent });

  // Handle new messages
  useEffect(() => {
    if (newMessage) {
      if (newMessage.chatId === activeChat) {
        if (newMessage.senderId === currentUserId) {
          setLocalMessages(previous => {
            const optimisticIndex = previous.findIndex(message =>
              message.id.startsWith('local-') && sameMessagePayload(message, newMessage)
            );
            if (optimisticIndex === -1) return [...previous, newMessage];
            return previous.map((message, index) => index === optimisticIndex ? newMessage : message);
          });
          pendingMessagesRef.current[activeChat] = (pendingMessagesRef.current[activeChat] || [])
            .filter(message => !sameMessagePayload(message, newMessage));
        } else {
          refetchMessages();
        }
      }
      refetchChats();
      if (newMessage.senderId !== currentUserId && newMessage.chatId !== activeChat) {
        const allChats = [...chats, ...archivedChats];
        const chat = allChats.find(c => c.id === newMessage.chatId);
        const senderName = chat?.isGroup
          ? (chat.name || 'Группа')
          : (chat?.otherUser?.displayName || newMessage.sender?.displayName || 'Кто-то');
        const msgBody = newMessage.imageUrl ? '[Изображение]'
          : newMessage.audioUrl ? '[Голосовое сообщение]'
          : newMessage.pollData ? '[Опрос]'
          : newMessage.content;
        toast({ title: senderName, description: msgBody });

        // Browser push notification when tab is not focused
        if ('Notification' in window && Notification.permission === 'granted' && !document.hasFocus()) {
          const n = new Notification(senderName, { body: msgBody || '', icon: '/favicon.ico' });
          n.onclick = () => {
            window.focus();
            setActiveChat(newMessage.chatId);
            setActiveView('chats');
          };
        }
      }
    }
  }, [newMessage?.id, activeChat, currentUserId]);

  useEffect(() => {
    if (!messageStatus) return;
    setLocalMessages(previous => previous.map(message =>
      message.id === messageStatus.messageId
        ? { ...message, status: messageStatus.status }
        : message
    ));
  }, [messageStatus]);

  // Handle mark as read
  useEffect(() => {
    if (activeChat && currentUserId) {
      markAsRead(activeChat, currentUserId);
      refetchChats();
    }
  }, [activeChat, currentUserId]);

  // Handle user status updates
  useEffect(() => {
    if (userStatus) refetchChats();
  }, [userStatus]);

  // Handle new chat
  useEffect(() => {
    if (newChat) {
      refetchChats();
      if (newChat.id !== activeChat) {
        setActiveChat(newChat.id);
        setActiveView('chats');
      }
    }
  }, [newChat?.id]);

  // Handle new user registration
  useEffect(() => {
    if (newUser) {
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      queryClient.invalidateQueries({ queryKey: ['/api/users', currentUserId] });
      setLatestNewUserId(newUser.id);
      toast({ title: 'Новый пользователь', description: `${newUser.displayName} зарегистрировался в Матреникз` });
      setTimeout(() => setLatestNewUserId(null), 10000);
    }
  }, [newUser?.id]);

  // Incoming call notification
  useEffect(() => {
    if (callState === 'incoming') {
      toast({ title: 'Входящий звонок', description: remoteUserName });
    }
  }, [callState]);

  // Handle custom WS events
  useEffect(() => {
    const unsub = onCustomEvent((event: any) => {
      if (event.type === 'matreonka_update' && currentUser) {
        setCurrentUser({ ...currentUser, matreonkaBalance: event.balance });
      }
      if (event.type === 'group_updated') {
        queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      }
      if (event.type === 'removed_from_group') {
        queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
        if (activeChat === event.chatId) {
          setActiveChat(null);
          setShowGroupSettings(false);
        }
      }
      if (event.type === 'user_updated') {
        queryClient.invalidateQueries({ queryKey: ['/api/users'] });
        queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      }
      if (event.type === 'poll_updated') {
        // Update poll data in local messages state
        setLocalMessages(prev => prev.map(msg =>
          msg.id === event.messageId
            ? { ...msg, pollData: event.pollData }
            : msg
        ));
      }
    });
    return unsub;
  }, [onCustomEvent, currentUser, activeChat]);

  const handleSendMessage = (
    content: string,
    imageUrl?: string,
    style?: string,
    forwardedFromName?: string,
    audioUrl?: string,
    pollData?: string,
    replyToId?: string,
    replyToContent?: string,
    replyToSenderName?: string,
    stickerPackData?: string,
    stickerData?: string,
  ) => {
    if (!activeChat || !currentUserId || !currentUser) return;

    const optimisticMessage: MessageWithSender = {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      chatId: activeChat,
      senderId: currentUserId,
      content,
      status: 'sending',
      createdAt: new Date(),
      imageUrl: imageUrl ?? null,
      style: style ?? null,
      forwardedFromName: forwardedFromName ?? null,
      audioUrl: audioUrl ?? null,
      pollData: pollData ?? null,
      stickerPackData: stickerPackData ?? null,
      stickerData: stickerData ?? null,
      encryptionData: null,
      clientMessageId: null,
      replyToId: replyToId ?? null,
      replyToContent: replyToContent ?? null,
      replyToSenderName: replyToSenderName ?? null,
      sender: currentUser as MessageWithSender['sender'],
    };
    pendingMessagesRef.current[activeChat] = [
      ...(pendingMessagesRef.current[activeChat] || []),
      optimisticMessage,
    ];
    setLocalMessages(previous => [...previous, optimisticMessage]);

    const queued = wsSendMessage(
      activeChat,
      currentUserId,
      content,
      imageUrl,
      style,
      forwardedFromName,
      audioUrl,
      pollData,
      replyToId,
      replyToContent,
      replyToSenderName,
      stickerPackData,
      stickerData,
    );
    const markNotDelivered = () => {
      setLocalMessages(previous => previous.map(message =>
        message.id === optimisticMessage.id ? { ...message, status: 'not_delivered' } : message
      ));
      pendingMessagesRef.current[activeChat] = (pendingMessagesRef.current[activeChat] || []).map(message =>
        message.id === optimisticMessage.id ? { ...message, status: 'not_delivered' } : message
      );
    };
    if (!queued) {
      markNotDelivered();
    } else {
      window.setTimeout(markNotDelivered, 5000);
    }
  };

  const handleAddStickerPack = async (pack: StickerPackWithStickers) => {
    if (!currentUserId) return;
    try {
      const response = await apiRequest('POST', '/api/sticker-packs/import', { ownerId: currentUserId, pack });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Не удалось добавить стикер-пак');
      }
      toast({ title: 'Стикер-пак добавлен' });
    } catch (error: any) {
      toast({ title: 'Ошибка', description: error.message, variant: 'destructive' });
    }
  };

  const handleForwardToChat = (targetChatId: string, message: MessageWithSender) => {
    if (!currentUserId) return;
    const forwardContent = message.pollData ? '[Опрос]'
      : message.audioUrl ? '[Голосовое]'
      : message.imageUrl ? '[Изображение]'
      : message.content;
    wsSendMessage(
      targetChatId,
      currentUserId,
      forwardContent,
      message.imageUrl ?? undefined,
      undefined,
      message.sender.displayName,
      message.audioUrl ?? undefined,
      message.pollData ?? undefined,
      undefined,
      undefined,
      undefined,
      message.stickerPackData ?? undefined,
      message.stickerData ?? undefined,
    );
    // If forwarding to a different chat, switch to it
    if (targetChatId !== activeChat) {
      setActiveChat(targetChatId);
      setActiveView('chats');
      setShowGroupSettings(false);
    }
  };

  const handleVotePoll = (messageId: string, optionIndex: number) => {
    if (activeChat) {
      sendPollVote(activeChat, messageId, optionIndex);
    }
  };

  const handleBack = () => {
    setFocusMessageId(null);
    if (showGroupSettings) {
      setShowGroupSettings(false);
    } else {
      setActiveChat(null);
    }
  };

  const handleCall = (type: 'audio' | 'video') => {
    if (!selectedChat?.otherUser) return;
    startCall(selectedChat.otherUser.id, selectedChat.otherUser.displayName, type);
  };

  const handleArchive = () => {
    if (!selectedChat) return;
    archiveMutation.mutate({ chatId: selectedChat.id, archive: !selectedChat.isArchived });
  };

  const handleLeaveGroup = () => {
    setActiveChat(null);
    setShowGroupSettings(false);
    queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
  };

  const currentChats = activeView === 'archived' ? archivedChats : chats;
  const selectedChat = currentChats.find(c => c.id === activeChat)
    || chats.find(c => c.id === activeChat)
    || archivedChats.find(c => c.id === activeChat)
    || null;

  const sidebarStyle = { "--sidebar-width": "20rem", "--sidebar-width-icon": "4rem" };

  const renderLeftPanel = () => {
    if (activeView === 'contacts') {
      return (
        <ContactList
          currentUserId={currentUserId}
          onChatOpen={(chatId) => { setActiveChat(chatId); setActiveView('chats'); }}
          newUserId={latestNewUserId}
        />
      );
    }
    if (activeView === 'settings') {
      return currentUser ? <SettingsPanel currentUser={currentUser} /> : null;
    }
    if (activeView === 'create-group') {
      return (
        <CreateGroupPanel
          currentUserId={currentUserId}
          onGroupCreated={(chatId) => {
            setActiveChat(chatId);
            setActiveView('chats');
          }}
        />
      );
    }
    if (activeView === 'admin' && currentUser?.username === 'molnia') {
      return <AdminPanel currentUserId={currentUserId} onOpenChat={(chatId) => { setActiveChat(chatId); setActiveView('chats'); }} />;
    }
    if (activeView === 'emergency') {
      return <EmergencyPanel currentUserId={currentUserId} alerts={emergencyAlerts} />;
    }
    return (
      <ChatList
        chats={currentChats}
          searchChats={[...chats, ...archivedChats]}
        activeChat={activeChat}
        onChatSelect={(chatId) => {
          setActiveChat(chatId);
            setFocusMessageId(null);
          setShowGroupSettings(false);
        }}
          onMessageSearchResult={(result) => {
            setActiveView(result.chatIsArchived ? 'archived' : 'chats');
            setActiveChat(result.chatId);
            setFocusMessageId(result.id);
            setShowGroupSettings(false);
          }}
        isLoading={chatsLoading}
        onArchive={(chatId, archive) => archiveMutation.mutate({ chatId, archive })}
        isArchiveView={activeView === 'archived'}
      />
    );
  };

  const renderRightPanel = () => {
    if (showGroupSettings && selectedChat?.isGroup) {
      return (
        <GroupSettings
          chat={selectedChat}
          currentUserId={currentUserId}
          onBack={() => setShowGroupSettings(false)}
          onLeave={handleLeaveGroup}
        />
      );
    }
    return (
      <MessageView
        chat={selectedChat}
        messages={localMessages}
        currentUserId={currentUserId}
        currentUserBalance={currentUser?.matreonkaBalance ?? 0}
        allChats={chats}
        onSendMessage={handleSendMessage}
        onForwardToChat={handleForwardToChat}
        onBack={handleBack}
        onCall={selectedChat?.otherUser && !selectedChat.isGroup ? handleCall : undefined}
        onArchive={selectedChat ? handleArchive : undefined}
        onGroupSettings={selectedChat?.isGroup ? () => setShowGroupSettings(true) : undefined}
        onVotePoll={handleVotePoll}
        onAddStickerPack={handleAddStickerPack}
        isLoading={messagesLoading}
        focusMessageId={focusMessageId}
        onFocusMessageHandled={handleFocusMessageHandled}
      />
    );
  };

  if (chatsError || messagesError) {
    return (
      <div className="flex items-center justify-center h-screen bg-background">
        <div className="text-center">
          <div className="text-lg font-semibold mb-2 text-destructive">Ошибка загрузки</div>
          <div className="text-sm text-muted-foreground">
            {(chatsError as Error)?.message || (messagesError as Error)?.message || 'Не удалось загрузить данные'}
          </div>
        </div>
      </div>
    );
  }

  const hasActiveRightPanel = activeChat || showGroupSettings;

  return (
    <SidebarProvider style={sidebarStyle as React.CSSProperties}>
      <div className="flex h-screen w-full">
        <AppSidebar
          currentUser={currentUser || null}
          activeView={activeView}
          onViewChange={(v) => {
            setActiveView(v);
            if (v !== activeView) setActiveChat(null);
            setFocusMessageId(null);
            setShowGroupSettings(false);
          }}
        />
        <div className="flex flex-1 overflow-hidden min-w-0">
          <div className="flex flex-col flex-1 min-w-0">
            <header className={`${hasActiveRightPanel ? 'hidden md:flex' : 'flex'} items-center justify-between p-2 border-b h-14 flex-shrink-0`}>
              <SidebarTrigger data-testid="button-sidebar-toggle" />
              <ThemeToggle />
            </header>
            <div className="flex flex-1 overflow-hidden min-w-0">
              <div className={`${hasActiveRightPanel ? 'hidden md:flex' : 'flex'} flex-col md:w-[360px] md:flex-shrink-0 w-full h-full`}>
                {renderLeftPanel()}
              </div>
              <div className={`${hasActiveRightPanel ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 h-full`}>
                {renderRightPanel()}
              </div>
            </div>
          </div>
        </div>
      </div>

      <CallModal
        callState={callState}
        callType={callType}
        remoteUserId={remoteUserId}
        remoteUserName={remoteUserName}
        mediaError={mediaError}
        localStream={localStream}
        remoteStream={remoteStream}
        localStreamRef={localStreamRef}
        onAccept={acceptCall}
        onReject={rejectCall}
        onEnd={endCall}
      />
    </SidebarProvider>
  );
}
