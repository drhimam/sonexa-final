let installPrompt = null;
const listeners = new Set();

const notifyListeners = () => {
  listeners.forEach((listener) => listener(installPrompt));
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    notifyListeners();
  });
}

export function getInstallPrompt() {
  return installPrompt;
}

export function subscribeToInstallPrompt(listener) {
  listeners.add(listener);
  listener(installPrompt);
  return () => listeners.delete(listener);
}

export function clearInstallPrompt() {
  installPrompt = null;
  notifyListeners();
}
