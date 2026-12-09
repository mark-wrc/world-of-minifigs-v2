// A salesman's invite link (/?ref=CODE). The code is kept in this browser
// until the person signs up (no expiry), so it still applies if they look
// around first. Opening another invite link replaces it.

const KEY = "wom_invite_ref";

export const getInviteRef = () => {
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
};

export const setInviteRef = (code) => {
  const clean = String(code || "").trim().toUpperCase().slice(0, 30);
  if (!clean) return;
  try {
    localStorage.setItem(KEY, clean);
  } catch {
    // Storage blocked (private window etc.): the link just won't be remembered.
  }
};

export const clearInviteRef = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
};
