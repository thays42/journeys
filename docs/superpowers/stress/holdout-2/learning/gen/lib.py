import json, os, shutil, importlib, sys

class M:
    def __init__(self):
        self.proj = {"project": {"name": "Learning platform"}}
        self.ucs = {}
    # ---- building
    def _steps(self, steps, pre):
        out = []
        for i, s in enumerate(steps, 1):
            if isinstance(s, dict):
                s.setdefault('id', f'{pre}_{i}'); out.append(s); continue
            if len(s) == 2 or (len(s) == 3 and isinstance(s[2], dict)): s = (f'{pre}_{i}',) + tuple(s)
            d = {"id": s[0], "action": s[1], "response": s[2]}
            if len(s) > 3: d.update(s[3])
            out.append(d)
        return out
    def _end(self, end):
        if isinstance(end, dict): return end
        if isinstance(end, str): return {"rejoin": end}
        k = end[0]
        if k == 'fail': return {"outcome": "failure", "text": end[1]}
        if k == 'ok': return {"outcome": "success", "text": end[1]}
        if k == 'cont':
            d = {"continues": end[1], "text": end[2]}
            if len(end) > 3: d["outcome"] = end[3]
            return d
    def uc(self, id, title, trigger, outcome, steps, **kw):
        u = {"id": id, "title": title, "trigger": trigger, "outcome": outcome}
        u.update(kw)
        u["steps"] = [dict(id=s[0], action=s[1], response=s[2], **(s[3] if len(s) > 3 else {})) for s in steps]
        u["extensions"] = []
        self.ucs[id] = u
    def ext(self, ucid, id, at, when, steps, end, **kw):
        e = {"id": id, "at": at, "when": when}
        e.update(kw)
        e["steps"] = self._steps(steps, id)
        e["end"] = self._end(end)
        self.ucs[ucid]["extensions"].append(e)
    def step(self, ucid, sid):
        u = self.ucs[ucid]
        for s in u["steps"]:
            if s["id"] == sid: return s
        for e in u["extensions"]:
            for s in e["steps"]:
                if s["id"] == sid: return s
        raise KeyError((ucid, sid))
    def sp(self, ucid, patches):
        for sid, p in patches.items():
            self.step(ucid, sid).update(p)
    def xp(self, ucid, patches):
        for e in self.ucs[ucid]["extensions"]:
            if e["id"] in patches:
                e.update(patches.pop(e["id"]))
        assert not patches, patches
    def xdel(self, ucid, eid):
        u = self.ucs[ucid]; n = len(u["extensions"])
        u["extensions"] = [e for e in u["extensions"] if e["id"] != eid]
        assert len(u["extensions"]) == n - 1
    def insert(self, ucid, before, step):
        st = self.ucs[ucid]["steps"]
        i = [x["id"] for x in st].index(before)
        st.insert(i, step)
    def up(self, ucid, **kw):
        self.ucs[ucid].update(kw)
    def write(self, root):
        if os.path.exists(root): shutil.rmtree(root)
        os.makedirs(os.path.join(root, 'use-cases'))
        json.dump(self.proj, open(os.path.join(root, 'project.json'), 'w'), indent=1)
        for id, u in self.ucs.items():
            json.dump(u, open(os.path.join(root, 'use-cases', id + '.json'), 'w'), indent=1)

def words(x):
    if isinstance(x, str): return len(x.split())
    if isinstance(x, dict): return sum(1 + words(v) for v in x.values())
    if isinstance(x, list): return sum(words(v) for v in x)
    return 1

def build(n):
    m = M()
    for i in range(n + 1):
        importlib.import_module(f'layer{i}').apply(m)
    return m

if __name__ == '__main__':
    n = int(sys.argv[1]); base = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    m = build(n)
    m.write(os.path.join(base, '.journeys'))
    w = words(m.proj) + words(list(m.ucs.values()))
    prev = 0
    if n > 0:
        p = build(n - 1); prev = words(p.proj) + words(list(p.ucs.values()))
    print(f'layer {n}: words total {w}, added {w - prev}, use cases {len(m.ucs)}, extensions {sum(len(u["extensions"]) for u in m.ucs.values())}')
