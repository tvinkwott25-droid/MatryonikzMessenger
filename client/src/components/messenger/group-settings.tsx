import { useState, useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Save, UserPlus, Trash2, Crown, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { UserAvatar } from "./user-avatar";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useLanguage } from "@/lib/i18n";
import type { ChatWithDetails, User } from "@shared/schema";

interface GroupSettingsProps {
  chat: ChatWithDetails;
  currentUserId: string;
  onBack: () => void;
  onLeave: () => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function GroupSettings({ chat, currentUserId, onBack, onLeave }: GroupSettingsProps) {
  const { toast } = useToast();
  const { t } = useLanguage();
  const isAdmin = chat.adminId === currentUserId;

  const [name, setName] = useState(chat.name || '');
  const [description, setDescription] = useState(chat.description || '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(chat.groupAvatarUrl ?? null);
  const [showAddMember, setShowAddMember] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const { data: allUsers = [] } = useQuery<Omit<User, 'passwordHash'>[]>({
    queryKey: ['/api/users'],
    queryFn: async () => {
      const res = await fetch(`/api/users?requestingUserId=${currentUserId}`);
      if (!res.ok) throw new Error('Failed');
      return res.json();
    },
  });

  const updateGroupMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('PATCH', `/api/groups/${chat.id}`, {
        name: name.trim(),
        description: description.trim() || null,
        groupAvatarUrl: avatarPreview,
        requestingUserId: currentUserId,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      toast({ title: t('group_settings.saved') });
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const addMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      const res = await apiRequest('POST', `/api/groups/${chat.id}/members`, {
        userId,
        requestingUserId: currentUserId,
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
      toast({ title: t('group_settings.member_added') });
      setShowAddMember(false);
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      const res = await fetch(`/api/groups/${chat.id}/members/${userId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestingUserId: currentUserId }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: (_, userId) => {
      if (userId === currentUserId) {
        onLeave();
      } else {
        queryClient.invalidateQueries({ queryKey: ['/api/chats', currentUserId] });
        toast({ title: t('group_settings.member_removed') });
      }
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: t('error.file_large_group'), variant: 'destructive' });
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setAvatarPreview(base64);
    } catch {
      toast({ title: t('error.upload_photo_group'), variant: 'destructive' });
    }
    e.target.value = '';
  };

  const currentMembers = chat.members || [];
  const nonMembers = allUsers.filter(u => !currentMembers.some(m => m.id === u.id) && u.id !== currentUserId);

  return (
    <div className="w-full md:w-[360px] md:flex-shrink-0 h-full bg-card border-r border-card-border flex flex-col">
      <div className="border-b border-card-border px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} data-testid="button-back-group-settings">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <h2 className="font-semibold text-base text-foreground">{t('group_settings.title')}</h2>
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Group Avatar */}
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <div className="h-24 w-24 rounded-full bg-primary/20 flex items-center justify-center overflow-hidden">
                {avatarPreview ? (
                  <img src={avatarPreview} alt={name} className="h-24 w-24 object-cover" />
                ) : (
                  <span className="text-3xl text-primary font-bold">{(name || 'G')[0]}</span>
                )}
              </div>
              {isAdmin && (
                <button
                  className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-1.5 border-2 border-background"
                  onClick={() => avatarInputRef.current?.click()}
                  type="button"
                >
                  <Camera className="h-4 w-4" />
                </button>
              )}
            </div>
            <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
          </div>

          {isAdmin && (
            <>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">{t('group_settings.name_label')}</Label>
                  <Input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder={t('group_settings.name_label')}
                    data-testid="input-group-name"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">{t('group_settings.desc_label')}</Label>
                  <Textarea
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                    placeholder={t('group_settings.desc_placeholder')}
                    className="resize-none"
                    rows={3}
                    data-testid="input-group-description"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={() => updateGroupMutation.mutate()}
                  disabled={updateGroupMutation.isPending || !name.trim()}
                  className="w-full"
                  data-testid="button-save-group"
                >
                  <Save className="h-4 w-4 mr-2" />
                  {updateGroupMutation.isPending ? t('group_settings.saving') : t('group_settings.save')}
                </Button>
              </div>
              <Separator />
            </>
          )}

          {/* Members */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">
                {t('group_settings.members')} ({currentMembers.length})
              </span>
              {isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowAddMember(!showAddMember)}
                  data-testid="button-add-member"
                >
                  <UserPlus className="h-4 w-4 mr-1" />
                  {t('group_settings.add_btn')}
                </Button>
              )}
            </div>

            {showAddMember && isAdmin && (
              <div className="bg-muted/40 rounded-md p-3 space-y-2">
                <div className="text-xs text-muted-foreground font-medium">{t('group_settings.select_user')}</div>
                {nonMembers.length === 0 ? (
                  <div className="text-xs text-muted-foreground">{t('group_settings.all_in_group')}</div>
                ) : (
                  nonMembers.map(user => (
                    <div key={user.id} className="flex items-center gap-2">
                      <UserAvatar userId={user.id} displayName={user.displayName} avatarUrl={user.avatarUrl} size="sm" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{user.displayName}</div>
                        {user.displayName !== 'Избранное' && (
                          <div className="text-xs text-muted-foreground">@{user.username}</div>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => addMemberMutation.mutate(user.id)}
                        disabled={addMemberMutation.isPending}
                        data-testid={`button-add-${user.id}`}
                      >
                        +
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="space-y-1">
              {currentMembers.map(member => (
                <div key={member.id} className="flex items-center gap-2 p-2 rounded-md">
                  <UserAvatar userId={member.id} displayName={member.displayName} avatarUrl={member.avatarUrl} size="sm" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-sm font-medium truncate">{member.displayName}</span>
                      {member.id === chat.adminId && (
                        <Crown className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
                      )}
                    </div>
                    {member.displayName !== 'Избранное' && (
                      <div className="text-xs text-muted-foreground">@{member.username}</div>
                    )}
                  </div>
                  {isAdmin && member.id !== currentUserId && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive"
                      onClick={() => removeMemberMutation.mutate(member.id)}
                      disabled={removeMemberMutation.isPending}
                      data-testid={`button-remove-${member.id}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <Separator />

          {/* Leave group */}
          <Button
            variant="outline"
            className="w-full text-destructive border-destructive/30"
            onClick={() => removeMemberMutation.mutate(currentUserId)}
            disabled={removeMemberMutation.isPending}
            data-testid="button-leave-group"
          >
            <LogOut className="h-4 w-4 mr-2" />
            {t('group_settings.leave')}
          </Button>
        </div>
      </ScrollArea>
    </div>
  );
}
