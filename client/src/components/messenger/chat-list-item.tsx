import { MoreVertical, Archive, ArchiveX, Users } from "lucide-react";
import { UserAvatar } from "./user-avatar";
import { UserDisplayName } from "./user-display-name";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatMessageTime } from "@/lib/avatar-utils";
import type { ChatWithDetails } from "@shared/schema";
import { useLanguage } from "@/lib/i18n";

interface ChatListItemProps {
  chat: ChatWithDetails;
  isActive: boolean;
  onClick: () => void;
  onArchive?: (chatId: string, archive: boolean) => void;
}

function GroupAvatar({ avatarUrl, name, size = 'md' }: { avatarUrl?: string | null; name: string; size?: 'sm' | 'md' }) {
  const sizeClass = size === 'sm' ? 'h-10 w-10' : 'h-12 w-12';
  return (
    <Avatar className={sizeClass}>
      {avatarUrl ? (
        <AvatarImage src={avatarUrl} alt={name} />
      ) : null}
      <AvatarFallback className="bg-primary/20 text-primary">
        <Users className="h-5 w-5" />
      </AvatarFallback>
    </Avatar>
  );
}

export function ChatListItem({ chat, isActive, onClick, onArchive }: ChatListItemProps) {
  const { t } = useLanguage();
  const isGroup = chat.isGroup;
  const displayName = isGroup ? (chat.name || t('chats.group_fallback')) : (chat.otherUser?.displayName || t('chats.unknown_user'));
  const lastMessageText = chat.lastMessage?.content || t('chats.no_messages');
  const timestamp = chat.lastMessage?.createdAt || chat.createdAt;
  const hasUnread = chat.unreadCount > 0;

  return (
    <div
      className={`group w-full h-16 flex items-center gap-3 px-3 hover-elevate active-elevate-2 cursor-pointer ${isActive ? 'bg-accent' : ''}`}
      data-testid={`chat-item-${chat.id}`}
      onClick={onClick}
    >
      {isGroup ? (
        <GroupAvatar avatarUrl={chat.groupAvatarUrl} name={displayName} />
      ) : (
        <UserAvatar
          userId={chat.otherUser?.id || chat.id}
          displayName={displayName}
          avatarUrl={chat.otherUser?.avatarUrl}
          status={displayName === 'Избранное' ? undefined : chat.otherUser?.status as any}
          size="md"
        />
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
        <div className="flex items-baseline justify-between gap-2">
          <UserDisplayName
            displayName={displayName}
            nameColor={!isGroup ? chat.otherUser?.nameColor : undefined}
            nameEmoji={!isGroup ? chat.otherUser?.nameEmoji : undefined}
            className={`text-[15px] truncate ${hasUnread ? 'font-semibold' : 'font-normal'}`}
          />
          <span className="text-xs text-muted-foreground flex-shrink-0 font-medium">
            {formatMessageTime(timestamp)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className={`text-sm truncate ${hasUnread ? 'text-foreground' : 'text-muted-foreground'}`}>
            {lastMessageText}
          </span>
          {hasUnread && (
            <Badge
              variant="default"
              className="h-5 min-w-[20px] px-1.5 rounded-full text-xs flex-shrink-0"
              data-testid={`badge-unread-${chat.id}`}
            >
              {chat.unreadCount}
            </Badge>
          )}
        </div>
      </div>

      {onArchive && (
        <div className="invisible group-hover:visible flex-shrink-0" onClick={e => e.stopPropagation()}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" data-testid={`button-chat-menu-${chat.id}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onArchive(chat.id, !chat.isArchived)}>
                {chat.isArchived ? (
                  <><ArchiveX className="h-4 w-4 mr-2" />{t('chats.unarchive_action')}</>
                ) : (
                  <><Archive className="h-4 w-4 mr-2" />{t('chats.archive_action')}</>
                )}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
