import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Search, UserCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatar } from "./user-avatar";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useLanguage } from "@/lib/i18n";
import type { User } from "@shared/schema";

interface CreateGroupPanelProps {
  currentUserId: string;
  onGroupCreated: (chatId: string) => void;
}

export function CreateGroupPanel({ currentUserId, onGroupCreated }: CreateGroupPanelProps) {
  const { toast } = useToast();
  const { t } = useLanguage();
  const [groupName, setGroupName] = useState('');
  const [groupDescription, setGroupDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const { data: users = [], isLoading } = useQuery<Omit<User, 'passwordHash'>[]>({
    queryKey: ['/api/users', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/users?requestingUserId=${currentUserId}`);
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
  });

  const createGroupMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('POST', '/api/groups', {
        name: groupName.trim(),
        adminId: currentUserId,
        memberIds: Array.from(selectedIds),
        description: groupDescription.trim() || undefined,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: (chat) => {
      queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      toast({ title: t('group.created'), description: t('group.created_desc') });
      setGroupName('');
      setGroupDescription('');
      setSelectedIds(new Set());
      onGroupCreated(chat.id);
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const contacts = users.filter(u => u.id !== currentUserId);
  const filtered = contacts.filter(u => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return u.displayName.toLowerCase().includes(q) || u.username.toLowerCase().includes(q);
  });

  const toggleSelect = (userId: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  };

  return (
    <div className="w-full h-full bg-card border-r border-card-border flex flex-col">
      <div className="sticky top-0 z-10 bg-card border-b border-card-border p-3 space-y-3">
        <h2 className="font-semibold text-base text-foreground px-1">{t('group.create_title')}</h2>

        <div className="space-y-2">
          <div>
            <Label className="text-xs text-muted-foreground">{t('group.name_label')}</Label>
            <Input
              value={groupName}
              onChange={e => setGroupName(e.target.value)}
              placeholder={t('group.name_placeholder')}
              data-testid="input-new-group-name"
            />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">{t('group.desc_label')}</Label>
            <Textarea
              value={groupDescription}
              onChange={e => setGroupDescription(e.target.value)}
              placeholder={t('group.desc_placeholder')}
              className="resize-none"
              rows={2}
              data-testid="input-new-group-description"
            />
          </div>
        </div>

        {selectedIds.size > 0 && (
          <div className="text-xs text-muted-foreground px-1">
            {t('group.selected')} {selectedIds.size} {t('group.selected_suffix')}
          </div>
        )}

        <Button
          className="w-full"
          onClick={() => createGroupMutation.mutate()}
          disabled={!groupName.trim() || selectedIds.size === 0 || createGroupMutation.isPending}
          data-testid="button-create-group"
        >
          {createGroupMutation.isPending ? t('group.creating') : `${t('group.create_btn')} (${selectedIds.size})`}
        </Button>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            type="search"
            placeholder={t('group.search')}
            className="pl-9 h-10"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            data-testid="input-search-group-members"
          />
        </div>
      </div>

      <ScrollArea className="flex-1">
        {isLoading ? (
          <div className="p-3 space-y-2">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="flex items-center gap-3 h-16 px-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
            {searchQuery ? t('group.not_found') : t('group.no_users')}
          </div>
        ) : (
          <div>
            {filtered.map(user => {
              const isSelected = selectedIds.has(user.id);
              return (
                <div
                  key={user.id}
                  className={`flex items-center gap-3 px-4 py-3 hover-elevate cursor-pointer ${isSelected ? 'bg-primary/10' : ''}`}
                  onClick={() => toggleSelect(user.id)}
                  data-testid={`group-member-select-${user.id}`}
                >
                  <UserAvatar
                    userId={user.id}
                    displayName={user.displayName}
                    avatarUrl={user.avatarUrl}
                    status={user.status as any}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{user.displayName}</div>
                    {user.displayName !== 'Избранное' && (
                      <div className="text-xs text-muted-foreground">@{user.username}</div>
                    )}
                  </div>
                  {isSelected && (
                    <UserCheck className="h-5 w-5 text-primary flex-shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
