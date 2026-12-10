#!/usr/bin/env python3
"""Writes clinic-B/.journeys (project.json, use-cases/*.json)."""
import json, os
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.journeys')
os.makedirs(os.path.join(ROOT, 'use-cases'), exist_ok=True)

def scr(surface, desc, states=None, **kw):
    d = {"status": "missing", "surface": surface, "description": desc}
    if states: d["states"] = states
    d.update(kw); return d

project = {
  "version": 2,
  "project": {"name": "Clinic appointments", "subject": "Priya",
              "description": "A small clinic's appointment app: patients book on the phone or web, the front desk and clinicians work on the web."},
  "surfaces": {
    "phone": {"label": "Patient app (phone)", "viewport": {"width": 390, "height": 844}},
    "web":   {"label": "Clinic web app", "viewport": {"width": 1280, "height": 800}},
    "sms":   {"label": "Text messages", "frame": "phone"}
  },
  "personas": {
    "patient":   {"label": "Priya", "description": "A patient who books and manages her own visits, mostly on her phone.", "roles": []},
    "frontdesk": {"label": "Dana", "description": "Front-desk staff: runs the day's schedule, books for people who phone, handles no-shows and fees.", "roles": ["staff"]},
    "clinician": {"label": "Dr Osei", "description": "A clinician who sees patients in person and by video, and sets her own hours.", "roles": ["clinician"]}
  },
  "actors": {
    "insurer":  {"label": "Insurer", "kind": "external"},
    "sms":      {"label": "SMS carrier", "kind": "external"},
    "payments": {"label": "Card processor", "kind": "external"},
    "clock":    {"label": "Clock", "kind": "timer"}
  },
  "goals": {
    "get-care":     {"title": "See a clinician when I need to", "personas": ["patient"]},
    "change-plans": {"title": "Change my plans without a fuss", "personas": ["patient"]},
    "run-day":      {"title": "Keep the day's schedule full, accurate and paid for", "personas": ["frontdesk"]},
    "my-time":      {"title": "Decide when I see patients", "personas": ["clinician"]}
  },
  "groups": [
    {"id": "booking", "label": "Booking"},
    {"id": "changes", "label": "Reschedule and cancel"},
    {"id": "waitlist", "label": "Waitlist"},
    {"id": "visits", "label": "Before and at the visit"},
    {"id": "schedule", "label": "Availability"}
  ],
  "screens": {
    "Home": scr("phone", "The patient's upcoming visits and a Book button.", {
      "upcoming":   {"label": "Upcoming visits", "default": True},
      "waitlisted": {"label": "On a waitlist", "when": "object:waitlist-entry:waiting"},
      "offer":      {"label": "A time is being held for you", "when": "object:waitlist-entry:offered"}}),
    "New appointment": scr("phone", "Choose the reason (check-up, follow-up, telehealth) and the clinician."),
    "Pick a time": scr("phone", "Free times for the chosen clinician.", {
      "times":   {"label": "Free times", "default": True},
      "full":    {"label": "No free times; join the waitlist"},
      "offline": {"label": "Offline", "when": "condition:offline"}}),
    "Confirm booking": scr("phone", "Review reason, clinician and time, then confirm. Also used to confirm a new time when rescheduling.", {
      "review":    {"label": "Review", "default": True},
      "slot-gone": {"label": "That time is no longer available"}}),
    "Insurance details": scr("phone", "Insurer and member number, or pay yourself."),
    "Appointment": scr("phone", "One visit: when, who, why, with Reschedule and Cancel.", {
      "booked":           {"label": "Booked", "default": True},
      "late":             {"label": "Less than 24 hours away", "when": "condition:late-change"},
      "cancelled":        {"label": "Cancelled", "when": "object:appointment:cancelled"},
      "coverage-problem": {"label": "Insurance problem", "when": "object:insurance-check:not-covered"}}),
    "Cancel appointment": scr("phone", "Confirm the cancellation.", {
      "free":        {"label": "No fee", "default": True},
      "fee-warning": {"label": "$40 late-cancel fee", "when": "condition:late-change"}}),
    "Waitlist offer": scr("phone", "A freed time held for 30 minutes: Accept or Decline.", {
      "offer":   {"label": "Offer, with countdown", "default": True},
      "expired": {"label": "Offer expired", "when": "object:waitlist-entry:expired"}}),
    "Join visit": scr("phone", "Telehealth lobby, opened from the video link.", {
      "ready":   {"label": "Clinician is in; join", "default": True},
      "waiting": {"label": "Waiting for the clinician"}}),
    "Text message": scr("sms", "The patient's own messaging app showing a text from the clinic.", None, external=True),
    "Video visit": scr("phone", "The video call, run by the video provider.", None, external=True),
    "Schedule": scr("web", "The day's visits per clinician, with coverage and arrival marks.", {
      "day": {"label": "Day view", "default": True}}),
    "Book for patient": scr("web", "Front desk: find the patient, pick reason, clinician and time.", {
      "search":   {"label": "Find the patient", "default": True},
      "no-match": {"label": "No patient found"}}),
    "Appointment detail": scr("web", "Front desk's view of one visit: patient, coverage, fee, arrival.", {
      "summary":          {"label": "Summary", "default": True},
      "coverage-problem": {"label": "Not covered", "when": "object:insurance-check:not-covered"},
      "check-failed":     {"label": "Couldn't check insurance", "when": "object:insurance-check:failed"},
      "fee-due":          {"label": "Fee owed", "when": "object:fee:due"},
      "no-show":          {"label": "No-show", "when": "object:appointment:no-show"}}),
    "Override fee": scr("web", "Waive or refund a fee, with a reason."),
    "Availability": scr("web", "A clinician's weekly hours, visit lengths and reasons offered.", {
      "week":     {"label": "Week", "default": True},
      "conflict": {"label": "Booked visits in the hours being closed"}})
  },
  "objects": {
    "appointment": {
      "label": "Appointment", "description": "One patient, one clinician, one time, one reason (check-up, follow-up or telehealth).",
      "states": {"booked": {}, "cancelled": {}, "completed": {"label": "Attended"}, "no-show": {}},
      "transitions": [
        {"from": None, "to": "booked"},
        {"from": "booked", "to": "cancelled"},
        {"from": "booked", "to": "completed"},
        {"from": "booked", "to": "no-show"}]},
    "slot": {
      "label": "Slot", "description": "A bookable time with one clinician.",
      "states": {"open": {}, "taken": {"label": "Full"}, "offered": {"label": "Held for a waitlisted patient"}, "closed": {"label": "Withdrawn by the clinician"}},
      "transitions": [
        {"from": None, "to": "open"},
        {"from": "open", "to": "taken"},
        {"from": "taken", "to": "open"},
        {"from": "taken", "to": "offered"},
        {"from": "offered", "to": "taken"},
        {"from": "offered", "to": "open"},
        {"from": "open", "to": "closed"}]},
    "waitlist-entry": {
      "label": "Waitlist entry", "description": "One patient waiting for a full time.",
      "states": {"waiting": {}, "offered": {}, "accepted": {}, "expired": {}, "left": {}, "lapsed": {"label": "The day passed with no opening"}},
      "transitions": [
        {"from": None, "to": "waiting"},
        {"from": "waiting", "to": "offered"},
        {"from": "offered", "to": "accepted"},
        {"from": "offered", "to": "waiting"},
        {"from": "offered", "to": "expired", "cause": "timer"},
        {"from": "waiting", "to": "left"},
        {"from": "waiting", "to": "lapsed", "cause": "timer"}]},
    "insurance-check": {
      "label": "Insurance check", "description": "The clinic's eligibility check with the insurer for one appointment.",
      "states": {"pending": {}, "verified": {"label": "Covered"}, "not-covered": {}, "failed": {"label": "Couldn't check"}, "self-pay": {}},
      "transitions": [
        {"from": None, "to": "pending"},
        {"from": None, "to": "self-pay"},
        {"from": "pending", "to": "verified"},
        {"from": "pending", "to": "not-covered"},
        {"from": "pending", "to": "failed"},
        {"from": "not-covered", "to": "pending"},
        {"from": "not-covered", "to": "self-pay"},
        {"from": "failed", "to": "verified"}]},
    "fee": {
      "label": "Late-cancel fee", "description": "The $40 charged for cancelling less than 24 hours before a visit.",
      "states": {"due": {}, "paid": {}, "waived": {}},
      "transitions": [
        {"from": None, "to": "due"},
        {"from": "due", "to": "paid"},
        {"from": "due", "to": "waived"},
        {"from": "paid", "to": "waived"}]}
  },
  "conditions": {
    "offline":      {"label": "Offline", "surfaces": ["phone"]},
    "late-change":  {"label": "Less than 24 hours before the visit", "concerns": ["group:changes"]},
    "sms-off":      {"label": "No mobile number, or texts opted out", "concerns": ["actor:sms"]},
    "no-insurance": {"label": "No insurance on file", "concerns": ["object:insurance-check"]}
  },
  "rules": {
    "r-offline": {
      "text": "Offline, the patient app shows the last-loaded visits read-only; booking, changing, cancelling and accepting an offer are refused with \"Needs a connection\".",
      "decides": "condition:offline"},
    "r-sms-off": {
      "text": "A patient with no mobile number or with texts opted out gets every message as an in-app notification and an email instead; nothing waits on a text.",
      "decides": "condition:sms-off"},
    "r-slot-gone": {
      "text": "If a time stops being bookable while someone is booking it (taken, or closed by the clinician), confirming fails with \"That time is no longer available\" and returns to the time picker.",
      "decides": "object:slot:closed"},
    "r-cancel-stops": {
      "text": "When an appointment is cancelled, everything scheduled for it stops at once: reminders, the insurance check and the video link.",
      "decides": "object:appointment:cancelled", "appliesTo": {"groups": ["visits"]}},
    "r-over-attended": {
      "text": "An attended visit is read-only: it cannot be rescheduled or cancelled, and nothing more is sent for it.",
      "decides": "object:appointment:completed"},
    "r-over-no-show": {
      "text": "A visit marked no-show is read-only for the patient; only the front desk can reopen it.",
      "decides": "object:appointment:no-show"}
  }
}

