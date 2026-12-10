// Reading and evaluating expressions, and finding points on curves. Pure: no DOM, no state.
//
// parse("y = x^2 - 4") -> { ok: true, f } where f(x) is a number (NaN where the function is undefined),
//                      or { ok: false, error: "plain words", at } when the text cannot be read,
//                      or { ok: true, f: null } for an empty line.
// Grammar: + - * / ^ ( ), numbers, x, pi, e, and sin cos tan sqrt abs ln log exp. "y =" in front is optional.
// Multiplication may be implicit: 2x, 3(x + 1), x sin x, (x + 1)(x - 1).

const FUNCS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sqrt: Math.sqrt, abs: Math.abs,
  ln: Math.log, log: Math.log10, exp: Math.exp,
};
const CONSTS = { pi: Math.PI, e: Math.E };
const NAMES = [...Object.keys(FUNCS), ...Object.keys(CONSTS), "x"].sort((a, b) => b.length - a.length);

class ReadError extends Error {}

/** Split a run of letters into known names, longest first: "xsin" -> x, sin. */
function names(run, at) {
  const out = [];
  let i = 0;
  while (i < run.length) {
    const n = NAMES.find((k) => run.startsWith(k, i));
    if (!n) throw new ReadError(`Unknown name: ${run.slice(i)}`);
    out.push({ t: "name", v: n, at: at + i });
    i += n.length;
  }
  return out;
}

function tokens(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9.]/.test(c)) {
      const m = /^[0-9]*\.?[0-9]*/.exec(src.slice(i))[0];
      if (m === ".") throw new ReadError("A dot needs a number");
      out.push({ t: "num", v: parseFloat(m), at: i }); i += m.length; continue;
    }
    if (/[a-zA-Z]/.test(c)) {
      const m = /^[a-zA-Z]+/.exec(src.slice(i))[0];
      out.push(...names(m.toLowerCase(), i)); i += m.length; continue;
    }
    if ("+-*/^()".includes(c)) { out.push({ t: c, at: i }); i++; continue; }
    if (c === "×" || c === "·") { out.push({ t: "*", at: i }); i++; continue; }
    if (c === "−") { out.push({ t: "-", at: i }); i++; continue; }
    throw new ReadError(`This sign is not understood: ${c}`);
  }
  return out;
}

/** A token that can start a factor: implicit multiplication happens before it. */
const startsFactor = (t) => t && (t.t === "num" || t.t === "name" || t.t === "(");

function parser(ts) {
  let i = 0;
  const peek = () => ts[i];
  const end = (after) => new ReadError(`The expression ends too early: something is missing after ${after}`);
  function expr() {
    let left = term();
    while (peek() && (peek().t === "+" || peek().t === "-")) {
      const op = ts[i++].t;
      if (!peek()) throw end(op);
      const right = term();
      const l = left;
      left = op === "+" ? (x) => l(x) + right(x) : (x) => l(x) - right(x);
    }
    return left;
  }
  function term() {
    let left = unary();
    for (;;) {
      const t = peek();
      if (t && (t.t === "*" || t.t === "/")) {
        i++;
        if (!peek()) throw end(t.t);
        const right = unary();
        const l = left;
        left = t.t === "*" ? (x) => l(x) * right(x) : (x) => l(x) / right(x);
      } else if (startsFactor(t)) {
        const right = power();
        const l = left;
        left = (x) => l(x) * right(x);
      } else return left;
    }
  }
  function unary() {
    if (peek() && peek().t === "-") { i++; if (!peek()) throw end("-"); const u = unary(); return (x) => -u(x); }
    if (peek() && peek().t === "+") { i++; if (!peek()) throw end("+"); return unary(); }
    return power();
  }
  function power() {
    const base = atom();
    if (peek() && peek().t === "^") {
      i++;
      if (!peek()) throw end("^");
      const ex = unary();
      return (x) => Math.pow(base(x), ex(x));
    }
    return base;
  }
  function atom() {
    const t = ts[i++];
    if (!t) throw new ReadError("Something is missing");
    if (t.t === "num") return () => t.v;
    if (t.t === "(") {
      if (!peek()) throw new ReadError("A bracket is opened but not closed");
      const inner = expr();
      if (!peek() || peek().t !== ")") throw new ReadError("A bracket is opened but not closed");
      i++;
      return inner;
    }
    if (t.t === "name") {
      if (t.v === "x") return (x) => x;
      if (t.v in CONSTS) return () => CONSTS[t.v];
      const fn = FUNCS[t.v];
      if (!peek()) throw end(t.v);
      const arg = peek().t === "(" ? atom() : power();
      return (x) => fn(arg(x));
    }
    if (t.t === ")") throw new ReadError("A closing bracket has no opening one");
    throw new ReadError(`Something is missing before ${t.t}`);
  }
  return {
    run() {
      const f = expr();
      if (i < ts.length) throw new ReadError(ts[i].t === ")" ? "A closing bracket has no opening one" : `Something is missing before ${ts[i].t}`);
      return f;
    },
  };
}

