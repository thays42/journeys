from sclib import *
D, M, P, E = "desktop", "mobile", "push", "email"
project = {
 "version": 1,
 "project": {"name": "Slack-like team messaging", "subject": "Maya",
   "description": "Stress model: a team messaging app (workspaces, channels, threads, huddles, guests, Connect, apps)."},
 "surfaces": {
   D: {"label": "Desktop app", "viewport": {"width": 1280, "height": 800}},
   M: {"label": "Phone app", "viewport": {"width": 390, "height": 844}},
   P: {"label": "Push notification", "frame": "mobile"},
   E: {"label": "Email", "viewport": {"width": 700, "height": 800}}},
 "groups": [{"id": g, "label": g.capitalize()} for g in ["msg", "notif", "huddle", "connect", "guest", "admin", "app", "search", "offline"]],
 "personas": {
   "maya": {"label": "Maya", "description": "Full member at Acme. Posts, mentions, runs huddles. Cannot approve apps or external invites."},
   "raj":  {"label": "Raj",  "description": "Workspace admin at Acme. Everything Maya can do, plus approvals, member management and settings."},
   "gwen": {"label": "Gwen", "description": "Contractor. Single-channel guest in Acme: sees one channel, cannot invite, account expires."},
   "omar": {"label": "Omar", "description": "Full member of a partner company's workspace; meets Acme only in channels shared between the two."}},
 "goals": {
   "reach":     {"title": "Get an answer from the right people quickly", "personas": ["maya", "gwen", "omar"]},
   "caught-up": {"title": "Catch up on what matters without reading everything", "personas": ["maya"]},
   "together":  {"title": "Work something out live with teammates", "personas": ["maya", "omar"]},
   "find":      {"title": "Find what was said or shared before", "personas": ["maya", "gwen"]},
   "partner":   {"title": "Work with people outside the company", "personas": ["maya", "raj", "omar", "gwen"]},
   "govern":    {"title": "Keep the workspace safe and tidy", "personas": ["raj"]}},
 "screens": {
   "Channel":         scr(D, "messages empty archived preview-not-member history-limited offline-banner new-messages-bar"),
   "Composer":        scr(D, "empty mention-picker not-in-channel-warning everyone-warning send-failed uploading upload-failed external-warning", "The message box. Lives inside Channel and Thread; modelled as its own screen so its states can be named."),
   "Thread":          scr(D, "replies empty parent-deleted new-replies"),
   "Message actions": scr(D, "menu editing delete-confirm edit-expired"),
   "Activity":        scr(D, "items empty all-caught-up"),
   "Sidebar":         scr(D, "default unreads mention-badge drafts guest-limited"),
   "Search":          scr(D, "results typing-suggestions no-results history-limited"),
   "File viewer":     scr(D, "preview deleted no-access"),
   "Huddle":          scr(D, "connected alone sharing-screen viewing-screen reconnecting mic-blocked"),
   "Invite people":   scr(D, "form external-email guest-options needs-approval sent plan-upsell"),
   "Connect invite":  scr(D, "accept choose-workspace awaiting-approval expired", "Web page the invited person lands on."),
   "Admin: Approvals":scr(D, "pending empty approved denied"),
   "Admin: Members":  scr(D, "list deactivate-confirm deactivated transfer-ownership idp-managed"),
   "App directory":   scr(D, "app-page request-form requested restricted"),
   "App message":     scr(D, "buttons working done expired", "An interactive message posted by an app, inside Channel."),
   "Sign in":         scr(D, "default sso create-account signed-out-notice"),
   "M Channel":       scr(M, "messages offline-banner queued-messages not-cached"),
   "M Thread":        scr(M, "replies send-failed"),
   "Push":            scr(P, "mention dm huddle thread-reply"),
   "Email":           scr(E, "connect-invite guest-invite expiry-warning")},
 "objects": {
   "message": obj("Message", "One post in a channel, DM or thread", "draft scheduled sending sent failed edited deleted",
       "draft>sending sending>sent sending>failed failed>sending draft>scheduled scheduled>sending sent>edited edited>edited sent>deleted edited>deleted failed>deleted"),
   "channel": obj("Channel", "A named conversation. Visibility (public/private), sharing with other orgs and archiving are three separate things in the real product; here they are one state list.",
       "public private shared archived deleted", "public>private public>shared private>shared shared>public public>archived private>archived shared>archived archived>public archived>deleted"),
   "membership": obj("Membership", "One person's place in one channel", "none invited pending-approval member left removed",
       "none>invited invited>pending-approval pending-approval>member invited>member none>member member>left member>removed pending-approval>none invited>none"),
   "notification": obj("Notification", "One alert for one person about one message", "queued suppressed delivered read cleared",
       "queued>delivered queued>suppressed suppressed>delivered delivered>read delivered>cleared"),
   "huddle": obj("Huddle", "A live audio/screen session in a channel or DM", "idle live sharing ended", "idle>live live>sharing sharing>live live>ended sharing>ended"),
   "file": obj("File", "An uploaded file attached to a message", "uploading shared failed deleted", "uploading>shared uploading>failed failed>uploading shared>deleted"),
   "app": obj("App", "An integration or bot in the workspace", "requested approved denied installed removed", "requested>approved requested>denied approved>installed installed>removed"),
   "account": obj("Account", "A person in a workspace. Mixes lifecycle (invited, active, deactivated) with presence (away, dnd) because the model has one state list per object.",
       "invited active away dnd deactivated", "invited>active active>away away>active active>dnd dnd>active active>deactivated away>deactivated deactivated>active")},
 "conditions": {
   "offline":           {"label": "Offline", "surfaces": [D, M]},
   "dnd":               {"label": "Do Not Disturb is on", "surfaces": [P]},
   "notifications-off": {"label": "OS notifications off", "surfaces": [P, M]},
   "multi-device":      {"label": "Signed in and active on another device"},
   "free-plan":         {"label": "Workspace is on the free plan (90 days of history, no guests)"},
   "session-expired":   {"label": "Session expired / signed out remotely"}},
 "rules": {
   "r-deleted-msg":  {"text": "A deleted message disappears for everyone at once. If it had thread replies, the thread stays under \"This message was deleted.\"", "decides": "object:message:deleted"},
   "r-offline-queue":{"text": "Offline, anything the person sends is queued on that device and sent on reconnect; reading shows cached content under an Offline banner.", "decides": "condition:offline"},
   "r-archived":     {"text": "An archived channel is read-only for everyone: the composer is replaced by a banner, history and search still work.", "decides": "object:channel:archived"},
   "r-deactivated":  {"text": "A deactivated person's messages and files stay. Their name shows \"(deactivated)\", they cannot be mentioned, DMed or invited.", "decides": "object:account:deactivated"}}}

