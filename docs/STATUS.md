# Текущий статус Android/P2P порта

- React UI Matrenikz сохранён.
- Capacitor 6 и GitHub Actions Debug APK workflow присутствуют.
- Экран `/connect` содержит ручной WebRTC Offer/Answer, QR/текстовый обмен, ECDH P-256 + AES-256-GCM для payload, fingerprint verification gate и зашифрованную передачу файлов до 100 MiB.
- Добавлен нативный Android Capacitor bridge для Bluetooth Classic discovery и Wi-Fi Direct peer discovery/connect request.
- Bluetooth data transport и Wi-Fi Direct socket data transport ещё не реализованы.
- Основные чаты всё ещё зависят от существующих REST/WebSocket API; автономная миграция основного приложения не завершена.
- WebRTC, нативные разрешения и Gradle сборка не проверены на реальных Android устройствах в этой среде.

См. `docs/P2P-ARCHITECTURE.md` для точных границ реализации и ограничений.
