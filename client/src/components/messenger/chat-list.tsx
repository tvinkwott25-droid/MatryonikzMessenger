import { Search, ArchiveX } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ChatListItem } from "./chat-list-item";
import { Skeleton } from "@/components/ui/skeleton";
import type { ChatWithDetails, MessageSearchResult } from "@shared/schema";
import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { formatMessageTime } from "@/lib/avatar-utils";

interface ChatListProps {
  chats: ChatWithDetails[];
  searchChats?: ChatWithDetails[];
  activeChat: string | null;
  onChatSelect: (chatId: string) => void;
  onMessageSearchResult: (result: MessageSearchResult) => void;
  isLoading?: boolean;
  onArchive?: (chatId: string, archive: boolean) => void;
  isArchiveView?: boolean;
}

type SearchMode = 'chats' | 'messages';

function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-primary/20 text-inherit">{text.slice(index, index + query.length)}</mark>
      {text.slice(index + query.length)}
    </>
  );
}

export function ChatList({
  chats,
  searchChats = chats,
  activeChat,
  onChatSelect,
  onMessageSearchResult,
  isLoading,
  onArchive,
  isArchiveView,
}: ChatListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchMode, setSearchMode] = useState<SearchMode>('chats');
  const { t } = useLanguage();

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(searchQuery.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchQuery]);

  const messageSearch = useQuery<MessageSearchResult[]>({
    queryKey: ['/api/messages/search', debouncedQuery],
    enabled: searchMode === 'messages' && debouncedQuery.length >= 2,
    queryFn: async () => {
      const response = await fetch(`/api/messages/search?q=${encodeURIComponent(debouncedQuery)}`);
      if (!response.ok) throw new Error('Message search failed');
      return response.json();
    },
  });

  const filteredChats = chats.filter(chat => {
    if (!searchQuery) return true;
    const displayName = chat.otherUser?.displayName || chat.name || '';
    const lastMessage = chat.lastMessage?.content || '';
    const query = searchQuery.toLowerCase();
    return displayName.toLowerCase().includes(query) || lastMessage.toLowerCase().includes(query);
  });

  return (
    <div className="w-full h-full bg-card border-r border-card-border flex flex-col">
      <div className="sticky top-0 z-10 bg-card border-b border-card-border p-3">
        {isArchiveView && (
          <div className="flex items-center gap-2 mb-2 text-sm font-medium text-muted-foreground">
            <ArchiveX className="h-4 w-4" />
            <span>{t('chats.archive_label')}</span>
          </div>
        )}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder={searchMode === 'messages' ? t('messages.search_placeholder') : t('chats.search')}
            className="pl-9 h-10"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            data-testid="input-search-chats"
          />
        </div>
        <div className="mt-2 flex rounded-lg bg-muted p-1" role="group" aria-label={t('search.mode')}>
          <button
            type="button"
            onClick={() => setSearchMode('chats')}
            aria-pressed={searchMode === 'chats'}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${searchMode === 'chats' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            data-testid="button-search-chats-mode"
          >
            {t('chats.search_chats_tab')}
          </button>
          <button
            type="button"
            onClick={() => setSearchMode('messages')}
            aria-pressed={searchMode === 'messages'}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${searchMode === 'messages' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            data-testid="button-search-messages-mode"
          >
            {t('chats.search_messages_tab')}
          </button>
        </div>
      </div>

      <ScrollArea className="flex-1">
        {searchMode === 'messages' ? (
          searchQuery.trim().length < 2 ? (
            <div className="p-5 text-center text-sm text-muted-foreground">{t('messages.search_min_chars')}</div>
          ) : searchQuery.trim() !== debouncedQuery || messageSearch.isFetching ? (
            <div className="p-3 space-y-2" aria-live="polite">
              <div className="px-1 pb-1 text-xs text-muted-foreground">{t('messages.searching')}</div>
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)}
            </div>
          ) : messageSearch.isError ? (
            <div className="p-5 text-center text-sm text-destructive">{t('messages.search_error')}</div>
          ) : messageSearch.data?.length ? (
            <div role="list" aria-label={t('chats.search_messages_tab')}>
              {messageSearch.data.map(result => {
                const chat = searchChats.find(item => item.id === result.chatId);
                const chatTitle = chat
                  ? (chat.isGroup ? chat.name : chat.otherUser?.displayName) || chat.name || t('chats.unknown_user')
                  : result.chatName || (result.chatIsGroup ? t('chats.group_fallback') : t('chats.unknown_user'));
                return (
                  <button
                    key={result.id}
                    type="button"
                    role="listitem"
                    onClick={() => onMessageSearchResult(result)}
                    className="w-full border-b border-card-border px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                    data-testid={`button-message-search-result-${result.id}`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="truncate text-sm font-medium">{chatTitle}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{formatMessageTime(result.createdAt)}</span>
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">{result.sender.displayName}</div>
                    <div className="mt-1 line-clamp-2 break-words text-sm text-foreground/80">
                      <HighlightedSnippet text={result.content} query={debouncedQuery} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="p-5 text-center text-sm text-muted-foreground">{t('messages.search_no_results')}</div>
          )
        ) : isLoading ? (
          <div className="p-3 space-y-2">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 h-16 px-3">
                <Skeleton className="h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredChats.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full p-8 text-center">
            <div className="text-muted-foreground">
              {searchQuery ? t('chats.not_found') : isArchiveView ? t('chats.archive_empty') : t('chats.empty')}
            </div>
            <div className="text-sm text-muted-foreground mt-2">
              {searchQuery ? t('chats.not_found_hint') : isArchiveView ? '' : t('chats.empty_hint')}
            </div>
          </div>
        ) : (
          <div>
            {filteredChats.map((chat) => (
              <ChatListItem
                key={chat.id}
                chat={chat}
                isActive={activeChat === chat.id}
                onClick={() => onChatSelect(chat.id)}
                onArchive={onArchive}
              />
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
