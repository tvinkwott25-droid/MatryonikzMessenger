import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { Save, KeyRound, User, Camera, EyeOff, Eye, Coins, Link2, Copy, Check, Gift, Palette, Smile, X, Phone, WifiOff, Clock, Globe, RefreshCw, Download, Upload, ArrowDownToLine, ArrowUpFromLine, Ghost, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { UserAvatar } from "./messenger/user-avatar";
import { UserDisplayName } from "./messenger/user-display-name";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth, type AuthUser } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { validatePasswordStrength } from "@shared/password-policy";

interface SettingsPanelProps {
  currentUser: AuthUser;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const NAME_COLORS = [
  { label: 'Красный', value: '#e74c3c' },
  { label: 'Оранжевый', value: '#e67e22' },
  { label: 'Жёлтый', value: '#d4a017' },
  { label: 'Зелёный', value: '#27ae60' },
  { label: 'Бирюзовый', value: '#16a085' },
  { label: 'Синий', value: '#2980b9' },
  { label: 'Фиолетовый', value: '#8e44ad' },
  { label: 'Розовый', value: '#e91e8c' },
  { label: 'Тёмно-синий', value: '#1a237e' },
  { label: 'Коричневый', value: '#795548' },
];

export function SettingsPanel({ currentUser }: SettingsPanelProps) {
  const { toast } = useToast();
  const { setCurrentUser } = useAuth();
  const { t, lang, setLang } = useLanguage();
  const isGuest = !!(currentUser as any).isGuest;

  const [displayName, setDisplayName] = useState(currentUser.displayName);
  const [isPrivate, setIsPrivate] = useState(currentUser.isPrivate ?? false);
  const [phone, setPhone] = useState((currentUser as any).phone ?? '');
  const [phoneVisible, setPhoneVisible] = useState((currentUser as any).phoneVisible ?? false);
  const [hideOnlineStatus, setHideOnlineStatus] = useState((currentUser as any).hideOnlineStatus ?? false);
  const [showLastSeen, setShowLastSeen] = useState((currentUser as any).showLastSeen ?? true);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(currentUser.avatarUrl ?? null);
  const [referralCopied, setReferralCopied] = useState(false);

  const [selectedColor, setSelectedColor] = useState<string | null>(currentUser.nameColor ?? null);
  const [emojiInput, setEmojiInput] = useState(currentUser.nameEmoji ?? '');

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);
  const referralUrl = `${window.location.origin}/register?ref=${currentUser.username}`;

  const DEFAULT_SYNC_KEY = 'matreniksz-sync-2024';
  const [syncUrl, setSyncUrl] = useState('');
  const [syncKey, setSyncKey] = useState(() => localStorage.getItem('matreniksz_sync_key') || DEFAULT_SYNC_KEY);
  const [syncKeyVisible, setSyncKeyVisible] = useState(false);
  const [syncLoading, setSyncLoading] = useState<string | null>(null);

  const saveSyncKey = (val: string) => {
    setSyncKey(val);
    localStorage.setItem('matreniksz_sync_key', val);
  };

