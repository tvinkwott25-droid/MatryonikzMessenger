export function getInitials(name: string): string {
  const parts = name.trim().split(' ');
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

const avatarColors = [
  'hsl(210, 85%, 45%)',
  'hsl(195, 75%, 38%)',
  'hsl(180, 65%, 40%)',
  'hsl(150, 55%, 38%)',
  'hsl(270, 65%, 45%)',
  'hsl(330, 75%, 45%)',
  'hsl(20, 85%, 45%)',
];

export function getAvatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % avatarColors.length;
  return avatarColors[index];
}

export function formatMessageTime(date: Date | string): string {
  const msgDate = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - msgDate.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Сейчас';
  if (diffMins < 60) return `${diffMins} мин`;
  if (diffHours < 24) return `${diffHours} ч`;
  if (diffDays < 7) return `${diffDays} д`;
  
  return msgDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export function formatFullTime(date: Date | string): string {
  const msgDate = typeof date === 'string' ? new Date(date) : date;
  return msgDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}
