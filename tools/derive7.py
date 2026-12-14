#!/usr/bin/env python3
"""Reference implementation of the spec, revision 7 (derived data).

Usage: python3 derive7.py <dir>/.journeys [--uc <id>] [--verbose] [--json out.json]

Implements: defaults, stable step/extension ids, the scenario walk (instances,
chained transitions, omitted `from`), candidates per the revision-3 table,
status order (decision > handled > rule > open), unpredicted extensions,
unreached and uncaused computed from walked scenarios.

Also reads revision-1/2 files (numeric `at`/`rejoin`, `candidate(s)`,
`from: null`, stored `handled`/`rule` decisions are ignored), so older
models can be measured too.
"""
import json, sys, os, glob, fnmatch, re

# ---------------------------------------------------------------- loading

def load(root):
    proj = json.load(open(os.path.join(root, 'project.json')))
    ucs = [json.load(open(f)) for f in sorted(glob.glob(os.path.join(root, 'use-cases', '*.json')))]
    return proj, [u for u in ucs if isinstance(u, dict) and u.get('id')]

def norm_state(s):
    return 'none' if s is None else s

def obj_type(ref):
    return ref.split('#', 1)[0] if ref else ref

def causes(tr):
    c = tr.get('cause', 'actor')
    return set(c if isinstance(c, list) else [c])

class Model:
    def __init__(self, proj, ucs):
        self.p = proj
        self.ucs = {u['id']: u for u in ucs}
        self.personas = proj.get('personas', {}) or {}
        self.actors = proj.get('actors', {}) or {}
        self.screens = proj.get('screens', {}) or {}
        self.objects = proj.get('objects', {}) or {}
        self.conds = proj.get('conditions', {}) or {}
        self.rules = proj.get('rules', {}) or {}
        self.goals = proj.get('goals', {}) or {}
        self.surfaces = list((proj.get('surfaces') or {}).keys())
        self.pw_exts = proj.get('extensions', []) or []
        self.warn = []
        for u in ucs:
            self.apply_defaults(u)
        self.takers = {}
        for u in ucs:
            for st in [x for x in u.get('steps', []) if isinstance(x, dict)] + [x for e in u.get('extensions', []) or [] for x in (e.get('steps') or []) if isinstance(x, dict)]:
                for t in st.get('transitions', []) or []:
                    k = (obj_type(t.get('object')), norm_state(t.get('to')))
                    self.takers.setdefault(k, set()).add((st.get('actor') or '').split('#')[0])

    def kind(self, a):
        a = a.split('#', 1)[0] if isinstance(a, str) else a
        if a in (None, 'system'):
            return 'system'
        if a in self.personas:
            return 'persona'
        act = self.actors.get(a)
        return act.get('kind', 'system') if act else 'unknown'

    def default_state(self, sc):
        for k, v in ((self.screens.get(sc) or {}).get('states') or {}).items():
            if v.get('default'):
                return k
        return None

    def apply_defaults(self, u):
        only_persona = list(self.personas)[0] if len(self.personas) == 1 else None
        upers = u.get('personas') or self.goals.get(u.get('goal'), {}).get('personas') or ([only_persona] if only_persona else [])
        u['personas'] = upers
        def fill(steps, prefix, prev):
            pa, ps, psc = prev
            for i, st in enumerate(steps, 1):
                if not isinstance(st, dict):
                    continue
                st.setdefault('id', f'{prefix}{i}')
                if not st.get('actor'):
                    st['actor'] = pa or (upers[0] if upers else only_persona)
                if not st.get('screen') and not st.get('include'):
                    st['screen'] = psc
                if not st.get('surface'):
                    st['surface'] = (self.screens.get(st.get('screen')) or {}).get('surface') or (self.surfaces[0] if len(self.surfaces) == 1 else ps)
                pa, ps = st['actor'], st['surface']
                psc = (st.get('ends') or {}).get('screen') or st.get('screen')
            return pa, ps, psc
        fill(u.get('steps', []), 's', (None, None, None))
        for e in u.get('extensions', []) or []:
            loc = resolve_at(u, e.get('at'))
            prev = (None, None, None)
            if loc:
                c, i = loc
                arr = main_steps(u) if c == 'main' else ext_steps(c)
                if 0 <= i < len(arr):
                    a = arr[i]
                    prev = (a.get('actor'), a.get('surface'), a.get('screen') if e.get('mode') != 'after' else ((a.get('ends') or {}).get('screen') or a.get('screen')))
            fill(e.get('steps', []) or [], f'{e["id"]}.', prev)

# ---------------------------------------------------------------- steps and scenarios

def main_steps(u):
    return [s for s in u.get('steps', []) if isinstance(s, dict)]

def ext_steps(e):
    return [s for s in e.get('steps', []) or [] if isinstance(s, dict)]

def resolve_at(u, at):
    """Return (container, index) where container is 'main' or an extension dict."""
    main = main_steps(u)
    exts = {e['id']: e for e in u.get('extensions', []) or []}
    def find(ref):
        if isinstance(ref, int) or (isinstance(ref, str) and ref.isdigit()):
            i = int(ref) - 1
            return ('main', i) if 0 <= i < len(main) else None
        for i, s in enumerate(main):
            if s.get('id') == ref:
                return ('main', i)
        m = re.match(r'^(.+)\.(\d+)$', str(ref))
        if m and m.group(1) in exts:  # old style 2a.1
            i = int(m.group(2)) - 1
            return (exts[m.group(1)], i)
        for e in exts.values():
            for i, s in enumerate(ext_steps(e)):
                if s.get('id') == ref:
                    return (e, i)
        return None
    if at == '*':
        return ('main', 0)
    if isinstance(at, list):
        return find(at[0]) if at else None
    if isinstance(at, str) and '..' in at:
        return find(at.split('..')[0])
    if isinstance(at, str) and re.match(r'^\d+-\d+$', at):
        return find(int(at.split('-')[0]))
    return find(at)

