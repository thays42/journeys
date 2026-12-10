from sclib import *
D, M, O, B = "desktop", "mobile", "os", "browser"
project = {
 "version": 1,
 "project": {"name": "AI chat desktop app", "subject": "Nina",
   "description": "Stress model: an AI chat desktop app (conversations, streaming, artifacts, projects, connectors, limits)."},
 "surfaces": {
   D: {"label": "Desktop app", "viewport": {"width": 1200, "height": 800}},
   M: {"label": "Phone app", "viewport": {"width": 390, "height": 844}},
   O: {"label": "OS notification", "frame": "desktop"},
   B: {"label": "Web browser", "viewport": {"width": 1100, "height": 800}}},
 "groups": [{"id": g, "label": g.capitalize()} for g in ["chat", "limit", "art", "tool", "proj", "admin", "auth", "sync"]],
 "personas": {
   "leo":  {"label": "Leo",  "description": "Free plan. One model, low limits, no projects sharing, no extra usage."},
   "nina": {"label": "Nina", "description": "Paid individual plan. All models, projects, connectors, artifacts, can buy extra usage."},
   "tom":  {"label": "Tom",  "description": "Member of a Team organisation. What he can connect, publish and spend is set by Ada."},
   "ada":  {"label": "Ada",  "description": "Owner of the Team organisation. Sets connector, publishing and spending policy; also uses the app like Tom."}},
 "goals": {
   "answer":  {"title": "Get a useful answer fast", "personas": ["leo", "nina", "tom"]},
   "build":   {"title": "Turn a conversation into something I can use or share", "personas": ["nina", "tom"]},
   "context": {"title": "Have the assistant work from my own material", "personas": ["nina", "tom"]},
   "act":     {"title": "Let the assistant act in my tools without losing control", "personas": ["nina", "tom"]},
   "limits":  {"title": "Know what I can use and what it costs", "personas": ["leo", "nina", "tom"]},
   "govern":  {"title": "Decide what my organisation's people can connect", "personas": ["ada"]}},
 "screens": {
   "Chat":              scr(D, "new thinking streaming complete stopped error limit-warning limit-reached length-warning tool-running branched"),
   "Composer":          scr(D, "empty uploading with-attachments attachment-rejected editing-earlier disabled-limit disabled-offline", "The input box inside Chat; its own screen so its states can be named."),
   "Model picker":      scr(D, "list plan-locked"),
   "Permission prompt": scr(D, "ask write-action org-blocked", "Inline in Chat: Allow once / Always allow / Deny."),
   "Artifact panel":    scr(D, "preview generating code error versions published publish-blocked"),
   "Project":           scr(D, "home empty indexing near-capacity view-only"),
   "Connectors":        scr(D, "list oauth-pending auth-failed needs-reauth admin-disabled"),
   "Sign in":           scr(D, "start code-sent browser-handoff sso wrong-account error choose-org"),
   "Usage":             scr(D, "meters limit-reached extra-usage extra-usage-blocked"),
   "Sidebar":           scr(D, "recents running-elsewhere empty"),
   "OS notification":   scr(O, "response-ready permission-needed limit-reset"),
   "OAuth consent":     scr(B, "consent denied", "The other service's page. Not ours to draw."),
   "Admin console":     scr(B, "connectors confirm-disable tool-policy"),
   "Checkout":          scr(B, "plans paid"),
   "M Chat":            scr(M, "complete streaming-elsewhere error offline tool-unavailable")},
 "objects": {
   "conversation": obj("Conversation", "A tree of turns; the person sees one branch at a time", "new active at-length-limit deleted", "new>active active>at-length-limit active>deleted"),
   "response": obj("Response", "One assistant turn. Produced by the model: length, timing and whether it uses a tool are not ours to choose.",
       "thinking streaming awaiting-tool complete stopped errored cut-off superseded",
       "thinking>streaming thinking>awaiting-tool streaming>awaiting-tool awaiting-tool>streaming streaming>complete streaming>stopped thinking>stopped thinking>errored streaming>errored errored>thinking streaming>cut-off complete>superseded stopped>superseded superseded>complete awaiting-tool>stopped awaiting-tool>errored"),
   "attachment": obj("Attachment", "A file added to a prompt or a project", "uploading processing ready rejected removed", "uploading>processing processing>ready uploading>rejected processing>rejected ready>removed"),
   "artifact": obj("Artifact", "A document or small app the assistant writes; versioned", "generating rendered failed published", "generating>rendered generating>failed failed>generating rendered>generating rendered>published published>rendered"),
   "tool-call": obj("Tool call", "One use of one tool of one connector, inside a response", "proposed awaiting-permission running succeeded failed denied",
       "proposed>awaiting-permission proposed>running awaiting-permission>running awaiting-permission>denied running>succeeded running>failed"),
   "connector": obj("Connector", "A link to an outside service, per person, allowed or not per organisation", "available connecting connected auth-expired disabled-by-admin",
       "available>connecting connecting>connected connecting>available connected>auth-expired auth-expired>connecting connected>available connected>disabled-by-admin available>disabled-by-admin disabled-by-admin>available"),
   "project": obj("Project", "Instructions plus knowledge files, shared by a set of conversations", "empty indexing has-knowledge over-capacity archived", "empty>indexing indexing>has-knowledge has-knowledge>indexing indexing>over-capacity has-knowledge>archived"),
   "quota": obj("Usage allowance", "How much the person can still send, per window and per model. Not really an object: an account-wide fact every screen depends on.",
       "ok warning exhausted extra-usage", "ok>warning warning>exhausted exhausted>ok exhausted>extra-usage extra-usage>ok")},
 "conditions": {
   "offline":         {"label": "Offline", "surfaces": [D, M]},
   "overloaded":      {"label": "The service is busy or erroring"},
   "session-expired": {"label": "Session expired"},
   "free-plan":       {"label": "On the free plan"},
   "org-policy":      {"label": "An organisation policy restricts this"},
   "in-background":   {"label": "The app is not in front (or closed)", "surfaces": [D, O]}},
 "rules": {
   "r-offline":   {"text": "Offline, Send is disabled with \"No connection\"; what is typed is kept; nothing is queued.", "decides": "condition:offline"},
   "r-session":   {"text": "When the session has expired, the next action shows Sign in; afterwards the person is back in the same conversation with their draft.", "decides": "condition:session-expired"},
   "r-overloaded":{"text": "If the service is busy, the response slot shows an error with Retry; the prompt is kept and no usage is counted.", "decides": "condition:overloaded"},
   "r-quota":     {"text": "When the allowance is exhausted, sending is disabled everywhere, with the reset time and the options to carry on.", "decides": "object:quota:exhausted"}}}
