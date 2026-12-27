import { registerPlugin } from '@capacitor/core';
import type { NearbyP2PPlugin } from './definitions';
export * from './definitions';
const NearbyP2P = registerPlugin<NearbyP2PPlugin>('NearbyP2P');
export { NearbyP2P };
