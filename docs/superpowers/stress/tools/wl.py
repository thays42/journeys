from lib import *
N = None
project = {
  "project": "Wanderlist (a Wanderlog-like trip planner)",
  "surfaces": {
    "phone": {"label": "Phone app", "viewport": [390, 844]},
    "desk": {"label": "Web app", "viewport": [1280, 800]},
    "email": {"label": "Email", "frame": "phone"},
    "public": {"label": "Public web page (no account)", "viewport": [1280, 800]}
  },
  "personas": {
    "ana": {"label": "Ana", "description": "Organises the trip at her desk for weeks, then lives by it on her phone while travelling.", "roles": ["organiser (owner)", "traveller"]},
    "ben": {"label": "Ben", "description": "Ana's friend on the trip. Edits now and then, pays for things, mostly on his phone."},
    "rui": {"label": "Rui", "description": "A stranger who finds Ana's guide by link. No account."}
  },
  "goals": {
    "plan-together": {"title": "Plan the trip together without a group-chat mess", "personas": ["ana", "ben"]},
    "one-place": {"title": "Have every booking in one place, and trust it", "personas": ["ana"]},
    "on-the-road": {"title": "Know where to be next while travelling, with or without signal", "personas": ["ana", "ben"]},
    "fair-money": {"title": "Split what we spent fairly", "personas": ["ana", "ben"]},
    "share-guide": {"title": "Pass the trip on as a guide", "personas": ["ana", "rui"]}
  },
  "groups": {"plan": "Planning", "res": "Reservations", "road": "On the road", "money": "Budget", "guide": "Guides"},
  "screens": screens({
    "Trips": ("phone", ["list", "empty", "offline"]),
    "New trip": ("phone", ["form", "dates-invalid"]),
    "Itinerary": ("phone", ["days", "empty-day", "read-only", "offline", "conflict-banner", "changed-by-other", "time-clash", "reservation-changed"]),
    "Map": ("phone", ["pins", "route", "no-route", "offline-no-tiles", "search-failed"]),
    "Place sheet": ("phone", ["details", "closed-that-day", "already-on-trip", "offline-no-details"]),
    "Invite sheet": ("phone", ["link", "sent"]),
    "Join trip": ("phone", ["preview", "sign-up", "expired-link", "already-member"]),
    "Import inbox": ("phone", ["instructions", "processing", "needs-review", "parse-failed", "duplicate"]),
    "Reservation": ("phone", ["details", "changed", "cancelled", "two-time-zones"]),
    "Offline download": ("phone", ["prompt", "downloading", "done", "no-space", "paywall"]),
    "Sync conflicts": ("phone", ["list", "orphan-note"]),
    "Budget": ("phone", ["summary", "empty", "over-budget", "mixed-currencies"]),
    "Expense form": ("phone", ["form", "custom-split", "split-mismatch", "offline-rate"]),
    "Settle up": ("phone", ["balances", "all-settled", "member-left"]),
    "Optimize route": ("phone", ["suggestion", "paywall", "no-change", "fixed-items"]),
    "Publish guide": ("desk", ["options", "has-private", "published"]),
    "Guide": ("public", ["view", "removed", "copy-sign-up", "updated-since-copy"]),
    "Email": ("email", ["invite", "import-confirmed", "import-failed", "reservation-changed"])
  }),
  "objects": {
    "trip": obj("Trip", "Dates, days, members and everything on them; lives from first idea to long after the trip",
      ["planning", "in-progress", "past", "archived", "deleted"],
      [(N, "planning"), ("planning", "in-progress"), ("in-progress", "past"), ("in-progress", "planning"), ("past", "archived"), ("planning", "deleted"), ("past", "deleted")]),
    "item": obj("Itinerary item", "A place or note on a day (or on the unscheduled list)",
      ["unscheduled", "scheduled", "visited", "skipped", "removed"],
      [(N, "unscheduled"), (N, "scheduled"), ("unscheduled", "scheduled"), ("scheduled", "unscheduled"), ("scheduled", "visited"), ("visited", "scheduled"), ("scheduled", "skipped"), ("skipped", "scheduled"), ("scheduled", "removed"), ("unscheduled", "removed"), ("removed", "scheduled")]),
    "reservation": obj("Reservation", "A flight, stay, car or ticket, typed in or read from a forwarded email",
      ["received", "parsed", "needs-review", "failed", "confirmed", "changed", "cancelled"],
      [(N, "received"), (N, "confirmed"), ("received", "parsed"), ("received", "needs-review"), ("received", "failed"), ("parsed", "confirmed"), ("needs-review", "confirmed"), ("failed", "confirmed"), ("confirmed", "changed"), ("changed", "confirmed"), ("confirmed", "cancelled")]),
    "membership": obj("Membership", "One person's place on one trip",
      ["invited", "editor", "viewer", "left", "removed", "expired"],
      [(N, "invited"), ("invited", "editor"), ("invited", "viewer"), ("invited", "expired"), ("editor", "viewer"), ("viewer", "editor"), ("editor", "left"), ("editor", "removed"), ("viewer", "removed")]),
    "expense": obj("Expense", "Something one member paid, split among some members",
      ["pending-sync", "logged", "settled", "reopened", "deleted"],
      [(N, "logged"), (N, "pending-sync"), ("pending-sync", "logged"), ("logged", "settled"), ("settled", "reopened"), ("reopened", "settled"), ("logged", "deleted")]),
    "offline-copy": obj("Offline copy", "One phone's downloaded copy of one trip",
      ["none", "downloading", "fresh", "stale", "pending-changes", "conflicted"],
      [("none", "downloading"), ("downloading", "fresh"), ("downloading", "none"), ("fresh", "stale"), ("stale", "fresh"), ("fresh", "pending-changes"), ("stale", "pending-changes"), ("pending-changes", "fresh"), ("pending-changes", "conflicted"), ("conflicted", "fresh")]),
    "route": obj("Day route", "Travel times and the line between one day's places",
      ["computed", "optimized", "stale", "unavailable"],
      [(N, "computed"), (N, "unavailable"), ("computed", "optimized"), ("computed", "stale"), ("optimized", "stale"), ("stale", "computed")]),
    "guide": obj("Guide", "A public, read-only copy of a trip",
      ["published", "out-of-date", "unpublished"],
      [(N, "published"), ("published", "out-of-date"), ("out-of-date", "published"), ("published", "unpublished"), ("unpublished", "published")])
  },
  "conditions": {
    "offline": {"label": "Offline", "surfaces": ["phone", "desk"]},
    "weak-signal": {"label": "Weak, on-and-off signal", "surfaces": ["phone"]},
    "other-editor": {"label": "Someone else is editing the trip at the same moment", "surfaces": ["phone", "desk"]},
    "device-tz-differs": {"label": "The device's time zone is not the place's", "surfaces": ["phone", "desk"]},
    "free-plan": {"label": "On the free plan"},
    "signed-out": {"label": "Not signed in", "surfaces": ["phone", "desk", "public"]},
    "maps-down": {"label": "Map, search or routes provider slow or failing", "surfaces": ["phone", "desk", "public"]},
    "notifications-off": {"label": "Notifications off", "surfaces": ["phone"]}
  },
  "rules": {
    "r-last-write": {"text": "When two people change the same field, the later save wins; the other person sees \"changed by …\" on that item.", "decides": "condition:other-editor"},
    "r-place-time": {"text": "Every time is shown in the time zone of the place it happens in, never the device's. \"Today\" is today where the trip is.", "decides": "condition:device-tz-differs"},
    "r-removed-member": {"text": "A removed member keeps nothing: the trip leaves their list, and their offline copy is wiped at the next sync.", "decides": "object:membership:removed"},
    "r-deleted-trip": {"text": "Deleting a trip unpublishes its guide and removes the trip for every member.", "decides": "object:trip:deleted"}
  }
}
ucs = []
def uc(id, title, goal, personas, trigger, outcome, cadence, steps, exts, decisions=None, start=None):
    d = {"id": id, "title": title, "goal": goal, "personas": personas, "group": id.split("-")[1], "status": "wanted", "origin": "public knowledge",
         "trigger": trigger, "outcome": outcome, "frequency": {"cadence": cadence, "by": "claude", "confirmed": False}}
    if start: d["start"] = start
    d["steps"] = steps; d["extensions"] = exts; d["decisions"] = decisions or {}
    ucs.append(d)