def freq(c): return {"cadence": c, "by": "claude", "confirmed": False}
def own(decision, **kw):
    d = {"decision": decision}; d.update(kw); d["by"] = "owner"; return d
P, W, S = "phone", "web", "sms"

ucs = []

# 1 ---------------------------------------------------------------
ucs.append({
  "id": "uc-booking-01", "title": "Book an appointment", "goal": "get-care", "personas": ["patient"],
  "group": "booking", "status": "wanted", "origin": "brief",
  "trigger": "Priya needs a check-up, a follow-up or a telehealth visit.",
  "outcome": "The visit is booked with the clinician she chose and shows on her Home screen.",
  "frequency": freq("daily"),
  "start": {"objects": {"appointment": None, "slot": "open", "insurance-check": None}},
  "steps": [
    {"actor": "patient", "action": "Tap Book.", "response": "The reasons and clinicians are listed.",
     "surface": P, "screen": "Home", "screenState": "upcoming", "ends": {"screen": "New appointment"}},
    {"actor": "patient", "action": "Choose the reason (check-up, follow-up or telehealth) and a clinician.",
     "response": "That clinician's free times for the reason show.",
     "surface": P, "screen": "New appointment", "objects": ["slot"], "ends": {"screen": "Pick a time", "screenState": "times"}},
    {"actor": "patient", "action": "Pick a time.", "response": "A summary shows reason, clinician, time and the insurance on file.",
     "surface": P, "screen": "Pick a time", "screenState": "times", "objects": ["slot"],
     "ends": {"screen": "Confirm booking", "screenState": "review"}},
    {"actor": "patient", "action": "Confirm.", "response": "The visit is booked; the clinic starts checking her insurance.",
     "surface": P, "screen": "Confirm booking", "screenState": "review",
     "ends": {"screen": "Appointment", "screenState": "booked"},
     "transitions": [{"object": "appointment", "from": None, "to": "booked"},
                     {"object": "slot", "from": "open", "to": "taken"},
                     {"object": "insurance-check", "from": None, "to": "pending"}]}
  ],
  "extensions": [
    {"id": "*a", "at": "*", "when": "The phone has no connection.", "candidates": ["condition:offline"],
     "steps": [{"actor": "patient", "action": "Try to carry on.", "response": "Times can't load: \"Needs a connection\". Nothing is booked.",
                "surface": P, "screen": "Pick a time", "screenState": "offline"}],
     "end": {"outcome": "failure", "text": "Not booked."}},
    {"id": "3a", "at": 3, "when": "The clinician has no free time on the day she wants.",
     "steps": [{"actor": "patient", "action": "Look at the day.", "response": "Every time is full; Join waitlist is offered beside each.",
                "surface": P, "screen": "Pick a time", "screenState": "full", "objects": ["slot"]}],
     "end": {"continues": "uc-waitlist-01"}},
    {"id": "4a", "at": 4, "when": "Someone else took the time, or the clinician closed it, while she was confirming.",
     "steps": [{"actor": "patient", "action": "Confirm.", "response": "\"That time is no longer available.\" Back to the times.",
                "surface": P, "screen": "Confirm booking", "screenState": "slot-gone",
                "ends": {"screen": "Pick a time", "screenState": "times"}}],
     "end": {"rejoin": 3}},
    {"id": "4b", "at": 4, "when": "She has no insurance on file.", "candidates": ["condition:no-insurance"],
     "steps": [{"actor": "patient", "action": "Tap Confirm.", "response": "She is asked for her insurer and member number, or to pay herself.",
                "surface": P, "screen": "Confirm booking", "screenState": "review", "ends": {"screen": "Insurance details"}},
               {"actor": "patient", "action": "Enter insurer and member number, save.", "response": "The summary now shows the insurance.",
                "surface": P, "screen": "Insurance details", "ends": {"screen": "Confirm booking", "screenState": "review"}}],
     "end": {"rejoin": 4}},
    {"id": "4b.2a", "at": "4b.2", "when": "She has no insurance and chooses to pay herself.",
     "steps": [{"actor": "patient", "action": "Choose \"I'll pay myself\".", "response": "The visit is booked as self-pay; no insurance check is made.",
                "surface": P, "screen": "Insurance details", "ends": {"screen": "Appointment", "screenState": "booked"},
                "transitions": [{"object": "appointment", "from": None, "to": "booked"},
                                {"object": "slot", "from": "open", "to": "taken"},
                                {"object": "insurance-check", "from": None, "to": "self-pay"}]}],
     "end": {"outcome": "success", "text": "Booked as self-pay."}}
  ],
  "decisions": {
    "condition:offline": own("handled", extensions=["*a"]),
    "screen:Pick a time:full": own("handled", extensions=["3a"]),
    "screen:Confirm booking:slot-gone": own("handled", extensions=["4a"]),
    "object:slot:closed": own("handled", extensions=["4a"]),
    "condition:no-insurance": own("handled", extensions=["4b", "4b.2a"])
  }
})

