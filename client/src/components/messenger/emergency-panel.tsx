import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Siren, MapPin, Clock } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";

const RUSSIAN_CITIES = [
  'Москва', 'Санкт-Петербург', 'Новосибирск', 'Екатеринбург', 'Казань',
  'Нижний Новгород', 'Челябинск', 'Самара', 'Омск', 'Ростов-на-Дону',
  'Уфа', 'Красноярск', 'Воронеж', 'Пермь', 'Волгоград', 'Краснодар',
  'Саратов', 'Тюмень', 'Тольятти', 'Ижевск', 'Барнаул', 'Ульяновск',
  'Иркутск', 'Хабаровск', 'Ярославль', 'Владивосток', 'Махачкала',
  'Томск', 'Оренбург', 'Кемерово', 'Новокузнецк', 'Рязань', 'Астрахань',
  'Набережные Челны', 'Пенза', 'Киров', 'Липецк', 'Чебоксары', 'Балашиха',
  'Тула', 'Курск', 'Sevastopol', 'Сочи', 'Ставрополь', 'Улан-Удэ',
];

interface EmergencyAlert {
  id: string;
  fromName: string;
  city: string;
  message: string;
  at: string;
}

interface EmergencyPanelProps {
  currentUserId: string;
  alerts: EmergencyAlert[];
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch { return iso; }
}

export function EmergencyPanel({ currentUserId, alerts }: EmergencyPanelProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [city, setCity] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    if (!city) { toast({ title: 'Выберите город', variant: 'destructive' }); return; }
    setSending(true);
    try {
      const res = await fetch('/api/emergency/alert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: currentUserId, city, message: message.trim() || 'SOS! Нужна помощь!' }),
      });
      if (res.ok) {
        toast({ title: 'Сигнал SOS отправлен', description: `Все пользователи в "${city}" получили оповещение` });
        setMessage('');
      } else {
        toast({ title: 'Ошибка отправки', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Ошибка сети', variant: 'destructive' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-background">
      <div className="p-4 border-b flex items-center gap-2">
        <Siren className="h-5 w-5 text-destructive" />
        <h2 className="font-semibold text-lg">Экстренные оповещения</h2>
        {alerts.length > 0 && (
          <Badge variant="destructive" className="ml-auto">{alerts.length}</Badge>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="border rounded-lg p-4 space-y-3 bg-card">
          <div className="flex items-center gap-2 text-sm font-medium text-destructive">
            <AlertTriangle className="h-4 w-4" />
            Отправить сигнал SOS
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-muted-foreground flex-shrink-0" />
              <Select value={city} onValueChange={setCity}>
                <SelectTrigger className="flex-1" data-testid="select-emergency-city">
                  <SelectValue placeholder="Выберите ваш город" />
                </SelectTrigger>
                <SelectContent>
                  {RUSSIAN_CITIES.map(c => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Опишите ситуацию (необязательно)..."
              className="resize-none text-sm"
              rows={2}
              data-testid="input-emergency-message"
            />
            <Button
              onClick={handleSend}
              disabled={!city || sending}
              variant="destructive"
              className="w-full"
              data-testid="button-send-sos"
            >
              <Siren className="h-4 w-4 mr-2" />
              {sending ? 'Отправка...' : 'Отправить SOS'}
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide px-1">
            Полученные оповещения
          </div>
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
              <Siren className="h-10 w-10 opacity-30" />
              <span className="text-sm">Нет активных оповещений</span>
            </div>
          ) : (
            alerts.map(alert => (
              <div key={alert.id} className="border rounded-md p-3 bg-destructive/5 border-destructive/20 space-y-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-destructive flex-shrink-0" />
                  <span className="text-sm font-semibold text-destructive">{alert.fromName}</span>
                  <Badge variant="outline" className="text-xs ml-1">
                    <MapPin className="h-2.5 w-2.5 mr-1" />
                    {alert.city}
                  </Badge>
                  <span className="text-xs text-muted-foreground ml-auto flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatTime(alert.at)}
                  </span>
                </div>
                <div className="text-sm bg-destructive/10 rounded px-2 py-1 ml-6">{alert.message}</div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
