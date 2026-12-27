interface UserDisplayNameProps {
  displayName: string;
  nameColor?: string | null;
  nameEmoji?: string | null;
  className?: string;
}

export function UserDisplayName({ displayName, nameColor, nameEmoji, className = '' }: UserDisplayNameProps) {
  return (
    <span
      className={className}
      style={nameColor ? { color: nameColor } : undefined}
      data-testid="text-user-display-name"
    >
      {nameEmoji && <span className="mr-1">{nameEmoji}</span>}
      {displayName}
    </span>
  );
}
