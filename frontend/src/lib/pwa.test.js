import { clearInstallPrompt, getInstallPrompt, subscribeToInstallPrompt } from "./pwa";

describe("install prompt handling", () => {
  afterEach(() => clearInstallPrompt());

  test("captures the browser's install prompt and notifies subscribers", () => {
    const listener = jest.fn();
    const unsubscribe = subscribeToInstallPrompt(listener);
    const event = new Event("beforeinstallprompt", { cancelable: true });

    window.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(getInstallPrompt()).toBe(event);
    expect(listener).toHaveBeenLastCalledWith(event);

    unsubscribe();
  });

  test("clears the saved prompt when the app is installed", () => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    window.dispatchEvent(event);

    window.dispatchEvent(new Event("appinstalled"));

    expect(getInstallPrompt()).toBeNull();
  });
});
