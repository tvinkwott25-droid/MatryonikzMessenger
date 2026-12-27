import { useEffect, useState } from "react";
import { Link, useRoute } from "wouter";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/messenger/user-avatar";
import { UserDisplayName } from "@/components/messenger/user-display-name";

interface AccountUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string | null;
  nameColor?: string | null;
  nameEmoji?: string | null;
  status?: string;
  lastSeen?: string | null;
}

export default function AccountPage() {
  const [, params] = useRoute("/account/:userId");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!params?.userId) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/users/${encodeURIComponent(params.userId)}`)
      .then(response => {
        if (!response.ok) throw new Error("not found");
        return response.json();
      })
      .then(data => {
        if (!cancelled) setUser(data);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [params?.userId]);

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm">
        <Button asChild variant="ghost" size="sm" className="mb-6 -ml-2">
          <Link href="/">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Назад к чатам
          </Link>
        </Button>

        {loading ? (
          <div className="text-center text-muted-foreground">Загрузка аккаунта…</div>
        ) : notFound || !user ? (
          <div className="text-center text-muted-foreground">Аккаунт не найден</div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <UserAvatar
              userId={user.id}
              displayName={user.displayName}
              avatarUrl={user.avatarUrl}
              size="lg"
            />
            <UserDisplayName
              displayName={user.displayName}
              nameColor={user.nameColor}
              nameEmoji={user.nameEmoji}
              className="mt-4 text-xl font-semibold"
            />
            <div className="mt-1 text-sm text-muted-foreground">@{user.username}</div>
            <div className="mt-4 text-xs text-muted-foreground">
              {user.status === "online" ? "В сети" : "Не в сети"}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}