# 2 ---------------------------------------------------------------
ucs.append({
  "id": "uc-booking-02", "title": "Book for a patient who phones", "goal": "run-day", "personas": ["frontdesk"],
  "group": "booking", "status": "wanted", "origin": "brief",
  "trigger": "A patient phones the clinic, or asks at the desk, instead of using the app.",
  "outcome": "The visit is on the schedule and in the patient's own app, as if they had booked it.",
  "frequency": freq("daily"),
  "start": {"objects": {"appointment": None, "slot": "open", "insurance-check": None}},
  "steps": [
    {"actor": "frontdesk", "action": "Click a free time in the clinician's day.", "response": "Book for patient opens on that time.",
     "surface": W, "screen": "Schedule", "screenState": "day", "objects": ["slot"],
     "ends": {"screen": "Book for patient", "screenState": "search"}},
    {"actor": "frontdesk", "action": "Find the patient by name or date of birth; choose the reason.",
     "response": "The patient's details and insurance on file show.",
     "surface": W, "screen": "Book for patient", "screenState": "search", "requires": "staff"},
    {"actor": "frontdesk", "action": "Confirm the booking.", "response": "The visit is on the schedule, marked \"booked by Dana\"; the insurance check starts.",
     "surface": W, "screen": "Book for patient", "screenState": "search", "requires": "staff",
     "ends": {"screen": "Schedule", "screenState": "day"},
     "views": [{"viewer": "patient", "surface": P, "screen": "Appointment", "screenState": "booked"}],
     "transitions": [{"object": "appointment", "from": None, "to": "booked"},
                     {"object": "slot", "from": "open", "to": "taken"},
                     {"object": "insurance-check", "from": None, "to": "pending"}]}
  ],
  "extensions": [
    {"id": "1a", "at": 1, "when": "The time the caller wants is full.",
     "steps": [{"actor": "frontdesk", "action": "Click the full time, choose Add to waitlist, find the patient.",
                "response": "The patient is on the waitlist for that time and will be texted if it frees up.",
                "surface": W, "screen": "Schedule", "screenState": "day", "requires": "staff",
                "transitions": [{"object": "waitlist-entry", "from": None, "to": "waiting"}]}],
     "end": {"continues": "uc-waitlist-01"}},
    {"id": "2a", "at": 2, "when": "The caller is not a registered patient.",
     "steps": [{"actor": "frontdesk", "action": "Search for the caller.", "response": "No patient found; New patient is offered.",
                "surface": W, "screen": "Book for patient", "screenState": "no-match"},
               {"actor": "frontdesk", "action": "Enter name, date of birth and mobile number; save.", "response": "The new patient is selected.",
                "surface": W, "screen": "Book for patient", "screenState": "no-match", "requires": "staff",
                "ends": {"screen": "Book for patient", "screenState": "search"}}],
     "end": {"rejoin": 3}},
    {"id": "3a", "at": 3, "when": "The patient has no insurance on file.", "candidates": ["condition:no-insurance"],
     "steps": [{"actor": "frontdesk", "action": "Ask for the insurer and member number and type them in, or tick Self-pay.",
                "response": "The booking shows the insurance, or Self-pay.",
                "surface": W, "screen": "Book for patient", "screenState": "search", "requires": "staff"}],
     "end": {"rejoin": 3}}
  ],
  "decisions": {
    "screen:Book for patient:no-match": own("handled", extensions=["2a"]),
    "condition:no-insurance": own("handled", extensions=["3a"])
  }
})