ucs = []
# ---------------------------------------------------------------- 1
ucs.append({"id": "uc-msg-01", "title": "Ask a channel a question and get the answer in a thread", "goal": "reach",
 "personas": ["maya", "omar"], "group": "msg", "status": "wanted", "origin": "public-knowledge",
 "trigger": "Maya is blocked on something Omar's team knows.", "outcome": "The answer sits in a thread under her question; she has acknowledged it.",
 "frequency": {"cadence": "daily", "unconfirmed": True},
 "steps": [
  s("maya", "In #proj-apollo, type the question, type @ and pick Omar.", "The picker lists channel members first; Omar's row carries his company badge.", D, "Composer", "mention-picker", ["message", "channel"]),
  s("maya", "Press Enter.", "The message appears in the channel at once, grey until the server confirms it.", D, "Channel", "messages", t=["message:draft>sending", "message:sending>sent"]),
  s("system", "Omar's phone gets a push.", "A notification shows Maya's name, the channel and the first line.", P, "Push", "mention", ["notification"], ["notification:queued>delivered"],
    note="This is Omar's device. The model has no way to say whose screen a system step is on."),
  s("omar", "Tap the push, read, reply in the thread.", "The reply is in the thread; the channel shows \"1 reply\".", M, "M Thread", "replies", ["message", "notification"],
    ["notification:delivered>read", "message:draft>sending", "message:sending>sent"], note="The message transitions here are for Omar's reply, a different message from step 2's."),
  s("system", "Maya's desktop updates live.", "\"1 reply\" appears under her question and Threads turns bold in the sidebar.", D, "Channel", "new-messages-bar"),
  s("maya", "Open the thread and react with a tick.", "The reaction shows on Omar's reply for everyone.", D, "Thread", "replies")],
 "extensions": [
  x("1a", 1, "The person she mentions is not in the channel.", [
     s("maya", "Press Enter.", "The message posts; under it, only to her: \"Omar is not in this channel\" with Invite them / Let them know / Do nothing.", D, "Composer", "not-in-channel-warning", note="The warning is an ephemeral message only Maya sees."),
     s("maya", "Choose Invite them.", "Omar is added and sees the message.", D, "Channel", "messages", t=["membership:none>member"])], 3, "screen:Composer:not-in-channel-warning"),
  x("1a.2a", "1a.2", "The person is in another company and the channel is not shared with it.", [
     s("maya", "Look for Invite them.", "Only Do nothing is offered; the mention is plain text.", D, "Composer", "not-in-channel-warning")], "failure|Omar is not notified. Maya has to share the channel first (uc-connect-01)."),
  x("1b", 1, "She types @channel in a channel with 200 members.", [
     s("maya", "Press Enter.", "A dialog: \"Notify 200 people in 6 time zones?\"", D, "Composer", "everyone-warning"),
     s("maya", "Confirm.", "The message is sent.", D, "Channel", "messages", t=["message:draft>sending", "message:sending>sent"])], 3, "screen:Composer:everyone-warning"),
  x("2a", 2, "There is no connection.", [
     s("maya", "Press Enter.", "The message shows in the channel with \"Not sent. Retry\".", D, "Composer", "send-failed", t=["message:draft>sending", "message:sending>failed"]),
     s("maya", "Back online, click Retry.", "The message sends.", D, "Channel", "messages", t=["message:failed>sending", "message:sending>sent"])], 3, "condition:offline"),
  x("2b", 2, "Raj archived the channel while she was typing.", [
     s("maya", "Press Enter.", "The composer is gone; a banner says the channel was archived. Her text is kept as a draft.", D, "Channel", "archived", ["channel"])], "failure|Not asked. The draft is in Drafts.", "object:channel:archived"),
  x("3a", 3, "Omar has Do Not Disturb on.", [
     s("system", "The notification is held.", "Nothing shows on Omar's phone; Maya sees a moon by his name.", None, None, None, ["notification"], ["notification:queued>suppressed"]),
     s("system", "Omar's DND ends.", "The push arrives with the others he missed.", P, "Push", "mention", t=["notification:suppressed>delivered"])], 4, "condition:dnd"),
  x("3b", 3, "Omar is active on his desktop.", [
     s("system", "No push is sent.", "A desktop banner and a red badge show instead.", D, "Sidebar", "mention-badge", ["notification"], ["notification:queued>delivered"])], 4, "condition:multi-device"),
  x("4a", 4, "Omar answers in the channel instead of the thread.", [
     s("omar", "Type the answer in the channel box.", "The answer is a new top-level message.", M, "M Channel", "messages", t=["message:draft>sending", "message:sending>sent"])], "success|Answered, but not attached to the question."),
  x("4b", 4, "Nobody answers for a day.", [
     s("maya", "Open her message's thread and reply \"bump\" with also-send-to-channel ticked.", "The reply shows in both places.", D, "Thread", "empty")], 3),
  x("5a", 5, "Maya has left her desk.", [
     s("system", "Maya's phone gets a push for the thread reply.", "A notification with Omar's reply.", P, "Push", "thread-reply", t=["notification:queued>delivered"])], 6),
  x("6a", 6, "Omar edits his reply while she is reading it.", [
     s("system", "The reply changes in place.", "The text updates and \"(edited)\" appears.", D, "Thread", "replies", t=["message:sent>edited"])], 6, "object:message:edited")],
 "decisions": {}})
