# Android project generation

Capacitor Android project is generated reproducibly by `npx cap add android` in GitHub Actions before `npx cap sync android`. The local plugin `plugins/capacitor-nearby-p2p` is discovered from the npm `file:` dependency and contributes its native Android module during sync.

The plugin currently provides Bluetooth Classic discovery and Wi-Fi Direct peer discovery / connection negotiation only. It does not yet provide Bluetooth socket or Wi-Fi Direct TCP message transport. See `../docs/P2P-ARCHITECTURE.md`.