def parent_of(u, e):
    loc = resolve_at(u, e.get('at'))
    return loc

def inside_of(u, loc, e):
    c, n = (loc[0] if loc else None), 0
    while c and c != 'main' and n < 16:
        if c.get('id') == e.get('id'):
            return True
        up = resolve_at(u, c.get('at'))
        c, n = (up[0] if up else None), n + 1
    return False

def tail(u, container, idx, depth=0):
    """Steps from container[idx] to the container's end, following its end."""
    if depth > 8:
        return []
    if container == 'main':
        return main_steps(u)[idx:]
    steps = ext_steps(container)[idx:]
    return steps + follow_end(u, container, depth + 1)

def follow_end(u, e, depth=0):
    end = e.get('end') or {}
    if 'rejoin' in end:
        r = end['rejoin']
        if r == 'retry':
            loc = resolve_at(u, e.get('at'))
            if not loc:
                return []
            c, i = loc
            return tail(u, c, i, depth)
        if r in ('resume', 'next'):
            loc = resolve_at(u, e.get('at'))
            if not loc:
                return []
            c, i = loc
            return tail(u, c, i + 1, depth)
        loc = resolve_at(u, r)
        if not loc or inside_of(u, loc, e):
            return []
        c, i = loc
        return tail(u, c, i, depth)
    return []

def prefix(u, e, depth=0):
    loc = resolve_at(u, e.get('at'))
    if not loc or depth > 8:
        return []
    c, i = loc
    cut = i + 1 if e.get('mode') in ('after', 'alter') else i
    if c == 'main':
        return main_steps(u)[:cut]
    return prefix(u, c, depth + 1) + ext_steps(c)[:cut]

def path_of(u, e):
    st0 = [{'_set': (e.get('start') or {}).get('objects')}] if (e.get('start') or {}).get('objects') else []
    return prefix(u, e) + st0 + ext_steps(e) + follow_end(u, e)

def scenarios(u, pw=()):
    """Main, one per extension (one per member of a list at), one per product-wide extension that applies."""
    out = [('main', main_steps(u))]
    for e in u.get('extensions', []) or []:
        if isinstance(e.get('at'), list):
            for mem in e['at']:
                out.append((f'{e["id"]}@{mem}', path_of(u, dict(e, at=mem))))
        else:
            out.append((e['id'], path_of(u, e)))
    for e in pw:
        out.append((f'*{e["id"]}', path_of(u, dict(e, at='*'))))
    return out

def pw_for(m, u):
    dec = {} if RAW else (u.get('decisions') or {})
    return [e for e in m.pw_exts if rule_applies(e, u, uc_surfaces(u)) and (dec.get(f'extension:{e["id"]}') or {}).get('decision') != 'not-applicable']

def screens_of(st, include_views=True):
    out = []
    if st.get('screen'):
        out.append((st['screen'], st.get('screenState')))
    en = st.get('ends') or {}
    if en.get('screen'):
        out.append((en['screen'], en.get('screenState')))
    if include_views:
        for v in st.get('views', []) or []:
            if v.get('screen'):
                out.append((v['screen'], v.get('screenState')))
    return out

def walk(m, u, steps, on_trans=None, depth=0):
    """Walk steps; return final states. on_trans(step, inst, from, to)."""
    state = {k: norm_state(v) for k, v in ((u.get('start') or {}).get('objects') or {}).items()}
    seen, replay = set(), False
    for st in steps:
        if st.get('id') is not None:
            replay = replay or st['id'] in seen
            seen.add(st['id'])
        if st.get('_set'):
            state.update({k: norm_state(v) for k, v in st['_set'].items()})
            continue
        if st.get('include') and depth < 4:
            inc = m.ucs.get(st['include'])
            if inc:
                isteps = main_steps(inc)
                ids = [s.get('id') for s in isteps]
                a = ids.index(st['from']) if st.get('from') in ids else 0
                b = ids.index(st['to']) + 1 if st.get('to') in ids else len(isteps)
                for s2 in isteps[a:b]:
                    for t in s2.get('transitions', []) or []:
                        inst = t.get('object')
                        f = norm_state(t['from']) if 'from' in t else state.get(inst)
                        if on_trans:
                            on_trans(st, inst, f, norm_state(t.get('to')))
                        state[inst] = norm_state(t.get('to'))
        for t in st.get('transitions', []) or []:
            inst = t.get('object')
            cur = state.get(inst)
            if 'from' in t:
                f = norm_state(t['from'])
                if f == '*':
                    f = cur
                elif cur is not None and cur != f and not (replay and f == 'none'):
                    m.warn.append(f'{u["id"]} {st.get("id")}: {inst} is {cur}, step says from {f}')
            else:
                f = cur
            to = norm_state(t.get('to'))
            if on_trans:
                on_trans(st, inst, f, to)
            state[inst] = to
    return state