AI = "The assistant is the actor here; written as system."
ucs = []
# ---------------------------------------------------------------- 1
ucs.append({"id": "uc-chat-01", "title": "Ask about a PDF and get a streamed answer", "goal": "answer", "personas": ["nina"], "group": "chat", "status": "wanted",
 "trigger": "A 40-page report landed and she has ten minutes.", "outcome": "She has an answer that cites the report, and has asked one follow-up.",
 "frequency": {"cadence": "daily", "unconfirmed": True},
 "steps": [
  s("nina", "Start a new chat and drop the PDF on it.", "A chip shows upload progress, then the file name and page count.", D, "Composer", "with-attachments", ["attachment"], ["attachment:uploading>processing", "attachment:processing>ready"]),
  s("nina", "Type the question, pick the model, press Enter.", "Her prompt is in the thread; a pulsing mark shows the assistant is thinking.", D, "Chat", "thinking", ["conversation", "response", "quota"], ["conversation:new>active"]),
  s("system", "The assistant streams its answer.", "Text appears a few words at a time for 5 to 60 seconds; Stop replaces Send.", D, "Chat", "streaming", t=["response:thinking>streaming"], note=AI + " How long, how much and what it says vary every time."),
  s("system", "The answer finishes.", "Copy, Retry and feedback appear under it; the chat gets a title in the sidebar.", D, "Chat", "complete", t=["response:streaming>complete"]),
  s("nina", "Ask a follow-up.", "Steps 3 and 4 happen again.", D, "Chat", "streaming", note="LOOP: every turn repeats 2-4. Written once.")],
 "extensions": [
  x("1a", 1, "The file is too big or not a type the app reads.", [s("nina", "Drop the file.", "The chip turns red with the reason; Send stays enabled without it.", D, "Composer", "attachment-rejected", t=["attachment:uploading>rejected"])], 1, "object:attachment:rejected"),
  x("1b", 1, "The PDF is a scan with no text layer.", [s("nina", "Drop the file.", "It is accepted and read as page images; this costs more allowance and nothing says so.", D, "Composer", "with-attachments", t=["attachment:uploading>processing", "attachment:processing>ready"])], 2),
  x("2a", 2, "Her allowance is used up.", [s("nina", "Press Enter.", "Send is disabled; a bar gives the reset time.", D, "Composer", "disabled-limit")], "failure|Not asked. Continues in uc-limit-01.", "object:quota:exhausted"),
  x("2b", 2, "Leo, on the free plan, opens the model picker.", [s("leo", "Open the picker.", "The larger models are listed with an Upgrade tag.", D, "Model picker", "plan-locked")], 2, "persona:leo"),
  x("2c", 2, "The PDF and question are longer than the model can take.", [s("nina", "Press Enter.", "\"Your message will exceed the length limit.\" Nothing is sent.", D, "Chat", "length-warning", t=["conversation:active>at-length-limit"])], "failure|Not asked; she has to cut the file down.", "object:conversation:at-length-limit"),
  x("3a", 3, "She presses Stop.", [s("nina", "Press Stop.", "The text stops where it was and stays.", D, "Chat", "stopped", t=["response:streaming>stopped"])], 5, "object:response:stopped"),
  x("3b", 3, "The service is busy.", [
     s("system", "No text arrives.", "An error in place of the answer, with Retry.", D, "Chat", "error", t=["response:thinking>errored"]),
     s("nina", "Press Retry.", "Thinking again.", D, "Chat", "thinking", t=["response:errored>thinking"])], 3, "condition:overloaded"),
  x("3c", 3, "The connection drops half way through the answer.", [s("system", "The text stops.", "Half an answer and \"Connection lost\"; when the connection returns the full answer may or may not be there.", D, "Chat", "error", t=["response:streaming>errored"])], "failure|Half an answer.", "condition:offline"),
  x("3d", 3, "She closes the window while it streams.", [s("nina", "Close the window, reopen it a minute later.", "The answer is complete: it carried on at the server.", D, "Chat", "complete", t=["response:streaming>complete"])], 5, "condition:in-background"),
  x("4a", 4, "The answer misses the point.", [s("nina", "Press Retry.", "A second answer streams; arrows let her flip between the two.", D, "Chat", "branched", t=["response:complete>superseded", "response:thinking>streaming"])], 4, "object:response:superseded")],
 "decisions": {}})
