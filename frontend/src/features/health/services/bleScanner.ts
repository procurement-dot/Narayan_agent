import { Platform, PermissionsAndroid } from 'react-native';
import { BleManager, Device } from 'react-native-ble-plx';

export interface ScannedBleWatch {
  id: string;
  name: string;
  brand: string;
  rssi: string;
  battery: number;
  rawDevice?: Device;
}

class BleScannerService {
  private manager: BleManager | null = null;
  private isScanning = false;
  private discoveredDevices = new Map<string, ScannedBleWatch>();

  constructor() {
    // Lazy initialization: avoid calling native BleManager on app import
  }

  private ensureManager(): BleManager | null {
    if (!this.manager && (Platform.OS === 'android' || Platform.OS === 'ios')) {
      try {
        this.manager = new BleManager();
      } catch (err) {
        console.warn('[BLE] Could not initialize BleManager:', err);
      }
    }
    return this.manager;
  }

  public async requestPermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;

    try {
      const apiLevel = Platform.Version;
      if (typeof apiLevel === 'number' && apiLevel >= 31) {
        const granted = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN,
          PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        return (
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN] === PermissionsAndroid.RESULTS.GRANTED &&
          granted[PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT] === PermissionsAndroid.RESULTS.GRANTED
        );
      } else {
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
      }
    } catch (err) {
      console.warn('[BLE] Error requesting Android permissions:', err);
      return false;
    }
  }

  public startScan(
    onDeviceFound: (device: ScannedBleWatch) => void,
    onError?: (error: any) => void
  ): boolean {
    const mgr = this.ensureManager();
    if (!mgr) {
      onError?.(new Error('Bluetooth manager not available on this platform.'));
      return false;
    }

    if (this.isScanning) {
      this.stopScan();
    }

    this.discoveredDevices.clear();
    this.isScanning = true;

    try {
      mgr.startDeviceScan(
        null, // Scan for all UUIDs to detect any nearby watch or band
        { allowDuplicates: false },
        (error, device) => {
          if (error) {
            console.warn('[BLE] Scan error:', error);
            this.isScanning = false;
            onError?.(error);
            return;
          }

          if (device) {
            const rawName = device.name || device.localName;
            // Only add devices that broadcast a name (or a recognizable BLE peripheral)
            if (rawName && rawName.trim().length > 0) {
              const name = rawName.trim();
              const rssiVal = device.rssi !== null && device.rssi !== undefined ? `${device.rssi} dBm` : '-50 dBm';

              let brand = 'Smartwatch';
              const lower = name.toLowerCase();
              if (lower.includes('garmin')) brand = 'Garmin';
              else if (lower.includes('boat')) brand = 'Boat';
              else if (lower.includes('noise')) brand = 'Noise';
              else if (lower.includes('polar')) brand = 'Polar';
              else if (lower.includes('fitbit')) brand = 'Fitbit';
              else if (lower.includes('apple') || lower.includes('watch')) brand = 'Apple';
              else if (lower.includes('samsung') || lower.includes('galaxy')) brand = 'Samsung';
              else if (lower.includes('amazfit')) brand = 'Amazfit';
              else if (lower.includes('fire') || lower.includes('boltt')) brand = 'Fire-Boltt';

              const watch: ScannedBleWatch = {
                id: device.id,
                name,
                brand,
                rssi: rssiVal,
                battery: 90,
                rawDevice: device,
              };

              if (!this.discoveredDevices.has(device.id)) {
                this.discoveredDevices.set(device.id, watch);
                onDeviceFound(watch);
              }
            }
          }
        }
      );

      // Auto-stop scanning after 20 seconds to preserve battery
      setTimeout(() => {
        this.stopScan();
      }, 20000);

      return true;
    } catch (err) {
      console.warn('[BLE] Failed to start scan:', err);
      this.isScanning = false;
      onError?.(err);
      return false;
    }
  }

  public stopScan() {
    if (this.manager && this.isScanning) {
      try {
        this.manager.stopDeviceScan();
      } catch (err) {
        console.warn('[BLE] Failed to stop scan:', err);
      }
    }
    this.isScanning = false;
  }

  public async connectDevice(
    deviceId: string,
    onBatteryUpdate?: (battery: number) => void
  ): Promise<boolean> {
    const mgr = this.ensureManager();
    if (!mgr) return false;

    this.stopScan();

    try {
      const connectedDevice = await mgr.connectToDevice(deviceId, { autoConnect: false });
      await connectedDevice.discoverAllServicesAndCharacteristics();

      // Attempt to read battery service (0x180F) if available
      try {
        const services = await connectedDevice.services();
        const batteryService = services.find((s) => s.uuid.toLowerCase().includes('180f'));
        if (batteryService) {
          const chars = await batteryService.characteristics();
          const batteryChar = chars.find((c) => c.uuid.toLowerCase().includes('2a19'));
          if (batteryChar) {
            const readVal = await batteryChar.read();
            if (readVal?.value) {
              const rawBytes = Buffer.from(readVal.value, 'base64');
              const level = rawBytes[0];
              if (typeof level === 'number' && !isNaN(level)) {
                onBatteryUpdate?.(level);
              }
            }
          }
        }
      } catch (battErr) {
        console.log('[BLE] Battery level read skipped:', battErr);
      }

      return true;
    } catch (err) {
      console.warn('[BLE] Connect failed:', err);
      return false;
    }
  }
}

export const bleScanner = new BleScannerService();