# ---------------------------------------------------------------- candidates

def obj_trans_from(m, typ, c):
    obj = m.objects.get(typ) or {}
    finals = {k for k, v in (obj.get('states') or {}).items() if (v or {}).get('final')}
    out = []
    for tr in obj.get('transitions', []) or []:
        f = norm_state(tr.get('from'))
        if f == c or (f == '*' and c not in (None, 'none') and c not in finals and c not in (tr.get('except') or [])):
            out.append(tr)
    return out

def uc_surfaces(u):
    s = set()
    for st in main_steps(u):
        if st.get('surface'):
            s.add(st['surface'])
        en = st.get('ends') or {}
        if en.get('surface'):
            s.add(en['surface'])
    return s

def candidates(m, u):
    cands = {}
    def add(key, kind, anchor, q):
        if key not in cands:
            cands[key] = {'key': key, 'kind': kind, 'anchor': anchor, 'q': q}
    steps = main_steps(u)
    sids = [s.get('id') for s in steps]
    start = u.get('start') or {}
    start_objs = {k: norm_state(v) for k, v in (start.get('objects') or {}).items()}
    surfaces = uc_surfaces(u)

    # ---- object walk: other ways out, while held
    held = []  # (inst, state, anchor)
    taken_here = set()  # (inst, from, to)
    first_touch = {}
    first_trans = {}
    main_taken = []
    for inst, c in start_objs.items():
        if c != 'none':
            held.append((inst, c, None))
    def on_trans(st, inst, f, to):
        typ = obj_type(inst)
        sid = st.get('id')
        first_touch.setdefault(inst, sid)
        if f is not None and f == to:
            if 'actor' in set().union(*[causes(tr) for tr in obj_trans_from(m, typ, f) if norm_state(tr.get('to')) == f] or [set()]) and not st.get('include'):
                add(f'edit:{typ}', 'edit', sid, f'they change the {typ} again')
            return
        first_trans.setdefault(inst, to)
        taken_here.add((inst, f, to))
        if st.get('include'):
            return
        main_taken.append((inst, f, to, sid))
        if f is None:
            m.warn.append(f'{u["id"]} {sid}: state of {inst} unknown (set start.objects)')
            return
        is_mode = (m.objects.get(typ) or {}).get('mode')
        for tr in obj_trans_from(m, typ, f):
            if norm_state(tr.get('to')) == to and (causes(tr) & {'timer', 'external'}) and 'actor' in causes(tr):
                add(f'race:{typ}:{to}', 'race', sid, f'time or an outside system does it first: {typ} {f} -> {to}')
        for tr in obj_trans_from(m, typ, f):
            s = norm_state(tr.get('to'))
            if s == to or s == f:
                continue
            sf = tr.get('surfaces')
            if sf and not (set(sf) & surfaces):
                continue
            if is_mode and not (causes(tr) & {'timer', 'external', 'derived'}):
                continue
            add(f'object:{typ}:{f}>{s}', 'object', sid, f'other way out: {typ} {f} -> {s}')
        if to != 'none':
            held.append((inst, to, sid))
    for st in steps:
        for o in st.get('objects', []) or []:
            first_touch.setdefault(o, st.get('id'))
    walk(m, u, steps, on_trans)
    for inst, c, anchor in held:
        typ = obj_type(inst)
        for tr in obj_trans_from(m, typ, c):
            if norm_state(tr.get('to')) == c:
                if 'actor' in causes(tr) and not (m.objects.get(typ) or {}).get('mode'):
                    add(f'edit:{typ}', 'edit', anchor or first_touch.get(inst) or (sids[0] if sids else 'uc'), f'they change the {typ} again')
                continue
            if (anchor is not None or (m.objects.get(typ) or {}).get('mode')) and not (causes(tr) & {'timer', 'external', 'derived'}):
                others = m.takers.get((typ, norm_state(tr.get('to'))), set()) - set(u.get('personas') or []) - {'system', ''}
                if anchor is None or (m.objects.get(typ) or {}).get('mode') or not others:
                    continue
            sf = tr.get('surfaces')
            if sf and not (set(sf) & surfaces):
                continue
            s = norm_state(tr.get('to'))
            if s == c or (inst, c, s) in taken_here:
                continue
            if anchor is not None:
                add(f'object:{typ}:{c}>{s}', 'object', anchor, f'while held: {typ} {c} -> {s} ({"/".join(causes(tr))})')
            else:
                add(f'object:{typ}:{s}', 'object', first_touch.get(inst) or (sids[0] if sids else 'uc'), f'already moved: {typ} may be {s}, not {c}, at the start')
    # already there
    created = {i for i, f0, t0 in taken_here if f0 == 'none'}
    for inst, c in start_objs.items():
        typ = obj_type(inst)
        obj = m.objects.get(typ) or {}
        if obj.get('mode'):
            continue
        if c == 'none':
            if inst in created:
                continue
            for tr in obj.get('transitions', []) or []:
                if norm_state(tr.get('from')) == 'none' and norm_state(tr.get('to')) != 'none':
                    add(f'object:{typ}:{norm_state(tr.get("to"))}', 'object', first_touch.get(inst) or (sids[0] if sids else 'uc'), f'already exists: there may already be a {typ}')
            continue
        if any(norm_state(tr.get('from')) == 'none' and norm_state(tr.get('to')) == c for tr in obj.get('transitions', []) or []):
            add(f'object:{typ}:none', 'object', first_touch.get(inst) or (sids[0] if sids else 'uc'), f'there is none: no {typ} yet')
        typ = obj_type(inst)
        anchor = first_touch.get(inst) or (sids[0] if sids else 'uc')
        obj = m.objects.get(typ) or {}
        for tr in obj.get('transitions', []) or []:
            f0 = norm_state(tr.get('from'))
            if norm_state(tr.get('to')) == c and f0 not in ('*', 'none', c) and not obj.get('mode') and 'actor' not in causes(tr) and (causes(tr) & {'timer', 'external', 'derived'}):
                add(f'object:{typ}:{f0}', 'object', anchor, f'not yet: {typ} may still be {f0}, not {c}')
        if inst in first_trans and first_trans[inst] not in (c, 'none'):
            add(f'object:{typ}:{first_trans[inst]}', 'object', anchor, f'already there: already {first_trans[inst]}')

    # ---- take it back: a reverse transition exists for one the main path takes
    for i, (inst, f, to, sid) in enumerate(main_taken):
        if f is None or f == to or to == 'none':
            continue
        typ = obj_type(inst)
        if (m.objects.get(typ) or {}).get('mode'):
            continue
        later = {(a, b, c) for a, b, c, _ in main_taken[i + 1:]}
        for tr in obj_trans_from(m, typ, to):
            if norm_state(tr.get('to')) == f and 'actor' in causes(tr) and (inst, to, f) not in later and f'object:{typ}:{to}>{f}' not in cands and f'object:{typ}:{f}' not in cands:
                add(f'reverse:{typ}:{to}>{f}', 'reverse', sid, f'they take it back: {typ} {to} -> {f}')
    end_states = walk(m, u, steps)
    for inst, c in end_states.items():
        typ = obj_type(inst)
        if c in (None, 'none') or (m.objects.get(typ) or {}).get('mode'):
            continue
        if not any(i2 == inst for i2, _, _, _ in main_taken):
            continue
        for tr in obj_trans_from(m, typ, c):
            s2 = norm_state(tr.get('to'))
            if 'actor' in causes(tr) and s2 != c and f'object:{typ}:{c}>{s2}' not in cands and f'object:{typ}:{s2}' not in cands:
                add(f'after:{typ}:{s2}', 'after', sids[-1] if sids else 'uc', f'afterwards they change it: {typ} {c} -> {s2}')

    # ---- conditions, values
    assumed = start.get('conditions') or []
    assumed_vals = assumed if isinstance(assumed, dict) else {}
    assumed_set = set(assumed if isinstance(assumed, list) else assumed.keys())
    touched_objs = {obj_type(o) for st in steps for o in (st.get('objects', []) or []) + [t.get('object') for t in st.get('transitions', []) or []]} | {obj_type(o) for o in start_objs}
    changed_objs = {obj_type(t.get('object')) for st in steps for t in st.get('transitions', []) or []}
    shown_scr = {sc for st in steps for sc, _ in screens_of(st, False)}
    actors_used = {st.get('actor') for st in steps} | {a for st in steps for a in st.get('uses', []) or []}
    for c, cd in m.conds.items():
        sf, conc = cd.get('surfaces'), cd.get('concerns')
        if not sf and not conc and not cd.get('everywhere'):
            continue
        if sf and not (set(sf) & surfaces):
            continue
        if COND_ONCE and cd.get('ask') != 'per-use-case':
            continue
        anchor = 'uc'
        if conc:
            hit = False
            for x in conc:
                k, _, n = x.partition(':')
                if (k == 'object' and n in changed_objs) or (k == 'screen' and n in shown_scr) or \
                   (k == 'actor' and n in actors_used) or (k == 'group' and (u.get('group') == n or u['id'].startswith(f'uc-{n}-'))):
                    hit = True
            if not hit:
                continue
        if sf:
            for st in steps:
                if st.get('surface') in sf:
                    anchor = st.get('id'); break
        vals = cd.get('values')
        if vals:
            base = assumed_vals.get(c, vals[0])
            for v in vals:
                if v != base:
                    add(f'condition:{c}={v}', 'condition', anchor, cd.get('label', c) + f' = {v}')
        elif c not in assumed_set:
            add(f'condition:{c}', 'condition', anchor, cd.get('label', c))
    for name, vals in (u.get('variants') or {}).items():
        for v in vals[1:]:
            add(f'variant:{name}:{v}', 'variant', 'uc', f'{name} = {v}')

    # ---- actor-driven
    gp = set(m.goals.get(u.get('goal'), {}).get('personas', []) or []) | set(u.get('personas', []) or [])
    prev = None
    prev_viewer = None
    last_party = None
    asked_once = set()
    for st in steps:
        sid = st.get('id')
        if st.get('include'):
            prev = st; continue
        a = st.get('actor'); k = m.kind(a)
        viewer = a if k == 'persona' else (st.get('viewer') or prev_viewer)
        if k == 'persona' and prev is not None:
            pa = prev.get('actor')
            if pa != a and last_party is not None and last_party != a:
                add(f'silent:{a}@{sid}', 'silent', sid, f'{a} never acts, or acts late')
        if k == 'agent' and not (prev is not None and prev.get('actor') == a):
            add(f'agent:{a}@{sid}', 'agent', sid, f'{a} refuses, is wrong, partial, or silent')
        def ext_key(x):
            if (m.actors.get(x) or {}).get('askOnce'):
                if x in asked_once:
                    return
                asked_once.add(x)
                add(f'external:{x}', 'external', sid, f'{x} slow, fails or disagrees (asked once)')
            else:
                add(f'external:{x}@{sid}', 'external', sid, f'{x} slow, fails or disagrees')
        if k == 'external':
            ext_key(a)
        for x in st.get('uses', []) or []:
            xk = m.kind(x)
            if xk == 'external':
                ext_key(x)
            elif xk == 'agent':
                add(f'agent:{x}@{sid}', 'agent', sid, f'{x} refuses, is wrong, partial, or silent')
        req = st.get('requires')
        if req:
            scr_req = (m.screens.get(st.get('screen')) or {}).get('requires')
            if scr_req != req and any(req not in (m.personas.get(p, {}).get('roles') or []) for p in gp if p in m.personas):
                add(f'permission:{req}@{sid}', 'permission', sid, f'someone without {req}')
        scr = m.screens.get(st.get('screen')) or {}
        ext_run = scr.get('external') and prev is not None and prev.get('screen') == st.get('screen')
        if k == 'persona' and (st.get('optional') or (scr.get('external') and not ext_run) or scr.get('kind') in ('confirm', 'prompt', 'sign-in')):
            add(f'backout@{sid}', 'backout', sid, 'they back out or skip')
        for lim in st.get('checks', []) or []:
            add(f'limit:{lim}@{sid}', 'limit', sid, f'{(m.p.get("limits") or {}).get(lim, {}).get("label", lim)} is reached')
        for f in st.get('inputs', []) or []:
            add(f'input:{f}@{sid}', 'input', sid, f'{f} empty, out of range or malformed')
        prev = st
        prev_viewer = viewer
        if k != 'system':
            last_party = a

    # ---- product-wide extensions

    # ---- screens (after the rest, for folding)
    main_shown = set()
    for st in steps:
        for sc, ss in screens_of(st, False):
            main_shown.add((sc, ss or m.default_state(sc)))
    for st in steps:
        for sc, ss in screens_of(st, False):
            scr = m.screens.get(sc)
            if not scr or scr.get('external'):
                continue
            for k, v in (scr.get('states') or {}).items():
                v = v or {}
                if v.get('default') or v.get('ask') is False or (sc, k) in main_shown:
                    continue
                w = v.get('when')
                if w:
                    k2, _, rest = w.partition(':')
                    if k2 == 'object' and rest.split(':')[0] in touched_objs:
                        add(w, 'object', st.get('id'), f'{sc} shows {k}')
                    continue
                if not PER_SCREEN:
                    add(f'screen:{sc}:{k}', 'screen', st.get('id'), f'{sc} shows {k}')
    return cands