# ---------------------------------------------------------------- 2
ucs.append({"id": "uc-chat-02", "title": "Rewrite an earlier prompt and compare the two answers", "goal": "answer", "personas": ["nina"], "group": "chat", "status": "wanted",
 "trigger": "Three turns in, she sees her second prompt sent the assistant the wrong way.", "outcome": "Two branches exist; she carries on in the better one.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("nina", "Hover the second prompt and click Edit.", "The prompt becomes an editor in place.", D, "Composer", "editing-earlier", ["conversation", "response"]),
  s("nina", "Change the text and save.", "Everything below that prompt is replaced; a new answer streams; \"2 / 2\" with arrows appears by the prompt.", D, "Chat", "streaming", t=["response:complete>superseded", "response:thinking>streaming"],
    note="Two later responses are superseded at once and one new one starts: three instances of the same object in one step."),
  s("system", "The new answer finishes.", "The branch marker stays.", D, "Chat", "branched", t=["response:streaming>complete"], note=AI),
  s("nina", "Click the left arrow.", "The old prompt and all the turns that followed it are back.", D, "Chat", "branched", t=["response:superseded>complete"]),
  s("nina", "Flip to the branch she prefers and carry on.", "The next prompt is added to that branch only.", D, "Chat", "streaming")],
 "extensions": [
  x("1a", 1, "She wants a different answer to the same prompt.", [s("nina", "Click Retry under the answer instead.", "A sibling answer streams; the marker is on the answer, not the prompt.", D, "Chat", "streaming", t=["response:complete>superseded", "response:thinking>streaming"])], 3),
  x("2a", 2, "The old branch had created a calendar event through a connector.", [s("system", "The new branch starts clean.", "The event still exists in the calendar; nothing in the new branch says so.", D, "Chat", "streaming", ["tool-call"])], 3),
  x("2b", 2, "The turns below had built an artifact up to version 4.", [s("system", "The artifact panel follows the branch.", "It shows version 1 again; versions 2 to 4 are only reachable from the old branch.", D, "Artifact panel", "versions", ["artifact"])], 3, "object:artifact:rendered"),
  x("2c", 2, "Her allowance runs out as she saves.", [s("nina", "Save.", "The edit is kept as a new branch with no answer; Send is disabled.", D, "Composer", "disabled-limit")], "failure|A branch with a prompt and no answer.", "object:quota:exhausted"),
  x("4a", 4, "She opens the conversation on her phone.", [s("nina", "Open the chat on the phone.", "The phone shows the latest branch, whichever one she left selected on the desktop.", M, "M Chat", "complete")], "success|Branch selection is per device.")],
 "decisions": {}})