# ---------------------------------------------------------------- 2
ucs.append({"id": "uc-msg-02", "title": "Catch up after two days away", "goal": "caught-up", "personas": ["maya"], "group": "msg", "status": "wanted",
 "trigger": "Back from two days off.", "outcome": "Nothing unread that needs her; the things that did are answered.",
 "frequency": {"cadence": "weekly", "unconfirmed": True}, "start": {"seed": "away-2-days"},
 "steps": [
  s("maya", "Open the app.", "Channels with unread messages are bold; mentions have red badges; Activity shows a count.", D, "Sidebar", "unreads"),
  s("maya", "Open Activity.", "Mentions, thread replies and reactions, newest first.", D, "Activity", "items", ["notification"]),
  s("maya", "Click the first mention.", "The channel opens at that message, highlighted.", D, "Channel", "messages", ["message", "notification"], ["notification:delivered>read"]),
  s("maya", "Reply in its thread.", "The reply is sent.", D, "Thread", "replies", t=["message:draft>sending", "message:sending>sent"]),
  s("maya", "Go back to Activity and do the same for each item.", "Each item dims as it is read.", D, "Activity", "items",
    note="LOOP: steps 3-5 repeat once per item (a dozen times). The model has no repeat; this step stands in for it."),
  s("maya", "Open Unreads, skim, press Mark all as read.", "The sidebar is no longer bold; Activity says \"You're all caught up\".", D, "Activity", "all-caught-up", t=["notification:delivered>cleared"])],
 "extensions": [
  x("2a", 2, "Nothing mentioned her while she was away.", [s("maya", "Open Activity.", "An empty state.", D, "Activity", "empty")], 6, "screen:Activity:empty"),
  x("3a", 3, "The message that mentioned her was deleted since.", [s("maya", "Click the mention.", "The channel opens; a toast says the message was deleted. The Activity item goes.", D, "Channel", "messages")], 5, "object:message:deleted"),
  x("3b", 3, "The channel was archived since.", [s("maya", "Click the mention.", "The channel opens read-only at the message.", D, "Channel", "archived", ["channel"])], 5, "object:channel:archived"),
  x("3c", 3, "She was removed from that private channel since.", [s("maya", "Click the mention.", "\"You don't have access to this conversation.\"", D, "Channel", "preview-not-member", ["membership"])], 5, "object:membership:removed"),
  x("4a", 4, "The thread already has 40 replies and the question is answered.", [s("maya", "Read the last few replies, add a tick reaction.", "The reaction is added.", D, "Thread", "replies")], 5),
  x("4b", 4, "She is on a train with no connection.", [s("maya", "Reply in the thread.", "The reply shows as not sent and goes out when the connection returns.", D, "Composer", "send-failed", t=["message:draft>sending", "message:sending>failed", "message:failed>sending", "message:sending>sent"])], 5, "condition:offline"),
  x("5a", 5, "A new mention arrives while she is working through the list.", [s("system", "A new item appears at the top of Activity.", "The list shifts down by one; the count goes up.", D, "Activity", "items", t=["notification:queued>delivered"])], 5),
  x("6a", 6, "She pressed Mark all as read by mistake.", [s("maya", "Click Undo in the toast.", "Unread state comes back.", D, "Sidebar", "unreads")], 6)],
 "decisions": {}})
# ---------------------------------------------------------------- 3
ucs.append({"id": "uc-msg-03", "title": "Fix a message after people have reacted to it", "goal": "reach", "personas": ["maya", "raj"], "group": "msg", "status": "wanted",
 "trigger": "Maya posted the wrong date in an announcement.", "outcome": "Everyone sees the corrected text; reactions and the thread are intact.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("maya", "Hover her message, open More, choose Edit.", "The message turns into an editor in place.", D, "Message actions", "editing", ["message"]),
  s("maya", "Fix the date and save.", "The message shows the new text and \"(edited)\".", D, "Channel", "messages", t=["message:sent>edited"]),
  s("system", "Everyone else's view updates.", "Open channels change in place; pushes already delivered keep the old text.", D, "Channel", "messages",
    note="Same message, different content per viewer for a while (stale push, stale email digest).")],
 "extensions": [
  x("1a", 1, "The workspace allows edits for 30 minutes only, and that has passed.", [
     s("maya", "Open More.", "Edit is missing from the menu.", D, "Message actions", "edit-expired"),
     s("maya", "Reply in the thread with the correction.", "The correction is a reply.", D, "Thread", "replies", t=["message:draft>sending", "message:sending>sent"])], "failure|The original still shows the wrong date.", "screen:Message actions:edit-expired"),
  x("1b", 1, "She would rather delete it.", [
     s("maya", "Choose Delete.", "A confirm dialog shows the message.", D, "Message actions", "delete-confirm"),
     s("maya", "Confirm.", "The message is gone for everyone; its thread stays under a placeholder.", D, "Thread", "parent-deleted", t=["message:sent>deleted"])], "success|The wrong message is gone.", "object:message:deleted"),
  x("1b.1a", "1b.1", "The workspace lets only admins delete messages.", [
     s("maya", "Open More.", "Delete is missing; she DMs Raj.", D, "Message actions", "menu"),
     s("raj", "Open More on Maya's message, Delete, confirm.", "The message is gone for everyone.", D, "Message actions", "delete-confirm", t=["message:sent>deleted"])], "success|Deleted by the admin."),
  x("2a", 2, "The connection dropped before she saved.", [s("maya", "Save.", "The editor stays open with \"Couldn't save. Try again\".", D, "Message actions", "editing")], 2, "condition:offline"),
  x("2b", 2, "Raj deleted the message while she was editing.", [s("maya", "Save.", "The editor closes; the message is gone.", D, "Channel", "messages", t=["message:sent>deleted"])], "failure|Nothing to fix."),
  x("2c", 2, "Her edit adds a new @mention.", [s("system", "The newly mentioned person is notified.", "They get a push as for a new mention.", P, "Push", "mention", ["notification"], ["notification:queued>delivered"])], 3)],
 "decisions": {}})