# 3 ---------------------------------------------------------------
ucs.append({
  "id": "uc-changes-01", "title": "Reschedule an appointment", "goal": "change-plans", "personas": ["patient"],
  "group": "changes", "status": "wanted", "origin": "brief",
  "trigger": "Something came up and the booked time no longer works.",
  "outcome": "The same visit is at a new time; the old time is free for someone else; reminders follow the new time.",
  "frequency": freq("weekly"),
  "start": {"objects": {"appointment": "booked", "slot": "open"}},
  "steps": [
    {"actor": "patient", "action": "Tap the visit.", "response": "The visit opens.",
     "surface": P, "screen": "Home", "screenState": "upcoming", "objects": ["appointment"],
     "ends": {"screen": "Appointment", "screenState": "booked"}},
    {"actor": "patient", "action": "Tap Reschedule.", "response": "The same clinician's free times show.",
     "surface": P, "screen": "Appointment", "screenState": "booked", "objects": ["appointment", "slot"],
     "ends": {"screen": "Pick a time", "screenState": "times"}},
    {"actor": "patient", "action": "Pick a new time.", "response": "A summary shows the old and the new time.",
     "surface": P, "screen": "Pick a time", "screenState": "times", "objects": ["slot"],
     "ends": {"screen": "Confirm booking", "screenState": "review"}},
    {"actor": "patient", "action": "Confirm.", "response": "The visit moves to the new time; the old time is released; no fee.",
     "surface": P, "screen": "Confirm booking", "screenState": "review", "objects": ["appointment"],
     "ends": {"screen": "Appointment", "screenState": "booked"},
     "transitions": [{"object": "slot", "from": "open", "to": "taken"}]}
  ],
  "extensions": [
    {"id": "2a", "at": 2, "when": "The visit is less than 24 hours away.",
     "steps": [{"actor": "patient", "action": "Open the visit.", "response": "Reschedule is replaced by \"Less than 24 hours: call the clinic to move it, or cancel ($40 fee)\".",
                "surface": P, "screen": "Appointment", "screenState": "late"}],
     "end": {"outcome": "failure", "text": "Not rescheduled in the app; the front desk can move it."}},
    {"id": "3a", "at": 3, "when": "The clinician has no other free time that suits.",
     "steps": [{"actor": "patient", "action": "Look through the days.", "response": "Days are full; she backs out and the visit stays as it was.",
                "surface": P, "screen": "Pick a time", "screenState": "full",
                "ends": {"screen": "Appointment", "screenState": "booked"}}],
     "end": {"outcome": "failure", "text": "The original time is kept."}},
    {"id": "4a", "at": 4, "when": "The new time was taken while she was confirming.",
     "steps": [{"actor": "patient", "action": "Confirm.", "response": "\"That time is no longer available.\" The original time is still hers.",
                "surface": P, "screen": "Confirm booking", "screenState": "slot-gone",
                "ends": {"screen": "Pick a time", "screenState": "times"}}],
     "end": {"rejoin": 3}}
  ],
  "decisions": {
    "condition:late-change": own("handled", extensions=["2a"]),
    "screen:Pick a time:full": own("handled", extensions=["3a"]),
    "screen:Confirm booking:slot-gone": own("handled", extensions=["4a"]),
    "object:appointment:cancelled": own("elsewhere", useCase="uc-changes-02")
  }
})

