#!/usr/bin/env python3
"""Reference implementation of the REVISED candidate rule (spec rev 2).

Usage: python3 derive2.py <app>/.journeys [--json out.json] [--uc uc-id]

Prints per-use-case candidates and a summary. Reads old-shape files too
(singular `candidate`, no actors, no start.objects), so it can be run on
the first-round stress models unchanged.
"""
import json, sys, os, glob, fnmatch

def load(root):
    proj = json.load(open(os.path.join(root, 'project.json')))
    ucs = []
    for f in sorted(glob.glob(os.path.join(root, 'use-cases', '*.json'))):
        ucs.append(json.load(open(f)))
    return proj, ucs

def actor_kind(proj, a):
    if a in (None, 'system'):
        return 'system'
    if a in proj.get('personas', {}):
        return 'person'
    act = proj.get('actors', {}).get(a)
    if act:
        return act.get('kind', 'system')
    return 'unknown'

def step_screens(st):
    """(screen, state) pairs a step shows: where it happens, its result, others' views."""
    out = []
    if st.get('screen'):
        out.append((st['screen'], st.get('screenState')))
    e = st.get('ends')
    if e and e.get('screen'):
        out.append((e['screen'], e.get('screenState')))
    for v in st.get('views', []) or []:
        if v.get('screen'):
            out.append((v['screen'], v.get('screenState')))
    return out

def step_objects(st):
    objs = list(st.get('objects', []) or [])
    for t in st.get('transitions', []) or []:
        if t.get('object') not in objs:
            objs.append(t.get('object'))
    return [o for o in objs if o]

def default_state(screen):
    for k, v in (screen.get('states') or {}).items():
        if v.get('default'):
            return k
    return None

def bound(screen, state):
    return ((screen.get('states') or {}).get(state) or {}).get('when')

def ext_steps_all(uc):
    for e in uc.get('extensions', []) or []:
        for st in e.get('steps', []) or []:
            if isinstance(st, dict):
                yield e, st

def rule_applies(rule, uc, surfaces):
    ap = rule.get('appliesTo')
    if not ap:
        return True
    if 'useCases' in ap and uc['id'] not in ap['useCases']:
        return False
    if 'groups' in ap and uc.get('group') not in ap['groups']:
        return False
    if 'goals' in ap and uc.get('goal') not in ap['goals']:
        return False
    if 'surfaces' in ap and not (set(ap['surfaces']) & surfaces):
        return False
    if 'notUseCases' in ap and uc['id'] in ap['notUseCases']:
        return False
    return True

def rule_matches(rule, key):
    d = rule.get('decides')
    pats = d if isinstance(d, list) else [d]
    return any(p and fnmatch.fnmatchcase(key, p) for p in pats)

