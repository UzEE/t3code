import { DEFAULT_CLIENT_SETTINGS, type ClientSettings } from "@t3tools/contracts/settings";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

function createLocalStorageStub(): Storage {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  };
}

function getTestWindow(): Window & typeof globalThis {
  const localStorage = createLocalStorageStub();
  const testWindow = {
    localStorage,
  } as Window & typeof globalThis;
  vi.stubGlobal("window", testWindow);
  vi.stubGlobal("localStorage", localStorage);
  return testWindow;
}

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("clientPersistenceStorage", () => {
  it.each(['{"wordWrap":'])(
    "does not treat malformed saved settings as absent: %s",
    async (value) => {
      const testWindow = getTestWindow();
      testWindow.localStorage.setItem("t3code:client-settings:v1", value);
      const { readBrowserClientSettings } = await import("./clientPersistenceStorage");

      expect(() => readBrowserClientSettings()).toThrow(
        expect.objectContaining({
          _tag: "LocalStorageOperationError",
          operation: "decode",
          storageKey: "t3code:client-settings:v1",
        }),
      );
      expect(testWindow.localStorage.getItem("t3code:client-settings:v1")).toBe(value);
    },
  );

  it("keeps the project rail off when the desktop app drops that setting", async () => {
    const testWindow = getTestWindow();
    let saved: ClientSettings | null = null;
    // threadPopoutStore, which localApi loads, listens on the window at import.
    testWindow.addEventListener = vi.fn();
    testWindow.desktopBridge = {
      getClientSettings: async () => saved,
      setClientSettings: async (settings: ClientSettings) => {
        // An official app saves without the key and reads the default back.
        saved = {
          ...settings,
          sidebarProjectRailEnabled: DEFAULT_CLIENT_SETTINGS.sidebarProjectRailEnabled,
        };
      },
    } as NonNullable<Window["desktopBridge"]>;
    const { createLocalApi } = await import("./localApi");
    const { persistence } = createLocalApi();

    await persistence.setClientSettings({
      ...DEFAULT_CLIENT_SETTINGS,
      sidebarProjectRailEnabled: false,
    });

    expect(await persistence.getClientSettings()).toMatchObject({
      sidebarProjectRailEnabled: false,
    });
  });
});