# ---------------------------------------------------------------- 4
ucs.append({"id": "uc-notif-01", "title": "Answer a mention from the phone, finish at the desk", "goal": "reach", "personas": ["maya"], "group": "notif", "status": "wanted",
 "trigger": "Omar mentions Maya while she is at lunch.", "outcome": "Omar has a holding reply within a minute and the full answer, with the file, within the hour.",
 "frequency": {"cadence": "daily", "unconfirmed": True},
 "steps": [
  s("system", "A push arrives.", "Omar's name, #proj-apollo and the first line.", P, "Push", "mention", ["notification"], ["notification:queued>delivered"]),
  s("maya", "Tap it.", "The app opens in the channel at Omar's message.", M, "M Channel", "messages", ["message"], ["notification:delivered>read"]),
  s("maya", "Reply in the thread: \"at my desk in 10\".", "The reply is sent.", M, "M Thread", "replies", t=["message:draft>sending", "message:sending>sent"]),
  s("maya", "Back at the desk, open the desktop app.", "The channel is already read; the thread is at the top of Threads.", D, "Sidebar", "default", note="Read state made on the phone shows on the desktop."),
  s("maya", "Open the thread, drop in the PDF and write the full answer.", "The file uploads, then the message posts with it.", D, "Thread", "replies", ["file"], ["file:uploading>shared", "message:draft>sending", "message:sending>sent"])],
 "extensions": [
  x("1a", 1, "Her Do Not Disturb schedule is on.", [s("system", "The push is held until DND ends.", "Then it arrives with a summary of what she missed.", P, "Push", "mention", t=["notification:queued>suppressed", "notification:suppressed>delivered"])], 2, "condition:dnd"),
  x("1b", 1, "Notifications are off for the app in the phone's settings.", [s("maya", "Later, open the app by habit.", "A red badge on the channel; a banner asks her to turn notifications on.", M, "M Channel", "messages")], 3, "condition:notifications-off"),
  x("1c", 1, "She was active on the desktop less than a minute ago.", [s("system", "No push is sent; the desktop shows a banner.", "She answers at the desk.", D, "Sidebar", "mention-badge", t=["notification:queued>delivered"])], 5, "condition:multi-device"),
  x("1d", 1, "It was an @channel and she has muted the channel.", [s("system", "No push.", "Only a quiet badge next time she looks.", M, "M Channel", "messages")], "failure|She answers hours later, if at all."),
  x("2a", 2, "Omar deleted the message before she tapped.", [s("maya", "Tap the push.", "The channel opens at the latest message; the one from the push is not there.", M, "M Channel", "messages")], "failure|Nothing to answer.", "object:message:deleted"),
  x("2b", 2, "Her phone session was signed out by an admin policy.", [s("maya", "Tap the push.", "The sign-in screen; after signing in she lands on the workspace home, not the message.", M, "M Channel", "messages", note="Sign in is modelled as a desktop screen; there is no phone sign-in screen, and adding one doubles the screen list.")], 2, "condition:session-expired"),
  x("3a", 3, "She is in a lift with no signal.", [s("maya", "Send the reply.", "It shows with a clock and goes out when signal returns.", M, "M Thread", "send-failed", t=["message:draft>sending", "message:sending>failed", "message:failed>sending", "message:sending>sent"])], 4, "condition:offline"),
  x("3a.1a", "3a.1", "It still has not sent when she reaches her desk.", [s("maya", "Open the desktop app.", "The desktop shows no sign of the reply: it exists only on the phone.", D, "Thread", "replies", note="Same message: failed on the phone, absent on the desktop.")], "failure|She may answer twice."),
  x("5a", 5, "The PDF is over the size limit.", [s("maya", "Drop the file.", "\"This file is too large\"; the message text is kept.", D, "Composer", "upload-failed", t=["file:uploading>failed"])], "failure|Answer sent without the file.", "object:file:failed")],
 "decisions": {}})
