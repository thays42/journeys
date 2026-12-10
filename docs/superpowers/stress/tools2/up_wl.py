from up_lib import *
import sys
P, U = load("wanderlist")
N = None
stats = basic(P, U)

# ---------- project ----------
P["personas"]["ana"]["roles"] = ["owner", "editor"]
P["personas"]["ben"]["roles"] = ["editor"]
P["personas"]["rui"]["roles"] = []
P["actors"] = {
  "reader": {"label": "Email reader (reads forwarded bookings)", "kind": "agent"},
  "airline": {"label": "Airline (sends booking and change emails)", "kind": "external"},
  "push": {"label": "Push notification service", "kind": "external"},
  "maps": {"label": "Map, search and routes provider", "kind": "external"}
}
P["screens"]["Mail app"] = {"surface": "email", "external": True, "states": {"message": {"label": "A message in Ana's own mail app", "default": True}}}
bind(P, "Trips", offline="condition:offline")
bind(P, "Itinerary", read_only="object:membership:viewer", offline="condition:offline", reservation_changed="object:reservation:changed")
bind(P, "Map", route="object:route:computed", no_route="object:route:unavailable", offline_no_tiles="object:offline-copy:none", search_failed="condition:maps-down")
bind(P, "Place sheet", offline_no_details="condition:offline")
bind(P, "Invite sheet", sent="object:membership:invited")
bind(P, "Join trip", sign_up="condition:signed-out", expired_link="object:membership:expired")
bind(P, "Import inbox", processing="object:reservation:received", needs_review="object:reservation:needs-review", parse_failed="object:reservation:failed")
bind(P, "Reservation", changed="object:reservation:changed", cancelled="object:reservation:cancelled")
bind(P, "Offline download", downloading="object:offline-copy:downloading", done="object:offline-copy:fresh", paywall="condition:free-plan")
bind(P, "Expense form", offline_rate="condition:offline")
bind(P, "Settle up", all_settled="object:expense:settled", member_left="object:membership:left")
bind(P, "Optimize route", paywall="condition:free-plan")
bind(P, "Publish guide", published="object:guide:published")
bind(P, "Guide", removed="object:guide:unpublished", copy_sign_up="condition:signed-out")
bind(P, "Email", invite="object:membership:invited", import_confirmed="object:reservation:confirmed", import_failed="object:reservation:failed", reservation_changed="object:reservation:changed")

cause(P, "trip", "timer", ("planning", "in-progress"), ("in-progress", "past"))
cause(P, "reservation", "external", ("confirmed", "changed"), ("confirmed", "cancelled"))
cause(P, "membership", "timer", ("invited", "expired"))
cause(P, "offline-copy", "external", ("fresh", "stale"))
cause(P, "route", "external", (N, "unavailable"))
P["objects"]["offline-copy"]["transitions"].append({"from": "*", "to": "none"})

C = P["conditions"]
C["weak-signal"]["concerns"] = ["object:offline-copy"]
C["other-editor"]["concerns"] = ["object:item", "object:expense", "object:reservation"]
C["device-tz-differs"] = {"label": "The device's time zone is not the place's", "concerns": ["object:reservation", "screen:Itinerary", "screen:Reservation"]}
C["free-plan"]["concerns"] = ["screen:Optimize route", "screen:Offline download"]
C["signed-out"] = {"label": "Not signed in", "concerns": ["screen:Join trip", "screen:Guide"]}
C["maps-down"] = {"label": "Map, search or routes provider slow or failing", "concerns": ["actor:maps", "object:route", "screen:Map"]}
C["notifications-off"] = {"label": "Notifications off", "concerns": ["actor:push"]}
P["rules"]["r-last-write"]["appliesTo"] = {"groups": ["plan", "res"]}

# ---------- use cases ----------
u = U["uc-plan-01"]
start(u, {"trip": N, "membership": N})
P_(u, 2, ends=E("Invite sheet", "sent"))
P_(u, 3, ends=E("Join trip", "preview"))
P_(u, 4, ends=E("Itinerary", "days"), views=[V("ana", "phone", "Itinerary", "days")])
P_(u, "1a.1", screen="New trip", state="form", ends=E("New trip", "dates-invalid"))
P_(u, "3b.1", transitions=DEL)
ext(u, "3b")["note"] = "The expiry is a timer transition (invited → expired). The step only shows it."
addc(u, "3b", "silent:3")
P_(u, "3c.1", viewer="ana")

u = U["uc-plan-02"]
start(u, {"trip": "planning", "item": "scheduled", "route": "computed", "membership": "editor"}, ["other-editor"])
P_(u, 3, viewer="ana"); P_(u, 5, viewer="ben")
P_(u, "2a.2", state="days", views=[V("ben", "phone", "Itinerary", "conflict-banner")])
P_(u, "3a.1", viewer="ana"); P_(u, "3a.3", viewer="ana")
ext(u, "1a")["at"] = 2
P_(u, "1a.1", transitions=DEL)
ext(u, "1a")["note"] = "Happens at step 2. The removal (editor → removed) was Ana's act an hour earlier, in a use case that is not written."

u = U["uc-plan-03"]
start(u, {"item": N, "route": N})
del u["steps"][2]
u["repeat"] = [{"from": 1, "to": 2, "until": "Five places are on Day 2."}]
REN = {"4a": "3a", "5a": "4a", "5b": "4b", "5c": "4c", "5d": "4d"}
for e in u["extensions"]:
    if e["id"] in REN: e["id"] = REN[e["id"]]; e["at"] = e["at"] - 1
    if "rejoin" in e["end"]: e["end"]["rejoin"] = {3: 3, 5: 4}.get(e["end"]["rejoin"], e["end"]["rejoin"])
