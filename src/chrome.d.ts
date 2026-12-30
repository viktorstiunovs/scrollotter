// Only the MV3 APIs used by the panel and service worker. Untrusted payloads enter as unknown.
interface ExtensionStorage {
  get(keys: null | string | string[]): Promise<Record<string, unknown>>;
  set(data: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}
interface BrowserTab {
  id?: number;
  url?: string;
  pendingUrl?: string;
  windowId: number;
  active: boolean;
}
interface ScriptTarget { tabId: number; documentIds?: string[] }
interface NativePermission { permissions: ['nativeMessaging'] }
interface Window { chrome?: typeof chrome }
declare const chrome: {
  storage: {
    local: ExtensionStorage;
    session: ExtensionStorage;
    onChanged: { addListener(callback: (changes: Record<string, { newValue?: unknown }>, area: string) => void): void };
  };
  sidePanel: { setPanelBehavior(behavior: { openPanelOnActionClick: boolean }): Promise<void> };
  runtime: {
    sendMessage(message: string): Promise<unknown>;
    onMessage: { addListener(callback: (message: unknown, sender: { tab?: BrowserTab; documentId?: string }) => void): void };
    sendNativeMessage?: (host: string, message: object) => Promise<unknown>;
    getManifest(): { version: string };
  };
  permissions: {
    contains(permission: NativePermission): Promise<boolean>;
    request(permission: NativePermission): Promise<boolean>;
    remove(permission: NativePermission): Promise<boolean>;
  };
  windows: { getCurrent(): Promise<{ id?: number }> };
  tabs: {
    query(query: { active?: boolean; currentWindow?: boolean; url?: string }): Promise<BrowserTab[]>;
    create(options: { url: string }): Promise<BrowserTab>;
    update(tabId: number, options: { active?: boolean; url?: string }): Promise<BrowserTab>;
    onActivated: { addListener(callback: (info: { tabId: number; windowId: number }) => void): void };
    onUpdated: { addListener(callback: (id: number, changes: { url?: string; status?: string }, tab: BrowserTab) => void): void };
  };
  scripting: {
    executeScript<A extends unknown[], R>(options: {
      target: ScriptTarget; func: (...args: A) => R; args: A;
    }): Promise<{ documentId: string; result?: R }[]>;
  };
};