def rule_applies(r, u, surfaces):
    ap = r.get('appliesTo')
    if not ap:
        return True
    if 'useCases' in ap and u['id'] not in ap['useCases']:
        return False
    if 'notUseCases' in ap and u['id'] in ap['notUseCases']:
        return False
    if 'groups' in ap and not (u.get('group') in ap['groups'] or any(u['id'].startswith(f'uc-{g}-') for g in ap['groups'])):
        return False
    if 'goals' in ap and u.get('goal') not in ap['goals']:
        return False
    if 'surfaces' in ap and not (set(ap['surfaces']) & surfaces):
        return False
    return True

def rule_matches(r, key):
    d = r.get('decides')
    pats = d if isinstance(d, list) else [d]
    # A rule that names an object state (object:<t>:<s>) decides that state however it is reached: every move into it too.
    pats = [x for p in pats for x in ([p, re.sub(r'^(object:[^:]+:)([^:>*]+)$', r'\1*>\2', p)] if p and re.match(r'^object:[^:]+:[^:>*]+$', p) else [p])]
    return any(p and fnmatch.fnmatchcase(key, p) for p in pats)

def keys_in(answers, cands):
    """Candidate keys an answer set closes: exact keys, and object:<t>:*><to> for every move into <to>."""
    out = set()
    for k in cands:
        mm = re.match(r'^object:([^:]+):([^:>]+)>([^:>]+)$', k)
        if k in answers or (mm and f'object:{mm.group(1)}:*>{mm.group(3)}' in answers):
            out.add(k)
    return out

