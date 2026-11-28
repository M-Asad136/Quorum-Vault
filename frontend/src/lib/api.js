export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function api(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["X-Ceremony-Token"] = token;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection.", "network", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.message || `Request failed (${res.status})`, data.code || "error", res.status);
  return data;
}

const read = (k) => {
  try {
    return JSON.parse(sessionStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    sessionStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage unavailable: tokens stay in memory only */
  }
};

const memory = {};
export const tokens = {
  participants(cid) {
    return read(`qv:p:${cid}`) || memory[`p:${cid}`] || {};
  },
  addParticipant(cid, seat, token) {
    const next = { ...tokens.participants(cid), [seat]: token };
    memory[`p:${cid}`] = next;
    write(`qv:p:${cid}`, next);
  },
  dealer(cid) {
    return read(`qv:d:${cid}`) || memory[`d:${cid}`] || null;
  },
  setDealer(cid, token) {
    memory[`d:${cid}`] = token;
    write(`qv:d:${cid}`, token);
  },
};

export function wsUrl(path) {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}${path}`;
}