# ---------------------------------------------------------------- 3
ucs.append({"id": "uc-limit-01", "title": "Hit the usage limit mid-task and carry on", "goal": "limits", "personas": ["nina", "leo", "tom"], "group": "limit", "status": "wanted",
 "trigger": "A long afternoon of work in one conversation.", "outcome": "She knows when she can continue, and has a way to continue now.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("system", "After an answer, a warning appears.", "\"You are close to your limit. It resets at 3 pm.\"", D, "Chat", "limit-warning", ["quota"], ["quota:ok>warning"], note="Triggered by a number crossing a threshold, not by anything the person just did."),
  s("nina", "Send another long request.", "The answer streams.", D, "Chat", "streaming", ["response"], ["response:thinking>streaming", "response:streaming>complete"]),
  s("system", "The allowance runs out.", "Send is disabled in every conversation; a bar gives the reset time, Switch model and Get more.", D, "Chat", "limit-reached", t=["quota:warning>exhausted"]),
  s("nina", "Open Usage.", "Meters for this session and this week, per model.", D, "Usage", "limit-reached"),
  s("nina", "Switch to a smaller model that still has allowance.", "Send is enabled again; she continues.", D, "Model picker", "list"),
  s("system", "At 3 pm the allowance resets.", "A notification says she can use the larger model again.", O, "OS notification", "limit-reset", t=["quota:exhausted>ok"], note="A step caused by the clock.")],
 "extensions": [
  x("3a", 3, "It runs out while an answer is streaming.", [s("system", "The answer stops.", "The text so far stays, marked as cut off.", D, "Chat", "limit-reached", t=["response:streaming>cut-off", "quota:warning>exhausted"])], 4, "object:response:cut-off"),
  x("3b", 3, "It runs out while the assistant is half way through a run of tool calls.", [s("system", "The run stops between two calls.", "Three of five emails were sent; the thread says where it stopped.", D, "Chat", "limit-reached", ["tool-call"], ["response:awaiting-tool>stopped", "quota:warning>exhausted"])], 4),
  x("4a", 4, "It is the weekly limit, not the session limit.", [s("nina", "Open Usage.", "The reset is four days away.", D, "Usage", "limit-reached")], 5),
  x("5a", 5, "No model has allowance left.", [s("nina", "Open the model picker.", "Every model shows the same reset time.", D, "Model picker", "list")], 6),
  x("5b", 5, "She would rather pay to keep the larger model.", [s("nina", "Choose Get more and turn on extra usage with a cap.", "Send is enabled; a meter shows spend against the cap.", D, "Usage", "extra-usage", t=["quota:exhausted>extra-usage"])], "success|Carries on, paying per use.", "object:quota:extra-usage"),
  x("5b.1a", "5b.1", "Tom's organisation has not allowed extra usage.", [s("tom", "Choose Get more.", "\"Ask your admin.\" No way to ask from here.", D, "Usage", "extra-usage-blocked")], 6, "condition:org-policy"),
  x("5c", 5, "Leo is on the free plan.", [
     s("leo", "Choose Upgrade.", "The browser opens the plans page.", B, "Checkout", "plans"),
     s("leo", "Pay.", "Back in the app, Send is enabled.", B, "Checkout", "paid", t=["quota:exhausted>ok"])], "success|Upgraded.", "condition:free-plan"),
  x("6a", 6, "The app is closed at 3 pm.", [s("system", "No notification is shown.", "She finds out next time she opens the app.", D, "Chat", "complete", t=["quota:exhausted>ok"])], "success|Reset, unannounced.", "condition:in-background")],
 "decisions": {}})
# ---------------------------------------------------------------- 4
ucs.append({"id": "uc-art-01", "title": "Build a small app as an artifact and share it", "goal": "build", "personas": ["nina"], "group": "art", "status": "wanted",
 "trigger": "She wants a tip calculator for a team dinner.", "outcome": "A working calculator at a public link.",
 "frequency": {"cadence": "monthly", "unconfirmed": True},
 "steps": [
  s("nina", "Ask for a tip calculator.", "A panel opens beside the chat and code streams into it.", D, "Artifact panel", "generating", ["artifact", "response"], ["response:thinking>streaming"], note="The assistant decides whether to make an artifact at all."),
  s("system", "The code finishes and the app renders.", "The panel flips to a live preview.", D, "Artifact panel", "preview", t=["artifact:generating>rendered", "response:streaming>complete"], note=AI),
  s("nina", "Try it, then ask for a split-by-people field.", "The panel regenerates and shows version 2.", D, "Artifact panel", "generating", t=["artifact:rendered>generating", "artifact:generating>rendered"], note="LOOP: repeats until she is happy."),
  s("nina", "Open the version menu and look at version 1.", "Version 1 renders; the chat does not move.", D, "Artifact panel", "versions"),
  s("nina", "Click Publish.", "A public link is copied.", D, "Artifact panel", "published", t=["artifact:rendered>published"])],
 "extensions": [
  x("1a", 1, "The assistant answers with a code block in the chat instead.", [s("nina", "Reply \"make that an artifact\".", "The panel opens.", D, "Chat", "complete")], 1),
  x("2a", 2, "The app throws an error when it renders.", [
     s("system", "The preview fails.", "An error box with the message and Try fixing.", D, "Artifact panel", "error", t=["artifact:generating>failed"]),
     s("nina", "Click Try fixing.", "The error is sent as a prompt; a new version streams.", D, "Artifact panel", "generating", t=["artifact:failed>generating"])], 2, "object:artifact:failed"),
  x("2a.2a", "2a.2", "The fix fails too, three times running.", [s("nina", "Describe the app again from scratch in a new chat.", "A fresh artifact.", D, "Chat", "new")], "failure|This conversation's artifact is abandoned."),
  x("2b", 2, "The stream is cut (stop, limit, or busy) half way through the code.", [s("system", "The code stops mid-file.", "The preview is blank; the code tab shows the half file.", D, "Artifact panel", "code", t=["response:streaming>stopped"])], 3, "object:response:stopped"),
  x("3a", 3, "The new version breaks something that worked.", [s("nina", "Open versions, pick version 1, say \"go back to this one and only add the field\".", "Version 3 is built from version 1.", D, "Artifact panel", "versions", t=["artifact:rendered>generating", "artifact:generating>rendered"])], 4),
  x("5a", 5, "Tom's organisation does not allow public links.", [s("tom", "Click Publish.", "Only \"Share inside your organisation\" is offered.", D, "Artifact panel", "publish-blocked")], "failure|No public link.", "persona:tom"),
  x("5b", 5, "She changes the artifact after publishing.", [s("nina", "Ask for another change.", "The link still serves the published version until she publishes again.", D, "Artifact panel", "published", t=["artifact:published>rendered", "artifact:rendered>generating", "artifact:generating>rendered"])], 5, "object:artifact:published")],
 "decisions": {}})