# 4 ---------------------------------------------------------------
ucs.append({
  "id": "uc-changes-02", "title": "Cancel an appointment", "goal": "change-plans", "personas": ["patient", "frontdesk"],
  "group": "changes", "status": "wanted", "origin": "brief",
  "trigger": "Priya can't or needn't come.",
  "outcome": "The visit is cancelled, the time is free for someone else, and she knows whether it cost her anything.",
  "frequency": freq("weekly"),
  "start": {"objects": {"appointment": "booked", "slot": "taken", "fee": None}},
  "steps": [
    {"actor": "patient", "action": "Tap the visit.", "response": "The visit opens.",
     "surface": P, "screen": "Home", "screenState": "upcoming", "objects": ["appointment"],
     "ends": {"screen": "Appointment", "screenState": "booked"}},
    {"actor": "patient", "action": "Tap Cancel.", "response": "\"Cancel this visit? No fee: it is more than 24 hours away.\"",
     "surface": P, "screen": "Appointment", "screenState": "booked", "objects": ["appointment"],
     "ends": {"screen": "Cancel appointment", "screenState": "free"}},
    {"actor": "patient", "action": "Confirm.", "response": "The visit is cancelled; the time is released; reminders stop.",
     "surface": P, "screen": "Cancel appointment", "screenState": "free",
     "ends": {"screen": "Appointment", "screenState": "cancelled"},
     "transitions": [{"object": "appointment", "from": "booked", "to": "cancelled"},
                     {"object": "slot", "from": "taken", "to": "open"}]}
  ],
  "extensions": [
    {"id": "2a", "at": 2, "when": "The visit is less than 24 hours away.",
     "steps": [{"actor": "patient", "action": "Tap Cancel.", "response": "\"Cancelling now costs $40, charged to your card on file.\"",
                "surface": P, "screen": "Appointment", "screenState": "late",
                "ends": {"screen": "Cancel appointment", "screenState": "fee-warning"}},
               {"actor": "patient", "action": "Confirm anyway.", "response": "The visit is cancelled, the time is released, and a $40 fee is raised.",
                "surface": P, "screen": "Cancel appointment", "screenState": "fee-warning",
                "ends": {"screen": "Appointment", "screenState": "cancelled"},
                "transitions": [{"object": "appointment", "from": "booked", "to": "cancelled"},
                                {"object": "slot", "from": "taken", "to": "open"},
                                {"object": "fee", "from": None, "to": "due"}]},
               {"actor": "payments", "action": "Charge $40 to the card on file.", "response": "The charge goes through; a receipt shows on the cancelled visit.",
                "viewer": "patient", "surface": P, "screen": "Appointment", "screenState": "cancelled",
                "transitions": [{"object": "fee", "from": "due", "to": "paid"}]}],
     "end": {"outcome": "success", "text": "Cancelled; $40 paid."}},
    {"id": "2a.2a", "at": "2a.2", "when": "She decides $40 is not worth it.",
     "steps": [{"actor": "patient", "action": "Tap Keep my visit.", "response": "Nothing changes.",
                "surface": P, "screen": "Cancel appointment", "screenState": "fee-warning",
                "ends": {"screen": "Appointment", "screenState": "late"}}],
     "end": {"outcome": "failure", "text": "Not cancelled."}},
    {"id": "2a.3a", "at": "2a.3", "when": "The card is declined, or there is no card on file.",
     "steps": [{"actor": "payments", "action": "Decline the charge.", "response": "The cancelled visit shows \"$40 owed\"; the front desk sees the fee as owed.",
                "viewer": "patient", "surface": P, "screen": "Appointment", "screenState": "cancelled",
                "views": [{"viewer": "frontdesk", "surface": W, "screen": "Appointment detail", "screenState": "fee-due"}]}],
     "end": {"outcome": "success", "text": "Cancelled; $40 owed, collected at the desk next time."}},
    {"id": "2a.3b", "at": "2a.3", "mode": "after", "when": "She phones the desk with a good reason (illness, the clinic's mistake) and Dana agrees to drop the fee.",
     "steps": [{"actor": "frontdesk", "action": "Open the cancelled visit, click Override fee.", "response": "The fee, its status and a reason box show.",
                "surface": W, "screen": "Appointment detail", "screenState": "summary", "objects": ["fee"],
                "ends": {"screen": "Override fee"}},
               {"actor": "frontdesk", "action": "Choose Waive, type the reason, confirm.",
                "response": "The fee is waived; if it was already paid it is refunded to the card. The reason and Dana's name are kept.",
                "surface": W, "screen": "Override fee", "requires": "staff",
                "ends": {"screen": "Appointment detail", "screenState": "summary"},
                "views": [{"viewer": "patient", "surface": P, "screen": "Appointment", "screenState": "cancelled"}],
                "transitions": [{"object": "fee", "to": "waived"}]}],
     "end": {"outcome": "success", "text": "Cancelled; fee waived."}}
  ],
  "decisions": {
    "condition:late-change": own("handled", extensions=["2a", "2a.3a", "2a.3b"]),
    "object:slot:offered": own("elsewhere", useCase="uc-waitlist-01")
  }
})

