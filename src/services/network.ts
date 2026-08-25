/**
 * Network helpers: WiFi IPv4 discovery + human-readable device name.
 */

import { Platform } from 'react-native';
import NetInfo, { NetInfoStateType } from '@react-native-community/netinfo';

/** Loose dotted-quad shape check — "looks like an IPv4". */
const IPV4_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/**
 * The device's IPv4 address on the current WiFi network, or null when not
 * on WiFi / no plausible IPv4 is reported / NetInfo fails.
 */
export async function getWifiIpAddress(): Promise<string | null> {
  try {
    const state = await NetInfo.fetch();
    if (state.type !== NetInfoStateType.wifi) {
      return null;
    }
    const ip = state.details.ipAddress;
    return ip !== null && IPV4_PATTERN.test(ip) ? ip : null;
  } catch (error) {
    console.warn('getWifiIpAddress: NetInfo.fetch failed', error);
    return null;
  }
}

/** Platform-based display name shown to the peer (QR payload / HELLO). */
export function getDeviceName(): string {
  return Platform.OS === 'ios' ? 'iPhone' : 'Android';
}