# ---------------------------------------------------------------- 5
ucs.append({"id": "uc-tool-01", "title": "Connect a drive and have the assistant find a document", "goal": "act", "personas": ["nina"], "group": "tool", "status": "wanted",
 "trigger": "She cannot find the Q3 plan.", "outcome": "A summary of the right document with a link to it; the connector is set up for next time.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("nina", "Open Settings, Connectors, click Connect on the drive.", "The browser opens; the app shows \"Finish connecting in your browser\".", D, "Connectors", "oauth-pending", ["connector"], ["connector:available>connecting"]),
  s("nina", "In the browser, choose the account and allow.", "The page says to return to the app.", B, "OAuth consent", "consent"),
  s("system", "The app comes to the front.", "The drive shows Connected.", D, "Connectors", "list", t=["connector:connecting>connected"]),
  s("nina", "In a new chat: \"find the Q3 plan in my drive and summarise it\".", "The assistant asks to use the drive's search: Allow once, Always allow, Deny.", D, "Permission prompt", "ask", ["tool-call", "response"], ["response:thinking>awaiting-tool", "tool-call:proposed>awaiting-permission"]),
  s("nina", "Click Always allow.", "A row shows \"Searching the drive…\", then the result count.", D, "Chat", "tool-running", t=["tool-call:awaiting-permission>running", "tool-call:running>succeeded"]),
  s("system", "The assistant reads the document and writes the summary.", "A summary with a link to the file.", D, "Chat", "complete", t=["response:awaiting-tool>streaming", "response:streaming>complete"], note=AI + " It may make one tool call or six; each may need its own permission.")],
 "extensions": [
  x("1a", 1, "Tom's organisation has turned this connector off.", [s("tom", "Open Connectors.", "The drive is greyed: \"Disabled by your organisation\".", D, "Connectors", "admin-disabled")], "failure|Cannot connect.", "object:connector:disabled-by-admin"),
  x("2a", 2, "She closes the browser tab, or clicks Deny.", [s("nina", "Go back to the app.", "Still \"Finish connecting in your browser\", with Cancel.", D, "Connectors", "oauth-pending", t=["connector:connecting>available"])], "failure|Not connected.", "screen:OAuth consent:denied"),
  x("2b", 2, "She picks her personal account instead of the work one.", [s("nina", "Allow.", "Connected, to the wrong drive; the app shows only \"Connected\".", B, "OAuth consent", "consent")], 3),
  x("3a", 3, "The browser cannot hand back to the app.", [s("system", "Nothing happens in the app.", "After a minute: \"Couldn't connect. Try again.\"", D, "Connectors", "auth-failed", t=["connector:connecting>available"])], 1, "screen:Connectors:auth-failed"),
  x("4a", 4, "The assistant answers from what it knows without using the drive.", [s("nina", "Reply \"look in my drive\".", "Now it asks to use the search tool.", D, "Chat", "complete", t=["response:thinking>streaming", "response:streaming>complete"])], 4),
  x("4b", 4, "She chose Always allow for this tool last week.", [s("system", "No prompt.", "The search runs at once.", D, "Chat", "tool-running", t=["tool-call:proposed>running", "tool-call:running>succeeded"])], 6),
  x("5a", 5, "She clicks Deny.", [s("nina", "Click Deny.", "The assistant says it cannot look without access and asks what to do.", D, "Chat", "complete", t=["tool-call:awaiting-permission>denied", "response:awaiting-tool>streaming", "response:streaming>complete"])], "failure|No document.", "object:tool-call:denied"),
  x("5b", 5, "She has walked away and the prompt sits unanswered.", [s("system", "The response waits.", "A notification: \"Waiting for your permission\".", O, "OS notification", "permission-needed")], 5, "condition:in-background"),
  x("5c", 5, "The drive's token has expired.", [
     s("system", "The call fails.", "The row turns red; the assistant says the connection needs renewing.", D, "Chat", "tool-running", t=["tool-call:running>failed", "connector:connected>auth-expired"]),
     s("nina", "Open Connectors and click Reconnect.", "The browser opens again.", D, "Connectors", "needs-reauth", t=["connector:auth-expired>connecting"])], 2, "object:connector:auth-expired"),
  x("6a", 6, "Reading the file is a different tool, not yet allowed.", [s("system", "A second prompt appears.", "Allow once, Always allow, Deny, for \"read file\".", D, "Permission prompt", "ask", t=["response:streaming>awaiting-tool", "tool-call:proposed>awaiting-permission"])], 5),
  x("6b", 6, "The assistant offers to save the summary to the drive.", [s("nina", "Say yes.", "A prompt for a write action: it shows the file to be created and has no Always allow.", D, "Permission prompt", "write-action", t=["tool-call:proposed>awaiting-permission"])], 5, "screen:Permission prompt:write-action"),
  x("6c", 6, "The search finds three files called Q3 plan.", [s("system", "The assistant asks which one.", "A short list with dates and owners.", D, "Chat", "complete", t=["response:awaiting-tool>streaming", "response:streaming>complete"])], 6)],
 "decisions": {}})
