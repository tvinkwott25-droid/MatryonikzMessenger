import { MessageSquare, Users, Settings, Archive } from "lucide-react";
import { UserAvatar } from "./user-avatar";
import { Button } from "@/components/ui/button";
import type { User } from "@shared/schema";

interface SidebarProps {
  currentUser: User | null;
  activeView: 'chats' | 'contacts' | 'settings' | 'archived';
  onViewChange: (view: 'chats' | 'contacts' | 'settings' | 'archived') => void;
}

export function Sidebar({ currentUser, activeView, onViewChange }: SidebarProps) {
  const navItems = [
    { id: 'chats' as const, icon: MessageSquare, label: 'Чаты' },
    { id: 'contacts' as const, icon: Users, label: 'Контакты' },
    { id: 'archived' as const, icon: Archive, label: 'Архив' },
    { id: 'settings' as const, icon: Settings, label: 'Настройки' },
  ];

  return (
    <div className="w-[280px] h-screen bg-sidebar border-r border-sidebar-border flex flex-col">
      <div className="p-4 border-b border-sidebar-border">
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
              <div className="font-semibold text-sidebar-foreground truncate">
                {currentUser.displayName}
              </div>
              <div className="text-xs text-muted-foreground capitalize">
                {currentUser.status}
              </div>
            </div>
          </div>
        )}
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <Button
              key={item.id}
              variant={isActive ? "secondary" : "ghost"}
              className="w-full justify-start h-12 px-4 gap-3"
              onClick={() => onViewChange(item.id)}
              data-testid={`button-nav-${item.id}`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border">
        <div className="text-xs text-muted-foreground text-center">
          Матреникз v1.0
        </div>
      </div>
    </div>
  );
}