# ---------------------------------------------------------------- 5
ucs.append({"id": "uc-huddle-01", "title": "Talk it through in a huddle and share a screen", "goal": "together", "personas": ["maya", "omar"], "group": "huddle", "status": "wanted",
 "trigger": "A thread has gone twelve replies without agreement.", "outcome": "They talked, both saw the screen, the huddle ended, a notes thread is in the channel.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("maya", "In #proj-apollo, click the headphones.", "A huddle starts with only her in it.", D, "Huddle", "alone", ["huddle", "channel"], ["huddle:idle>live"]),
  s("system", "Channel members see a huddle is on.", "The channel header shows Maya's face and Join.", D, "Channel", "messages", note="Omar's view."),
  s("omar", "Click Join.", "Both hear each other.", D, "Huddle", "connected"),
  s("maya", "Click Share screen and pick a window.", "Omar sees her window; she sees a border round it.", D, "Huddle", "sharing-screen", t=["huddle:live>sharing"],
    note="One moment, two viewers, two screen states: sharing-screen for Maya, viewing-screen for Omar. A step has one screenState."),
  s("omar", "Talk, and draw on her screen.", "His strokes show on both sides.", D, "Huddle", "viewing-screen", note="Open-ended: this step lasts minutes and has no single response."),
  s("maya", "Click Leave.", "The huddle ends for both; a thread with the notes is posted in the channel.", D, "Channel", "messages", t=["huddle:sharing>ended"])],
 "extensions": [
  x("1a", 1, "The OS has blocked the microphone for the app.", [s("maya", "Click the headphones.", "\"Slack can't hear you\" with a link to system settings.", D, "Huddle", "mic-blocked")], 2, "screen:Huddle:mic-blocked"),
  x("1b", 1, "A huddle is already running in the channel.", [s("maya", "Click the headphones.", "She joins the running huddle instead of starting one.", D, "Huddle", "connected")], 4, "object:huddle:live"),
  x("3a", 3, "Nobody joins for two minutes.", [s("maya", "Click Invite and pick Omar.", "Omar's devices ring.", P, "Push", "huddle", t=["notification:queued>delivered"])], 3),
  x("3a.1a", "3a.1", "Omar declines, or has Do Not Disturb on.", [s("system", "The ring stops.", "Maya sees \"Omar isn't available\".", D, "Huddle", "alone")], "failure|No huddle; back to the thread."),
  x("3b", 3, "Omar is in a partner company and Acme has turned off huddles with external people.", [s("omar", "Look for Join.", "The header shows a huddle is on but Join is disabled, with a reason.", D, "Channel", "messages")], "failure|They fall back to a calendar invite."),
  x("4a", 4, "Omar is already sharing his screen.", [s("maya", "Click Share screen.", "\"This will replace Omar's screen.\" She confirms; hers replaces his.", D, "Huddle", "sharing-screen")], 5),
  x("5a", 5, "Maya's connection drops (this can happen at any step from 3 to 6).", [s("system", "Audio freezes.", "\"Reconnecting…\" over the huddle; Omar sees her tile greyed.", D, "Huddle", "reconnecting")], 5, "condition:offline"),
  x("5a.1a", "5a.1", "It does not come back within 30 seconds.", [s("system", "Maya is dropped.", "Omar is alone in the huddle; screen share has stopped.", D, "Huddle", "alone", t=["huddle:sharing>live"])], "failure|Cut off mid-conversation."),
  x("5b", 5, "A third person joins late.", [s("system", "A new tile appears.", "They see the shared screen straight away.", D, "Huddle", "viewing-screen")], 5),
  x("6a", 6, "Omar stays on after Maya leaves.", [s("maya", "Click Leave.", "She is out; the huddle carries on without her.", D, "Channel", "messages", t=["huddle:sharing>live"])], "success|The huddle ends when the last person leaves.")],
 "decisions": {}})
# ---------------------------------------------------------------- 6
ucs.append({"id": "uc-connect-01", "title": "Bring a partner company into a channel", "goal": "partner", "personas": ["maya", "omar", "raj"], "group": "connect", "status": "wanted",
 "trigger": "The project with Omar's company is starting.", "outcome": "The channel is shared; people from both companies post in it.",
 "frequency": {"cadence": "rarely", "unconfirmed": True},
 "steps": [
  s("maya", "Open channel details, Add people, type omar@partner.com.", "\"From outside Acme. Inviting them shares this channel.\"", D, "Invite people", "external-email", ["channel", "membership"]),
  s("maya", "Send the invite.", "\"Invite sent.\" The channel is not shared yet.", D, "Invite people", "sent", t=["membership:none>invited"]),
  s("omar", "Open the email and click Accept.", "A browser page opens.", E, "Email", "connect-invite", note="Hours or days after step 2."),
  s("omar", "Pick his workspace and accept.", "\"Waiting for approval from admins.\"", D, "Connect invite", "awaiting-approval", t=["membership:invited>pending-approval"]),
  s("raj", "Open the approval request and approve.", "The channel is now shared with Partner Co.", D, "Admin: Approvals", "pending", ["channel"], ["channel:public>shared", "membership:pending-approval>member"]),
  s("system", "Maya is told; the channel changes for everyone in it.", "The header shows both companies; the composer warns that people outside Acme can read.", D, "Composer", "external-warning"),
  s("omar", "Post a hello.", "It shows for both companies with his company badge.", D, "Channel", "messages", ["message"], ["message:draft>sending", "message:sending>sent"])],
 "extensions": [
  x("1a", 1, "Acme lets only admins send external invites.", [
     s("maya", "Type the address.", "\"Ask an admin to send this invite.\"", D, "Invite people", "needs-approval"),
     s("raj", "Approve her request.", "The invite is sent in her name.", D, "Admin: Approvals", "approved", t=["membership:none>invited"])], 3, "screen:Invite people:needs-approval"),
  x("1b", 1, "The channel is #general.", [s("maya", "Open Add people.", "External addresses are refused: #general cannot be shared.", D, "Invite people", "form")], "failure|She has to make a new channel."),
  x("3a", 3, "Omar does not open it for 14 days.", [s("system", "The invite expires.", "The link now shows \"This invite has expired\"; Maya gets a note from Slackbot.", D, "Connect invite", "expired", t=["membership:invited>none"])], "failure|Not shared.", "screen:Connect invite:expired"),
  x("4a", 4, "Omar has more than one workspace, or none.", [s("omar", "Choose from the list, or create a workspace.", "Then the accept step.", D, "Connect invite", "choose-workspace")], 4, "screen:Connect invite:choose-workspace"),
  x("4b", 4, "Omar's company also requires its admin's approval.", [s("system", "Their admin is asked first.", "Omar sees \"Waiting for your admin\".", D, "Connect invite", "awaiting-approval", note="The partner admin is an actor with no persona.")], 5),
  x("4b.1a", "4b.1", "Their admin declines.", [s("system", "Omar and Maya are told.", "The invite is closed.", D, "Connect invite", "expired", t=["membership:pending-approval>none"])], "failure|Not shared."),
  x("5a", 5, "Raj declines.", [s("raj", "Decline with a reason.", "Maya gets the reason from Slackbot.", D, "Admin: Approvals", "denied", t=["membership:pending-approval>none"])], "failure|Not shared.", "screen:Admin: Approvals:denied"),
  x("5b", 5, "The channel is private.", [s("raj", "Approve.", "The channel is shared and stays private.", D, "Admin: Approvals", "approved", t=["channel:private>shared", "membership:pending-approval>member"], note="'shared' and 'private' are both true afterwards; the object has one state.")], 6, "object:channel:private"),
  x("7a", 7, "Omar adds a colleague from his company.", [s("omar", "Add people, pick a colleague.", "The colleague joins without a new approval.", D, "Invite people", "form", t=["membership:none>member"])], "success|Partner side grows without Acme's admin.")],
 "decisions": {}})