def candidates(proj, uc):
    """Return (cands: dict key -> info, warnings)."""
    screens = proj.get('screens', {})
    objects = proj.get('objects', {})
    conds = proj.get('conditions', {})
    personas = proj.get('personas', {})
    goals = proj.get('goals', {})
    steps = [s for s in uc.get('steps', []) if isinstance(s, dict)]
    warn = []
    cands = {}

    def add(key, kind, anchor, why):
        if key not in cands:
            cands[key] = {'key': key, 'kind': kind, 'anchor': anchor, 'why': why}

    # what the main scenario itself enters / shows
    main_entered = {}
    main_shown = set()
    for st in steps:
        for t in st.get('transitions', []) or []:
            main_entered.setdefault(t.get('object'), set()).add(t.get('to'))
        for sc, ss in step_screens(st):
            main_shown.add((sc, ss or default_state(screens.get(sc, {}))))
    start = uc.get('start', {}) or {}
    assumed = set(start.get('conditions', []) or [])
    state = dict(start.get('objects', {}) or {})  # key present = known (None = absent)
    for o, s in state.items():
        main_entered.setdefault(o, set()).add(s)

    surfaces = set(s.get('surface') for s in steps if s.get('surface'))
    touched_objs, shown_screens, actors_used = set(), set(), set()
    prev_person = None

    for i, st in enumerate(steps, 1):
        if st.get('include'):
            continue
        # objects: states reachable in one transition from the state at this step
        own = {(t.get('object')): t for t in st.get('transitions', []) or []}
        for o in step_objects(st):
            touched_objs.add(o)
            obj = objects.get(o)
            if not obj:
                continue
            if o not in state:
                t = own.get(o)
                if t and 'from' in t and t['from'] is None:
                    state[o] = None
                elif t and t.get('from') not in (None, '*'):
                    state[o] = t['from']
                else:
                    warn.append(f'{uc["id"]} step {i}: state of {o} unknown (set start.objects)')
                    continue
            c = state[o]
            if c is None:
                continue  # does not exist yet; creation is the main path
            for t in obj.get('transitions', []) or []:
                f = t.get('from')
                if not (f == c or (f == '*' and c is not None)):
                    continue
                s = t.get('to')
                if s is None or s == c or s in main_entered.get(o, set()):
                    continue
                add(f'object:{o}:{s}', 'object', i, f'{o} is {c} here; it can become {s}' + (f' ({t.get("cause")})' if t.get('cause') else ''))
        for o, t in own.items():
            state[o] = t.get('to')
        # screens shown
        for sc, ss in step_screens(st):
            shown_screens.add(sc)
            scr = screens.get(sc)
            if not scr:
                continue
            for k, v in (scr.get('states') or {}).items():
                if v.get('default') or v.get('when') or v.get('external'):
                    continue
                if (sc, k) in main_shown:
                    continue
                add(f'screen:{sc}:{k}', 'screen', i, f'{sc} can show {k}')
        # actor-driven
        a = st.get('actor')
        actors_used.add(a)
        kind = actor_kind(proj, a)
        if kind == 'person':
            if prev_person is not None and a != prev_person:
                add(f'silent:{i}', 'silent', i, f'{a} never acts, or acts late')
            prev_person = a
        elif kind == 'agent':
            add(f'agent:{i}', 'agent', i, f'{a} answers differently (refuses, wrong, partial)')
        elif kind == 'external':
            add(f'external:{i}', 'external', i, f'{a} is slow, fails or disagrees')
        req = st.get('requires')
        if req:
            gp = set(goals.get(uc.get('goal'), {}).get('personas', []) or []) | set(uc.get('personas', []) or [])
            if any(req not in (personas.get(p, {}).get('roles', []) or []) for p in gp if p in personas):
                add(f'permission:{i}', 'permission', i, f'actor may lack role {req}')

    # conditions
    for c, cd in conds.items():
        if c in assumed:
            continue
        sf = cd.get('surfaces')
        if sf and not (set(sf) & surfaces):
            continue
        conc = cd.get('concerns')
        if conc:
            hit = False
            for x in conc:
                kind, _, name = x.partition(':')
                if (kind == 'object' and name in touched_objs) or (kind == 'screen' and name in shown_screens) \
                   or (kind == 'actor' and name in actors_used) or (kind == 'group' and uc.get('group') == name):
                    hit = True
            if not hit:
                continue
        anchor = 'uc'
        if sf:
            for i, st in enumerate(steps, 1):
                if st.get('surface') in sf:
                    anchor = i
                    break
        add(f'condition:{c}', 'condition', anchor, cd.get('label', c))
    return cands, warn

def ext_handles(proj, uc, cands):
    """key -> [extension ids] derived from what extensions show/enter, plus declared lists."""
    screens = proj.get('screens', {})
    h = {}
    for e in uc.get('extensions', []) or []:
        keys = set()
        dc = e.get('candidates', e.get('candidate'))
        if isinstance(dc, str):
            dc = [dc]
        keys |= set(dc or [])
        for st in e.get('steps', []) or []:
            if not isinstance(st, dict):
                continue
            for t in st.get('transitions', []) or []:
                keys.add(f'object:{t.get("object")}:{t.get("to")}')
            for sc, ss in step_screens(st):
                if not ss:
                    continue
                keys.add(f'screen:{sc}:{ss}')
                w = bound(screens.get(sc, {}), ss)
                if w:
                    keys.add(w)
        for k in keys:
            if k in cands:
                h.setdefault(k, []).append(e['id'])
        e['_answers'] = [k for k in keys if k in cands]
    return h

