interface Bridge {
  platform: string;
  readLocation(): Promise<{ lat?: number; lon?: number; accuracy?: number; error?: string }>;
  openLocationSettings(): Promise<void>;
  openWidget(): Promise<void>;
  closeWidget(): Promise<void>;
  widgetPinned(): Promise<boolean>;
  pinWidget(on: boolean): Promise<boolean>;
  onWidgetHover(f: (on: boolean) => void): void;
  quit(): Promise<void>;
}
interface Window { noctellia?: Bridge }
