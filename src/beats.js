// Beats: a step's animation script. Pure functions, no DOM.
//
// A step can have "beats": an ordered list of small actions that play over time on
// the step's screen. The explorer owns the clock. At any time t it folds the beats
// into one state and sends that state to the preview page, so a screen only has to
// render state; it never runs its own animation.
//
// Beat verbs (one per beat; any beat may also carry "label" and "ms"):
//   { "hold": 800 }                          wait 800 ms
//   { "tap": "save" }                        show a tap on the anchor named "save" (360 ms)
//   { "tap": { "x": 195, "y": 400 } }        tap a point (viewport pixels)
//   { "keyboard": true }                     slide the on-screen keyboard up (false: down) (280 ms)
//   { "type": "Buy milk", "into": "draft" }  type text into a state key, ms per character (default 40)
//   { "state": { "tab": "done" } }           merge into the state, instantly (nested objects merge)
//   { "tween": "progress", "from": 0, "to": 1, "ms": 400 }   animate a number in the state
//   { "stream": "answer", "text": "..." }    reveal text into a state key, ms per character (default 14)
//   { "screen": "Today" }                    change to another screen, instantly; the state carries over
//   { "screen": "Today", "state": { ... } }  change screen and start it from this state (replaces the state)
//
// A step starts on its own "screen". A screen beat lets one step span a screen change, so "tap Save,
// the sheet closes, the list shows the book" is one step. at(t).screen is the screen current at t.

export const VERBS = ["hold", "tap", "keyboard", "type", "state", "tween", "stream", "screen"];
const DUR = { tap: 360, keyboard: 280 };

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

export function verbOf(b) {
  const vs = VERBS.filter((v) => v in b);
  // A screen beat may carry "state": the state the new screen starts from.
  if (vs.includes("screen")) return vs.every((v) => v === "screen" || v === "state") ? "screen" : null;
  return vs.length === 1 ? vs[0] : null;
}

/** Screen names a step's beats change to, in order (repeats kept). */
export function beatScreens(beats) {
  return (Array.isArray(beats) ? beats : []).filter((b) => isObj(b) && verbOf(b) === "screen" && typeof b.screen === "string").map((b) => b.screen);
}

/** The screen current at each beat: a list as long as beats. startScreen is the step's own screen (or null). */
export function screenAtBeats(beats, startScreen = null) {
  let cur = startScreen;
  return (Array.isArray(beats) ? beats : []).map((b) => {
    if (isObj(b) && verbOf(b) === "screen" && typeof b.screen === "string") cur = b.screen;
    return cur;
  });
}

export function duration(b) {
  switch (verbOf(b)) {
    case "hold": return Math.max(0, +b.hold || 0);
    case "tap": return b.ms ?? DUR.tap;
    case "keyboard": return b.ms ?? DUR.keyboard;
    case "type": return String(b.type).length * (b.ms ?? 40);
    case "tween": return b.ms ?? 320;
    case "stream": return String(b.text ?? "").length * (b.ms ?? 14);
    default: return 0;
  }
}

export function labelOf(b) {
  if (b.label) return b.label;
  const short = (t, n = 24) => (t.length > n ? t.slice(0, n - 1) + "…" : t);
  switch (verbOf(b)) {
    case "hold": return `hold ${(b.hold / 1000).toFixed(1)} s`;
    case "tap": return typeof b.tap === "string" ? `tap ${b.tap}` : "tap";
    case "keyboard": return b.keyboard ? "keyboard up" : "keyboard down";
    case "type": return `type “${short(String(b.type))}”`;
    case "state": return `show ${Object.keys(b.state).join(", ")}`;
    case "tween": return `animate ${b.tween}`;
    case "stream": return `stream ${b.stream}`;
    case "screen": return `go to ${b.screen}`;
    default: return "unknown beat";
  }
}

