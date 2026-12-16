export interface ScannedBleWatch {
  id: string;
  name: string;
  brand: string;
  rssi: string;
  battery: number;
}

class WebBleScannerService {
  async requestPermissions(): Promise<boolean> {
    return false;
  }

  startScan(
    _onDeviceFound: (device: ScannedBleWatch) => void,
    onError?: (error: Error) => void
  ): boolean {
    onError?.(new Error('Use the Web Bluetooth scanner in the Health screen.'));
    return false;
  }

  stopScan(): void {}

  async connectDevice(
    _deviceId: string,
    _onBatteryUpdate?: (battery: number) => void
  ): Promise<boolean> {
    return false;
  }
}

export const bleScanner = new WebBleScannerService();
