import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.matrenikz.messenger', appName: 'Matrenikz Messenger', webDir: 'dist/public',
  bundledWebRuntime: false, android: { allowMixedContent: false, captureInput: true },
  plugins: { LocalNotifications: { smallIcon: 'ic_stat_icon_config_sample', iconColor: '#5b4bdb' } }
};
export default config;