uc("uc-plan-01", "Start a trip and get Ben onto it", "plan-together", ["ana", "ben"],
   "Ana and Ben have booked time off in May.", "Both have the Lisbon trip on their phones and both can edit it.", "rarely",
   [S("ana", "Tap New trip, type Lisbon, pick 12 to 16 May.", "An empty itinerary with five days.", "phone", "Trips", "list", ["trip"], [("trip", N, "planning")]),
    S("ana", "Tap Invite, choose Can edit, send the link to Ben.", "\"Invite sent.\"", "phone", "Itinerary", "empty-day", ["membership"], [("membership", N, "invited")]),
    S("ben", "Tap the link in the message.", "A preview: \"Ana invited you to Lisbon, 12 to 16 May.\"", "email", "Email", "invite", ["membership"]),
    S("ben", "Tap Join.", "The itinerary opens. On Ana's phone, Ben's picture appears on the trip.", "phone", "Join trip", "preview", ["membership", "trip"], [("membership", "invited", "editor")])],
   [X("1a", 1, "The end date is before the start date.", [
      S("ana", "Pick the dates.", "\"The trip ends before it starts.\"", "phone", "New trip", "dates-invalid")], R(1), "screen:New trip:dates-invalid"),
    X("1b", 1, "They have not fixed dates yet.", [
      S("ana", "Type Lisbon and choose 5 days, no dates.", "An itinerary with Day 1 to Day 5.", "phone", "New trip", "form", ["trip"], [("trip", N, "planning")])], R(2),
      note="A trip without dates can never become in-progress by the clock. That is a property of the trip, not a state."),
    X("2a", 2, "Ana chooses Can view.", [
      S("ana", "Tap Invite, choose Can view, send the link.", "\"Invite sent.\"", "phone", "Invite sheet", "link", ["membership"], [("membership", N, "invited")]),
      S("ben", "Tap the link, then Join.", "The itinerary opens with no edit controls.", "phone", "Itinerary", "read-only", ["membership"], [("membership", "invited", "viewer")])], OK("Ben can see the trip but not edit it."), "object:membership:viewer",
      note="The choice at step 2 changes the transition at step 4, so this could not rejoin 3: it had to repeat steps 3 and 4."),
    X("2b", 2, "Ana has no connection.", [
      S("ana", "Tap Invite.", "\"You need a connection to invite people.\"", "phone", "Invite sheet", "link")], FAIL("No invite sent."), "condition:offline"),
    X("3a", 3, "Ben has no account.", [
      S("ben", "Tap the link.", "The preview, with \"Sign up to join\".", "phone", "Join trip", "sign-up"),
      S("ben", "Sign up with Google.", "The preview again, now with Join.", "phone", "Join trip", "preview")], R(4), "condition:signed-out"),
    X("3b", 3, "Ben opens the link after 7 days.", [
      S("ben", "Tap the link.", "\"This invite has expired. Ask Ana for a new one.\"", "phone", "Join trip", "expired-link", ["membership"], [("membership", "invited", "expired")])], FAIL("Ben is not on the trip."), "object:membership:expired",
      note="The expiry is caused by the clock on day 7, not by Ben's tap on day 9."),
    X("3c", 3, "Ben forwards the link to a friend, who also joins.", [
      S("system", "A second person opens the same link and joins.", "Ana gets \"Cleo joined Lisbon\".", "phone", "Itinerary", "days", ["membership"], [("membership", "invited", "editor")])], OK("Three members; Ana did not choose the third."),
      note="Cleo is not a persona. One invite produced two memberships."),
    X("4a", 4, "Ben is already on the trip.", [
      S("ben", "Tap Join.", "\"You're already on this trip.\" The itinerary opens.", "phone", "Join trip", "already-member")], OK("Nothing changes."), "screen:Join trip:already-member")],
   {"screen:Join trip:sign-up": H("3a"), "screen:Join trip:expired-link": H("3b"), "screen:Itinerary:read-only": H("2a")})

