import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation } from "wouter";
import { loginSchema, type LoginInput } from "@shared/schema";
import { useAuth } from "@/hooks/use-auth";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle } from "lucide-react";
import { useLanguage, type Lang } from "@/lib/i18n";
const logoNoBg = '/logo.png';

const LANG_LABELS: Record<Lang, string> = {
  ru: 'RU',
  en: 'EN',
  zh: '中文',
  es: 'ES',
};

export default function Login() {
  const { login, loginAsGuest, error, clearError } = useAuth();
  const [loginLoading, setLoginLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [, navigate] = useLocation();
  const { t, lang, setLang } = useLanguage();

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    clearError();
    setLoginLoading(true);
    const ok = await login(values.username, values.password);
    setLoginLoading(false);
    if (ok) navigate("/");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-2 mb-6">
          <img src={logoNoBg} alt="Логотип" className="w-10 h-10 object-contain rounded-md" />
          <h1 className="text-2xl font-bold tracking-tight">{t('app.name')}</h1>
        </div>

        {/* Language selector */}
        <div className="flex justify-center gap-1 mb-4">
          {(Object.keys(LANG_LABELS) as Lang[]).map((l) => (
            <Button
              key={l}
              variant={lang === l ? 'default' : 'outline'}
              size="sm"
              onClick={() => setLang(l)}
              data-testid={`button-lang-${l}`}
              className="min-w-[44px] text-xs"
            >
              {LANG_LABELS[l]}
            </Button>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-xl">{t('auth.login.title')}</CardTitle>
            <CardDescription>{t('auth.login.subtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="username"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('auth.login.username')}</FormLabel>
                      <FormControl>
                        <Input
                          data-testid="input-username"
                          placeholder="your_username"
                          autoComplete="username"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t('auth.login.password')}</FormLabel>
                      <FormControl>
                        <Input
                          data-testid="input-password"
                          type="password"
                          placeholder="••••••••"
                          autoComplete="current-password"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                  data-testid="button-login"
                  type="submit"
                  className="w-full"
                  disabled={loginLoading || guestLoading}
                >
                  {loginLoading ? t('auth.login.loading') : t('auth.login.submit')}
                </Button>
              </form>
            </Form>
          </CardContent>
          <CardFooter className="justify-center">
            <p className="text-sm text-muted-foreground">
              {t('auth.login.no_account')}{" "}
              <Link href="/register" className="text-primary font-medium hover:underline" data-testid="link-register">
                {t('auth.login.register_link')}
              </Link>
            </p>
          </CardFooter>
        </Card>

        <div className="mt-3 flex flex-col items-center gap-1">
          <Button
            variant="ghost"
            className="w-full"
            disabled={loginLoading || guestLoading}
            data-testid="button-login-guest"
            onClick={async () => {
              clearError();
              setGuestLoading(true);
              const ok = await loginAsGuest(lang);
              setGuestLoading(false);
              if (ok) navigate("/");
            }}
          >
            {guestLoading ? t('auth.login.guest_loading') : t('auth.login.guest')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('auth.login.guest_note')}</p>
        </div>

      </div>
    </div>
  );
}
