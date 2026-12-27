import { MessageSquare, Users, Archive, Settings, LogOut, Coins, UserPlus, ShieldAlert, Siren } from "lucide-react";
import { UserAvatar } from "./messenger/user-avatar";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { useAuth, type AuthUser } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";

type ActiveView = 'chats' | 'contacts' | 'settings' | 'archived' | 'create-group' | 'admin' | 'emergency';

interface AppSidebarProps {
  currentUser: AuthUser | null;
  activeView: ActiveView;
  onViewChange: (view: ActiveView) => void;
}

export function AppSidebar({ currentUser, activeView, onViewChange }: AppSidebarProps) {
  const { logout } = useAuth();
  const { setOpenMobile } = useSidebar();
  const { t } = useLanguage();

  const isAdmin = currentUser?.username === 'molnia';

  const navItems = [
    { id: 'chats' as const, icon: MessageSquare, label: t('nav.chats') },
    { id: 'contacts' as const, icon: Users, label: t('nav.contacts') },
    { id: 'create-group' as const, icon: UserPlus, label: t('nav.create_group') },
    { id: 'archived' as const, icon: Archive, label: t('nav.archive') },
    { id: 'settings' as const, icon: Settings, label: t('nav.settings') },
    { id: 'emergency' as const, icon: Siren, label: t('nav.emergency') },
    ...(isAdmin ? [{ id: 'admin' as const, icon: ShieldAlert, label: t('nav.admin') }] : []),
  ];

  const handleViewChange = (view: ActiveView) => {
    onViewChange(view);
    setOpenMobile(false);
  };

  return (
    <Sidebar>
      <SidebarHeader className="p-4 border-b">
        {currentUser && (
          <div className="flex items-center gap-3">
            <UserAvatar
              userId={currentUser.id}
              displayName={currentUser.displayName}
              avatarUrl={currentUser.avatarUrl}
              status={currentUser.status as any}
              size="sm"
            />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-sidebar-foreground truncate" data-testid="text-current-user">
                {currentUser.displayName}
              </div>
              <div className="text-xs text-muted-foreground">
                @{currentUser.username}
              </div>
            </div>
          </div>
        )}
        {currentUser && (
          <div className="flex items-center gap-2 mt-3 bg-amber-50 dark:bg-amber-900/20 rounded-md px-3 py-1.5">
            <Coins className="h-4 w-4 text-amber-500 flex-shrink-0" />
            <span className="text-xs text-muted-foreground">{t('nav.matreonka_label')}</span>
            <span className="text-sm font-bold text-amber-500 ml-auto" data-testid="text-sidebar-matreonka">
              {currentUser.matreonkaBalance ?? 0}
            </span>
          </div>
        )}
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <SidebarMenuItem key={item.id}>
                    <SidebarMenuButton
                      isActive={isActive}
                      onClick={() => handleViewChange(item.id)}
                      data-testid={`button-nav-${item.id}`}
                    >
                      <Icon className="h-5 w-5" />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 border-t">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start gap-2 text-muted-foreground"
          onClick={logout}
          data-testid="button-logout"
        >
          <LogOut className="h-4 w-4" />
          <span>{t('nav.logout')}</span>
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