# ---------------------------------------------------------------- 7
ucs.append({"id": "uc-guest-01", "title": "Give a contractor access to one channel", "goal": "partner", "personas": ["raj", "gwen"], "group": "guest", "status": "wanted",
 "trigger": "Gwen starts a four-week design contract.", "outcome": "Gwen works in #design-review and nowhere else; her access ends by itself.",
 "frequency": {"cadence": "monthly", "unconfirmed": True},
 "steps": [
  s("raj", "Invite people, choose Guest, one channel, #design-review, expires in 30 days.", "The form shows what a single-channel guest can and cannot do.", D, "Invite people", "guest-options", ["account", "membership"]),
  s("raj", "Send.", "\"Invite sent to gwen@studio.com.\"", D, "Invite people", "sent", t=["membership:none>invited"], note="The account is created here in state invited; creation has no 'from'."),
  s("gwen", "Open the email, click Join, set a name and password.", "She lands in #design-review.", D, "Sign in", "create-account", t=["account:invited>active", "membership:invited>member"]),
  s("gwen", "Look around and post a hello.", "One channel in the sidebar; no channel browser; her name carries a guest mark.", D, "Sidebar", "guest-limited", ["message"], ["message:draft>sending", "message:sending>sent"]),
  s("system", "Thirty days later the account is deactivated.", "Gwen is signed out everywhere; her messages stay.", None, None, None, ["account"], ["account:active>deactivated"])],
 "extensions": [
  x("1a", 1, "The workspace is on the free plan.", [s("raj", "Choose Guest.", "Guests need a paid plan.", D, "Invite people", "plan-upsell")], "failure|No guest account.", "condition:free-plan"),
  x("1b", 1, "Maya, not an admin, starts the invite.", [
     s("maya", "Fill the same form.", "\"Your request goes to an admin.\"", D, "Invite people", "needs-approval"),
     s("raj", "Approve it.", "The invite is sent.", D, "Admin: Approvals", "approved", t=["membership:none>invited"])], 3, "persona:maya"),
  x("3a", 3, "Gwen's email already has an account in another workspace.", [s("gwen", "Click Join.", "She signs in with the existing account and is added as a guest.", D, "Sign in", "default", t=["account:invited>active", "membership:invited>member"])], 4),
  x("4a", 4, "Gwen mentions Maya, who is not in the channel.", [s("gwen", "Type @Maya and send.", "\"Maya is not in this channel.\" No Invite option: guests cannot invite.", D, "Composer", "not-in-channel-warning")], 4, "screen:Composer:not-in-channel-warning"),
  x("4b", 4, "Gwen searches for the brief.", [s("gwen", "Search \"brief\".", "Results come from #design-review only; nothing says other results exist.", D, "Search", "results")], 4),
  x("5a", 5, "Three days before expiry Raj extends.", [
     s("system", "Raj gets a warning email.", "\"Gwen's access ends in 3 days.\"", E, "Email", "expiry-warning"),
     s("raj", "Open Admin: Members, set a new date.", "Gwen's access carries on.", D, "Admin: Members", "list")], "success|Extended."),
  x("5b", 5, "The channel is archived before the 30 days are up.", [s("system", "Gwen has no channel left.", "Her sidebar is empty; she can read the archived channel.", D, "Channel", "archived", ["channel"])], "failure|Guest with nowhere to post.", "object:channel:archived")],
 "decisions": {}})