uc("uc-plan-02", "Two people rearrange the same day at once", "plan-together", ["ana", "ben"],
   "Sunday evening: Ana at her laptop and Ben on the sofa both open the trip.", "Both see the same Day 2 and Day 3, and neither lost an edit without being told.", "weekly",
   [S("ana", "Open Day 2 on the laptop.", "Ben's picture sits on Day 2: he is looking at it too.", "desk", "Itinerary", "days", ["trip", "item"]),
    S("ben", "Drag Time Out Market from Day 2 to Day 3.", "It moves on his phone.", "phone", "Itinerary", "days", ["item"],
      note="The item changes day, not state. Transitions cannot show it."),
    S("system", "Push Ben's change to Ana's laptop.", "The item slides out of Day 2 with \"Ben moved this to Day 3\".", "desk", "Itinerary", "changed-by-other", ["item", "route"], [("route", "computed", "stale"), ("route", "stale", "computed")]),
    S("ana", "Add Belém Tower to Day 2 at 10:00.", "It appears on Day 2.", "desk", "Itinerary", "days", ["item"], [("item", N, "scheduled")]),
    S("system", "Push Ana's change to Ben's phone.", "Belém Tower appears on Day 2 with \"Ana added\".", "phone", "Itinerary", "changed-by-other", ["item"])],
   [X("2a", 2, "Ana is dragging the same item to Day 4 at that moment.", [
      S("ben", "Drop the item on Day 3.", "Saved.", "phone", "Itinerary", "days", ["item"]),
      S("ana", "Drop the item on Day 4, half a second later.", "It lands on Day 4. Ben's phone shows \"Ana moved this to Day 4\" on an item he just put on Day 3.", "desk", "Itinerary", "conflict-banner", ["item"])], R(4), "condition:other-editor"),
    X("2b", 2, "Ben deletes the item while Ana is typing a note on it.", [
      S("ben", "Swipe the item away.", "Gone from his phone.", "phone", "Itinerary", "days", ["item"], [("item", "scheduled", "removed")]),
      S("ana", "Finish the note and press Save.", "\"Ben removed this place. Put it back with your note?\"", "desk", "Itinerary", "conflict-banner", ["item"]),
      S("ana", "Choose Put it back.", "The item is on Day 2 again with the note.", "desk", "Itinerary", "days", ["item"], [("item", "removed", "scheduled")])], R(4), "object:item:removed"),
    X("2b.3a", "2b.3", "Ana lets it go.", [
      S("ana", "Choose Discard.", "The note is lost.", "desk", "Itinerary", "days")], R(4)),
    X("2c", 2, "Ben can only view.", [
      S("ben", "Try to drag the item.", "It does not move: \"Ana gave you view access. Ask to edit.\"", "phone", "Itinerary", "read-only", ["membership"])], FAIL("Ben's change is not made."), "object:membership:viewer"),
    X("3a", 3, "Ana's laptop has dropped off the wifi without her noticing.", [
      S("system", "The push does not arrive.", "Ana's Day 2 still shows Time Out Market. Nothing says she is offline.", "desk", "Itinerary", "days"),
      S("ana", "Set Time Out Market to 13:00 on Day 2.", "It looks saved.", "desk", "Itinerary", "days", ["item"]),
      S("system", "The wifi returns and the laptop sends its change.", "Ana's time is applied to the item on Day 3, where Ben put it. A banner says \"Updated with Ben's changes\".", "desk", "Itinerary", "changed-by-other", ["item"])], R(4), "condition:offline"),
    X("4a", 4, "Ben adds Belém Tower to Day 2 in the same second.", [
      S("ben", "Add Belém Tower to Day 2.", "Day 2 has Belém Tower twice.", "phone", "Itinerary", "days", ["item"], [("item", N, "scheduled")])], R(5),
      note="Two actors each doing step 4. The steps are one ordered list; 'at the same moment' is only in the words."),
    X("4b", 4, "10:00 overlaps a tour Ben booked.", [
      S("ana", "Add Belém Tower at 10:00.", "A red bar joins it to \"Tram 28 tour, 09:30 to 11:00\".", "desk", "Itinerary", "time-clash", ["item", "reservation"], [("item", N, "scheduled")])], R(5), "screen:Itinerary:time-clash"),
    X("1a", 1, "Ana removed Ben from the trip an hour ago; his phone still has it open.", [
      S("ben", "Drag an item.", "\"You're no longer on this trip.\" The trip closes.", "phone", "Trips", "list", ["membership"], [("membership", "editor", "removed")])], FAIL("Ben's change is not made."),
      note="Anchored at 1 but it happens at step 2, and the transition was caused an hour earlier by Ana.")],
   {"screen:Itinerary:conflict-banner": H("2a"), "screen:Itinerary:read-only": H("2c"), "screen:Itinerary:changed-by-other": NA("It is the main scenario.", "claude")})