# ---------------------------------------------------------------- 6
ucs.append({"id": "uc-tool-02", "title": "Hand off a long research task and come back to it", "goal": "act", "personas": ["nina"], "group": "tool", "status": "wanted",
 "trigger": "She needs a market overview by the end of the day.", "outcome": "A report with sources, produced while she did something else.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("nina", "Turn on Research, describe the task, send.", "A plan appears; \"This can take 10 minutes or more\".", D, "Chat", "thinking", ["response", "conversation"]),
  s("system", "The assistant runs dozens of searches and reads pages and files.", "A list of what it is doing grows line by line.", D, "Chat", "tool-running", ["tool-call"], ["response:thinking>awaiting-tool", "tool-call:proposed>running", "tool-call:running>succeeded"], note=AI + " One step stands for 10 minutes and about 40 tool calls."),
  s("nina", "Open another conversation and work there.", "The first one shows a spinner in the sidebar.", D, "Sidebar", "running-elsewhere", note="Two things now happen at once: this use case and whatever she does in the other chat."),
  s("system", "The research finishes.", "A notification: \"Your report is ready\".", O, "OS notification", "response-ready", t=["response:awaiting-tool>streaming", "response:streaming>complete"]),
  s("nina", "Click the notification.", "The app opens that conversation with the report in the side panel.", D, "Artifact panel", "preview", ["artifact"], ["artifact:generating>rendered"])],
 "extensions": [
  x("2a", 2, "A tool that needs permission comes up while she is elsewhere.", [s("system", "The run blocks.", "A notification: \"Waiting for your permission\"; the sidebar spinner turns into a question mark.", O, "OS notification", "permission-needed", t=["tool-call:proposed>awaiting-permission"])], 2, "object:tool-call:awaiting-permission"),
  x("2a.1a", "2a.1", "She does not see it for an hour.", [s("nina", "Come back and click Allow once.", "The run picks up where it stopped.", D, "Permission prompt", "ask", t=["tool-call:awaiting-permission>running"])], 2),
  x("2b", 2, "One source keeps failing.", [s("system", "The assistant gives up on it and carries on.", "The report says which source it could not read.", D, "Chat", "tool-running", t=["tool-call:running>failed"])], 4, "object:tool-call:failed"),
  x("2c", 2, "Her allowance runs out part way.", [s("system", "The run stops.", "What it found so far is in the thread; no report.", D, "Chat", "limit-reached", ["quota"], ["response:awaiting-tool>stopped", "quota:warning>exhausted"])], "failure|Partial findings.", "object:quota:exhausted"),
  x("3a", 3, "She quits the app.", [s("system", "Tools that run on her computer stop; web tools carry on at the server.", "The outcome depends on which tools the run was using.", None, None, None, t=["tool-call:running>failed"])], 4, "condition:in-background"),
  x("3b", 3, "She sends a new message in the first conversation while it runs.", [s("nina", "Type and send.", "The run is interrupted; the assistant answers the new message with what it has.", D, "Chat", "stopped", t=["response:awaiting-tool>stopped"])], "failure|No report.", "object:response:stopped"),
  x("4a", 4, "OS notifications are off for the app.", [s("system", "Nothing is shown.", "The sidebar item has a dot.", D, "Sidebar", "recents")], 5),
  x("5a", 5, "She reads it on her phone on the train.", [s("nina", "Open the conversation on the phone.", "The report is there as a document.", M, "M Chat", "complete")], "success|Read on the phone.")],
 "decisions": {}})