# 5 ---------------------------------------------------------------
ucs.append({
  "id": "uc-waitlist-01", "title": "Take a freed time from the waitlist", "goal": "get-care", "personas": ["patient"],
  "group": "waitlist", "status": "wanted", "origin": "brief",
  "trigger": "The time Priya wants is full.",
  "outcome": "When someone cancels, she is offered the time and books it with one tap inside 30 minutes.",
  "frequency": freq("weekly"),
  "start": {"objects": {"slot": "taken", "waitlist-entry": None, "appointment": None, "insurance-check": None}},
  "steps": [
    {"actor": "patient", "action": "Tap Join waitlist on the full time.", "response": "\"You're on the waitlist. We'll text you if it frees up.\"",
     "surface": P, "screen": "Pick a time", "screenState": "full", "objects": ["slot"],
     "ends": {"screen": "Home", "screenState": "waitlisted"},
     "transitions": [{"object": "waitlist-entry", "from": None, "to": "waiting"}]},
    {"actor": "system", "action": "The patient who held the time cancels; hold the time for the first person waiting.",
     "response": "The time is held for Priya for 30 minutes.",
     "transitions": [{"object": "slot", "from": "taken", "to": "offered"},
                     {"object": "waitlist-entry", "from": "waiting", "to": "offered"}]},
    {"actor": "sms", "action": "Deliver the text: \"A time opened with Dr Osei, Thu 10:00. Accept within 30 minutes\" with a link.",
     "response": "The text arrives; Home also shows the offer.",
     "viewer": "patient", "surface": S, "screen": "Text message",
     "views": [{"viewer": "patient", "surface": P, "screen": "Home", "screenState": "offer"}]},
    {"actor": "patient", "action": "Open the link and tap Accept.", "response": "The visit is booked; the clinic starts checking her insurance.",
     "surface": P, "screen": "Waitlist offer", "screenState": "offer", "objects": ["waitlist-entry", "slot"],
     "ends": {"screen": "Appointment", "screenState": "booked"},
     "transitions": [{"object": "waitlist-entry", "from": "offered", "to": "accepted"},
                     {"object": "slot", "from": "offered", "to": "taken"},
                     {"object": "appointment", "from": None, "to": "booked"},
                     {"object": "insurance-check", "from": None, "to": "pending"}]}
  ],
  "extensions": [
    {"id": "2a", "at": 2, "when": "She no longer wants the time before anyone cancels.",
     "steps": [{"actor": "patient", "action": "Tap Leave waitlist on Home.", "response": "She is off the waitlist.",
                "surface": P, "screen": "Home", "screenState": "waitlisted", "ends": {"screen": "Home", "screenState": "upcoming"},
                "transitions": [{"object": "waitlist-entry", "from": "waiting", "to": "left"}]}],
     "end": {"outcome": "failure", "text": "Left the waitlist."}},
    {"id": "2b", "at": 2, "when": "Nobody cancels before the day.",
     "steps": [{"actor": "clock", "action": "The time's day begins with no cancellation.", "response": "The entry lapses; she is told \"No opening came up\" with a Book another time button.",
                "viewer": "patient", "surface": P, "screen": "Home", "screenState": "upcoming",
                "transitions": [{"object": "waitlist-entry", "from": "waiting", "to": "lapsed"}]}],
     "end": {"outcome": "failure", "text": "No time was freed."}},
    {"id": "3a", "at": 3, "when": "The text can't be delivered.", "candidates": ["external:3"],
     "steps": [{"actor": "system", "action": "Send the offer as an app notification and an email instead.",
                "response": "Home shows the offer with its countdown; the 30 minutes are not extended.",
                "viewer": "patient", "surface": P, "screen": "Home", "screenState": "offer"}],
     "end": {"rejoin": 4}},
    {"id": "4a", "at": 4, "when": "30 minutes pass without an answer.",
     "steps": [{"actor": "clock", "action": "The 30 minutes run out.", "response": "The offer expires and passes to the next person waiting; with nobody waiting the time opens to everyone.",
                "viewer": "patient", "surface": P, "screen": "Waitlist offer", "screenState": "expired",
                "transitions": [{"object": "waitlist-entry", "from": "offered", "to": "expired"},
                                {"object": "slot", "from": "offered", "to": "open"}]}],
     "end": {"outcome": "failure", "text": "Offer expired; she is off the waitlist for that time."}},
    {"id": "4b", "at": 4, "when": "She declines the offer.",
     "steps": [{"actor": "patient", "action": "Tap Decline.", "response": "The time passes to the next person waiting (or opens); she stays on the waitlist for later openings.",
                "surface": P, "screen": "Waitlist offer", "screenState": "offer", "ends": {"screen": "Home", "screenState": "waitlisted"},
                "transitions": [{"object": "waitlist-entry", "from": "offered", "to": "waiting"},
                                {"object": "slot", "from": "offered", "to": "open"}]}],
     "end": {"outcome": "failure", "text": "Declined; still waiting."}}
  ],
  "decisions": {
    "object:waitlist-entry:left": own("handled", extensions=["2a"]),
    "object:waitlist-entry:lapsed": own("handled", extensions=["2b"]),
    "external:3": own("handled", extensions=["3a"]),
    "object:waitlist-entry:expired": own("handled", extensions=["4a"]),
    "object:slot:open": own("handled", extensions=["4a", "4b"]),
    "condition:no-insurance": own("not-applicable", reason="Accepting an offer never stops to ask for insurance: 30 minutes is too short. The visit is booked and the front desk follows up from the insurance check.")
  }
})