uc("uc-plan-03", "Lay out a day from places on the map", "plan-together", ["ana"],
   "Ana has a list of things friends told her to see in Alfama.", "Day 2 has five places in a sensible order with travel times between them.", "weekly",
   [S("ana", "Search Alfama on the map and tap a pin.", "The place sheet: hours, rating, photos.", "phone", "Map", "pins"),
    S("ana", "Tap Add to Day 2.", "The pin gets a number; the place is last on Day 2.", "phone", "Place sheet", "details", ["item"], [("item", N, "scheduled")]),
    S("ana", "Add four more places the same way.", "Five numbered pins.", "phone", "Map", "pins", ["item"], [("item", N, "scheduled")],
      note="Steps 1 and 2 four more times. There is no way to say 'repeat'."),
    S("ana", "Open Day 2 and drag the places into order.", "A travel time between each pair; 1 h 50 walking in all.", "phone", "Itinerary", "days", ["item", "route"], [("route", N, "computed")]),
    S("ana", "Tap Optimize route and accept the suggestion.", "A new order that saves 40 minutes.", "phone", "Optimize route", "suggestion", ["route"], [("route", "computed", "optimized")])],
   [X("1a", 1, "The search provider does not answer.", [
      S("ana", "Search Alfama.", "After 10 s: \"Search isn't working right now.\" Pins already on the trip still show.", "phone", "Map", "search-failed")], FAIL("Nothing added."), "condition:maps-down"),
    X("2a", 2, "The place is closed on the day she picks.", [
      S("ana", "Tap Add to Day 2.", "\"Closed on Mondays. Add anyway?\"", "phone", "Place sheet", "closed-that-day"),
      S("ana", "Add anyway.", "Added, with a Closed tag.", "phone", "Place sheet", "closed-that-day", ["item"], [("item", N, "scheduled")])], R(3), "screen:Place sheet:closed-that-day"),
    X("2b", 2, "Ben already added this place to Day 4.", [
      S("ana", "Tap Add to Day 2.", "\"Already on Day 4 (Ben). Move it, or add it again?\"", "phone", "Place sheet", "already-on-trip", ["item"])], R(3), "screen:Place sheet:already-on-trip"),
    X("2c", 2, "She does not know which day yet.", [
      S("ana", "Tap Save to trip.", "It goes on the Places to visit list, with a grey pin.", "phone", "Place sheet", "details", ["item"], [("item", N, "unscheduled")])], R(3), "object:item:unscheduled"),
    X("4a", 4, "There is no walking route between two of the places.", [
      S("ana", "Drag the places into order.", "One gap shows a dash, not a time; the total says \"at least 1 h 10\".", "phone", "Itinerary", "days", ["route"], [("route", N, "unavailable")])], R(5), "object:route:unavailable"),
    X("5a", 5, "Ana is on the free plan.", [
      S("ana", "Tap Optimize route.", "\"Route optimisation is part of Pro.\"", "phone", "Optimize route", "paywall")], OK("The day keeps her own order."), "condition:free-plan"),
    X("5b", 5, "Her order is already the shortest.", [
      S("ana", "Tap Optimize route.", "\"Your route is already the shortest.\"", "phone", "Optimize route", "no-change")], OK("Nothing changes."), "screen:Optimize route:no-change"),
    X("5c", 5, "Day 2 holds a lunch booked for 13:00.", [
      S("ana", "Tap Optimize route.", "\"We kept Lunch at Ramiro at 13:00 and ordered the rest around it.\"", "phone", "Optimize route", "fixed-items", ["route", "reservation"], [("route", "computed", "optimized")])], OK("Saves 15 minutes, not 40."), "screen:Optimize route:fixed-items"),
    X("5d", 5, "Ben reorders Day 2 while the suggestion is on Ana's screen.", [
      S("ana", "Tap Accept.", "\"This day changed. Here is a new suggestion.\"", "phone", "Optimize route", "suggestion", ["route"], [("route", "computed", "stale"), ("route", "stale", "computed")])], R(5), "condition:other-editor")],
   {"screen:Optimize route:paywall": H("5a"), "screen:Map:search-failed": H("1a")})

uc("uc-res-01", "Forward a flight confirmation and see it on the trip", "one-place", ["ana"],
   "The airline's confirmation lands in Ana's inbox.", "The flight is on the right day of the right trip, at the right local times, without typing.", "monthly",
   [S("ana", "Forward the airline's email to plans@wanderlist.example.", "", "email", objs=["reservation"], tr=[("reservation", N, "received")],
      note="Done in Ana's own mail app. That is not a surface of the product, but it is not 'away from every surface' either."),
    S("system", "Read the email: TP1351, Newark to Lisbon, leaves 11 May 23:10. Match it to the Lisbon trip by its dates.", "", N, objs=["reservation", "trip"], tr=[("reservation", "received", "parsed"), ("reservation", "parsed", "confirmed")]),
    S("system", "Send \"We added your flight to Lisbon\".", "", "email", "Email", "import-confirmed", ["reservation"]),
    S("ana", "Open the trip.", "The flight is at the top of Day 1: \"Lands 11:05 Lisbon time (left 23:10 New York time, the day before)\".", "phone", "Itinerary", "days", ["reservation"])],
   [X("1a", 1, "She forwards from her work address, which is not on her account.", [
      S("system", "No account matches the sender.", "A reply: \"We don't recognise this address. Add it in Settings.\"", "email", "Email", "import-failed", ["reservation"], [("reservation", N, "received"), ("reservation", "received", "failed")])], FAIL("Nothing imported.")),
    X("2a", 2, "The details are in a PDF the reader cannot parse.", [
      S("system", "Reading fails.", "\"We couldn't read this one. Add it by hand?\"", "email", "Email", "import-failed", ["reservation"], [("reservation", "received", "failed")]),
      S("ana", "Open the link and type the flight in.", "The flight is on Day 1.", "phone", "Import inbox", "parse-failed", ["reservation"], [("reservation", "failed", "confirmed")])], R(4), "object:reservation:failed"),
    X("2b", 2, "The date reads 05/12 and could be 12 May or 5 December.", [
      S("system", "Hold the flight for review.", "\"Check your flight: we weren't sure of the date.\"", "email", "Email", "import-confirmed", ["reservation"], [("reservation", "received", "needs-review")]),
      S("ana", "Open the inbox in the app and pick 12 May.", "The flight is on Day 1.", "phone", "Import inbox", "needs-review", ["reservation"], [("reservation", "needs-review", "confirmed")])], R(4), "object:reservation:needs-review"),
    X("2c", 2, "Two of Ana's trips cover that date.", [
      S("system", "Hold the flight: which trip?", "\"Which trip is this for?\"", "phone", "Import inbox", "needs-review", ["reservation", "trip"], [("reservation", "received", "needs-review")]),
      S("ana", "Pick Lisbon.", "The flight is on Day 1.", "phone", "Import inbox", "needs-review", ["reservation"], [("reservation", "needs-review", "confirmed")])], R(4)),
    X("2d", 2, "Ben already forwarded the same booking.", [
      S("system", "The booking reference matches one on the trip.", "\"Already on your trip (added by Ben).\"", "phone", "Import inbox", "duplicate", ["reservation"])], OK("One flight on the trip, not two."), "screen:Import inbox:duplicate"),
    X("2e", 2, "The reading queue is 20 minutes behind.", [
      S("ana", "Open the trip a minute after forwarding.", "No flight. The inbox says \"1 email being read\".", "phone", "Import inbox", "processing", ["reservation"])], R(2), "screen:Import inbox:processing",
      note="The external reader is slow. No condition covers it; it is found only because the screen has a state for it."),
    X("2f", 2, "The email holds four flight legs and a hotel.", [
      S("system", "Read five bookings from one email.", "\"We added 5 bookings to Lisbon.\" Two legs fall before the trip's first day.", "email", "Email", "import-confirmed", ["reservation", "trip"], [("reservation", "received", "parsed"), ("reservation", "parsed", "confirmed")])], R(4),
      note="One received email becomes five reservations, each of which could be in a different state."),
    X("4a", 4, "The flight leaves the evening before Day 1.", [
      S("ana", "Open the trip.", "\"Your flight leaves on 11 May, before the trip starts. Start the trip on 11 May?\"", "phone", "Reservation", "two-time-zones", ["reservation", "trip"])], OK("The trip gets a Day 0."), "screen:Reservation:two-time-zones")],
   {"screen:Import inbox:needs-review": H("2b"), "screen:Import inbox:parse-failed": H("2a"), "screen:Email:import-failed": H("1a"), "screen:Email:import-confirmed": NA("It is the main scenario.", "claude")})