def ext_answers(m, u, e):
    keys = set()
    for k in ('answers', 'candidates', 'candidate'):
        v = e.get(k)
        if isinstance(v, str):
            v = [v]
        keys |= set(v or [])
    if e.get('on'):
        keys.add(e['on'])
    for o, sv in ((e.get('start') or {}).get('objects') or {}).items():
        keys.add(f'object:{obj_type(o)}:{norm_state(sv)}')
        keys.add(f'object:{obj_type(o)}:*>{norm_state(sv)}')
        keys.add(f'after:{obj_type(o)}:{norm_state(sv)}')
    sc_ = (e.get('start') or {}).get('conditions') or []
    for c in (sc_.items() if isinstance(sc_, dict) else [(x, None) for x in sc_]):
        keys.add(f'condition:{c[0]}' + (f'={c[1]}' if c[1] not in (None, True) else ''))
    return keys

def shown_keys(m, u, e):
    """Keys the first step shows: suggestions only, never counted."""
    keys = set()
    es = ext_steps(e)
    fs = es[:1]
    if es and (m.screens.get((es[0].get('ends') or {}).get('screen') or es[0].get('screen')) or {}).get('kind') in ('confirm', 'prompt'):
        fs = es[:2]
    own = set()
    if u is not None:
        for ms in main_steps(u):
            for t in ms.get('transitions', []) or []:
                own.add((obj_type(t.get('object')), norm_state(t.get('to'))))
    for i, st in enumerate(fs):
        for t in st.get('transitions', []) or []:
            if i > 0 and (obj_type(t.get('object')), norm_state(t.get('to'))) in own:
                continue
            keys.add(f'object:{obj_type(t.get("object"))}:{norm_state(t.get("to"))}')
            keys.add(f'object:{obj_type(t.get("object"))}:*>{norm_state(t.get("to"))}')
            keys.add(f'after:{obj_type(t.get("object"))}:{norm_state(t.get("to"))}')
            if norm_state(t.get('from')) == norm_state(t.get('to')):
                keys.add(f'edit:{obj_type(t.get("object"))}')
            if 'from' in t:
                keys.add(f'reverse:{obj_type(t.get("object"))}:{norm_state(t.get("from"))}>{norm_state(t.get("to"))}')
        so = screens_of(st, False)
        for sc, ss in so:
            if ss:
                keys.add(f'screen:{sc}:{ss}')
                w = (((m.screens.get(sc) or {}).get('states') or {}).get(ss) or {}).get('when')
                if w:
                    keys.add(w)
                    mw = re.match(r'^object:([^:]+):([^:>]+)$', w)
                    if mw:
                        keys.add(f'object:{mw.group(1)}:*>{mw.group(2)}')
    return keys