# ---------------------------------------------------------------- 7
ucs.append({"id": "uc-proj-01", "title": "Set up a project with the team's documents and use it", "goal": "context", "personas": ["tom", "ada"], "group": "proj", "status": "wanted",
 "trigger": "Tom is tired of pasting the style guide into every chat.", "outcome": "Any chat in the project knows the documents; the team can use it too.",
 "frequency": {"cadence": "monthly", "unconfirmed": True},
 "steps": [
  s("tom", "Create a project, name it, write its instructions.", "An empty project page.", D, "Project", "empty", ["project"]),
  s("tom", "Add 30 files.", "Each file shows progress; a meter shows how full the project is.", D, "Project", "indexing", ["attachment"], ["project:empty>indexing", "project:indexing>has-knowledge", "attachment:uploading>processing", "attachment:processing>ready"], note="Thirty attachments, one step."),
  s("tom", "Start a chat in the project and ask a question.", "The answer uses and cites the files.", D, "Chat", "complete", ["conversation", "response"], ["conversation:new>active", "response:thinking>streaming", "response:streaming>complete"]),
  s("tom", "Share the project with the team as \"can use\".", "Teammates see it under Projects.", D, "Project", "home"),
  s("ada", "Open the project and start her own chat.", "She sees the knowledge and instructions, not Tom's chats.", D, "Project", "view-only", note="Same project, different page for owner and for a can-use member.")],
 "extensions": [
  x("2a", 2, "The files are more than the project can hold in context.", [s("tom", "Add the files.", "The meter passes full; a note says the assistant will now search the files instead of reading them all.", D, "Project", "near-capacity", t=["project:empty>indexing", "project:indexing>over-capacity"])], 3, "object:project:over-capacity"),
  x("2b", 2, "One file is a password-protected PDF.", [s("tom", "Add the files.", "That row shows an error; the rest are added.", D, "Project", "indexing", t=["attachment:processing>rejected"])], 3, "object:attachment:rejected"),
  x("3a", 3, "He asks before the files have finished processing.", [s("tom", "Ask.", "The answer does not use the files and nothing says why.", D, "Chat", "complete")], 3, "object:project:indexing"),
  x("4a", 4, "Nina, on an individual plan, looks for Share.", [s("nina", "Open the project menu.", "No sharing: there is no team.", D, "Project", "home")], "failure|Not shared.", "persona:nina"),
  x("5a", 5, "Tom changes the instructions while Ada is in the middle of a chat.", [s("tom", "Edit the instructions.", "Ada's next message is answered under the new instructions; her thread does not say they changed.", D, "Project", "home")], 5),
  x("5b", 5, "Tom removes a file that Ada's earlier chats cited.", [s("tom", "Delete the file.", "Ada's old answers keep the citation; clicking it finds nothing.", D, "Project", "home", t=["attachment:ready>removed"])], 5, "object:attachment:removed")],
 "decisions": {}})
# ---------------------------------------------------------------- 8
ucs.append({"id": "uc-admin-01", "title": "Turn a connector off for the whole organisation", "goal": "govern", "personas": ["ada", "tom"], "group": "admin", "status": "wanted",
 "trigger": "Security review: the chat-tool connector exposes private channels.", "outcome": "Nobody in the organisation can use the connector; people who had it know why it stopped.",
 "frequency": {"cadence": "rarely", "unconfirmed": True},
 "steps": [
  s("ada", "In the admin console, open Connectors and switch the connector off.", "\"42 members have connected this. They will lose access now.\"", B, "Admin console", "confirm-disable", ["connector"]),
  s("ada", "Confirm.", "The connector shows Off.", B, "Admin console", "connectors", t=["connector:connected>disabled-by-admin", "connector:available>disabled-by-admin"], note="42 connector objects change at once, one per member."),
  s("system", "Tom's app updates.", "The connector is greyed: \"Disabled by your organisation\".", D, "Connectors", "admin-disabled", note="Tom's view of a change Ada made."),
  s("tom", "Ask the assistant to check the chat tool.", "It says it has no access to that tool.", D, "Chat", "complete", ["response"], ["response:thinking>streaming", "response:streaming>complete"])],
 "extensions": [
  x("1a", 1, "She only wants to stop it posting, not reading.", [s("ada", "Open the connector's tool list and block the write tools.", "Members keep read tools.", B, "Admin console", "tool-policy")], "success|Read-only for everyone.", "screen:Admin console:tool-policy"),
  x("1a.1a", "1a.1", "Tom then asks the assistant to post a message.", [s("tom", "Ask.", "The permission prompt is replaced by \"Blocked by your organisation\".", D, "Permission prompt", "org-blocked", ["tool-call"])], "failure|Not posted.", "screen:Permission prompt:org-blocked"),
  x("2a", 2, "Tom's assistant is in the middle of a call to that connector.", [s("system", "The call fails.", "The assistant reports an error it cannot explain.", D, "Chat", "tool-running", ["tool-call"], ["tool-call:running>failed"])], 3, "object:tool-call:failed"),
  x("3a", 3, "Tom's laptop is asleep.", [s("system", "Nothing updates.", "On wake the app still shows Connected until its next sync; the first call fails.", D, "Connectors", "list")], 4, "condition:offline"),
  x("4a", 4, "Earlier in the same conversation the tool had worked.", [s("system", "The assistant tries the tool again from habit.", "An error row; then it says access was removed.", D, "Chat", "tool-running", t=["tool-call:proposed>running", "tool-call:running>failed"])], 4),
  x("4b", 4, "Tom wants it back.", [s("tom", "Look for a way to ask.", "There is none in the app; he messages Ada elsewhere.", D, "Connectors", "admin-disabled")], "failure|No request route.")],
 "decisions": {}})
