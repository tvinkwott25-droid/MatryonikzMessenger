import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getInitials, getAvatarColor } from "@/lib/avatar-utils";

interface UserAvatarProps {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  status?: 'online' | 'offline' | 'away' | 'busy';
  className?: string;
}

export function UserAvatar({ 
  userId, 
  displayName, 
  avatarUrl, 
  size = 'md',
  status,
  className = ''
}: UserAvatarProps) {
  const sizeClasses = {
    sm: 'h-10 w-10',
    md: 'h-12 w-12',
    lg: 'h-[120px] w-[120px]'
  };

  const statusSizeClasses = {
    sm: 'h-3 w-3',
    md: 'h-3 w-3',
    lg: 'h-6 w-6'
  };

  const statusColors = {
    online: 'bg-status-online',
    offline: 'bg-status-offline',
    away: 'bg-status-away',
    busy: 'bg-status-busy'
  };

  return (
    <div className={`relative ${className}`}>
      <Avatar className={sizeClasses[size]}>
        <AvatarImage src={avatarUrl || undefined} alt={displayName} />
        <AvatarFallback 
          className="font-semibold text-white"
          style={{ backgroundColor: getAvatarColor(userId) }}
        >
          {getInitials(displayName)}
        </AvatarFallback>
      </Avatar>
      {status && status !== 'offline' && (
        <span 
          className={`absolute bottom-0 right-0 ${statusSizeClasses[size]} rounded-full border-2 border-background ${statusColors[status]}`}
        />
      )}
    </div>
  );
}