# ---------------------------------------------------------------- 8
ucs.append({"id": "uc-admin-01", "title": "Remove someone who has left the company", "goal": "govern", "personas": ["raj"], "group": "admin", "status": "wanted",
 "trigger": "HR says Dan's last day was Friday.", "outcome": "Dan cannot sign in; his history stays; nothing he owned is orphaned.",
 "frequency": {"cadence": "monthly", "unconfirmed": True},
 "steps": [
  s("raj", "In Admin: Members, find Dan, choose Deactivate.", "A dialog lists what will happen.", D, "Admin: Members", "deactivate-confirm", ["account"]),
  s("raj", "Confirm.", "Dan's row says Deactivated; he is signed out on every device.", D, "Admin: Members", "deactivated", t=["account:active>deactivated"]),
  s("system", "Everyone's view changes.", "Dan's name shows \"(deactivated)\"; DMs with him become read-only; his messages and files stay.", D, "Channel", "messages", ["message", "membership"],
    note="This step changes Sidebar, Channel, Thread, Composer (mention picker), Search and Huddle for every other person. A step has one screen."),
  s("raj", "Reassign the channels and workflows Dan managed.", "Each has a new manager.", D, "Admin: Members", "transfer-ownership")],
 "extensions": [
  x("1a", 1, "Dan is the workspace's primary owner.", [s("raj", "Choose Deactivate.", "Refused: transfer ownership first.", D, "Admin: Members", "transfer-ownership")], "failure|Needs the owner to act."),
  x("1b", 1, "Accounts are managed by the identity provider.", [s("raj", "Look for Deactivate.", "Disabled: \"Managed by your identity provider\".", D, "Admin: Members", "idp-managed")], "failure|Done in the IdP instead.", "screen:Admin: Members:idp-managed"),
  x("2a", 2, "Dan is in a huddle at that moment.", [s("system", "Dan is dropped from the huddle.", "The others see him leave.", D, "Huddle", "connected", ["huddle"])], 3, "object:huddle:live"),
  x("2b", 2, "Dan's phone has unsent messages queued offline.", [s("system", "The queue is discarded at next connect.", "The phone shows the signed-out notice.", D, "Sign in", "signed-out-notice", t=["message:failed>deleted"])], 3),
  x("3a", 3, "Dan installed the deploy bot.", [s("system", "The bot's token is revoked.", "/deploy stops working in #deploys until someone reinstalls it.", D, "App message", "expired", ["app"], ["app:installed>removed"])], 4, "object:app:removed"),
  x("4a", 4, "It was the wrong Dan.", [s("raj", "Reactivate.", "Dan can sign in again; his channels are back.", D, "Admin: Members", "list", t=["account:deactivated>active"])], "success|Undone.")],
 "decisions": {}})
# ---------------------------------------------------------------- 9
ucs.append({"id": "uc-app-01", "title": "Get a deploy bot into the channel and use it", "goal": "govern", "personas": ["maya", "raj"], "group": "app", "status": "wanted",
 "trigger": "The team is tired of asking who deployed what.", "outcome": "Deploys are started, tracked and approved in #deploys.",
 "frequency": {"cadence": "rarely", "unconfirmed": True},
 "steps": [
  s("maya", "Open DeployBot in the app directory, click Request to install, say why.", "\"Request sent to your admins.\"", D, "App directory", "request-form", ["app"], note="Creates the app in state requested; no 'from' state exists."),
  s("raj", "Open the request, read the permissions, approve.", "Maya is told it is approved.", D, "Admin: Approvals", "pending", t=["app:requested>approved"]),
  s("maya", "Add the app to #deploys and grant it access.", "DeployBot joins the channel.", D, "App directory", "app-page", t=["app:approved>installed", "membership:none>member"], note="The bot gets a membership; it is not a persona."),
  s("maya", "Type /deploy api staging.", "DeployBot posts a message with the build and a button, Promote to production.", D, "App message", "buttons", ["message"], note="The response comes from a third-party server, usually within 3 s."),
  s("system", "DeployBot edits its message as the deploy runs.", "Progress lines are added over four minutes, then \"Staging is live\".", D, "App message", "working", t=["message:sent>edited"], note="Actor is the bot, written as system. Many updates, one step."),
  s("raj", "Click Promote to production.", "The message changes for everyone: \"Promoted by Raj\"; the button is gone.", D, "App message", "done", t=["message:edited>edited"])],
 "extensions": [
  x("1a", 1, "The app is already approved for the workspace.", [s("maya", "Open DeployBot.", "The button says Add to Slack.", D, "App directory", "app-page")], 3, "object:app:approved"),
  x("2a", 2, "Raj denies it.", [s("raj", "Deny with a reason.", "Maya gets the reason.", D, "Admin: Approvals", "denied", t=["app:requested>denied"])], "failure|No bot.", "object:app:denied"),
  x("2b", 2, "No admin acts for a week.", [s("maya", "Open the app page again.", "\"Requested 7 days ago\" and a Remind button.", D, "App directory", "requested")], 2, "screen:App directory:requested"),
  x("4a", 4, "DeployBot's server does not answer in 3 seconds.", [s("maya", "Send the command.", "Only she sees: \"/deploy failed with the error operation_timeout\".", D, "Channel", "messages", note="An ephemeral message: exists for one viewer, never stored.")], 4),
  x("5a", 5, "The deploy fails.", [s("system", "DeployBot replies in the thread and mentions Maya.", "Red cross on the message; Maya gets a notification.", D, "Thread", "new-replies", ["notification"], ["notification:queued>delivered", "message:sent>edited"])], "failure|Not deployed."),
  x("6a", 6, "Maya, who may not promote, clicks the button.", [s("maya", "Click Promote to production.", "Only she sees: \"Only admins can promote.\"", D, "App message", "buttons")], 6, "persona:maya"),
  x("6b", 6, "Raj and another admin click within the same second.", [s("raj", "Click Promote.", "\"Already promoted by Priya.\"", D, "App message", "done")], "success|Promoted once."),
  x("6c", 6, "The button is clicked the next day.", [s("raj", "Click Promote.", "\"This build has expired.\"", D, "App message", "expired")], "failure|Start again from step 4.", "screen:App message:expired")],
 "decisions": {}})