uc("uc-res-02", "The airline moves the flight home while the trip is on", "on-the-road", ["ana", "ben"],
   "Day 3 in Lisbon: the airline emails a schedule change.", "Both know the new time, and the last day's plan fits it.", "rarely",
   [S("system", "Ana's mail rule forwards the airline's change email; the booking reference matches.", "", N, objs=["reservation"], tr=[("reservation", "confirmed", "changed")]),
    S("system", "Notify Ana and Ben.", "\"TP1352 now leaves 09:40 (was 14:05).\" The trip shows a banner.", "phone", "Itinerary", "reservation-changed", ["reservation"]),
    S("ana", "Open the flight.", "Old and new times side by side. \"2 plans on Day 5 no longer fit.\"", "phone", "Itinerary", "reservation-changed", ["reservation", "item"]),
    S("ana", "Tap Accept change, then move the Day 5 lunch to Day 4.", "No clashes left.", "phone", "Reservation", "changed", ["reservation", "item"], [("reservation", "changed", "confirmed")])],
   [X("1a", 1, "The airline only tells Ana in its own app.", [
      S("ana", "Open the flight and edit the time by hand.", "Saved. Ben is told.", "phone", "Reservation", "details", ["reservation"])], R(4),
      note="The real branch is that nobody edits it and the trip is silently wrong. There is no step for something that does not happen."),
    X("1b", 1, "The email is a cancellation.", [
      S("system", "Mark the flight cancelled and notify both.", "The flight is struck through: \"Cancelled by the airline\".", "phone", "Reservation", "cancelled", ["reservation"], [("reservation", "confirmed", "cancelled")])], FAIL("No flight home on the trip; Ana rebooks outside the app."), "object:reservation:cancelled"),
    X("1c", 1, "The change email has a new booking reference.", [
      S("system", "Read it as a new flight.", "Day 5 shows two flights home, 09:40 and 14:05.", "phone", "Itinerary", "time-clash", ["reservation"], [("reservation", N, "received"), ("reservation", "received", "parsed"), ("reservation", "parsed", "confirmed")])], FAIL("Two flights; Ana has to notice and delete one.")),
    X("1d", 1, "A hotel writes, in plain prose, that it is overbooked.", [
      S("system", "The reader cannot tell what the email means.", "\"We couldn't read an email about Hotel Lis. Check it.\"", "phone", "Import inbox", "needs-review", ["reservation"], [("reservation", N, "received"), ("reservation", "received", "needs-review")]),
      S("ana", "Read it, mark the stay cancelled, add the new hotel by hand.", "Day 3 shows the new hotel.", "phone", "Reservation", "cancelled", ["reservation"], [("reservation", "confirmed", "cancelled"), ("reservation", N, "confirmed")])], OK("The trip matches reality again."),
      note="Two reservations in one step: one cancelled, one created."),
    X("2a", 2, "Ana has notifications off.", [
      S("ana", "Open the trip that evening.", "The banner is there; she has lost a day.", "phone", "Itinerary", "reservation-changed")], R(3), "condition:notifications-off"),
    X("2b", 2, "Ben is on a ferry with no signal.", [
      S("system", "The notice does not reach Ben's phone.", "His downloaded trip still says 14:05, with \"Last updated 6 hours ago\".", "phone", "Itinerary", "offline", ["offline-copy"], [("offline-copy", "fresh", "stale")])], R(3), "condition:offline"),
    X("4a", 4, "Ben has already moved the lunch.", [
      S("ana", "Tap Accept change.", "No clashes: \"Ben moved Lunch to Day 4\".", "phone", "Reservation", "changed", ["reservation"], [("reservation", "changed", "confirmed")])], OK("Nothing left to do."), "condition:other-editor")],
   {"screen:Reservation:cancelled": H("1b"), "screen:Itinerary:offline": H("2b"), "screen:Import inbox:needs-review": H("1d"), "object:reservation:needs-review": H("1d")},
   start={"seed": "lisbon-day-3", "note": "Needs a trip in progress with a confirmed flight (uc-res-01)."})