# 6 ---------------------------------------------------------------
ucs.append({
  "id": "uc-visits-01", "title": "Check a patient's insurance before the visit", "goal": "run-day", "personas": ["frontdesk"],
  "group": "visits", "status": "wanted", "origin": "brief",
  "trigger": "An appointment is booked for a patient with insurance on file.",
  "outcome": "Before the patient arrives, the clinic knows the visit is covered, without Dana phoning anyone.",
  "frequency": freq("daily"),
  "start": {"objects": {"appointment": "booked", "insurance-check": "pending"}},
  "steps": [
    {"actor": "system", "action": "Send the patient's insurer, member number and visit reason to the insurer.",
     "response": "The visit shows \"Checking insurance\" on the schedule.",
     "viewer": "frontdesk", "surface": W, "screen": "Schedule", "screenState": "day", "objects": ["appointment", "insurance-check"]},
    {"actor": "insurer", "action": "Answer that the patient is covered for this visit.", "response": "The visit shows \"Covered\".",
     "viewer": "frontdesk", "surface": W, "screen": "Schedule", "screenState": "day",
     "transitions": [{"object": "insurance-check", "from": "pending", "to": "verified"}]},
    {"actor": "frontdesk", "action": "Look over tomorrow's schedule, open a visit.", "response": "It shows Covered, with the insurer's reference.",
     "surface": W, "screen": "Schedule", "screenState": "day", "ends": {"screen": "Appointment detail", "screenState": "summary"}}
  ],
  "extensions": [
    {"id": "2a", "at": 2, "when": "The insurer says the patient is not covered (lapsed policy, wrong member number).",
     "steps": [{"actor": "insurer", "action": "Answer: not covered, with a reason.", "response": "The visit is flagged for the front desk; the patient is asked in the app to check their insurance details.",
                "viewer": "frontdesk", "surface": W, "screen": "Appointment detail", "screenState": "coverage-problem",
                "views": [{"viewer": "patient", "surface": P, "screen": "Appointment", "screenState": "coverage-problem"}],
                "transitions": [{"object": "insurance-check", "from": "pending", "to": "not-covered"}]},
               {"actor": "frontdesk", "action": "Phone the patient, correct the member number, click Check again.", "response": "The check is sent again.",
                "surface": W, "screen": "Appointment detail", "screenState": "coverage-problem", "requires": "staff",
                "transitions": [{"object": "insurance-check", "from": "not-covered", "to": "pending"}]}],
     "end": {"rejoin": 2}},
    {"id": "2a.2a", "at": "2a.2", "when": "The patient really has no cover and agrees to pay.",
     "steps": [{"actor": "frontdesk", "action": "Mark the visit Self-pay.", "response": "The flag clears; the visit shows Self-pay.",
                "surface": W, "screen": "Appointment detail", "screenState": "coverage-problem", "requires": "staff",
                "ends": {"screen": "Appointment detail", "screenState": "summary"},
                "transitions": [{"object": "insurance-check", "from": "not-covered", "to": "self-pay"}]}],
     "end": {"outcome": "success", "text": "The visit goes ahead as self-pay."}},
    {"id": "2b", "at": 2, "when": "The insurer doesn't answer, or its service is down.", "candidates": ["external:2"],
     "steps": [{"actor": "clock", "action": "Hourly retries run for a day without an answer.", "response": "The visit is flagged \"Couldn't check insurance\".",
                "viewer": "frontdesk", "surface": W, "screen": "Appointment detail", "screenState": "check-failed",
                "transitions": [{"object": "insurance-check", "from": "pending", "to": "failed"}]},
               {"actor": "frontdesk", "action": "Phone the insurer, then mark the visit Covered with the reference given.", "response": "The flag clears; the visit shows \"Covered (checked by Dana)\".",
                "surface": W, "screen": "Appointment detail", "screenState": "check-failed", "requires": "staff",
                "ends": {"screen": "Appointment detail", "screenState": "summary"},
                "transitions": [{"object": "insurance-check", "from": "failed", "to": "verified"}]}],
     "end": {"outcome": "success", "text": "Covered, confirmed by phone."}}
  ],
  "decisions": {
    "object:insurance-check:not-covered": own("handled", extensions=["2a", "2a.2a"]),
    "object:insurance-check:failed": own("handled", extensions=["2b"]),
    "external:2": own("handled", extensions=["2a", "2b"]),
    "condition:no-insurance": own("not-applicable", reason="A check exists only when insurance is on file; self-pay visits never start this use case.")
  }
})