for d in u["decisions"].values():
    if "extensions" in d: d["extensions"] = [REN.get(x, x) for x in d["extensions"]]
P_(u, 2, ends=E("Map", "pins"))

u = U["uc-res-01"]
start(u, {"reservation": N, "trip": "planning"})
P_(u, 1, screen="Mail app", note="Done in Ana's own mail app, an external screen.")
P_(u, 2, actor="reader")
P_(u, 3, viewer="ana")
P_(u, "1a.1", viewer="ana")
for r in ("2a.1", "2b.1", "2c.1", "2f.1"): P_(u, r, actor="reader", viewer="ana")
P_(u, "2d.1", viewer="ana")
for x in ("2a", "2b", "2c", "2e", "2f"): addc(u, x, "agent:2")

u = U["uc-res-02"]
start(u, {"trip": "in-progress", "reservation": "confirmed", "item": "scheduled"})
u["start"].pop("note", None)
P_(u, 1, actor="airline")
P_(u, 2, actor="push", viewer="ana", views=[V("ben", "phone", "Itinerary", "reservation-changed")])
P_(u, 4, ends=E("Itinerary", "days"))
addc(u, "1a", "external:1"); addc(u, "1b", "external:1"); addc(u, "1c", "external:1")
P_(u, "1b.1", viewer="ana"); P_(u, "1c.1", actor="reader", viewer="ana"); P_(u, "1d.1", actor="reader", viewer="ana")
P_(u, "2b.1", actor="push", viewer="ben"); addc(u, "2b", "external:2")

u = U["uc-road-01"]
start(u, {"offline-copy": "none", "trip": "in-progress", "item": "scheduled", "route": "computed", "membership": "editor"}, ["offline"])
u["start"]["note"] = "Offline is assumed from step 2 on; step 1 is on wifi. start.conditions cannot say from which step."
P_(u, 1, ends=E("Offline download", "done"))
P_(u, 5, viewer="ana")
P_(u, "1c.1", viewer="ana")
P_(u, "2b.1", transitions=DEL)
ext(u, "2b")["note"] = "fresh → stale is an external transition (Ben saved elsewhere). The step only shows it."
P_(u, "5a.1", viewer="ana"); P_(u, "5a.2", views=[V("ben", "phone", "Itinerary", "changed-by-other")])
P_(u, "5a.1a.1", viewer="ana"); P_(u, "5b.1", viewer="ana")
P_(u, "5c.1", viewer="ana", transitions=TR(("offline-copy", "pending-changes", "none")))
ext(u, "5c").pop("note", None)

u = U["uc-road-02"]
start(u, {"trip": "in-progress", "item": "scheduled", "route": "optimized"})
P_(u, 1, transitions=DEL, note=DEL)
P_(u, 4, viewer="ben")
P_(u, "1a.1", transitions=DEL)
P_(u, "4a.1", viewer="ben"); P_(u, "4b.1", viewer="ben")

u = U["uc-money-01"]
start(u, {"expense": N, "trip": "in-progress"})
P_(u, 3, ends=E("Budget", "summary"))
P_(u, 4, viewer="ana")
P_(u, "1a.3", viewer="ben")

u = U["uc-money-02"]
start(u, {"trip": "past", "expense": "logged"})
u["start"].pop("note", None)
P_(u, 2, ends=E("Settle up", "all-settled"))
P_(u, 3, viewer="ben")

u = U["uc-guide-01"]
start(u, {"trip": "past", "guide": N, "item": "scheduled"}, ["signed-out"])
u["start"]["note"] = "Signed-out is true of Rui (steps 3 to 5), not of Ana (steps 1 and 2). start.conditions cannot say whose."
P_(u, 1, requires="owner")
P_(u, 2, requires="owner", ends=E("Publish guide", "published"))
addc(u, "1a", "permission:1")
P_(u, "3a.1", transitions=DEL)
ext(u, "3a")["note"] = "published → unpublished is Ana's act a week earlier, in a use case that is not written. The step only shows it."
addc(u, "3a", "silent:3")

a1 = auto_ends(P, U, skip={("uc-plan-02", 3), ("uc-road-01", 4)})
a2 = auto_ext_first(P, U, skip={("uc-guide-01", "5a"), ("uc-guide-01", "5b"), ("uc-plan-01", "1b"), ("uc-plan-01", "1a"), ("uc-plan-02", "1a"), ("uc-guide-01", "1a"), ("uc-guide-01", "3b"), ("uc-money-01", "3a"), ("uc-money-01", "4a"),
                              ("uc-money-02", "2b"), ("uc-money-02", "3a"), ("uc-money-02", "3b"), ("uc-res-01", "2e"), ("uc-res-02", "1a"), ("uc-res-02", "2a"), ("uc-road-01", "2a")})

exec(open("dec_wl.py").read())
rep = finish("wanderlist", P, U)
if "-v" in sys.argv:
    print("\n".join(a1)); print("--"); print("\n".join(a2))
print(stats, {k: len(v) for k, v in rep.items()})
json.dump({"basic": stats, **rep, "auto_ends": a1, "auto_ext": a2}, open("wl-upgrade-report.json", "w"), indent=1)
