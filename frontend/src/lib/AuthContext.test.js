import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { AuthProvider, useAuth } from "./AuthContext";
import { currentAccount } from "./auth";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: "/app/settings/storage" }),
}));
jest.mock("./auth", () => ({
  authRequest: jest.fn(),
  currentAccount: jest.fn(),
}));
jest.mock("./providerVault", () => ({
  deriveAccountPasswordRoot: jest.fn(),
}));

function StatusProbe() {
  const { status } = useAuth();
  return <div>{status}</div>;
}

test("focus refresh keeps the protected app mounted while checking the session", async () => {
  const container = document.createElement("div");
  const root = createRoot(container);
  const account = { user: { id: "account-1", email: "user@example.com" } };
  let finishRefresh;
  currentAccount.mockResolvedValueOnce(account);
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });

  try {
    await act(async () => {
      root.render(<AuthProvider><StatusProbe /></AuthProvider>);
    });
    expect(container.textContent).toBe("signed-in");

    currentAccount.mockImplementationOnce(() => new Promise((resolve) => { finishRefresh = resolve; }));
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });

    expect(container.textContent).toBe("signed-in");
    await act(async () => {
      finishRefresh(account);
      await Promise.resolve();
    });
  } finally {
    await act(async () => root.unmount());
  }
});