def status(m, u, cands):
    dec = {} if RAW else (u.get('decisions', {}) or {})
    surfaces = uc_surfaces(u)
    handled = {}
    unpredicted = []
    for e in pw_for(m, u):
        if True:
            for k in keys_in(ext_answers(m, u, e), cands):
                handled.setdefault(k, []).append(e['id'])
    STEPK = ('silent:', 'external:', 'agent:', 'input:', 'backout@', 'permission:', 'limit:', 'race:')
    for e in u.get('extensions', []) or []:
        ks = keys_in(ext_answers(m, u, e), cands)
        shown = shown_keys(m, u, e)
        sug = keys_in(shown, cands) - ks
        if not ks:
            ats = e.get('at') if isinstance(e.get('at'), list) else [e.get('at')]
            sug |= {k for k, c in cands.items() if k.startswith(STEPK) and c.get('anchor') in ats}
        if sug:
            e['_linked'] = sorted(sug)
        for k in ks:
            handled.setdefault(k, []).append(e['id'])
        for k in set([e['answers']] if isinstance(e.get('answers'), str) else (e.get('answers') or [])) - set(cands) - m.cq_keys - m.sq_keys:
            m.warn.append(f'{u["id"]} {e.get("id")}: answers {k}, which is not asked here')
        if not ks and ((ext_answers(m, u, e) | shown) & m.cq_keys):
            continue
        if not ks:
            unpredicted.append(e)
            if (ext_answers(m, u, e) | shown) & m.sq_keys:
                e['_screen_only'] = True
    for k, c in cands.items():
        d = dec.get(k)
        if d and d.get('decision') in ('not-applicable', 'elsewhere', 'open'):
            c['status'] = d['decision']
            c['by'] = d.get('by'); c['reviewed'] = d.get('reviewed', d.get('confirmed', True))
            if d['decision'] == 'open':
                c['status'] = 'open'
            continue
        if k in handled:
            c['status'] = 'handled'; c['ext'] = handled[k]; continue
        hit = [] if RAW else [rid for rid, r in m.rules.items() if rule_matches(r, k) and rule_applies(r, u, surfaces)]
        if hit:
            c['status'] = 'rule'; c['rule'] = hit[0]; continue
        c['status'] = 'open'
    stale = [k for k in dec if k not in cands and not k.startswith('extension:')]
    return unpredicted, stale

# ---------------------------------------------------------------- reach

def reach(m):
    shown, taken = set(), set()
    for u in m.ucs.values():
        for sid, steps in scenarios(u, pw_for(m, u)):
            for st in steps:
                for sc, ss in screens_of(st, True):
                    shown.add((sc, ss or m.default_state(sc)))
            def on_trans(st, inst, f, to):
                taken.add((obj_type(inst), f, to))
            walk(m, u, steps, on_trans)
    for e in m.pw_exts:
        for st in ext_steps(e):
            for sc, ss in screens_of(st, True):
                shown.add((sc, ss or m.default_state(sc)))
    unreached = []
    for sc, scr in m.screens.items():
        if scr.get('external'):
            continue
        for k, v in (scr.get('states') or {}).items():
            if (sc, k) not in shown and (v or {}).get('ask') is not False:
                unreached.append(f'{sc}:{k}')
    uncaused, never = [], []
    for o, obj in m.objects.items():
        for tr in obj.get('transitions', []) or []:
            f, to = norm_state(tr.get('from')), norm_state(tr.get('to'))
            if causes(tr) & {'timer', 'external', 'derived'}:
                continue
            ok = any(oo == o and tt == to and (ff == f or (f == '*' and ff not in (None, 'none'))) for oo, ff, tt in taken)
            if not ok:
                uncaused.append(f'{o}:{f}>{to}')
    return unreached, uncaused

# ---------------------------------------------------------------- main

