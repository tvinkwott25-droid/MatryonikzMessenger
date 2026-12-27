import { Moon, Sun, Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

type Theme = 'light' | 'dark' | 'blue';

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light');

  useEffect(() => {
    const saved = (localStorage.getItem('theme') as Theme) || 'light';
    applyTheme(saved);
    setTheme(saved);
  }, []);

  function applyTheme(t: Theme) {
    document.documentElement.classList.remove('dark', 'blue');
    if (t === 'dark') document.documentElement.classList.add('dark');
    if (t === 'blue') document.documentElement.classList.add('blue');
  }

  const cycleTheme = () => {
    const next: Theme = theme === 'light' ? 'dark' : theme === 'dark' ? 'blue' : 'light';
    setTheme(next);
    localStorage.setItem('theme', next);
    applyTheme(next);
  };

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={cycleTheme}
      title={theme === 'light' ? 'Светлая тема' : theme === 'dark' ? 'Тёмная тема' : 'Синяя тема'}
      data-testid="button-theme-toggle"
    >
      {theme === 'light' && <Sun className="h-5 w-5" />}
      {theme === 'dark' && <Moon className="h-5 w-5" />}
      {theme === 'blue' && <Waves className="h-5 w-5" />}
    </Button>
  );
}
