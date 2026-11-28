import { useEffect, useRef, useState } from "react";
import { api, wsUrl } from "./api";

export function useCeremony(cid) {
  const [ceremony, setRaw] = useState(null);
  const setCeremony = (c) => setRaw(c ? { ...c, _recv: Date.now() / 1000 } : c);
  const [error, setError] = useState(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    let ws;
    let closed = false;
    let retry = 0;
    let ping;
    let timer;

    api(`/api/ceremonies/${cid}`)
      .then((d) => setCeremony(d.ceremony))
      .catch((e) => setError(e));

    const connect = () => {
      ws = new WebSocket(wsUrl(`/ws/ceremonies/${cid}`));
      ws.onopen = () => {
        retry = 0;
        setLive(true);
        ping = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000);
      };
      ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.type === "state") setCeremony(msg.ceremony);
        if (msg.type === "error") setError(msg);
      };
      ws.onclose = () => {
        setLive(false);
        clearInterval(ping);
        if (!closed) {
          retry = Math.min(retry + 1, 5);
          timer = setTimeout(connect, 600 * retry);
        }
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      clearTimeout(timer);
      ws && ws.close();
    };
  }, [cid]);

  return { ceremony, setCeremony, error, live };
}

export function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() / 1000), interval);
    return () => clearInterval(t);
  }, [interval]);
  return now;
}

export function useAsync() {
  const [state, setState] = useState({ loading: false, error: null, data: null });
  const seq = useRef(0);
  const run = async (fn) => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      if (id === seq.current) setState({ loading: false, error: null, data });
      return data;
    } catch (error) {
      if (id === seq.current) setState((s) => ({ ...s, loading: false, error }));
      return null;
    }
  };
  return [state, run, setState];
}

export function formatTime(ts) {
  return new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function relTime(ts) {
  const d = Date.now() / 1000 - ts;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return formatTime(ts);
}

export function download(filename, text) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