/** Read a line. An empty line (or only "y =") is ok with f null. */
export function parse(text) {
  const body = String(text ?? "").replace(/^\s*y\s*=/, "").trim();
  if (!body) return { ok: true, f: null };
  try {
    const f = parser(tokens(body)).run();
    return { ok: true, f: (x) => { const y = f(x); return Number.isFinite(y) ? y : NaN; } };
  } catch (e) {
    if (e instanceof ReadError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Round for a label: at most 3 decimals, no trailing zeros, no "-0". */
export function round3(v) {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) || r === 0 ? "0" : String(r);
}

/** A number for a table cell: plain when it fits, else "1.2 × 10^12" (as text with a superscript in the view). */
export function cell(v) {
  if (!Number.isFinite(v)) return { text: "undefined" };
  if (v === 0) return { text: "0" };
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) {
    const p = Math.floor(Math.log10(a));
    const m = +(v / 10 ** p).toPrecision(4);
    return { text: String(m), power: p };
  }
  return { text: String(+v.toPrecision(6)) };
}

const bisect = (g, a, b) => {
  let ga = g(a);
  for (let k = 0; k < 60; k++) {
    const m = (a + b) / 2, gm = g(m);
    if (!Number.isFinite(gm)) return NaN;
    if ((ga < 0) === (gm < 0)) { a = m; ga = gm; } else b = m;
  }
  return (a + b) / 2;
};

/** Where g changes sign between lo and hi, where it is continuous (not across a gap such as 1/x at 0). */
function zeros(g, lo, hi, n = 1200) {
  const out = [];
  let px = lo, py = g(lo);
  for (let k = 1; k <= n; k++) {
    const x = lo + ((hi - lo) * k) / n, y = g(x);
    if (Number.isFinite(py) && Number.isFinite(y)) {
      if (y === 0) out.push(x);
      else if (py !== 0 && (py < 0) !== (y < 0)) {
        const z = bisect(g, px, x);
        if (Number.isFinite(z) && Math.abs(g(z)) < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) out.push(z);
      }
    }
    px = x; py = y;
  }
  return out;
}

/** Points worth snapping to on line f between lo and hi: roots, lowest and highest points, and crossings with others. */
export function features(f, others, lo, hi) {
  const out = [];
  for (const x of zeros(f, lo, hi)) out.push({ x, y: 0, kind: "root" });
  const h = (hi - lo) / 1e5;
  const slope = (x) => (f(x + h) - f(x - h)) / (2 * h);
  for (const x of zeros(slope, lo, hi)) { const y = f(x); if (Number.isFinite(y)) out.push({ x, y, kind: "extremum" }); }
  for (const g of others) for (const x of zeros((x) => f(x) - g(x), lo, hi)) out.push({ x, y: f(x), kind: "intersection" });
  return out.map((p) => ({ ...p, x: Math.abs(p.x) < 1e-9 ? 0 : p.x, y: Math.abs(p.y) < 1e-9 ? 0 : p.y }));
}
