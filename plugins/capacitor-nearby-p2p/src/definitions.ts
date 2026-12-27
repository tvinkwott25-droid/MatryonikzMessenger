export type NearbyDevice = {
  id: string;
  name: string;
  transport: 'bluetooth' | 'wifi-direct';
  address?: string;
  status?: string;
};
export type DiscoveryState = { transport: 'bluetooth' | 'wifi-direct'; state: string };
export interface NearbyP2PPlugin {
  requestNearbyPermissions(): Promise<{ granted: boolean; missing: string[] }>;
  requestBluetoothPermissions(): Promise<{ granted: boolean; missing: string[] }>;
  requestWifiPermissions(): Promise<{ granted: boolean; missing: string[] }>;
  startBluetoothDiscovery(): Promise<{ started: boolean }>;
  startWifiDirectDiscovery(): Promise<{ started: boolean }>;
  connectWifiDirect(options: { deviceAddress: string }): Promise<{ accepted: boolean }>;
  stopDiscovery(): Promise<void>;
  addListener(eventName: 'deviceFound', listener: (device: NearbyDevice) => void): Promise<import('@capacitor/core').PluginListenerHandle>;
  addListener(eventName: 'discoveryState', listener: (state: DiscoveryState) => void): Promise<import('@capacitor/core').PluginListenerHandle>;
  addListener(eventName: 'wifiConnection', listener: (state: { state: string; groupOwnerAddress?: string }) => void): Promise<import('@capacitor/core').PluginListenerHandle>;
}