  const handleExport = async () => {
    setSyncLoading('export');
    try {
      const res = await fetch('/api/sync/export', { headers: { 'x-sync-key': syncKey } });
      if (!res.ok) throw new Error((await res.json()).error || 'Ошибка');
      const data = await res.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `matreniksz-users-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: `Экспортировано ${data.count} пользователей` });
    } catch (e: any) {
      toast({ title: 'Ошибка экспорта', description: e.message, variant: 'destructive' });
    } finally {
      setSyncLoading(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncLoading('import');
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const userList = Array.isArray(data) ? data : data.users;
      if (!Array.isArray(userList)) throw new Error('Неверный формат файла');
      const res = await fetch('/api/sync/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sync-key': syncKey },
        body: JSON.stringify({ users: userList }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Ошибка');
      const result = await res.json();
      toast({ title: `Импортировано ${result.imported} пользователей` });
    } catch (e: any) {
      toast({ title: 'Ошибка импорта', description: e.message, variant: 'destructive' });
    } finally {
      setSyncLoading(null);
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  const handlePullFrom = async () => {
    if (!syncUrl) return;
    setSyncLoading('pull');
    try {
      const res = await fetch('/api/sync/pull-from', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sync-key': syncKey },
        body: JSON.stringify({ sourceUrl: syncUrl, sourceSyncKey: syncKey }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Ошибка');
      const result = await res.json();
      toast({ title: `Получено ${result.imported} пользователей` });
    } catch (e: any) {
      toast({ title: 'Ошибка синхронизации', description: e.message, variant: 'destructive' });
    } finally {
      setSyncLoading(null);
    }
  };

  const handlePushTo = async () => {
    if (!syncUrl) return;
    setSyncLoading('push');
    try {
      const res = await fetch('/api/sync/push-to', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-sync-key': syncKey },
        body: JSON.stringify({ targetUrl: syncUrl, targetSyncKey: syncKey }),
      });
      if (!res.ok) throw new Error((await res.json()).error || 'Ошибка');
      const result = await res.json();
      toast({ title: `Отправлено ${result.pushed} пользователей` });
    } catch (e: any) {
      toast({ title: 'Ошибка синхронизации', description: e.message, variant: 'destructive' });
    } finally {
      setSyncLoading(null);
    }
  };

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      setReferralCopied(true);
      toast({ title: t('settings.link_copied') });
      setTimeout(() => setReferralCopied(false), 2000);
    } catch {
      toast({ title: t('error.title'), description: t('error.copy'), variant: 'destructive' });
    }
  };

  const profileMutation = useMutation({
    mutationFn: async (data: { displayName?: string; avatarUrl?: string; isPrivate?: boolean; phone?: string; phoneVisible?: boolean; hideOnlineStatus?: boolean; showLastSeen?: boolean }) => {
      const res = await apiRequest('PATCH', `/api/users/${currentUser.id}`, data);
      return res.json();
    },
    onSuccess: (updated) => {
      setCurrentUser(updated);
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      toast({ title: t('settings.saved') });
    },
    onError: () => {
      toast({ title: t('error.title'), description: t('error.update_profile'), variant: 'destructive' });
    },
  });

  const passwordMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest('PATCH', `/api/users/${currentUser.id}/password`, { currentPassword, newPassword });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setCurrentUser({ ...currentUser, passwordIsStrong: true });
      toast({ title: t('settings.password_changed') });
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const colorMutation = useMutation({
    mutationFn: async (color: string | null) => {
      const res = await apiRequest('POST', `/api/users/${currentUser.id}/purchase-name-color`, { color });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: (updated) => {
      setCurrentUser(updated);
      setSelectedColor(updated.nameColor ?? null);
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      toast({
        title: updated.nameColor ? t('settings.color_changed') : t('settings.color_reset'),
        description: updated.nameColor ? '-20 Матрёнок' : '',
      });
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const emojiMutation = useMutation({
    mutationFn: async (emoji: string | null) => {
      const res = await apiRequest('POST', `/api/users/${currentUser.id}/purchase-name-emoji`, { emoji });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t('error.generic'));
      }
      return res.json();
    },
    onSuccess: (updated) => {
      setCurrentUser(updated);
      setEmojiInput(updated.nameEmoji ?? '');
      queryClient.invalidateQueries({ queryKey: ['/api/users'] });
      toast({
        title: updated.nameEmoji ? t('settings.emoji_added') : t('settings.emoji_removed'),
        description: updated.nameEmoji ? '-5 Матрёнок' : '',
      });
    },
    onError: (err: Error) => {
      toast({ title: t('error.title'), description: err.message, variant: 'destructive' });
    },
  });

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: t('error.title'), description: t('error.file_too_large'), variant: 'destructive' });
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      setAvatarPreview(base64);
    } catch {
      toast({ title: t('error.title'), description: t('error.upload_photo'), variant: 'destructive' });
    }
  };

  const handleSaveProfile = () => {
    if (!displayName.trim()) return;
    const updateData: any = {
      displayName: displayName.trim(),
      isPrivate,
      phone: phone.trim() || null,
      phoneVisible,
      hideOnlineStatus,
      showLastSeen,
    };
    if (avatarPreview !== (currentUser.avatarUrl ?? null)) {
      updateData.avatarUrl = avatarPreview ?? undefined;
    }
    profileMutation.mutate(updateData);
  };

  const handleChangePassword = () => {
    if (!currentPassword || !newPassword) return;
    if (newPassword !== confirmPassword) {
      toast({ title: t('error.title'), description: t('error.passwords_mismatch'), variant: 'destructive' });
      return;
    }
    const passwordPolicyError = validatePasswordStrength(newPassword, [currentUser.username, currentUser.displayName]);
    if (passwordPolicyError) {
      toast({ title: t('error.title'), description: passwordPolicyError, variant: 'destructive' });
      return;
    }
    passwordMutation.mutate();
  };

  const handleApplyColor = () => { colorMutation.mutate(selectedColor); };
  const handleResetColor = () => { setSelectedColor(null); colorMutation.mutate(null); };
  const handleApplyEmoji = () => { emojiMutation.mutate(emojiInput.trim() || null); };
  const handleRemoveEmoji = () => { setEmojiInput(''); emojiMutation.mutate(null); };

  const hasProfileChanges =
    displayName.trim() !== currentUser.displayName ||
    isPrivate !== (currentUser.isPrivate ?? false) ||
    avatarPreview !== (currentUser.avatarUrl ?? null) ||
    phone.trim() !== ((currentUser as any).phone ?? '') ||
    phoneVisible !== ((currentUser as any).phoneVisible ?? false) ||
    hideOnlineStatus !== ((currentUser as any).hideOnlineStatus ?? false) ||
    showLastSeen !== ((currentUser as any).showLastSeen ?? true);

  const colorChanged = selectedColor !== (currentUser.nameColor ?? null);
  const balance = currentUser.matreonkaBalance ?? 0;
  const passwordIsStrong = currentUser.passwordIsStrong === true;

  return (
    <div className="w-full md:w-[360px] md:flex-shrink-0 h-full bg-card border-r border-card-border flex flex-col">
      <div className="border-b border-card-border px-4 py-3">
        <h2 className="font-semibold text-base text-foreground">{t('settings.title')}</h2>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 p-4 space-y-6">
        {/* Guest banner */}
        {isGuest && (
          <div className="flex items-start gap-3 rounded-md border border-border bg-muted/50 px-4 py-3">
            <Ghost className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-medium text-foreground">{t('settings.guest_mode_title')}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{t('settings.guest_mode_desc')}</div>
            </div>
          </div>
        )}

        {/* Avatar */}
        <div className="flex flex-col items-center gap-3 pt-2">
          <div className="relative">
            <UserAvatar
              userId={currentUser.id}
              displayName={currentUser.displayName}
              avatarUrl={avatarPreview}
              status={currentUser.status as any}
              size="lg"
            />
            {!isGuest && (
              <button
                className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-1.5 shadow-sm border-2 border-background"
                onClick={() => avatarInputRef.current?.click()}
                data-testid="button-change-avatar"
                type="button"
              >
                <Camera className="h-4 w-4" />
              </button>
            )}
          </div>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleAvatarChange}
            data-testid="input-avatar-file"
          />
          <div className="text-center">
            <div className="font-semibold">
              <UserDisplayName
                displayName={currentUser.displayName}
                nameColor={currentUser.nameColor}
                nameEmoji={currentUser.nameEmoji}
              />
            </div>
            <div className="text-sm text-muted-foreground">@{currentUser.username}</div>
          </div>
        </div>

        {/* Matreonka Balance */}
        <div className="flex items-center gap-3 bg-muted/40 rounded-md px-4 py-3">
          <Coins className="h-5 w-5 text-amber-500 flex-shrink-0" />
          <div>
            <div className="text-sm font-medium text-foreground">{t('settings.matreonka')}</div>
            <div className="text-xs text-muted-foreground">{t('settings.matreonka_subtitle')}</div>
          </div>
          <div className="ml-auto text-xl font-bold text-amber-500" data-testid="text-matreonka-balance">
            {balance}
          </div>
        </div>

        <Separator />

        {/* Language */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Globe className="h-4 w-4" />
            <span>{t('settings.language')}</span>
          </div>
          <p className="text-xs text-muted-foreground">{t('settings.language_hint')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant={lang === 'ru' ? 'default' : 'outline'} onClick={() => setLang('ru')} data-testid="button-lang-ru">{t('settings.lang_ru')}</Button>
            <Button size="sm" variant={lang === 'en' ? 'default' : 'outline'} onClick={() => setLang('en')} data-testid="button-lang-en">{t('settings.lang_en')}</Button>
            <Button size="sm" variant={lang === 'zh' ? 'default' : 'outline'} onClick={() => setLang('zh')} data-testid="button-lang-zh">{t('settings.lang_zh')}</Button>
            <Button size="sm" variant={lang === 'es' ? 'default' : 'outline'} onClick={() => setLang('es')} data-testid="button-lang-es">{t('settings.lang_es')}</Button>
          </div>
        </div>

        <Separator />

        {/* Profile settings */}
        {!isGuest && <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <User className="h-4 w-4" />
            <span>{t('settings.profile')}</span>
          </div>
          <div className="space-y-2">
            <Label htmlFor="setting-displayname" className="text-xs text-muted-foreground">{t('settings.display_name')}</Label>
            <Input
              id="setting-displayname"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder={t('settings.display_name')}
              data-testid="input-setting-displayname"
            />
          </div>

          {/* Phone number */}
          <div className="space-y-2">
            <Label htmlFor="setting-phone" className="text-xs text-muted-foreground">{t('settings.phone')}</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  id="setting-phone"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder={t('settings.phone_placeholder')}
                  className="pl-9"
                  data-testid="input-setting-phone"
                />
              </div>
            </div>
          </div>

          {/* Phone visibility */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium text-foreground">{t('settings.phone_visible')}</div>
                <div className="text-xs text-muted-foreground">{t('settings.phone_visible_hint')}</div>
              </div>
            </div>
            <Switch
              checked={phoneVisible}
              onCheckedChange={setPhoneVisible}
              data-testid="switch-phone-visible"
            />
          </div>

          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2">
              {isPrivate ? <EyeOff className="h-4 w-4 text-muted-foreground" /> : <Eye className="h-4 w-4 text-muted-foreground" />}
              <div>
                <div className="text-sm font-medium text-foreground">{t('settings.private')}</div>
                <div className="text-xs text-muted-foreground">{t('settings.private_hint')}</div>
              </div>
            </div>
            <Switch
              checked={isPrivate}
              onCheckedChange={setIsPrivate}
              data-testid="switch-private-account"
            />
          </div>

          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium text-foreground">{t('settings.hide_online')}</div>
                <div className="text-xs text-muted-foreground">{t('settings.hide_online_hint')}</div>
              </div>
            </div>
            <Switch
              checked={hideOnlineStatus}
              onCheckedChange={setHideOnlineStatus}
              data-testid="switch-hide-online-status"
            />
          </div>

          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" />
              <div>
                <div className="text-sm font-medium text-foreground">{t('settings.show_last_seen')}</div>
                <div className="text-xs text-muted-foreground">{t('settings.show_last_seen_hint')}</div>
              </div>
            </div>
            <Switch
              checked={showLastSeen}
              onCheckedChange={setShowLastSeen}
              data-testid="switch-show-last-seen"
            />
          </div>

          <Button
            size="sm"
            onClick={handleSaveProfile}
            disabled={profileMutation.isPending || !displayName.trim() || !hasProfileChanges}
            data-testid="button-save-profile"
            className="w-full"
          >
            <Save className="h-4 w-4 mr-2" />
            {profileMutation.isPending ? t('settings.saving') : t('settings.save')}
          </Button>
        </div>}

        {!isGuest && <Separator />}

        {/* Name Customization */}
        {!isGuest &&
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Palette className="h-4 w-4 text-violet-500" />
            <span>{t('settings.customization')}</span>
          </div>

          <div className="bg-muted/40 rounded-md px-4 py-3 text-center">
            <div className="text-xs text-muted-foreground mb-1">{t('settings.preview_label')}</div>
            <UserDisplayName
              displayName={currentUser.displayName}
              nameColor={selectedColor}
              nameEmoji={emojiInput.trim() || currentUser.nameEmoji}
              className="text-base font-semibold"
            />
          </div>

          {/* Color picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Palette className="h-3.5 w-3.5" />
                {t('settings.name_color')}
              </Label>
              <span className="text-xs text-amber-500 font-medium">{t('settings.color_cost')}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {NAME_COLORS.map(c => (
                <button
                  key={c.value}
                  type="button"
                  title={c.label}
                  onClick={() => setSelectedColor(c.value)}
                  data-testid={`button-color-${c.value.replace('#', '')}`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform ${
                    selectedColor === c.value ? 'border-foreground scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.value }}
                />
              ))}
              <button
                type="button"
                title="Reset"
                onClick={() => setSelectedColor(null)}
                data-testid="button-color-reset"
                className={`h-7 w-7 rounded-full border-2 bg-muted flex items-center justify-center transition-transform ${
                  selectedColor === null ? 'border-foreground scale-110' : 'border-transparent'
                }`}
              >
                <X className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handleApplyColor}
                disabled={colorMutation.isPending || !colorChanged || (!!selectedColor && balance < 20)}
                data-testid="button-apply-color"
                className="flex-1"
              >
                {colorMutation.isPending ? t('settings.applying') : selectedColor ? t('settings.buy_color') : t('settings.reset_color')}
              </Button>
              {currentUser.nameColor && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleResetColor}
                  disabled={colorMutation.isPending}
                  data-testid="button-reset-color"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
            {selectedColor && balance < 20 && (
              <p className="text-xs text-destructive">{t('settings.not_enough_color', { balance })}</p>
            )}
          </div>

          {/* Emoji picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground flex items-center gap-1">
                <Smile className="h-3.5 w-3.5" />
                {t('settings.name_emoji')}
              </Label>
              <span className="text-xs text-amber-500 font-medium">{t('settings.emoji_cost')}</span>
            </div>
            <div className="flex gap-2">
              <Input
                value={emojiInput}
                onChange={e => setEmojiInput(e.target.value)}
                placeholder={t('settings.emoji_placeholder')}
                maxLength={4}
                className="flex-1"
                data-testid="input-name-emoji"
              />
              <Button
                size="sm"
                onClick={handleApplyEmoji}
                disabled={emojiMutation.isPending || balance < 5}
                data-testid="button-apply-emoji"
              >
                {emojiMutation.isPending ? '...' : `−5`}
              </Button>
            </div>
            {currentUser.nameEmoji && (
              <Button
                size="sm"
                variant="ghost"
                onClick={handleRemoveEmoji}
                disabled={emojiMutation.isPending}
                data-testid="button-remove-emoji"
                className="w-full text-muted-foreground"
              >
                <X className="h-3.5 w-3.5 mr-1" />
                {t('settings.remove_emoji')}
              </Button>
            )}
            {balance < 5 && (
              <p className="text-xs text-destructive">{t('settings.not_enough_emoji', { balance })}</p>
            )}
          </div>
        </div>}

        {!isGuest && <Separator />}

        {/* Password */}
        {!isGuest &&
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <KeyRound className="h-4 w-4" />
            <span>{t('settings.password')}</span>
          </div>
          {passwordIsStrong ? (
            <div className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span className="text-xs">{t('settings.password_secure')}</span>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <div>
                <div className="text-sm font-medium">{t('settings.password_unsafe')}</div>
                <div className="text-xs mt-0.5">{t('settings.password_unsafe_hint')}</div>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <div>
              <Label htmlFor="setting-current-password" className="text-xs text-muted-foreground">{t('settings.current_password')}</Label>
              <Input
                id="setting-current-password"
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="••••••"
                data-testid="input-current-password"
              />
            </div>
            <div>
              <Label htmlFor="setting-new-password" className="text-xs text-muted-foreground">{t('settings.new_password')}</Label>
              <Input
                id="setting-new-password"
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="••••••"
                data-testid="input-new-password"
              />
              <p className="text-xs text-muted-foreground mt-1">{t('settings.password_requirements')}</p>
            </div>
            <div>
              <Label htmlFor="setting-confirm-password" className="text-xs text-muted-foreground">{t('settings.confirm_password')}</Label>
              <Input
                id="setting-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="••••••"
                data-testid="input-confirm-password"
              />
            </div>
          </div>
          <Button
            size="sm"
            onClick={handleChangePassword}
            disabled={passwordMutation.isPending || !currentPassword || !newPassword || !confirmPassword}
            data-testid="button-change-password"
            className="w-full"
          >
            {passwordMutation.isPending ? t('settings.saving') : t('settings.change_password')}
          </Button>
        </div>}

        {!isGuest && <Separator />}

        {/* Referral Link */}
        {!isGuest &&
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Gift className="h-4 w-4 text-amber-500" />
            <span>{t('settings.referral')}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {t('settings.referral_desc')} <span className="font-semibold text-amber-500">{t('settings.referral_reward')}</span> {t('settings.referral_after')}
          </p>
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-muted rounded-md px-3 py-2 flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
              <span className="text-xs text-muted-foreground truncate select-all" data-testid="text-referral-url">
                {referralUrl}
              </span>
            </div>
            <Button
              size="icon"
              variant="outline"
              onClick={handleCopyReferral}
              data-testid="button-copy-referral"
              title={t('settings.copy_link')}
            >
              {referralCopied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>}

        {!isGuest && <Separator />}

        {/* Sync Section */}
        {!isGuest &&
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <RefreshCw className="h-4 w-4 text-blue-500" />
            <span>Синхронизация аккаунтов</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Копируйте аккаунты между preview (dev) и production версиями приложения.
          </p>

          {/* Sync Key */}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Ключ синхронизации</Label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={syncKeyVisible ? 'text' : 'password'}
                  value={syncKey}
                  onChange={e => saveSyncKey(e.target.value)}
                  placeholder="ключ синхронизации"
                  className="pr-9 text-xs"
                  data-testid="input-sync-key"
                />
                <button
                  type="button"
                  onClick={() => setSyncKeyVisible(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {syncKeyVisible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">Одинаковый ключ нужен на обоих сайтах.</p>
          </div>

          {/* Export / Import file */}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleExport}
              disabled={syncLoading === 'export'}
              className="flex-1"
              data-testid="button-sync-export"
            >
              <Download className="h-3.5 w-3.5 mr-1.5" />
              {syncLoading === 'export' ? 'Экспорт...' : 'Скачать JSON'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => importFileRef.current?.click()}
              disabled={syncLoading === 'import'}
              className="flex-1"
              data-testid="button-sync-import"
            >
              <Upload className="h-3.5 w-3.5 mr-1.5" />
              {syncLoading === 'import' ? 'Импорт...' : 'Загрузить JSON'}
            </Button>
            <input
              ref={importFileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={handleImportFile}
              data-testid="input-sync-import-file"
            />
          </div>

          {/* URL sync */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground">URL другой версии</Label>
            <Input
              value={syncUrl}
              onChange={e => setSyncUrl(e.target.value)}
              placeholder="https://matrenikz-messenger--....replit.app"
              className="text-xs"
              data-testid="input-sync-url"
            />
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={handlePullFrom}
                disabled={!syncUrl || syncLoading === 'pull'}
                className="flex-1"
                data-testid="button-sync-pull"
              >
                <ArrowDownToLine className="h-3.5 w-3.5 mr-1.5" />
                {syncLoading === 'pull' ? 'Получение...' : 'Получить оттуда'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handlePushTo}
                disabled={!syncUrl || syncLoading === 'push'}
                className="flex-1"
                data-testid="button-sync-push"
              >
                <ArrowUpFromLine className="h-3.5 w-3.5 mr-1.5" />
                {syncLoading === 'push' ? 'Отправка...' : 'Отправить туда'}
              </Button>
            </div>
          </div>
        </div>}

        <Separator />

        {/* How to earn Matreonka */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Coins className="h-4 w-4 text-amber-500" />
            <span>{t('settings.how_to_earn')}</span>
          </div>
          <div className="space-y-1 text-xs text-muted-foreground">
            <div className="flex justify-between"><span>{t('settings.earn_register')}</span><span className="font-medium text-amber-500">+10</span></div>
            <div className="flex justify-between"><span>{t('settings.earn_login')}</span><span className="font-medium text-amber-500">+2</span></div>
            <div className="flex justify-between"><span>{t('settings.earn_message')}</span><span className="font-medium text-amber-500">+1</span></div>
            <div className="flex justify-between"><span>{t('settings.earn_call')}</span><span className="font-medium text-amber-500">+5</span></div>
            <div className="flex justify-between"><span>{t('settings.earn_group')}</span><span className="font-medium text-amber-500">+5</span></div>
            <div className="flex justify-between"><span>{t('settings.earn_avatar')}</span><span className="font-medium text-amber-500">+3</span></div>
          </div>
        </div>

        <div className="pb-4" />
      </div>
    </div>
  );
}