def status(proj, uc, cands):
    rules = proj.get('rules', {})
    dec = uc.get('decisions', {}) or {}
    surfaces = set(s.get('surface') for s in uc.get('steps', []) if isinstance(s, dict) and s.get('surface'))
    h = ext_handles(proj, uc, cands)
    for k, c in cands.items():
        d = dec.get(k)
        if d:
            dk = d.get('decision')
            c['status'] = 'handled' if dk == 'handled' else dk
            c['by'] = d.get('by'); c['confirmed'] = d.get('confirmed', True)
            continue
        hit = [rid for rid, r in rules.items() if rule_matches(r, k) and rule_applies(r, uc, surfaces)]
        if hit:
            c['status'] = 'rule'; c['rule'] = hit[0]; continue
        if k in h:
            c['status'] = 'handled'; c['ext'] = h[k]; continue
        c['status'] = 'open'

def reach(proj, ucs):
    screens = proj.get('screens', {}); objects = proj.get('objects', {})
    shown = set(); entered = set(); taken = set(); handled_conds = set()
    for uc in ucs:
        all_steps = [s for s in uc.get('steps', []) if isinstance(s, dict)] + [st for _, st in ext_steps_all(uc)]
        for st in all_steps:
            for sc, ss in step_screens(st):
                shown.add((sc, ss or default_state(screens.get(sc, {}))))
            for t in st.get('transitions', []) or []:
                taken.add((t.get('object'), t.get('from'), t.get('to')))
                entered.add(f'object:{t.get("object")}:{t.get("to")}')
    unreached = []
    for sc, scr in screens.items():
        if scr.get('external'):
            continue
        for k, v in (scr.get('states') or {}).items():
            if (sc, k) in shown:
                continue
            w = v.get('when')
            if w and w in entered:
                continue
            unreached.append(f'{sc}:{k}')
    uncaused = []
    for o, obj in objects.items():
        for t in obj.get('transitions', []) or []:
            if t.get('cause') in ('timer', 'external'):
                continue
            f, to = t.get('from'), t.get('to')
            ok = any(oo == o and tt == to and (ff == f or ff in (None, '*') or f == '*') for oo, ff, tt in taken)
            if not ok:
                uncaused.append(f'{o}:{f}>{to}')
    return unreached, uncaused

def main():
    root = sys.argv[1]
    only = None
    if '--uc' in sys.argv:
        only = sys.argv[sys.argv.index('--uc') + 1]
    proj, ucs = load(root)
    tot = {}
    rows = []
    allwarn = []
    no_cand_ext = []
    n_ext = 0
    for uc in ucs:
        cands, warn = candidates(proj, uc)
        allwarn += warn
        status(proj, uc, cands)
        by = {}
        for c in cands.values():
            by[c['status']] = by.get(c['status'], 0) + 1
            tot[c['status']] = tot.get(c['status'], 0) + 1
            tot['_all'] = tot.get('_all', 0) + 1
            kk = 'kind:' + c['kind']
            tot[kk] = tot.get(kk, 0) + 1
        exts = uc.get('extensions', []) or []
        n_ext += len(exts)
        for e in exts:
            if not e.get('_answers'):
                no_cand_ext.append(f'{uc["id"]} {e["id"]}: {e.get("when","")[:70]}')
        rows.append((uc['id'], len(cands), by, len(exts)))
        if only == uc['id']:
            print(f'== {uc["id"]}: {uc.get("title")}')
            for c in sorted(cands.values(), key=lambda c: (str(c['anchor']), c['key'])):
                extra = c.get('ext') or c.get('rule') or ''
                print(f'  [{c["anchor"]}] {c["key"]:<48} {c["status"]:<15} {extra}  -- {c["why"]}')
    unreached, uncaused = reach(proj, ucs)
    print(f'{"use case":<16}{"cands":>6}{"open":>6}{"hand":>6}{"n/a":>6}{"rule":>6}{"else":>6}{"exts":>6}')
    for uid, n, by, ne in rows:
        print(f'{uid:<16}{n:>6}{by.get("open",0):>6}{by.get("handled",0):>6}{by.get("not-applicable",0):>6}{by.get("rule",0):>6}{by.get("elsewhere",0):>6}{ne:>6}')
    print('TOTAL candidates', tot.get('_all', 0), {k: v for k, v in tot.items() if k != '_all'})
    print(f'extensions {n_ext}, answering no candidate {len(no_cand_ext)}')
    print(f'unreached {len(unreached)}, uncaused {len(uncaused)}, warnings {len(allwarn)}')
    if '--verbose' in sys.argv:
        print('\n'.join(['-- no candidate:'] + no_cand_ext + ['-- unreached:'] + unreached + ['-- uncaused:'] + uncaused + ['-- warnings:'] + allwarn))

main()
