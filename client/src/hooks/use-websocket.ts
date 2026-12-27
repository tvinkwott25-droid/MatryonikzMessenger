import { useEffect, useRef, useState, useCallback } from 'react';
import type { MessageWithSender, ChatWithDetails, User } from '@shared/schema';

interface WebSocketMessage {
  type: string;
  [key: string]: any;
}

type EventHandler = (event: any) => void;

const CALL_TYPES = ['call_offer', 'call_answer', 'call_ice_candidate', 'call_end', 'call_reject'];
const CUSTOM_TYPES = ['matreonka_update', 'group_updated', 'removed_from_group', 'user_updated', 'poll_updated'];

export function useWebSocket(userId: string | null) {
  const [isConnected, setIsConnected] = useState(false);
  const [newMessage, setNewMessage] = useState<MessageWithSender | null>(null);
  const [messageStatus, setMessageStatus] = useState<{ messageId: string; status: string } | null>(null);
  const [userStatus, setUserStatus] = useState<{ userId: string; status: string } | null>(null);
  const [newChat, setNewChat] = useState<ChatWithDetails | null>(null);
  const [newUser, setNewUser] = useState<Omit<User, 'passwordHash'> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const reconnectAttemptsRef = useRef(0);
  const callHandlersRef = useRef<Set<EventHandler>>(new Set());
  const customHandlersRef = useRef<Set<EventHandler>>(new Set());

  const connect = useCallback(() => {
    if (!userId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      reconnectAttemptsRef.current = 0;
      ws.send(JSON.stringify({ type: 'auth', userId }));
    };

    ws.onmessage = (event) => {
      try {
        const data: WebSocketMessage = JSON.parse(event.data);

        if (data.type === 'new_message') {
          setNewMessage(data.message);
          setTimeout(() => setNewMessage(null), 100);
        } else if (data.type === 'user_status') {
          setUserStatus({ userId: data.userId, status: data.status });
          setTimeout(() => setUserStatus(null), 100);
        } else if (data.type === 'new_chat') {
          setNewChat(data.chat);
          setTimeout(() => setNewChat(null), 100);
        } else if (data.type === 'new_user') {
          setNewUser(data.user);
          setTimeout(() => setNewUser(null), 100);
        } else if (CALL_TYPES.includes(data.type)) {
          callHandlersRef.current.forEach(handler => handler(data));
        } else if (CUSTOM_TYPES.includes(data.type)) {
          customHandlersRef.current.forEach(handler => handler(data));
        } else if (data.type === 'message_status') {
          setMessageStatus({ messageId: data.messageId, status: data.status });
          setTimeout(() => setMessageStatus(null), 300);
        } else if (data.type === 'messages_read') {
          // handled upstream
        }
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    ws.onclose = () => {
      setIsConnected(false);
      const delay = Math.min(1000 * Math.pow(2, reconnectAttemptsRef.current), 30000);
      reconnectAttemptsRef.current++;
      reconnectTimeoutRef.current = setTimeout(() => connect(), delay);
    };
  }, [userId]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) wsRef.current.close();
    };
  }, [connect]);

  const sendMessage = useCallback((
    chatId: string,
    senderId: string,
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
  ): boolean => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'message',
        chatId,
        senderId,
        content,
        imageUrl: imageUrl || null,
        style: style || null,
        forwardedFromName: forwardedFromName || null,
        audioUrl: audioUrl || null,
        pollData: pollData || null,
        stickerPackData: stickerPackData || null,
        stickerData: stickerData || null,
        replyToId: replyToId || null,
        replyToContent: replyToContent || null,
        replyToSenderName: replyToSenderName || null,
      }));
      return true;
    }
    return false;
  }, []);

  const markAsRead = useCallback((chatId: string, userId: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'mark_read', chatId, userId }));
    }
  }, []);

  const sendTyping = useCallback((chatId: string, userId: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'typing', chatId, userId }));
    }
  }, []);

  const sendPollVote = useCallback((chatId: string, messageId: string, optionIndex: number) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'poll_vote', chatId, messageId, optionIndex }));
    }
  }, []);

  const sendRaw = useCallback((data: object) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const onCallEvent = useCallback((handler: EventHandler) => {
    callHandlersRef.current.add(handler);
    return () => { callHandlersRef.current.delete(handler); };
  }, []);

  const onCustomEvent = useCallback((handler: EventHandler) => {
    customHandlersRef.current.add(handler);
    return () => { customHandlersRef.current.delete(handler); };
  }, []);

  return {
    isConnected,
    sendMessage,
    markAsRead,
    sendTyping,
    sendPollVote,
    sendRaw,
    onCallEvent,
    onCustomEvent,
    newMessage,
    messageStatus,
    userStatus,
    newChat,
    newUser,
  };
}