# 7 ---------------------------------------------------------------
ucs.append({
  "id": "uc-visits-02", "title": "Be reminded and turn up", "goal": "get-care", "personas": ["patient", "frontdesk", "clinician"],
  "group": "visits", "status": "wanted", "origin": "brief",
  "trigger": "A booked visit is two days away.",
  "outcome": "Priya is reminded twice, arrives (or joins by video) on time, and the visit is marked attended.",
  "frequency": freq("daily"),
  "start": {"objects": {"appointment": "booked"}},
  "steps": [
    {"actor": "clock", "action": "It is two days before the visit.", "response": "A reminder is sent to the patient's mobile.", "objects": ["appointment"]},
    {"actor": "sms", "action": "Deliver the text: \"Reminder: check-up with Dr Osei, Thu 10:00\" with a link to the visit.", "response": "The text arrives.",
     "viewer": "patient", "surface": S, "screen": "Text message"},
    {"actor": "clock", "action": "It is two hours before the visit.", "response": "A second reminder is sent.", "objects": ["appointment"]},
    {"actor": "sms", "action": "Deliver the text: \"Your visit with Dr Osei is at 10:00 today\".", "response": "The text arrives.",
     "viewer": "patient", "surface": S, "screen": "Text message"},
    {"actor": "frontdesk", "action": "When the patient arrives, mark them Arrived.", "response": "The visit shows as attended.",
     "surface": W, "screen": "Schedule", "screenState": "day", "requires": "staff", "objects": ["appointment"],
     "transitions": [{"object": "appointment", "from": "booked", "to": "completed"}]}
  ],
  "extensions": [
    {"id": "2a", "at": 2, "when": "The text can't be delivered (wrong number, carrier failure).", "candidates": ["external:2"],
     "steps": [{"actor": "system", "action": "Retry once after five minutes, then send an app notification and an email, and flag the mobile number on the visit.",
                "response": "The front desk sees \"Reminder not delivered: check mobile number\" on the visit.",
                "viewer": "frontdesk", "surface": W, "screen": "Appointment detail", "screenState": "summary"}],
     "end": {"rejoin": 3}},
    {"id": "4a", "at": 4, "when": "The two-hour text can't be delivered.", "candidates": ["external:4"],
     "steps": [{"actor": "system", "action": "Send an app notification at once; no retry, there is no time.",
                "response": "The front desk sees \"Reminder not delivered\" on the visit.",
                "viewer": "frontdesk", "surface": W, "screen": "Appointment detail", "screenState": "summary"}],
     "end": {"rejoin": 5}},
    {"id": "4b", "at": 4, "mode": "after", "when": "The visit is a telehealth visit.",
     "steps": [{"actor": "clock", "action": "It is 15 minutes before the visit.", "response": "The video link is created and sent."},
               {"actor": "sms", "action": "Deliver the text: \"Your video visit starts at 10:00. Join:\" with the link.", "response": "The text arrives; the visit in the app shows the same Join button.",
                "viewer": "patient", "surface": S, "screen": "Text message"},
               {"actor": "patient", "action": "Tap the link.", "response": "The lobby shows the clinician is in.",
                "surface": P, "screen": "Join visit", "screenState": "ready", "ends": {"screen": "Video visit"}},
               {"actor": "clinician", "action": "Hold the visit by video, then end the call.", "response": "The visit is marked attended.",
                "surface": W, "screen": "Video visit",
                "views": [{"viewer": "patient", "surface": P, "screen": "Video visit"}],
                "transitions": [{"object": "appointment", "from": "booked", "to": "completed"}]}],
     "end": {"outcome": "success", "text": "Telehealth visit held."}},
    {"id": "4b.3a", "at": "4b.3", "when": "The clinician has not joined yet.",
     "steps": [{"actor": "patient", "action": "Tap the link.", "response": "\"Dr Osei will join soon\"; the lobby lets her in when the clinician arrives.",
                "surface": P, "screen": "Join visit", "screenState": "waiting"}],
     "end": {"rejoin": "4b.4"}},
    {"id": "5a", "at": 5, "when": "The patient has not arrived 15 minutes after the start.",
     "steps": [{"actor": "frontdesk", "action": "Mark the visit No-show.", "response": "The visit shows No-show to the desk and the patient; no fee is charged.",
                "surface": W, "screen": "Schedule", "screenState": "day", "requires": "staff",
                "ends": {"screen": "Appointment detail", "screenState": "no-show"},
                "transitions": [{"object": "appointment", "from": "booked", "to": "no-show"}]}],
     "end": {"outcome": "failure", "text": "Marked no-show."}}
  ],
  "decisions": {
    "external:2": own("handled", extensions=["2a"]),
    "external:4": own("handled", extensions=["4a"]),
    "object:appointment:no-show": own("handled", extensions=["5a"]),
    "permission:5": own("not-applicable", reason="Only front-desk staff see the schedule at all; a patient or clinician never meets this control.")
  }
})

# 8 ---------------------------------------------------------------
ucs.append({
  "id": "uc-schedule-01", "title": "Set my availability", "goal": "my-time", "personas": ["clinician"],
  "group": "schedule", "status": "wanted", "origin": "brief",
  "trigger": "Dr Osei starts at the clinic, or her working hours change.",
  "outcome": "Patients and the front desk can book her only in the hours she set.",
  "frequency": freq("monthly"),
  "start": {"objects": {"slot": None}},
  "steps": [
    {"actor": "clinician", "action": "Open Availability; mark working hours per weekday, the visit length, and which hours take telehealth.",
     "response": "The week shows the bookable times that would result.",
     "surface": W, "screen": "Availability", "screenState": "week"},
    {"actor": "clinician", "action": "Save.", "response": "The times are open for booking from now on.",
     "surface": W, "screen": "Availability", "screenState": "week", "requires": "clinician",
     "transitions": [{"object": "slot", "from": None, "to": "open"}]}
  ],
  "extensions": [
    {"id": "1a", "at": 1, "when": "She is closing hours that were already open (a day off, a shorter Friday).",
     "steps": [{"actor": "clinician", "action": "Clear the hours and save.", "response": "Those times disappear from booking.",
                "surface": W, "screen": "Availability", "screenState": "week", "requires": "clinician",
                "transitions": [{"object": "slot", "from": "open", "to": "closed"}]}],
     "end": {"outcome": "success", "text": "Hours closed."}},
    {"id": "1a.1a", "at": "1a.1", "when": "Some of the hours she is closing already have booked visits.",
     "steps": [{"actor": "clinician", "action": "Clear the hours and save.", "response": "The booked visits in those hours are listed: they stay booked; the free times close; the front desk is asked to move the booked ones.",
                "surface": W, "screen": "Availability", "screenState": "conflict", "requires": "clinician",
                "views": [{"viewer": "frontdesk", "surface": W, "screen": "Schedule", "screenState": "day"}],
                "transitions": [{"object": "slot", "from": "open", "to": "closed"}]}],
     "end": {"outcome": "success", "text": "Free times closed; booked visits kept until the desk moves them."}}
  ],
  "decisions": {
    "screen:Availability:conflict": own("handled", extensions=["1a.1a"])
  }
})

json.dump(project, open(os.path.join(ROOT, 'project.json'), 'w'), indent=2, ensure_ascii=False)
for u in ucs:
    json.dump(u, open(os.path.join(ROOT, 'use-cases', u['id'] + '.json'), 'w'), indent=2, ensure_ascii=False)
print(len(ucs), 'use cases written')