/** Errors for a beats array (strings). */
export function checkBeats(beats) {
  const errs = [];
  if (!Array.isArray(beats)) return ["must be an array"];
  beats.forEach((b, i) => {
    if (!isObj(b)) return errs.push(`[${i}] must be an object`);
    const v = verbOf(b);
    if (!v) return errs.push(`[${i}] needs exactly one of ${VERBS.join(", ")}`);
    if (v === "hold" && !(b.hold >= 0)) errs.push(`[${i}].hold must be a number of ms`);
    if (v === "tap" && !(typeof b.tap === "string" || (isObj(b.tap) && typeof b.tap.x === "number" && typeof b.tap.y === "number"))) errs.push(`[${i}].tap must be an anchor name or {x, y}`);
    if (v === "keyboard" && typeof b.keyboard !== "boolean") errs.push(`[${i}].keyboard must be true or false`);
    if (v === "type" && typeof b.type !== "string") errs.push(`[${i}].type must be text`);
    if ((v === "state" || (v === "screen" && b.state !== undefined)) && !isObj(b.state)) errs.push(`[${i}].state must be an object`);
    if (v === "screen" && !(typeof b.screen === "string" && b.screen.length)) errs.push(`[${i}].screen must be a screen name`);
    if (v === "tween" && (typeof b.tween !== "string" || typeof b.to !== "number")) errs.push(`[${i}].tween needs a key and a numeric "to"`);
    if (v === "stream" && (typeof b.stream !== "string" || typeof b.text !== "string")) errs.push(`[${i}].stream needs a key and "text"`);
    if (b.ms !== undefined && !(b.ms >= 0)) errs.push(`[${i}].ms must be >= 0`);
  });
  return errs;
}

const getPath = (o, path) => path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, path, v) {
  const ks = path.split(".");
  let cur = o;
  for (const k of ks.slice(0, -1)) { if (!isObj(cur[k])) cur[k] = {}; cur = cur[k]; }
  cur[ks[ks.length - 1]] = v;
}
function merge(into, src) {
  for (const [k, v] of Object.entries(src)) {
    if (isObj(v) && isObj(into[k])) merge(into[k], v);
    else into[k] = clone(v);
  }
}

/**
 * Compile a step's beats into a timeline. baseScreen is the step's own screen name (or null):
 * at(t).screen is that until a screen beat changes it.
 */
export function compile(beats, baseState = {}, baseScreen = null) {
  const list = Array.isArray(beats) ? beats : [];
  let t = 0;
  const segments = list.map((b, i) => {
    const d = duration(b);
    const seg = { i, beat: b, verb: verbOf(b), label: labelOf(b), start: t, d };
    t += d;
    return seg;
  });
  const total = t;

  /** Frame at time ms: { state, screen (name or null), tap, keyboard (0..1), key (pressed key or ""), beat (index) }. */
  function at(ms) {
    const time = Math.max(0, Math.min(ms, total));
    let state = clone(baseState) || {}, screen = baseScreen || null;
    let tap = null, keyboard = 0, key = "", beat = segments.length ? 0 : -1;
    for (const s of segments) {
      if (time < s.start) break;
      beat = s.i;
      const p = s.d ? Math.min(1, (time - s.start) / s.d) : 1;
      const b = s.beat;
      switch (s.verb) {
        case "tap": if (p < 1) tap = { target: b.tap, p }; break;
        case "keyboard": keyboard = b.keyboard ? p : 1 - p; break;
        case "type": {
          const text = String(b.type), n = Math.round(text.length * p);
          setPath(state, b.into || "draft", text.slice(0, n));
          key = p < 1 && n > 0 ? text[n - 1].toLowerCase() : "";
          break;
        }
        case "state": merge(state, b.state); break;
        case "screen": screen = b.screen; if (isObj(b.state)) state = clone(b.state); break;
        case "tween": {
          const from = b.from ?? (typeof getPath(state, b.tween) === "number" ? getPath(state, b.tween) : 0);
          setPath(state, b.tween, from + (b.to - from) * p);
          break;
        }
        case "stream": {
          const text = String(b.text);
          setPath(state, b.stream, text.slice(0, Math.round(text.length * p)));
          break;
        }
      }
    }
    return { state, screen, tap, keyboard, key, beat };
  }

  /** Every screen the timeline shows, in order of first appearance. */
  const screens = [...new Set([baseScreen, ...beatScreens(list)].filter(Boolean))];
  return { segments, total, at, screens };
}