uc("uc-road-01", "Download the trip and use it without signal", "on-the-road", ["ana"],
   "Ana's roaming plan is thin and the metro has no signal.", "She finds the next place, ticks things off, and nothing she did is lost when the signal comes back.", "daily",
   [S("ana", "On the hotel wifi, open the trip and tap Download.", "A progress bar, then \"Available offline: 5 days, 48 places, the Lisbon map\".", "phone", "Offline download", "prompt", ["offline-copy", "trip"], [("offline-copy", "none", "downloading"), ("offline-copy", "downloading", "fresh")]),
    S("ana", "Next morning in the metro, open the app and the trip.", "Today's day, with an Offline tag.", "phone", "Trips", "offline", ["trip"]),
    S("ana", "Tap the next place.", "The map, with her dot, the pin and the route line.", "phone", "Itinerary", "offline", ["item", "route"]),
    S("ana", "Mark the place Visited and type a note.", "Saved on the phone: \"1 change waiting to sync\".", "phone", "Map", "route", ["item", "offline-copy"], [("item", "scheduled", "visited"), ("offline-copy", "fresh", "pending-changes")]),
    S("system", "Signal returns; the phone sends the change and fetches others'.", "The Offline tag and the waiting count go away.", "phone", "Itinerary", "days", ["offline-copy"], [("offline-copy", "pending-changes", "fresh")])],
   [X("1a", 1, "The phone has too little free space.", [
      S("ana", "Tap Download.", "\"Lisbon needs 310 MB; you have 120 MB free.\"", "phone", "Offline download", "no-space", ["offline-copy"], [("offline-copy", "none", "downloading"), ("offline-copy", "downloading", "none")])], FAIL("No offline copy."), "screen:Offline download:no-space"),
    X("1b", 1, "Ana is on the free plan.", [
      S("ana", "Tap Download.", "\"Offline access is part of Pro.\"", "phone", "Offline download", "paywall")], FAIL("No offline copy."), "condition:free-plan"),
    X("1c", 1, "The wifi drops at 60%.", [
      S("system", "The download stalls.", "\"Paused. We'll carry on when you're back online.\"", "phone", "Offline download", "downloading", ["offline-copy"], [("offline-copy", "none", "downloading")])], R(1), "condition:weak-signal"),
    X("2a", 2, "She never downloaded the trip.", [
      S("ana", "Open the app in the metro.", "The trip opens from what the phone last showed: names and times, no map.", "phone", "Trips", "offline", ["offline-copy"]),
      S("ana", "Tap the next place.", "A grey map: \"Maps aren't available offline\".", "phone", "Map", "offline-no-tiles")], FAIL("She has the name and address only."), "object:offline-copy:none"),
    X("2b", 2, "Ben changed today's plan after she downloaded.", [
      S("ana", "Open the trip.", "Yesterday's version of today, with \"Last updated 14 hours ago\".", "phone", "Itinerary", "offline", ["offline-copy"], [("offline-copy", "fresh", "stale")])], R(3), "object:offline-copy:stale",
      note="The copy became stale when Ben saved, on his phone, in another use case. The step that shows it is not the step that caused it."),
    X("2c", 2, "Her phone is still on New York time.", [
      S("ana", "Open the trip at 09:00 in Lisbon.", "It opens on today in Lisbon, not on yesterday.", "phone", "Itinerary", "offline")], R(3), "condition:device-tz-differs"),
    X("3a", 3, "The next place was added after the download.", [
      S("ana", "Tap the place.", "Name only: \"Details will load when you're online\".", "phone", "Place sheet", "offline-no-details", ["item"])], R(4), "screen:Place sheet:offline-no-details"),
    X("5a", 5, "While she was offline Ben moved the same place to tomorrow.", [
      S("system", "The phone's change and Ben's change touch the same item.", "\"1 change needs you\": Ana marked it visited today; Ben moved it to tomorrow.", "phone", "Sync conflicts", "list", ["offline-copy", "item"], [("offline-copy", "pending-changes", "conflicted")]),
      S("ana", "Choose Keep mine.", "The place is on today, visited. Ben is told.", "phone", "Sync conflicts", "list", ["offline-copy", "item"], [("offline-copy", "conflicted", "fresh")])], OK("Synced, with one choice made."), "object:offline-copy:conflicted"),
    X("5a.1a", "5a.1", "Ben deleted the place.", [
      S("system", "Ana's note has no item to sit on.", "\"Ben removed Miradouro da Graça. We kept your note in Day 3's notes.\"", "phone", "Sync conflicts", "orphan-note", ["item", "offline-copy"], [("offline-copy", "pending-changes", "fresh")])], OK("Synced; the visit is not recorded."), "object:item:removed"),
    X("5b", 5, "The signal comes and goes.", [
      S("system", "Three of five changes are sent before the signal drops.", "\"2 changes waiting to sync\".", "phone", "Itinerary", "offline", ["offline-copy"])], R(5), "condition:weak-signal",
      note="A partial result over a collection of pending changes. The object has one state, pending-changes, before and after."),
    X("5c", 5, "Ana was removed from the trip while offline.", [
      S("system", "The server refuses the changes.", "\"You're no longer on this trip.\" The trip and its download disappear.", "phone", "Trips", "list", ["offline-copy", "membership"], [("offline-copy", "pending-changes", "fresh")])], FAIL("Her changes are dropped."),
      note="Wanted transition: pending-changes → none. Used the nearest declared one.")],
   {"screen:Map:offline-no-tiles": H("2a"), "screen:Offline download:paywall": H("1b"), "screen:Sync conflicts:orphan-note": H("5a.1a")},
   start={"seed": "lisbon-day-2"})

