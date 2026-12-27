import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Search, MessageSquarePlus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "./user-avatar";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { User } from "@shared/schema";
import { useLanguage } from "@/lib/i18n";

interface ContactListProps {
  currentUserId: string;
  onChatOpen: (chatId: string) => void;
  newUserId?: string | null;
}

export function ContactList({ currentUserId, onChatOpen, newUserId }: ContactListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [startingChatWith, setStartingChatWith] = useState<string | null>(null);
  const { t } = useLanguage();

  const { data: users = [], isLoading } = useQuery<Omit<User, 'passwordHash'>[]>({
    queryKey: ['/api/users', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/users?requestingUserId=${currentUserId}`);
      if (!res.ok) throw new Error('Failed to fetch users');
      return res.json();
    },
    refetchInterval: false,
  });

  const startChatMutation = useMutation({
    mutationFn: async (targetUserId: string) => {
      const res = await apiRequest('POST', '/api/chats', { userId1: currentUserId, userId2: targetUserId });
      return res.json();
    },
    onSuccess: (chat) => {
      queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      onChatOpen(chat.id);
      setStartingChatWith(null);
    },
    onSettled: () => {
      setStartingChatWith(null);
    },
  });

  const contacts = users.filter(u => u.id !== currentUserId);

  const filtered = contacts.filter(u => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const handleStartChat = (userId: string) => {
    setStartingChatWith(userId);
    startChatMutation.mutate(userId);
  };

  return (
    <div className="w-full h-full bg-card border-r border-card-border flex flex-col">
      <div className="sticky top-0 z-10 bg-card border-b border-card-border p-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t('contacts.search')}
            className="pl-9 h-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="input-search-contacts"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="p-3 space-y-2">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 h-16 px-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <div className="text-muted-foreground">
              {searchQuery ? t('contacts.not_found') : t('contacts.empty')}
            </div>
          </div>
        ) : (
          <div>
            {filtered.map((user) => {
              const isNew = user.id === newUserId;
              const isPending = startingChatWith === user.id;
              return (
                <div
                  key={user.id}
                  className="flex items-center gap-3 px-4 py-3 hover-elevate cursor-pointer"
                  data-testid={`contact-item-${user.id}`}
                  onClick={() => handleStartChat(user.id)}
                >
                  <UserAvatar
                    userId={user.id}
                    displayName={user.displayName}
                    avatarUrl={user.avatarUrl}
                    status={user.status as any}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm truncate">{user.displayName}</span>
                      {isNew && (
                        <Badge variant="secondary" className="text-xs shrink-0">{t('contacts.new_badge')}</Badge>
                      )}
                    </div>
                    {user.displayName !== 'Избранное' && (
                      <div className="text-xs text-muted-foreground truncate">@{user.username}</div>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={isPending}
                    data-testid={`button-start-chat-${user.id}`}
                    onClick={(e) => { e.stopPropagation(); handleStartChat(user.id); }}
                  >
                    <MessageSquarePlus className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