# ---------------------------------------------------------------- 10
ucs.append({"id": "uc-search-01", "title": "Find the contract someone shared last quarter", "goal": "find", "personas": ["maya"], "group": "search", "status": "wanted",
 "trigger": "Legal asks which version of the contract was sent.", "outcome": "Maya has the file open and knows where and when it was shared.",
 "frequency": {"cadence": "weekly", "unconfirmed": True},
 "steps": [
  s("maya", "Click the search box and type \"contract\".", "Suggestions: recent searches, channels, people, files.", D, "Search", "typing-suggestions"),
  s("maya", "Press Enter; filter to Files, from Omar, before October.", "A list of matching files with where each was shared.", D, "Search", "results", ["file", "message"]),
  s("maya", "Click the PDF.", "The file opens with who shared it, where and when.", D, "File viewer", "preview", ["file"]),
  s("maya", "Click View in channel.", "The channel opens far back in history at that message.", D, "Channel", "messages", ["channel"])],
 "extensions": [
  x("2a", 2, "Nothing matches.", [s("maya", "Remove the date filter and search again.", "Results appear.", D, "Search", "no-results")], 2, "screen:Search:no-results"),
  x("2b", 2, "The workspace is on the free plan and the file is older than 90 days.", [s("maya", "Search.", "No file; a line says older messages are hidden on this plan.", D, "Search", "history-limited")], "failure|Not found.", "condition:free-plan"),
  x("2c", 2, "It was shared in a private channel she is not in.", [s("maya", "Search.", "The file is not in the results and nothing says why.", D, "Search", "no-results")], "failure|Not found; she has to ask someone."),
  x("2d", 2, "Gwen, a guest, runs the same search.", [s("gwen", "Search \"contract\".", "Only files from her one channel.", D, "Search", "results")], "failure|Not found.", "persona:gwen"),
  x("3a", 3, "Omar deleted the file since.", [s("maya", "Click the result.", "\"This file was deleted.\"", D, "File viewer", "deleted")], "failure|Gone.", "object:file:deleted"),
  x("3b", 3, "The channel it was shared in is no longer shared with Omar's company.", [s("maya", "Click the result.", "Acme's copy opens; Omar's side has lost access.", D, "File viewer", "preview")], 4),
  x("4a", 4, "She has since left that channel.", [s("maya", "Click View in channel.", "A preview of the channel with Join.", D, "Channel", "preview-not-member", ["membership"])], "success|Found; she can rejoin.", "screen:Channel:preview-not-member")],
 "decisions": {}})
# ---------------------------------------------------------------- 11
ucs.append({"id": "uc-offline-01", "title": "Write up notes on a flight and have them post on landing", "goal": "reach", "personas": ["maya"], "group": "offline", "status": "wanted",
 "trigger": "Two hours in the air after a customer visit.", "outcome": "Her three messages are in the channel, in order, soon after landing.",
 "frequency": {"cadence": "monthly", "unconfirmed": True}, "start": {"seed": "airplane-mode"},
 "steps": [
  s("maya", "Open the app in airplane mode.", "Cached channels with an Offline banner.", M, "M Channel", "offline-banner", ["channel"], note="The precondition is a condition (offline). start has seed/params/storage, no conditions."),
  s("maya", "Write three messages in #proj-apollo.", "Each shows with a clock: \"Will send when you're online\".", M, "M Channel", "queued-messages", ["message"], ["message:draft>sending"], note="Three messages, one step."),
  s("system", "The phone gets signal after landing.", "The three messages send in the order written.", M, "M Channel", "messages", t=["message:sending>sent"]),
  s("system", "The channel catches up.", "Messages others posted during the flight appear above hers.", M, "M Channel", "messages")],
 "extensions": [
  x("2a", 2, "She opens a channel the phone has not cached.", [s("maya", "Tap another channel.", "\"Can't load messages while offline.\"", M, "M Channel", "not-cached")], 2, "screen:M Channel:not-cached"),
  x("3a", 3, "One message is refused: the channel was archived mid-flight.", [s("system", "Sending stops at the first refusal.", "\"Not sent\" on each, with Retry and Delete.", M, "M Thread", "send-failed", ["channel"], ["message:sending>failed"])], "failure|Notes not posted.", "object:channel:archived"),
  x("3a.1a", "3a.1", "She wants to keep the text.", [s("maya", "Long-press, Copy text, then Delete.", "The text is on the clipboard; the failed messages are gone.", M, "M Channel", "messages", t=["message:failed>deleted"])], "success|Text saved to post elsewhere."),
  x("3b", 3, "Her session was revoked while she was offline.", [s("system", "On connect the app signs her out.", "The queue is lost.", M, "M Channel", "messages")], "failure|Notes lost.", "condition:session-expired"),
  x("4a", 4, "Someone already posted the same news.", [s("maya", "Delete her first message.", "It disappears for everyone.", M, "M Channel", "messages", t=["message:sent>deleted"])], "success|No duplicate.", "object:message:deleted")],
 "decisions": {}})

if __name__ == "__main__":
    import sys
    try:
        import slack_dec; slack_dec.apply(ucs)
    except ImportError: pass
    write("/tmp/claude-0/s/790147121819/scratchpad/stress/slack/.journeys", project, ucs)