uc("uc-road-02", "Reshuffle today when the weather turns", "on-the-road", ["ana", "ben"],
   "Day 3: it is pouring and today was Sintra.", "Today and tomorrow are swapped around, bookings still fit, and Ben has the same plan.", "weekly",
   [S("ana", "Open the app at breakfast.", "The trip opens on Today, Day 3.", "phone", "Trips", "list", ["trip"], [("trip", "planning", "in-progress")],
      note="The trip became in-progress at midnight in Lisbon. Nobody did that; it is put on this step so it is not 'uncaused'."),
    S("ana", "Drag Sintra to tomorrow and the tile museum to today.", "Both days re-time themselves.", "phone", "Itinerary", "days", ["item", "route"], [("route", "optimized", "stale"), ("route", "stale", "computed")]),
    S("ana", "Mark the viewpoint Skipped.", "It greys out and drops out of the route.", "phone", "Itinerary", "days", ["item"], [("item", "scheduled", "skipped")]),
    S("system", "Send the changes to Ben.", "On Ben's phone: \"Ana changed today's plan\"; the days rearrange.", "phone", "Itinerary", "changed-by-other", ["item"])],
   [X("1a", 1, "It is 00:30 in Lisbon and Ana's phone is still on New York time.", [
      S("ana", "Open the app.", "Today is Day 3, by Lisbon's date.", "phone", "Trips", "list", ["trip"], [("trip", "planning", "in-progress")])], R(2), "condition:device-tz-differs"),
    X("2a", 2, "Tomorrow already has a 13:00 lunch booked in Lisbon, an hour from Sintra.", [
      S("ana", "Drag Sintra to tomorrow.", "A red bar: \"Sintra (all day) overlaps Lunch at Ramiro, 13:00\".", "phone", "Itinerary", "time-clash", ["item", "reservation"])], R(3), "screen:Itinerary:time-clash"),
    X("2b", 2, "Sintra has timed tickets for today.", [
      S("ana", "Drag Sintra to tomorrow.", "\"Pena Palace has a ticket for today, 10:30. Moving it here does not change your booking.\"", "phone", "Itinerary", "days", ["item", "reservation"])], R(3)),
    X("2c", 2, "Tomorrow is the last day and the flight leaves at 09:40.", [
      S("ana", "Drag Sintra to tomorrow.", "\"This is after your flight home.\"", "phone", "Itinerary", "time-clash", ["item", "reservation"])], R(3)),
    X("2d", 2, "She has no signal.", [
      S("ana", "Drag Sintra to tomorrow.", "Moved on her phone; \"1 change waiting to sync\". Travel times show a dash.", "phone", "Itinerary", "offline", ["item", "offline-copy"], [("offline-copy", "fresh", "pending-changes")])], R(3), "condition:offline"),
    X("3a", 3, "She skipped the wrong one.", [
      S("ana", "Tap Undo.", "It is back in the route.", "phone", "Itinerary", "days", ["item"], [("item", "scheduled", "skipped"), ("item", "skipped", "scheduled")])], R(3)),
    X("4a", 4, "Ben is offline and already on the train to Sintra.", [
      S("system", "The change does not reach Ben.", "His phone shows the old plan.", "phone", "Itinerary", "offline", ["offline-copy"], [("offline-copy", "fresh", "stale")])], FAIL("Ben and Ana are following different plans."), "object:offline-copy:stale"),
    X("4b", 4, "Ben moved the museum to Day 4 a moment before.", [
      S("system", "Ana's move arrives after Ben's.", "The museum is on today; Ben sees \"Ana moved this\".", "phone", "Itinerary", "conflict-banner", ["item"])], OK("Ana's plan stands."), "condition:other-editor"),
    X("2e", 2, "The routes provider is failing.", [
      S("ana", "Drag Sintra to tomorrow.", "The days change; travel times show a dash and \"Couldn't work out travel times\".", "phone", "Itinerary", "days", ["route"], [("route", "optimized", "stale")])], R(3), "condition:maps-down")],
   {"screen:Itinerary:offline": H("2d"), "screen:Itinerary:conflict-banner": H("4b")},
   start={"seed": "lisbon-day-3"})

uc("uc-money-01", "Log a dinner paid in euros and split it unevenly", "fair-money", ["ben", "ana"],
   "Ben pays for dinner; Ana did not drink.", "The dinner is in the budget, each share is right, and Ana can see what she owes.", "daily",
   [S("ben", "Open Budget, tap Add expense, type Dinner at Ramiro, 86 EUR, paid by Ben.", "\"≈ $93.40 at today's rate.\"", "phone", "Budget", "summary", ["expense"]),
    S("ben", "Choose Split unevenly and type 36 for himself, 50 for Ana… then correct to 50 and 36.", "\"Adds up to €86.\"", "phone", "Expense form", "form"),
    S("ben", "Save.", "The budget total goes up. \"Ana owes you €36.\"", "phone", "Expense form", "custom-split", ["expense"], [("expense", N, "logged")]),
    S("system", "Send the expense to Ana.", "On Ana's phone, in pounds: \"You owe Ben £30.90\".", "phone", "Budget", "mixed-currencies", ["expense"])],
   [X("1a", 1, "Ben has no signal in the restaurant.", [
      S("ben", "Type the expense.", "\"≈ $92.80, at Tuesday's rate. We'll update it when you're online.\"", "phone", "Expense form", "offline-rate", ["expense"]),
      S("ben", "Split and save.", "Saved on the phone.", "phone", "Expense form", "custom-split", ["expense"], [("expense", N, "pending-sync")]),
      S("system", "Signal returns.", "The expense syncs; the dollar amount moves to $93.40.", "phone", "Budget", "summary", ["expense"], [("expense", "pending-sync", "logged")])], R(4), "condition:offline"),
    X("2a", 2, "The shares do not add up to the bill.", [
      S("ben", "Type 36 and 40.", "\"€10 left to assign.\" Save is off.", "phone", "Expense form", "split-mismatch")], R(2), "screen:Expense form:split-mismatch"),
    X("2b", 2, "A friend who is not on the trip was at the table.", [
      S("ben", "Tap Add person and type Cleo.", "Cleo is in the split as a name only; she cannot see it.", "phone", "Expense form", "custom-split", ["membership"])], R(3),
      note="Cleo has no membership state and is not a persona."),
    X("3a", 3, "Ana logs the same dinner at the same moment.", [
      S("ana", "Add Dinner, 86 EUR, paid by Ben.", "The budget shows two dinners.", "phone", "Budget", "summary", ["expense"], [("expense", N, "logged")])], FAIL("The dinner is counted twice until someone notices."), "condition:other-editor"),
    X("3b", 3, "The dinner takes food spending past the budget they set.", [
      S("ben", "Save.", "\"Food: €40 over budget.\"", "phone", "Budget", "over-budget", ["expense"], [("expense", N, "logged")])], R(4), "screen:Budget:over-budget"),
    X("4a", 4, "Ana thinks the amount is wrong and edits it.", [
      S("ana", "Open the expense and change 86 to 68.", "Saved. Ben is told: \"Ana changed Dinner at Ramiro\".", "phone", "Expense form", "form", ["expense"])], OK("The expense is changed; the history shows both amounts."),
      note="An edit that changes no state.")],
   {"screen:Expense form:offline-rate": H("1a"), "screen:Budget:mixed-currencies": NA("It is the main scenario.", "claude"), "object:expense:pending-sync": H("1a")},
   start={"seed": "lisbon-day-2"})