# ---------------------------------------------------------------- 9
ucs.append({"id": "uc-auth-01", "title": "Sign in on a new laptop", "goal": "answer", "personas": ["nina", "tom"], "group": "auth", "status": "wanted",
 "trigger": "New laptop, app just installed.", "outcome": "Signed in, with her conversations in the sidebar.",
 "frequency": {"cadence": "rarely", "unconfirmed": True},
 "steps": [
  s("nina", "Open the app and type her email.", "\"Check your email.\"", D, "Sign in", "code-sent"),
  s("nina", "Click the link in the email.", "The browser asks to open the app.", D, "Sign in", "browser-handoff", note="The email and the browser page are not screens of ours."),
  s("system", "The app is signed in.", "Recent conversations load.", D, "Sidebar", "recents")],
 "extensions": [
  x("1a", 1, "Tom's organisation requires single sign-on.", [s("tom", "Type his email.", "The browser opens his company's sign-in page.", D, "Sign in", "sso")], 2, "persona:tom"),
  x("2a", 2, "She opens the email on her phone.", [s("nina", "Tap the link on the phone.", "The phone's browser signs in; the laptop still waits. She types the 6-digit code from the email instead.", D, "Sign in", "code-sent")], 3),
  x("2b", 2, "The code has expired.", [s("nina", "Click the link.", "\"This link has expired.\" Send a new one.", D, "Sign in", "error")], 1, "screen:Sign in:error"),
  x("2c", 2, "The browser is signed in to a different account.", [s("nina", "Click the link.", "\"You're signed in as leo@…. Continue or switch?\"", D, "Sign in", "wrong-account")], 2, "screen:Sign in:wrong-account"),
  x("3a", 3, "Her email belongs to a personal account and an organisation.", [s("nina", "Choose which to use.", "The sidebar shows that account's conversations only.", D, "Sign in", "choose-org")], 3, "screen:Sign in:choose-org"),
  x("3b", 3, "First ever sign-in: no conversations.", [s("system", "The app opens.", "An empty sidebar and a new chat.", D, "Sidebar", "empty")], "success|Signed in, nothing to show.", "screen:Sidebar:empty")],
 "decisions": {}})
# ---------------------------------------------------------------- 10
ucs.append({"id": "uc-sync-01", "title": "Start on the desktop, pick up on the phone", "goal": "answer", "personas": ["nina"], "group": "sync", "status": "wanted",
 "trigger": "She has to leave for a train with an answer still being written.", "outcome": "She reads the answer and follows up on the phone; the desktop is up to date when she returns.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("nina", "Send a long question at the desk.", "The answer starts streaming.", D, "Chat", "streaming", ["response", "conversation"], ["response:thinking>streaming"]),
  s("nina", "Walk out; open the phone app and tap the conversation.", "Her prompt and \"Responding on another device…\".", M, "M Chat", "streaming-elsewhere", note="Same response: streaming on the desktop, a placeholder on the phone."),
  s("system", "The answer finishes at the server.", "The phone shows the whole answer.", M, "M Chat", "complete", t=["response:streaming>complete"]),
  s("nina", "Ask a follow-up on the phone.", "The answer streams on the phone.", M, "M Chat", "complete", t=["response:thinking>streaming", "response:streaming>complete"]),
  s("nina", "Back at the desk, click on the app.", "The conversation shows the old state for a moment, then the two new turns appear.", D, "Chat", "complete")],
 "extensions": [
  x("2a", 2, "She had typed a draft on the desktop and not sent it.", [s("nina", "Open the conversation on the phone.", "The draft is not there.", M, "M Chat", "complete")], 3),
  x("2b", 2, "The phone has no signal.", [s("nina", "Open the app.", "The list of conversations from last time; tapping one shows \"Can't load\".", M, "M Chat", "offline")], "failure|Nothing until signal.", "condition:offline"),
  x("3a", 3, "The answer errored after she left.", [
     s("system", "The phone shows the error.", "\"Something went wrong\" with Retry.", M, "M Chat", "error", t=["response:streaming>errored"]),
     s("nina", "Tap Retry.", "A new answer streams on the phone.", M, "M Chat", "complete", t=["response:errored>thinking", "response:thinking>streaming", "response:streaming>complete"])], 4, "object:response:errored"),
  x("4a", 4, "The conversation was using a tool that runs on her laptop.", [s("nina", "Ask the follow-up.", "\"This tool isn't available on this device\"; the assistant answers without it.", M, "M Chat", "tool-unavailable", ["tool-call"])], 5, "screen:M Chat:tool-unavailable"),
  x("5a", 5, "She types on the desktop before it has caught up.", [s("nina", "Send a message from the stale view.", "The message lands after the phone's turns, not where she thought she was.", D, "Chat", "streaming")], "success|In sync, but the thread reads oddly.")],
 "decisions": {}})

if __name__ == "__main__":
    try:
        import claude_dec; claude_dec.apply(ucs)
    except ImportError: pass
    write("/tmp/claude-0/s/790147121819/scratchpad/stress/claude-desktop/.journeys", project, ucs)
