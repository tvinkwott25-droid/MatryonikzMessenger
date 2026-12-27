import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "./user-avatar";
import { ShieldAlert, Ban, ShieldCheck, Trash2, Plus, AlertTriangle, MessageSquareWarning, Users, Bot, ExternalLink } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";

interface AdminUser {
  id: string; username: string; displayName: string; avatarUrl: string | null;
  status: string; isBanned: boolean; matreonkaBalance: number; isGuest: boolean;
}
interface ThreatAlert { id: string; fromUserId: string; fromName: string; chatId: string; content: string; at: string; }
interface CustomResponse { id: string; trigger: string; response: string; }

interface AdminPanelProps { currentUserId: string; onOpenChat?: (chatId: string) => void; }

type Tab = 'users' | 'threats' | 'responses';

export function AdminPanel({ currentUserId, onOpenChat }: AdminPanelProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<Tab>('users');
  const [newTrigger, setNewTrigger] = useState('');
  const [newResponse, setNewResponse] = useState('');
  const [userSearch, setUserSearch] = useState('');

  const { data: users = [], refetch: refetchUsers } = useQuery<AdminUser[]>({
    queryKey: ['/api/admin/users', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users?adminId=${currentUserId}`);
      if (!res.ok) throw new Error('Нет доступа');
      return res.json();
    },
    enabled: activeTab === 'users',
  });

  const { data: threats = [], refetch: refetchThreats } = useQuery<ThreatAlert[]>({
    queryKey: ['/api/admin/threats', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/threats?adminId=${currentUserId}`);
      if (!res.ok) throw new Error('Нет доступа');
      return res.json();
    },
    enabled: activeTab === 'threats',
    refetchInterval: 15000,
  });

  const { data: botResponses = [], refetch: refetchResponses } = useQuery<CustomResponse[]>({
    queryKey: ['/api/admin/bot-responses', currentUserId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/bot-responses?adminId=${currentUserId}`);
      if (!res.ok) throw new Error('Нет доступа');
      return res.json();
    },
    enabled: activeTab === 'responses',
  });

  const banMutation = useMutation({
    mutationFn: async ({ userId, isBanned }: { userId: string; isBanned: boolean }) =>
      apiRequest('PATCH', `/api/admin/users/${userId}/ban`, { adminId: currentUserId, isBanned }),
    onSuccess: (_, { isBanned }) => {
      refetchUsers();
      toast({ title: isBanned ? 'Пользователь заблокирован' : 'Пользователь разблокирован' });
    },
  });

  const addResponseMutation = useMutation({
    mutationFn: async () =>
      apiRequest('POST', '/api/admin/bot-responses', { adminId: currentUserId, trigger: newTrigger, response: newResponse }),
    onSuccess: () => {
      setNewTrigger(''); setNewResponse('');
      refetchResponses();
      toast({ title: t('admin.responses_saved') });
    },
  });

  const deleteResponseMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/bot-responses/${id}?adminId=${currentUserId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Ошибка');
      return res.json();
    },
    onSuccess: () => refetchResponses(),
  });

  const deleteThreatMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/admin/threats/${id}?adminId=${currentUserId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Ошибка');
      return res.json();
    },
    onSuccess: () => refetchThreats(),
  });

  const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: 'users', label: t('admin.users_tab'), icon: Users },
    { id: 'threats', label: t('admin.threats_tab'), icon: AlertTriangle },
    { id: 'responses', label: t('admin.responses_tab'), icon: Bot },
  ];

  const filteredUsers = users.filter(u =>
    !userSearch || u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.username.toLowerCase().includes(userSearch.toLowerCase())
  );

  const realUsers = filteredUsers.filter(u => !u.isGuest && !['mokhnatysh_ai', 'zhalob_bot', 'ai_assist_bot', 'stikers_bot'].includes(u.username));
  const botUsers = filteredUsers.filter(u => ['mokhnatysh_ai', 'zhalob_bot', 'ai_assist_bot', 'stikers_bot'].includes(u.username));
  const onlineCount = users.filter(u => u.status === 'online' && !u.isGuest).length;

  function formatTime(iso: string) {
    try { return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch { return iso; }
  }

  return (
    <div className="flex flex-col h-full bg-background">
      {/* Header */}
      <div className="p-4 border-b flex items-center gap-2">
        <ShieldAlert className="h-5 w-5 text-primary" />
        <h2 className="font-semibold text-lg">{t('admin.title')}</h2>
        {threats.length > 0 && (
          <Badge variant="destructive" className="ml-auto">{threats.length}</Badge>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`button-admin-tab-${tab.id}`}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-sm font-medium transition-colors relative
                ${activeTab === tab.id
                  ? 'text-primary border-b-2 border-primary'
                  : 'text-muted-foreground hover:text-foreground'
                }`}
            >
              <Icon className="h-4 w-4" />
              <span className="hidden sm:inline">{tab.label}</span>
              {tab.id === 'threats' && threats.length > 0 && (
                <Badge variant="destructive" className="ml-1 text-[10px] px-1 py-0 h-4">{threats.length}</Badge>
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div className="p-4 space-y-4">
            <div className="flex gap-3">
              <div className="bg-muted rounded-md px-3 py-2 text-sm flex-1">
                <div className="text-muted-foreground text-xs">{t('admin.users_count')}</div>
                <div className="font-bold text-lg">{realUsers.length}</div>
              </div>
              <div className="bg-muted rounded-md px-3 py-2 text-sm flex-1">
                <div className="text-muted-foreground text-xs">{t('admin.online_count')}</div>
                <div className="font-bold text-lg text-green-500">{onlineCount}</div>
              </div>
            </div>

            <Input
              placeholder="Поиск пользователей..."
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
              data-testid="input-admin-user-search"
            />

            <div className="space-y-2">
              {realUsers.map(user => (
                <div key={user.id} className="flex items-center gap-3 p-3 rounded-md border bg-card">
                  <UserAvatar
                    userId={user.id}
                    displayName={user.displayName}
                    avatarUrl={user.avatarUrl}
                    status={user.status as any}
                    size="sm"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm flex items-center gap-2">
                      {user.displayName}
                      {user.isBanned && (
                        <Badge variant="destructive" className="text-[10px] px-1 py-0">
                          {t('admin.banned_label')}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">@{user.username}</div>
                  </div>
                  <Button
                    size="sm"
                    variant={user.isBanned ? 'outline' : 'destructive'}
                    disabled={banMutation.isPending}
                    data-testid={`button-admin-ban-${user.id}`}
                    onClick={() => banMutation.mutate({ userId: user.id, isBanned: !user.isBanned })}
                  >
                    {user.isBanned
                      ? <><ShieldCheck className="h-3 w-3 mr-1" />{t('admin.unban_btn')}</>
                      : <><Ban className="h-3 w-3 mr-1" />{t('admin.ban_btn')}</>
                    }
                  </Button>
                </div>
              ))}
              {filteredUsers.filter(u => u.isGuest).length > 0 && (
                <div className="text-xs text-muted-foreground text-center py-1">
                  + {filteredUsers.filter(u => u.isGuest).length} гостей
                </div>
              )}
              {botUsers.length > 0 && (
                <div className="text-xs text-muted-foreground text-center py-1">
                  + {botUsers.length} ботов
                </div>
              )}
            </div>
          </div>
        )}

        {/* Threats Tab */}
        {activeTab === 'threats' && (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{threats.length} угроз(ы)</span>
              <Button size="sm" variant="ghost" onClick={() => refetchThreats()}>Обновить</Button>
            </div>
            {threats.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-muted-foreground gap-2">
                <ShieldCheck className="h-10 w-10" />
                <span className="text-sm">{t('admin.no_threats')}</span>
              </div>
            ) : (
              threats.map(alert => (
                <div key={alert.id} className="border rounded-md p-3 bg-card space-y-1">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-destructive flex-shrink-0" />
                    <span className="text-sm font-medium text-destructive">{t('admin.threat_from')} {alert.fromName}</span>
                    <span className="text-xs text-muted-foreground ml-auto">{formatTime(alert.at)}</span>
                    {onOpenChat && alert.chatId && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 flex-shrink-0"
                        onClick={() => onOpenChat(alert.chatId)}
                        title="Открыть чат"
                        data-testid={`button-admin-open-chat-${alert.id}`}
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-blue-500" />
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-6 w-6 flex-shrink-0"
                      onClick={() => deleteThreatMutation.mutate(alert.id)}
                      disabled={deleteThreatMutation.isPending}
                      title="Удалить"
                      data-testid={`button-admin-delete-threat-${alert.id}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                  <div className="text-sm bg-muted rounded px-2 py-1 ml-6">{alert.content}</div>
                  <div className="text-xs text-muted-foreground ml-6">от @{alert.fromName}</div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Bot Responses Tab */}
        {activeTab === 'responses' && (
          <div className="p-4 space-y-4">
            <p className="text-sm text-muted-foreground">{t('admin.responses_hint')}</p>

            {/* Add new response */}
            <div className="border rounded-md p-3 bg-card space-y-2">
              <div className="text-sm font-medium">{t('admin.add_response')}</div>
              <Input
                placeholder={t('admin.bot_trigger')}
                value={newTrigger}
                onChange={e => setNewTrigger(e.target.value)}
                data-testid="input-admin-trigger"
              />
              <Input
                placeholder={t('admin.bot_response')}
                value={newResponse}
                onChange={e => setNewResponse(e.target.value)}
                data-testid="input-admin-response"
              />
              <Button
                size="sm"
                disabled={!newTrigger.trim() || !newResponse.trim() || addResponseMutation.isPending}
                onClick={() => addResponseMutation.mutate()}
                data-testid="button-admin-add-response"
              >
                <Plus className="h-3 w-3 mr-1" />
                {t('admin.add_response')}
              </Button>
            </div>

            {/* Existing responses */}
            <div className="space-y-2">
              {botResponses.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-6">
                  Нет пользовательских ответов. Добавьте первый!
                </div>
              ) : (
                botResponses.map(cr => (
                  <div key={cr.id} className="border rounded-md p-3 bg-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-muted-foreground mb-0.5">{t('admin.bot_trigger')}: <span className="font-mono text-foreground">{cr.trigger}</span></div>
                        <div className="text-sm">{cr.response}</div>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="flex-shrink-0"
                        onClick={() => deleteResponseMutation.mutate(cr.id)}
                        data-testid={`button-admin-delete-response-${cr.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
