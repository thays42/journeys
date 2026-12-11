// The explorer's one store: the product as GET /__product__ answers it, kept current by /__events__, and the actions
// that POST to serve (spec: "Editing and the queue", "Live updates"). In the built file it starts from embedded data
// and every action throws.
import { createContext, useContext, useEffect, useRef, useState } from "../vendor/preact-htm.js";

const RETRY_MS = 1000;

/**
 * createStore({ api, events, data, writable, base }). state: { data, connected, writable, served, error }.
 * writable is what the page may do now: false in the built file, and while the event stream is down.
 * store.base is the URL relative preview paths resolve against (the .journeys folder as served; the page by default).
 */
export function createStore({ api, events, data = null, writable = false, base } = {}) {
  const served = Boolean(api);
  const listeners = new Set();
  const store = { state: { data, connected: !served, writable: false, served, error: null } };
  store.base = new URL(base || ".", typeof location === "undefined" ? "http://localhost/" : location.href).href;
  let source = null, retry = null, stopped = false, loading = null, again = false;

  function set(patch) {
    const next = { ...store.state, ...patch };
    next.writable = Boolean(writable && served && next.connected && next.data);
    store.state = next;
    for (const fn of [...listeners]) fn(next);
  }

  store.subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

  /** Fetch the product again. Calls that arrive while one runs make one more fetch after it. */
  store.reload = async () => {
    if (!served) return store.state.data;
    if (loading) { again = true; return loading; }
    loading = (async () => {
      try {
        do {
          again = false;
          const res = await fetch(api, { cache: "no-store" });
          if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
          set({ data: await res.json(), error: null });
        } while (again);
      } catch (e) { set({ error: e.message }); }
      finally { loading = null; }
      return store.state.data;
    })();
    return loading;
  };

  function listen() {
    if (!events || stopped || typeof EventSource === "undefined") return;
    source = new EventSource(events);
    source.onopen = () => { set({ connected: true }); store.reload(); };
    source.addEventListener("change", () => store.reload());
    source.onerror = () => {
      // Our own retry, so a server that comes back on the same port is found within a second.
      source.close();
      source = null;
      set({ connected: false });
      clearTimeout(retry);
      if (!stopped) retry = setTimeout(listen, RETRY_MS);
    };
  }

  async function post(path, body) {
    if (!store.state.writable) throw new Error(served ? "Disconnected from serve; read-only until it is back" : "This page is read-only");
    let res;
    try {
      res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    } catch (e) { set({ connected: false }); throw e; }
    let out;
    try { out = await res.json(); } catch { out = { ok: false, error: `${res.status} ${res.statusText}` }; }
    out.status = res.status;
    // The answer waits for the page to hold the new model, so a second change right after starts from the saved value.
    await store.reload();
    return out;
  }

  store.edit = (edit) => post("/__edit__", { edit });
  store.decide = (d) => post("/__edit__", { decide: d });
  store.decideMany = (list) => post("/__edit__", { decideMany: list });
  store.review = (r) => post("/__edit__", { review: r });
  store.draft = (action, id, opts = {}) => post("/__draft__", { ...opts, action, id });
  store.undo = (historyId) => post("/__undo__", { history: historyId });
  store.request = (action, body = {}) => post("/__request__", { ...body, action });
  store.later = (key, sig) => post("/__later__", { key, sig });
  store.bringBack = (key) => post("/__later__", { key, back: true });
  store.seen = (body) => post("/__seen__", body);

  /** Stop listening (tests, unmount). */
  store.stop = () => { stopped = true; clearTimeout(retry); if (source) source.close(); };

  set({});
  if (served) { store.reload(); listen(); }
  return store;
}

export const StoreContext = createContext(null);

/** The store from the nearest provider; the component re-renders on every change. */
export function useStore() {
  const store = useContext(StoreContext);
  const [, tick] = useState(0);
  const drawn = useRef(null);
  drawn.current = store && store.state;
  useEffect(() => {
    if (!store) return;
    const off = store.subscribe(() => tick((n) => n + 1));
    // Effects run after paint: a change between the render and this subscription told no one. Draw it now.
    if (store.state !== drawn.current) tick((n) => n + 1);
    return off;
  }, [store]);
  return store;
}