def screen_questions(m):
    main_shown, ext_shown, used = set(), set(), set()
    for u in m.ucs.values():
        for st in main_steps(u):
            for sc, ss in screens_of(st, True):
                main_shown.add((sc, ss or m.default_state(sc))); used.add(sc)
        for e in u.get('extensions', []) or []:
            for st in ext_steps(e):
                for sc, ss in screens_of(st, True):
                    ext_shown.add((sc, ss or m.default_state(sc)))
    for e in m.pw_exts:
        for st in ext_steps(e):
            for sc, ss in screens_of(st, True):
                ext_shown.add((sc, ss or m.default_state(sc)))
    dec = {} if RAW else (m.p.get('decisions') or {})
    out = {}
    for sc in sorted(used):
        scr = m.screens.get(sc) or {}
        if scr.get('external'):
            continue
        for k, v in (scr.get('states') or {}).items():
            v = v or {}
            if v.get('default') or v.get('ask') is False or v.get('when') or (sc, k) in main_shown:
                continue
            key = f'screen:{sc}:{k}'
            out[key] = dec[key]['decision'] if key in dec else ('handled' if (sc, k) in ext_shown else 'open')
    return out

def ref_errors(m):
    errs = []
    for u in m.ucs.values():
        for e in u.get('extensions', []) or []:
            at = e.get('at')
            refs = at if isinstance(at, list) else at.split('..') if isinstance(at, str) and '..' in at else [at]
            if not refs:
                errs.append(f'{u["id"]} {e["id"]}: at {at} unknown')
            for a in refs:
                if resolve_at(u, a) is None:
                    errs.append(f'{u["id"]} {e["id"]}: at {a} unknown')
            r = (e.get('end') or {}).get('rejoin')
            if r and r not in ('resume', 'next', 'retry'):
                loc = resolve_at(u, r)
                if loc is None:
                    errs.append(f'{u["id"]} {e["id"]}: rejoin {r} unknown')
                elif inside_of(u, loc, e):
                    errs.append(f'{u["id"]} {e["id"]}: rejoin {r} is inside its own extension')
        for st in main_steps(u) + [x for e in u.get('extensions', []) or [] for x in ext_steps(e)]:
            if m.screens and st.get('screen') and st['screen'] not in m.screens:
                errs.append(f'{u["id"]} {st.get("id")}: screen {st["screen"]} not declared')
            for t in st.get('transitions', []) or []:
                if obj_type(t.get('object')) not in m.objects:
                    errs.append(f'{u["id"]} {st.get("id")}: object {t.get("object")} not declared')
            if m.kind(st.get('actor')) == 'unknown':
                errs.append(f'{u["id"]} {st.get("id")}: actor {st.get("actor")} unknown')
            for x in st.get('uses', []) or []:
                if m.kind(x) == 'unknown':
                    errs.append(f'{u["id"]} {st.get("id")}: uses {x} unknown')
            if st.get('viewer') and m.kind(st['viewer']) == 'unknown':
                errs.append(f'{u["id"]} {st.get("id")}: viewer {st["viewer"]} unknown')
            if st.get('include') and include_cycle(m, st['include'], u['id']):
                errs.append(f'{u["id"]} {st.get("id")}: include {st["include"]} is a cycle')
    return errs

def include_cycle(m, frm, home, seen=None):
    seen = set() if seen is None else seen
    if frm == home:
        return True
    if frm in seen:
        return False
    seen.add(frm)
    inc = m.ucs.get(frm)
    return bool(inc) and any(st.get('include') and include_cycle(m, st['include'], home, seen) for st in main_steps(inc))

def layers(m, u):
    steps = main_steps(u)
    L = ['sketch']
    if any(st.get('screen') for st in steps):
        L.append('screens')
    if len(u.get('personas') or []) > 1 or any(m.kind(st.get('actor')) not in ('persona', 'system') or st.get('uses') or st.get('requires') or st.get('inputs') or st.get('optional') or st.get('checks') for st in steps):
        L.append('people')
    if any(st.get('transitions') for st in steps) or (u.get('start') or {}).get('objects'):
        L.append('objects')
    if (u.get('start') or {}).get('conditions') or any(str(e.get('on', '')).startswith('condition:') for e in u.get('extensions', []) or []) or any(cd.get('ask') == 'per-use-case' for cd in m.conds.values()):
        L.append('conditions')
    return L

RAW = '--raw' in sys.argv
PER_SCREEN = '--per-uc-screens' not in sys.argv
COND_ONCE = '--cond-per-uc' not in sys.argv

def cond_questions(m):
    dec = {} if RAW else (m.p.get('decisions') or {})
    on = set()
    for e in m.pw_exts:
        on |= {k for k in ext_answers(m, None, e) if k.startswith('condition:')}
    out = {}
    for c, cd in m.conds.items():
        if cd.get('ask') == 'per-use-case' or not (cd.get('surfaces') or cd.get('everywhere') or cd.get('concerns')):
            continue
        keys = [f'condition:{c}={v}' for v in (cd.get('values') or [])[1:]] or [f'condition:{c}']
        for k in keys:
            ruled = (not RAW) and any(rule_matches(r, k) and not r.get('appliesTo') for r in m.rules.values())
            out[k] = dec[k]['decision'] if k in dec else ('handled' if k in on else ('rule' if ruled else 'open'))
    return out

