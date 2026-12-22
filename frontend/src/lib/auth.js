async function readResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The account service returned an invalid response.");
  }
  if (!response.ok) {
    const error = new Error(data.error || "The account request could not be completed.");
    error.code = data.code;
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function authRequest(action, payload = {}) {
  const response = await fetch(`/api/auth/${action}`, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
  });
  return readResponse(response);
}

export async function currentAccount() {
  const response = await fetch("/api/auth/me", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  return readResponse(response);
}

export async function providerVaultRequest(method, value) {
  const response = await fetch("/api/auth/provider-vault", {
    method,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...(value ? { "Content-Type": "application/json" } : {}) },
    ...(value ? { body: JSON.stringify(value) } : {}),
  });
  return readResponse(response);
}

export async function accountSettingsRequest(method, value) {
  const response = await fetch("/api/auth/settings", {
    method,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...(value ? { "Content-Type": "application/json" } : {}) },
    ...(value ? { body: JSON.stringify(value) } : {}),
  });
  return readResponse(response);
}