uc("uc-money-02", "Settle up after the trip", "fair-money", ["ana", "ben"],
   "Home again; Ana wants the money sorted before everyone forgets.", "Nobody owes anybody, and both can see that.", "rarely",
   [S("ana", "Open the trip's budget and tap Settle up.", "\"Ben owes Ana $112.30\": one payment, worked out from 23 expenses.", "phone", "Budget", "summary", ["expense", "trip"]),
    S("ana", "After Ben's bank transfer arrives, tap Mark as paid.", "\"All settled.\"", "phone", "Settle up", "balances", ["expense"], [("expense", "logged", "settled")],
      note="23 expenses change state in one tap. The payment itself is a thing with states (asked, paid, confirmed) and is not an object here."),
    S("system", "Tell Ben.", "\"Ana marked your $112.30 as paid.\"", "phone", "Settle up", "all-settled", ["expense"])],
   [X("1a", 1, "A third member left the trip owing money.", [
      S("ana", "Tap Settle up.", "\"Cleo left this trip. She still owes $40.\"", "phone", "Settle up", "member-left", ["membership", "expense"])], R(2), "object:membership:left"),
    X("1b", 1, "The trip is not over.", [
      S("ana", "Tap Settle up on Day 3.", "Balances so far; later expenses will open them again.", "phone", "Settle up", "balances", ["trip", "expense"])], R(2), "object:trip:in-progress"),
    X("2a", 2, "Ben sends $100, not $112.30.", [
      S("ana", "Tap Mark as paid and change the amount to 100.", "\"Ben owes Ana $12.30.\"", "phone", "Settle up", "balances", ["expense"])], FAIL("Not settled."),
      note="Some of the 23 expenses are settled and some not, or one is part-settled. The expense's states cannot say which."),
    X("2b", 2, "Ben marks it paid himself before sending anything.", [
      S("ben", "Tap Mark as paid.", "\"All settled.\" Ana is told and can undo it.", "phone", "Settle up", "balances", ["expense"], [("expense", "logged", "settled")])], OK("Settled on Ben's word."), "persona:ben"),
    X("3a", 3, "Ben remembers a taxi a week later.", [
      S("ben", "Add Taxi, 18 EUR, paid by Ben.", "\"Ana owes Ben $9.80.\" All settled is gone.", "phone", "Budget", "summary", ["expense"], [("expense", N, "logged")])], FAIL("Open again.")),
    X("3b", 3, "Ana corrects an expense that was already settled.", [
      S("ana", "Change Dinner from 86 to 68.", "\"This was settled. Ben now owes Ana $9.70.\"", "phone", "Expense form", "form", ["expense"], [("expense", "settled", "reopened")])], FAIL("Open again."), "object:expense:reopened")],
   {},
   start={"seed": "lisbon-past", "note": "Needs a trip in state past with expenses logged (uc-money-01, many times)."})

uc("uc-guide-01", "Publish the trip as a guide; a stranger copies it", "share-guide", ["ana", "rui"],
   "A colleague asks Ana for her Lisbon tips.", "The guide is public without Ana's private details, and Rui has his own editable copy.", "rarely",
   [S("ana", "On the trip, choose Share, then Publish as guide.", "Options: hide dates, costs, bookings, notes.", "desk", "Itinerary", "days", ["trip", "guide"]),
    S("ana", "Leave costs and bookings hidden, press Publish, copy the link.", "\"Your guide is live.\"", "desk", "Publish guide", "options", ["guide"], [("guide", N, "published")]),
    S("rui", "Open the link.", "The guide: days, map, Ana's notes. No sign-in asked.", "public", "Guide", "view", ["guide"]),
    S("rui", "Press Copy to my trips.", "\"Sign up to keep this trip.\"", "public", "Guide", "view"),
    S("rui", "Sign up.", "A new trip of his own with the same places and no dates.", "public", "Guide", "copy-sign-up", ["trip", "item"], [("trip", N, "planning"), ("item", N, "unscheduled")])],
   [X("2a", 2, "Three of Ana's notes hold private details (a door code, a phone number).", [
      S("ana", "Press Publish.", "\"3 notes look private. Review them?\"", "desk", "Publish guide", "has-private"),
      S("ana", "Hide two, keep one.", "\"Your guide is live.\"", "desk", "Publish guide", "published", ["guide"], [("guide", N, "published")])], R(3), "screen:Publish guide:has-private"),
    X("1a", 1, "Ben, an editor, tries to publish.", [
      S("ben", "Choose Share.", "Publish as guide is not offered: only the owner can.", "desk", "Itinerary", "days")], FAIL("Not published."), "persona:ben"),
    X("3a", 3, "Ana unpublished the guide last week.", [
      S("rui", "Open the link.", "\"This guide is no longer available.\"", "public", "Guide", "removed", ["guide"], [("guide", "published", "unpublished")])], FAIL("Rui sees nothing."), "object:guide:unpublished",
      note="The transition is Ana's, a week earlier, in a flow that is not written. It sits on Rui's step so it is not 'uncaused'."),
    X("3b", 3, "Ana has changed the trip since publishing.", [
      S("ana", "Add a restaurant to Day 2.", "A bar on the trip: \"Your guide is out of date. Update it?\"", "desk", "Itinerary", "days", ["guide", "item"], [("guide", "published", "out-of-date"), ("item", N, "scheduled")]),
      S("ana", "Press Update.", "The guide shows the restaurant.", "desk", "Publish guide", "published", ["guide"], [("guide", "out-of-date", "published")])], R(3), "object:guide:out-of-date"),
    X("4a", 4, "Rui already has an account and is signed in.", [
      S("rui", "Press Copy to my trips.", "The new trip opens at once.", "public", "Guide", "view", ["trip", "item"], [("trip", N, "planning"), ("item", N, "unscheduled")])], OK("Copied without the sign-up step."), "condition:signed-out",
      note="The main scenario is the signed-out one, so the 'signed-out' candidate is handled by its opposite."),
    X("5a", 5, "Rui leaves the sign-up form and comes back the next day.", [
      S("rui", "Open the link again.", "The guide. Nothing remembers that he wanted a copy.", "public", "Guide", "view")], R(4)),
    X("5b", 5, "Ana updates the guide after Rui copied it.", [
      S("rui", "Open the guide a month later.", "\"Updated since you copied it.\" His trip is unchanged.", "public", "Guide", "updated-since-copy", ["guide"])], OK("Rui's copy is his own."), "screen:Guide:updated-since-copy")],
   {"screen:Guide:removed": H("3a"), "screen:Guide:copy-sign-up": NA("It is the main scenario.", "claude"), "screen:Publish guide:published": H("2a")},
   start={"seed": "lisbon-past"})

write("wanderlist", project, ucs)