def main():
    root = sys.argv[1]
    only = sys.argv[sys.argv.index('--uc') + 1] if '--uc' in sys.argv else None
    proj, ucs = load(root)
    m = Model(proj, ucs)
    tot = {}
    rows, allunpred, allstale = [], [], []
    n_ext = 0
    out = {}
    m.sq_keys = set(screen_questions(m))
    m.cq_keys = set()
    m.cq_keys = set(cond_questions(m)) if COND_ONCE else set()
    for u in m.ucs.values():
        cands = candidates(m, u)
        unpred, stale = status(m, u, cands)
        by = {}
        for c in cands.values():
            by[c['status']] = by.get(c['status'], 0) + 1
            tot[c['status']] = tot.get(c['status'], 0) + 1
            tot['kind:' + c['kind']] = tot.get('kind:' + c['kind'], 0) + 1
        tot['_all'] = tot.get('_all', 0) + len(cands)
        ne = len(u.get('extensions', []) or [])
        n_ext += ne
        allunpred += [f'{u["id"]} {e["id"]}: {str(e.get("when",""))[:80]}' for e in unpred]
        allstale += [f'{u["id"]} {k}' for k in stale]
        rows.append((u['id'], len(cands), by, ne, len(unpred)))
        out[u['id']] = {
            'candidates': sorted(({'key': c['key'], 'kind': c['kind'], 'anchor': c['anchor'], 'status': c['status']} for c in cands.values()), key=lambda c: c['key']),
            'unpredicted': sorted(e['id'] for e in unpred),
            'suggestions': {e['id']: e['_linked'] for e in u.get('extensions', []) or [] if e.get('_linked')},
            'screenOnly': sorted(e['id'] for e in u.get('extensions', []) or [] if e.get('_screen_only')),
            'stale': sorted(stale),
            'scenarios': [[sid, [st.get('id') for st in steps]] for sid, steps in scenarios(u, pw_for(m, u))],
            'layers': layers(m, u)}
        if only == u['id']:
            print(f'== {u["id"]}: {u.get("title")}')
            for c in sorted(cands.values(), key=lambda c: (str(c['anchor']), c['key'])):
                extra = c.get('ext') or c.get('rule') or ''
                print(f'  [{c["anchor"]}] {c["key"]:<52} {c["status"]:<15} {extra}  -- {c["q"]}')
            print('  unpredicted:', [e['id'] for e in unpred])
            for sid, steps in scenarios(u):
                print(f'  scenario {sid}: {" ".join(str(s.get("id")) for s in steps)}')
    unreached, uncaused = reach(m)
    sq = screen_questions(m)
    cq = cond_questions(m) if COND_ONCE else {}
    errs = ref_errors(m)
    from collections import Counter
    lay = Counter('+'.join(layers(m, u)[1:]) or 'sketch' for u in m.ucs.values())
    unscoped = [c for c, cd in m.conds.items() if not cd.get('surfaces') and not cd.get('concerns') and not cd.get('everywhere')]
    print(f'{"use case":<18}{"cands":>6}{"open":>6}{"hand":>6}{"n/a":>6}{"else":>6}{"rule":>6}{"exts":>6}{"unpr":>6}')
    for uid, n, by, ne, nu in rows:
        print(f'{uid:<18}{n:>6}{by.get("open",0):>6}{by.get("handled",0):>6}{by.get("not-applicable",0):>6}{by.get("elsewhere",0):>6}{by.get("rule",0):>6}{ne:>6}{nu:>6}')
    kinds = {k[5:]: v for k, v in tot.items() if k.startswith('kind:')}
    st = {k: v for k, v in tot.items() if not k.startswith('kind:') and k != '_all'}
    print(f'TOTAL candidates {tot.get("_all",0)} status {st} kinds {kinds}')
    print(f'extensions {n_ext}, unpredicted {len(allunpred)}')
    allx = [e for u in m.ucs.values() for e in u.get('extensions', []) or []]
    print(f'suggested links {sum(1 for e in allx if e.get("_linked"))}, screen-only {sum(1 for e in allx if e.get("_screen_only"))}')
    print(f'unreached {len(unreached)}, uncaused {len(uncaused)}, stale decisions {len(allstale)}, warnings {len(m.warn)}, unscoped conditions {len(unscoped)}')
    print(f'screen questions (once per screen) {len(sq)}: {dict(Counter(sq.values()))}')
    print(f'condition questions (once per product) {len(cq)}: {dict(Counter(cq.values()))}')
    print(f'reference errors {len(errs)}; layers {dict(lay)}')
    if '--verbose' in sys.argv:
        print('-- screen questions:'); print('\n'.join(f'   {k} {v}' for k, v in sq.items()))
        print('-- reference errors:'); print('\n'.join('   ' + x for x in errs))
    if '--verbose' in sys.argv:
        for title, lst in (('unpredicted', allunpred), ('unreached', unreached), ('uncaused', uncaused), ('stale decisions', allstale), ('warnings', m.warn)):
            print(f'-- {title}:'); print('\n'.join('   ' + x for x in lst))
    if '--json' in sys.argv:
        full = {'useCases': out, 'screenQuestions': dict(sorted(sq.items())), 'conditionQuestions': dict(sorted(cq.items())),
                'unreached': sorted(unreached), 'uncaused': sorted(uncaused), 'refErrors': sorted(errs), 'warnings': sorted(set(m.warn))}
        json.dump(full, open(sys.argv[sys.argv.index('--json') + 1], 'w'), indent=1, sort_keys=True)

if __name__ == '__main__':
    main()
