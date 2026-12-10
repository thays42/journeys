import json, os, sys
OUT = sys.argv[1]

def states(*names):
    d = {}
    for i, n in enumerate(names):
        label = n.replace('-', ' ').capitalize()
        d[n] = {"label": label, "default": True} if i == 0 else {"label": label}
    return d

def T(*pairs):
    return [{"from": p.split('>')[0], "to": p.split('>')[1]} for p in pairs]

project = {
  "version": 2,
  "project": {"name": "RStudio-like IDE (stress model)", "description": "An IDE for data analysis, modelled from public knowledge to stress-test the product model spec."},
  "surfaces": {
    "desktop": {"label": "Desktop app", "viewport": {"width": 1440, "height": 900}},
    "browser": {"label": "Server / Workbench in a browser", "viewport": {"width": 1440, "height": 900}},
    "shell":   {"label": "Server shell (admin)"}
  },
  "personas": {
    "ana":  {"label": "Ana",  "description": "Analyst. Explores data, writes reports, works on a laptop."},
    "dev":  {"label": "Dev",  "description": "Package developer. Builds, tests and checks an R package."},
    "tess": {"label": "Tess", "description": "Teacher. Runs a class of thirty on a shared server, in a browser."},
    "omar": {"label": "Omar", "description": "Server admin. Installs R versions and site packages, sets limits, kills stuck sessions."}
  },
  "goals": {
    "answer":    {"title": "Get from data to an answer I trust", "personas": ["ana", "tess"]},
    "report":    {"title": "Hand over a report others can read and re-run", "personas": ["ana", "tess"]},
    "repro":     {"title": "Make the project run the same on another machine", "personas": ["ana", "dev"]},
    "package":   {"title": "Ship a package that works", "personas": ["dev"]},
    "classroom": {"title": "Keep a class of thirty working on one server", "personas": ["tess", "omar"]},
    "keep-work": {"title": "Never lose work when something breaks", "personas": ["ana", "dev", "tess"]}
  },
  "groups": [
    {"id": "run", "label": "Running code"}, {"id": "debug", "label": "Debugging"},
    {"id": "pkg", "label": "Packages and environments"}, {"id": "build", "label": "Package development"},
    {"id": "doc", "label": "Documents and plots"}, {"id": "git", "label": "Version control"},
    {"id": "shiny", "label": "Shiny"}, {"id": "session", "label": "Sessions and recovery"},
    {"id": "settings", "label": "Settings"}
  ],
  "screens": {},
  "objects": {
    "session": {"label": "R session", "description": "The running R process the console talks to. Holds the environment, loaded packages, graphics devices.",
      "states": {s: {} for s in ["starting","idle","busy","awaiting-input","debugging","suspended","disconnected","crashed","ended"]},
      "transitions": T("starting>idle","idle>busy","busy>idle","idle>awaiting-input","awaiting-input>idle","busy>awaiting-input","awaiting-input>busy",
                       "busy>debugging","debugging>busy","debugging>idle","idle>suspended","suspended>idle","suspended>ended",
                       "idle>disconnected","busy>disconnected","disconnected>idle","disconnected>busy","disconnected>ended",
                       "starting>crashed","idle>crashed","busy>crashed","debugging>crashed","crashed>starting",
                       "idle>starting","busy>ended","idle>ended","ended>starting")},
    "script": {"label": "Source file", "description": "A file open in the source editor: .R, .qmd, .Rmd, app.R.",
      "states": {s: {} for s in ["untitled","saved","unsaved","changed-on-disk","recovered"]},
      "transitions": T("untitled>saved","saved>unsaved","unsaved>saved","saved>changed-on-disk","unsaved>changed-on-disk","changed-on-disk>saved","unsaved>recovered","untitled>recovered","recovered>saved")},
    "render": {"label": "Document render", "description": "One run of Render / Knit on a document, in its own R process.",
      "states": {s: {} for s in ["running","succeeded","failed","stopped"]},
      "transitions": T("running>succeeded","running>failed","running>stopped","failed>running","succeeded>running","stopped>running")},
    "package": {"label": "Package", "description": "One package in one library.",
      "states": {s: {} for s in ["not-installed","installing","installed","loaded","outdated","broken"]},
      "transitions": T("not-installed>installing","installing>installed","installing>not-installed","installing>broken","broken>installing",
                       "installed>loaded","loaded>installed","installed>outdated","outdated>installing","installed>installing","loaded>installing")},
    "library": {"label": "Project library (renv)", "description": "The project's private package library and its lockfile.",
      "states": {s: {} for s in ["absent","synced","out-of-sync","restoring","restore-failed"]},
      "transitions": T("absent>synced","synced>out-of-sync","out-of-sync>synced","out-of-sync>restoring","restoring>synced","restoring>restore-failed","restore-failed>restoring","restoring>out-of-sync")},
    "repo": {"label": "Git working copy", "description": "The project's git state as the Git pane shows it.",
      "states": {s: {} for s in ["none","clean","modified","staged","ahead","diverged","conflicted"]},
      "transitions": T("none>clean","clean>modified","modified>staged","modified>clean","staged>ahead","ahead>clean","ahead>diverged","diverged>ahead","diverged>conflicted","conflicted>staged","clean>diverged")},
    "breakpoint": {"label": "Breakpoint", "description": "A breakpoint on one line of one file.",
      "states": {s: {} for s in ["deferred","armed","hit","cleared"]},
      "transitions": T("deferred>armed","armed>hit","hit>armed","armed>deferred","hit>deferred","armed>cleared","hit>cleared","deferred>cleared")},
    "app": {"label": "Shiny app", "description": "A Shiny app started from the IDE.",
      "states": {s: {} for s in ["stopped","running","greyed"]},
      "transitions": T("stopped>running","running>stopped","running>greyed","greyed>running","greyed>stopped")}
  },
  "conditions": {
    "offline":              {"label": "No internet (CRAN, GitHub unreachable)"},
    "connection-drop":      {"label": "Browser loses its connection to the server", "surfaces": ["browser"]},
    "session-timeout":      {"label": "Idle past the server's suspend timeout", "surfaces": ["browser"]},
    "first-run":            {"label": "First launch, default options"},
    "no-build-tools":       {"label": "No compiler toolchain (Rtools, Xcode tools)"},
    "library-not-writable": {"label": "Package library is not writable"},
    "low-memory":           {"label": "Memory nearly exhausted, or over the server's limit"},
    "workspace-restored":   {"label": ".RData was loaded at startup"},
    "same-project-twice":   {"label": "The same project is open in two sessions"},
    "r-version-mismatch":   {"label": "R version differs from the one the project or packages expect"}
  },
  "rules": {
    "r-crash":   {"text": "When the R session crashes, the IDE shows 'R Session Aborted'. The environment is lost. Open source files, including unsaved ones, come back from autosave in the new session. See uc-session-02.", "decides": "object:session:crashed"},
    "r-busy":    {"text": "While R is busy, console input is queued and runs in order when R is free; panes that ask R (Environment, Packages, completion) show their last contents; the Stop button is shown.", "decides": "object:session:busy"},
    "r-conn":    {"text": "When the browser loses the server, the page greys and tries to reconnect; R keeps running on the server; output produced meanwhile is replayed on reconnect. See uc-session-01.", "decides": "condition:connection-drop"},
    "r-twice":   {"text": "A second session on the same project is allowed. Nothing is locked; the last save wins; the other session's editor offers to reload a file changed on disk.", "decides": "condition:same-project-twice"},
    "r-firstrun":{"text": "First run differs only in pane layout and option defaults; no use case changes.", "decides": "condition:first-run"}
  }
}

def screen(name, *st, surface="desktop", desc=None):
    project["screens"][name] = {"status": "missing", "surface": surface, "states": states(*st)}
    if desc: project["screens"][name]["description"] = desc

screen("Source", "saved","unsaved","debug-line","breakpoint-deferred","diagnostics","changed-on-disk","recovered","chunk-output","missing-package-banner","read-only-code","conflict-markers", desc="Source editor pane, one tab per file.")
screen("Console", "idle","busy","continuation","browse","error","restarted", desc="Console pane.")
screen("Environment", "global","empty","function-frame","stale", desc="Environment pane.")
screen("Data viewer", "table","truncated","object-gone")
screen("Files", "list")
screen("Plots", "plot","empty","error","history")
screen("Packages", "library","renv-library","renv-out-of-sync","updates-available")
screen("Install packages dialog", "form","restart-prompt","compile-prompt","personal-library-prompt")
screen("Viewer", "empty","html","pdf","shiny-running","shiny-greyed")
screen("Git", "changes","clean","conflict","no-repo")
screen("Review changes", "diff","pushing","push-rejected","auth-failed")
screen("Render", "running","failed","done","stopped", desc="The Render / Background Jobs tab beside the console.")
screen("Build", "idle","running","passed","failed")
screen("Export plot dialog", "form","overwrite-confirm")
screen("Terminate R dialog", "prompt")
screen("Session aborted dialog", "aborted")
screen("Keyboard shortcuts", "list","modified","conflict")
screen("Terminal", "prompt")
screen("New project wizard", "type","clone","clone-failed", surface="browser")
screen("Reconnect overlay", "reconnecting","failed","opened-elsewhere", surface="browser")
screen("Sign in", "form","expired","refused", surface="browser")
screen("Server home", "sessions","session-suspended", surface="browser")
screen("Admin dashboard", "sessions", surface="browser")

def S(actor, action, response=None, screen=None, st=None, obj=None, tr=None, surface="desktop", note=None):
    s = {"actor": actor, "action": action}
    if response: s["response"] = response
    s["surface"] = surface
    if screen: s["screen"] = screen
    if st: s["screenState"] = st
    if obj: s["objects"] = obj
    if tr:
        s["transitions"] = [{"object": t.split(':')[0], "from": t.split(':')[1].split('>')[0], "to": t.split('>')[1]} for t in tr]
    if note: s["note"] = note
    return s

def X(id, at, when, steps, end, candidate=None, note=None):
    e = {"id": id, "at": at, "when": when}
    if candidate: e["candidate"] = candidate
    e["steps"] = steps
    e["end"] = {"rejoin": end} if not isinstance(end, tuple) else {"outcome": end[0], "text": end[1]}
    if note: e["note"] = note
    return e

UCS = []
def UC(id, title, goal, personas, group, trigger, outcome, freq, steps, exts, decisions=None, note=None):
    uc = {"id": id, "title": title, "goal": goal, "personas": personas, "group": group, "status": "exists", "origin": "public knowledge",
          "trigger": trigger, "outcome": outcome, "frequency": freq, "steps": steps, "extensions": exts, "decisions": {}}
    if note: uc["statusNote"] = note
    for e in exts:
        if "candidate" in e:
            uc["decisions"].setdefault(e["candidate"], {"decision": "handled", "extension": e["id"], "by": "owner"})
    uc["decisions"].update(decisions or {})
    UCS.append(uc)

G = {"by": "claude", "confirmed": False}
def NA(reason): return {"decision": "not-applicable", "reason": reason, **G}
def RULE(r): return {"decision": "rule", "rule": r, "by": "owner"}
def H(x): return {"decision": "handled", "extension": x, "by": "owner"}

# ---------------------------------------------------------------- uc-run-01
UC("uc-run-01", "Explore a new dataset line by line", "answer", ["ana"], "run",
   "A new CSV arrives and Ana needs to know what is in it.",
   "Ana knows the shape of the data and has a script that reproduces what she saw.",
   {"cadence": "daily", "note": "the inner loop (steps 4-5) runs hundreds of times a day; the model has no place for that", "by": "claude", "confirmed": False},
   [
    S("ana", "Put the cursor on the read_csv line and press Ctrl+Enter.", "The line is sent to the console and runs; the cursor moves to the next line.", "Source", obj=["script","session"], tr=["session:idle>busy","session:busy>idle"]),
    S("system", "The Environment pane lists the new data frame with its size.", None, "Environment", "global", obj=["session"], note="Not a step anyone takes: a pane reacting to step 1. Written as a system step because a step has one screen."),
    S("ana", "Click the data frame's name in Environment.", "A data viewer tab opens in the source pane.", "Data viewer", "table"),
    S("ana", "Type a filter-and-summarise line and press Ctrl+Enter.", "The console prints the summary; the file's tab turns red (unsaved).", "Source", "unsaved", obj=["script","session"], tr=["script:saved>unsaved","session:idle>busy","session:busy>idle"]),
    S("ana", "Run a ggplot line.", "The plot appears in the Plots pane.", "Plots", "plot", obj=["session"], tr=["session:idle>busy","session:busy>idle"]),
    S("ana", "Change the line and run it again until the picture answers the question, then save.", "The file is saved.", "Source", "saved", obj=["script"], tr=["script:unsaved>saved"], note="Steps 4-5 repeat an unknown number of times. No loop in the model, so the repeat is prose here.")
   ],
   [
    X("1a", 1, "The line errors (file not found).", [
        S("ana", "Press Ctrl+Enter on the line.", "The console prints the error in red. The cursor still moves on.", "Console", "error", obj=["session"], tr=["session:idle>busy","session:busy>idle"]),
        S("ana", "Fix the path and run the line again.", "It runs.", "Source", "unsaved", tr=["script:saved>unsaved"])], 2, "screen:Console:error"),
    X("1b", 1, "The package the line needs is not installed.", [
        S("ana", "Open the script.", "A banner above the editor: package 'readr' is required but not installed. Install.", "Source", "missing-package-banner", obj=["package"]),
        S("ana", "Click Install.", "The package installs (uc-pkg-01).", "Console", "busy", obj=["package"], tr=["package:not-installed>installing","package:installing>installed"], note="This is uc-pkg-01 in full. There is no way to include a use case, so its main scenario is squashed into one step.")], 1, "object:package:not-installed"),
    X("3a", 3, "The data frame is very wide or very long.", [
        S("ana", "Click the data frame's name.", "The viewer shows the first 50 columns with paging arrows.", "Data viewer", "truncated")], 4, "screen:Data viewer:truncated"),
    X("4a", 4, "The expression is incomplete (an unclosed bracket).", [
        S("ana", "Press Ctrl+Enter.", "The console shows a + prompt and waits.", "Console", "continuation", obj=["session"], tr=["session:idle>awaiting-input"]),
        S("ana", "Click in the console and press Esc.", "The prompt returns to >.", "Console", "idle", tr=["session:awaiting-input>idle"])], 4, "screen:Console:continuation"),
    X("4b", 4, "The previous line is still running.", [
        S("ana", "Press Ctrl+Enter.", "The line is queued; it is echoed and run when R is free.", "Console", "busy", obj=["session"])], 5, "object:session:busy"),
    X("5a", 5, "The Plots pane is too small for the plot.", [
        S("ana", "Run the ggplot line.", "Error in plot.new(): figure margins too large. The pane keeps the previous plot.", "Plots", "error"),
        S("ana", "Drag the pane larger and run the line again.", "The plot draws.", "Plots", "plot")], 6, "screen:Plots:error")
   ],
   {
    "object:session:starting": NA("The use case starts with a session already idle. (No place to say that; see findings: preconditions.)"),
    "object:session:idle": NA("This is the main scenario's own state, not a branch. 'handled' needs an extension id and there is none."),
    "object:session:awaiting-input": H("4a"),
    "object:session:debugging": NA("Running a line while paused in the debugger evaluates it in the function's frame. Real, but belongs to uc-debug-01."),
    "object:session:suspended": NA("Desktop only."),
    "object:session:disconnected": NA("Desktop only."),
    "object:session:ended": NA("Same as crashed for this use case."),
    "object:script:untitled": NA("Works the same; Save asks for a name."),
    "object:script:saved": NA("Main scenario state."),
    "object:script:unsaved": NA("Main scenario state."),
    "object:script:recovered": NA("Recovered files behave as unsaved files."),
    "object:package:installing": NA("Transient inside 1b."),
    "object:package:installed": NA("Main scenario assumes it."),
    "object:package:loaded": NA("Main scenario assumes it."),
    "screen:Source:debug-line": NA("uc-debug-01."),
    "screen:Source:breakpoint-deferred": NA("uc-debug-01."),
    "screen:Source:recovered": NA("uc-session-02."),
    "screen:Source:chunk-output": NA("Applies to .qmd files; uc-doc-01."),
    "screen:Source:read-only-code": NA("uc-debug-01."),
    "screen:Source:conflict-markers": NA("uc-git-01."),
    "screen:Source:unsaved": NA("Main scenario state (step 4)."),
    "screen:Console:busy": H("4b"),
    "screen:Console:browse": NA("uc-debug-01."),
    "screen:Console:restarted": NA("Session restart is not part of this use case."),
    "screen:Environment:function-frame": NA("uc-debug-01."),
    "screen:Plots:history": NA("uc-plot-01."),
    "screen:Plots:empty": NA("Main scenario passes through it before step 5."),
    "condition:offline": NA("Nothing here needs the network once packages are installed."),
    "condition:no-build-tools": NA("No compiling."),
    "condition:library-not-writable": NA("No installing except through 1b, which is uc-pkg-01."),
    "condition:r-version-mismatch": NA("No effect on running lines."),
    "persona:tess": NA("Tess does this the same way, in a browser."),
   })

# ---------------------------------------------------------------- uc-run-02
UC("uc-run-02", "Run a long model fit and stop it when it is wrong", "answer", ["ana"], "run",
   "A model that takes ten minutes to fit.", "The right model is fitted and in the environment.",
   {"cadence": "weekly", "by": "claude", "confirmed": False},
   [
    S("ana", "Source the whole script (Ctrl+Shift+S).", "The console shows source(...) and a red Stop button; R is busy.", "Console", "busy", obj=["script","session"], tr=["session:idle>busy"]),
    S("system", "Environment and Packages stop refreshing while R is busy.", None, "Environment", "stale", obj=["session"]),
    S("ana", "See from the first output that the formula is wrong; click Stop (or press Esc).", "R stops at its next interrupt check; the prompt returns.", "Console", "idle", obj=["session"], tr=["session:busy>idle"]),
    S("ana", "Fix the formula and source again.", "R is busy again.", "Source", "unsaved", obj=["script","session"], tr=["script:saved>unsaved","script:unsaved>saved","session:idle>busy"]),
    S("system", "The fit finishes: the console prints the summary and Environment shows the model.", None, "Console", "idle", obj=["session"], tr=["session:busy>idle"])
   ],
   [
    X("1a", 1, "Ana would rather keep the console free.", [
        S("ana", "Choose Source as Background Job.", "The script runs in a second R process; the Background Jobs tab shows its output.", "Render", "running", obj=["session"], note="A second session object. 'objects': ['session'] cannot say which one."),
        S("system", "The job ends.", "Results are copied to the global environment only if she ticked that option.", "Render", "done")], ("success", "The model is fitted; it is in her environment only if she asked for the copy.")),
    X("3a", 3, "R does not stop: it is inside compiled code that never checks for interrupts.", [
        S("ana", "Click Stop again.", "A dialog: R is not responding to your request to interrupt processing. Terminate R?", "Terminate R dialog", "prompt", obj=["session"]),
        S("ana", "Confirm.", "R is killed and a new session starts. The environment is empty.", "Console", "restarted", obj=["session"], tr=["session:busy>ended","session:ended>starting","session:starting>idle"])],
        4, "object:session:ended", note="Rejoins step 4, but the world is different: everything the script loaded is gone. A rejoin cannot say so."),
    X("3a.1a", "3a.1", "The interrupt lands while the dialog is open.", [
        S("system", "The dialog closes itself; the prompt returns.", None, "Console", "idle", obj=["session"], tr=["session:busy>idle"])], 4),
    X("5a", 5, "R runs out of memory part-way.", [
        S("system", "The console prints: cannot allocate vector of size 8 Gb.", None, "Console", "error", obj=["session"], tr=["session:busy>idle"])], ("failure", "No model."), "condition:low-memory"),
    X("5b", 5, "Ana types the next command while it is still running.", [
        S("ana", "Type in the console and press Enter.", "The command is echoed only when the fit is done.", "Console", "busy", obj=["session"])], 5)
   ])

# ---------------------------------------------------------------- uc-debug-01
UC("uc-debug-01", "Find why a function returns NA, with a breakpoint", "answer", ["ana"], "debug",
   "A summary column is NA and the function that makes it is thirty lines long.", "Ana knows which line makes the NA and has fixed it.",
   {"cadence": "weekly", "by": "claude", "confirmed": False},
   [
    S("ana", "Click in the gutter beside a line inside the function.", "A hollow red circle: the breakpoint will be active once the file is sourced.", "Source", "breakpoint-deferred", obj=["breakpoint","script"], note="Creating a breakpoint is not a transition: transitions need a from state."),
    S("ana", "Source the file.", "The circle fills in.", "Source", "saved", obj=["breakpoint","session"], tr=["breakpoint:deferred>armed","session:idle>busy","session:busy>idle"]),
    S("ana", "Call the function from the console.", "Execution pauses at the line. At once: Source shows a green arrow on the line, the console prompt becomes Browse[1]> with a debug toolbar, Environment switches to the function's frame, and a Traceback panel opens.", "Console", "browse", obj=["session","breakpoint"], tr=["session:idle>busy","session:busy>debugging","breakpoint:armed>hit"], note="Four panes change state in one step. The step can name one screen and one state. Source:debug-line and Environment:function-frame are reached only because steps 4 and 5 happen to stand on those panes."),
    S("ana", "Press F10 twice to step.", "The arrow moves; Environment shows each new local value.", "Environment", "function-frame", obj=["session"]),
    S("ana", "Type an expression at the Browse prompt.", "It is evaluated in the function's frame.", "Source", "debug-line", obj=["session"]),
    S("ana", "Press Shift+F8 to stop debugging.", "All four panes return to normal.", "Console", "idle", obj=["session","breakpoint"], tr=["session:debugging>idle","breakpoint:hit>armed"]),
    S("ana", "Fix the line, click the breakpoint to clear it, source again.", "The function returns numbers.", "Source", "saved", obj=["script","breakpoint","session"], tr=["script:saved>unsaved","script:unsaved>saved","breakpoint:armed>cleared","session:idle>busy","session:busy>idle"])
   ],
   [
    X("3a", 3, "The error is thrown before the breakpoint is reached.", [
        S("ana", "Call the function.", "The console shows the error with two links: Show Traceback and Rerun with Debug.", "Console", "error", obj=["session"], tr=["session:idle>busy","session:busy>idle"]),
        S("ana", "Click Rerun with Debug.", "The call runs again and pauses where the error is raised.", "Console", "browse", obj=["session"], tr=["session:idle>busy","session:busy>debugging"])], 4, "screen:Console:error"),
    X("4a", 4, "Stepping goes into a package function with no source file.", [
        S("ana", "Press Shift+F4 to step in.", "A read-only tab opens with the function's deparsed code.", "Source", "read-only-code", obj=["session"])], 5, "screen:Source:read-only-code"),
    X("5a", 5, "Ana edits the file while paused.", [
        S("ana", "Change a line in the function.", "The edit has no effect on the paused call; the breakpoint turns hollow.", "Source", "unsaved", obj=["script","breakpoint"], tr=["script:saved>unsaved","breakpoint:hit>deferred"])], 6, "object:script:unsaved"),
    X("5b", 5, "Ana presses Continue instead of stepping.", [
        S("ana", "Press Shift+F5.", "The function runs to the end, or to the next breakpoint.", "Console", "idle", obj=["session","breakpoint"], tr=["session:debugging>busy","session:busy>idle","breakpoint:hit>armed"])], 7)
   ])

# ---------------------------------------------------------------- uc-pkg-01
UC("uc-pkg-01", "Install a package the script needs", "answer", ["ana"], "pkg",
   "A colleague's script starts with library(sf).", "The package loads.",
   {"rate": {"per": "month", "times": 4}, "by": "claude", "confirmed": False},
   [
    S("ana", "Open the script.", "A banner: package 'sf' is required but is not installed. Install.", "Source", "missing-package-banner", obj=["script","package"]),
    S("ana", "Click Install.", "The console runs install.packages(\"sf\") and starts downloading. R is busy.", "Console", "busy", obj=["package","session"], tr=["package:not-installed>installing","session:idle>busy"]),
    S("system", "The binaries are unpacked, sf and its six dependencies.", "The console says so and the Packages pane lists them.", "Packages", "library", obj=["package","session"], tr=["package:installing>installed","session:busy>idle"], note="Seven package objects make this transition; the step can say 'package' once."),
    S("ana", "Run library(sf).", "It loads; the Packages pane ticks it.", "Console", "idle", obj=["package","session"], tr=["package:installed>loaded","session:idle>busy","session:busy>idle"])
   ],
   [
    X("2a", 2, "There is no internet.", [
        S("ana", "Click Install.", "Warning: unable to access index for repository. Nothing is installed.", "Console", "error", obj=["package","session"])], ("failure", "Not installed."), "condition:offline"),
    X("2b", 2, "A dependency is loaded in this session at an older version.", [
        S("ana", "Click Install.", "A dialog: one or more of the packages to be updated are currently loaded. Restarting R before install is highly recommended. Yes / No / Cancel.", "Install packages dialog", "restart-prompt", obj=["package","session"]),
        S("ana", "Click Yes.", "R restarts, then the install runs.", "Console", "restarted", obj=["session","package"], tr=["session:idle>starting","session:starting>idle","package:loaded>installed","package:installed>installing","session:idle>busy"])], 3, "object:package:loaded"),
    X("2b.1a", "2b.1", "Ana clicks No.", [
        S("ana", "Click No.", "The install runs with the old version still loaded.", "Console", "busy", obj=["package","session"], tr=["package:loaded>installing","session:idle>busy"]),
        S("ana", "Run library(sf).", "Error: namespace 'rlang' 1.0.6 is already loaded, but >= 1.1.0 is required.", "Console", "error", obj=["package","session"])], ("failure", "Installed on disk, unusable until R restarts.")),
    X("3a", 3, "One dependency has no binary for this R version.", [
        S("system", "A prompt: do you want to install from sources the package which needs compilation?", None, "Install packages dialog", "compile-prompt", obj=["package","session"], tr=["session:busy>awaiting-input"]),
        S("ana", "Answer Yes.", "The package compiles; it takes minutes.", "Console", "busy", obj=["package","session"], tr=["session:awaiting-input>busy"])], 3, "screen:Install packages dialog:compile-prompt"),
    X("3a.2a", "3a.2", "There is no compiler.", [
        S("system", "The console prints: compilation failed for package 'units'; installation had non-zero exit status. sf is then not installed either.", None, "Console", "error", obj=["package","session"], tr=["package:installing>not-installed","session:busy>idle"])], ("failure", "Not installed; Ana needs Rtools."), "condition:no-build-tools"),
    X("3b", 3, "The library folder is not writable.", [
        S("system", "A prompt: would you like to use a personal library instead?", None, "Install packages dialog", "personal-library-prompt", obj=["package"]),
        S("ana", "Answer Yes.", "A personal library is created and the install goes there.", "Console", "busy", obj=["package"])], 3, "condition:library-not-writable"),
    X("3c", 3, "An earlier install was killed and left a lock folder.", [
        S("system", "The console prints: ERROR: failed to lock directory ... 00LOCK-sf.", None, "Console", "error", obj=["package","session"], tr=["package:installing>broken","session:busy>idle"])], ("failure", "Not installed until Ana deletes the lock folder, outside the IDE or in Files."), "object:package:broken")
   ],
   {
    "object:session:starting": NA("Opening the IDE on this script is the same as step 1."),
    "object:session:idle": NA("Main scenario state."),
    "object:session:busy": {"decision": "not-applicable", "reason": "Overrides rule r-busy, which is wrong here: with R busy, Install queues install.packages behind the running code, and the restart prompt (2b) cannot restart R. Needs an extension; marked here only to show a rule can mis-close a candidate.", "by": "owner"},
    "object:session:awaiting-input": H("3a"),
    "object:session:debugging": NA("Install typed at a Browse prompt runs in the frame; nobody does it."),
    "object:session:suspended": NA("Desktop only."),
    "object:session:disconnected": NA("Desktop only."),
    "object:session:ended": NA("Not reachable here."),
    "object:script:untitled": NA("The banner needs no file name."),
    "object:script:saved": NA("Main scenario state."),
    "object:script:unsaved": NA("No difference."),
    "object:script:changed-on-disk": NA("No difference."),
    "object:script:recovered": NA("No difference."),
    "object:package:not-installed": NA("Main scenario state."),
    "object:package:installing": NA("Main scenario state."),
    "object:package:installed": NA("Then there is no banner and no use case."),
    "screen:Source:unsaved": NA("No difference."), "screen:Source:debug-line": NA("Other use case."), "screen:Source:breakpoint-deferred": NA("Other use case."),
    "screen:Source:diagnostics": NA("Other use case."), "screen:Source:changed-on-disk": NA("Other use case."), "screen:Source:recovered": NA("Other use case."),
    "screen:Source:chunk-output": NA("Other use case."), "screen:Source:read-only-code": NA("Other use case."), "screen:Source:conflict-markers": NA("Other use case."),
    "screen:Console:busy": NA("Main scenario state (step 2)."), "screen:Console:continuation": NA("Not here."), "screen:Console:browse": NA("Not here."),
    "screen:Console:error": H("2a"), "screen:Console:restarted": H("2b"),
    "screen:Install packages dialog:restart-prompt": H("2b"),
    "screen:Install packages dialog:personal-library-prompt": H("3b"),
    "screen:Packages:renv-library": NA("With renv the install goes to the project library and the lockfile goes out of sync. Real; belongs with uc-pkg-02."),
    "screen:Packages:renv-out-of-sync": NA("As above."),
    "condition:low-memory": NA("No effect."), "condition:workspace-restored": NA("Makes 2b more likely; no new behaviour."),
    "persona:tess": NA("On the class server Tess cannot write the site library: that is 3b."),
   })

# ---------------------------------------------------------------- uc-pkg-02 (renv)
UC("uc-pkg-02", "Open a colleague's project and get their package versions", "repro", ["ana"], "pkg",
   "A colleague sends a repository with an renv.lock.", "The script gives the same numbers on Ana's machine.",
   {"cadence": "monthly", "by": "claude", "confirmed": False},
   [
    S("ana", "Open the project (File > Open Project).", "The IDE switches project: R restarts in the project folder, and renv prints that packages recorded in the lockfile are not installed.", "Console", "restarted", obj=["session","library"], tr=["session:idle>starting","session:starting>idle"]),
    S("ana", "Run renv::restore() in the console.", "A list of 84 packages and a prompt: Do you want to proceed? [Y/n]", "Console", "continuation", obj=["session","library"], tr=["session:idle>busy","session:busy>awaiting-input"], note="The prompt is console text. The IDE has no state for it; 'continuation' is the nearest screen state and it is wrong."),
    S("ana", "Type Y.", "Packages download and install into the project library.", "Console", "busy", obj=["session","library","package"], tr=["session:awaiting-input>busy","library:out-of-sync>restoring","package:not-installed>installing"]),
    S("system", "The restore finishes.", "The Packages pane shows the project library with lockfile versions beside installed ones.", "Packages", "renv-library", obj=["library","package","session"], tr=["library:restoring>synced","package:installing>installed","session:busy>idle"]),
    S("ana", "Source the main script.", "Same numbers as the colleague's.", "Console", "idle", obj=["session"], tr=["session:idle>busy","session:busy>idle"])
   ],
   [
    X("1a", 1, "There is no internet, and renv itself is not installed.", [
        S("ana", "Open the project.", "The renv bootstrap fails to download renv; the project opens with the user library.", "Console", "error", obj=["session","library"], tr=["session:idle>starting","session:starting>idle"])], ("failure", "Not restored."), "condition:offline"),
    X("1b", 1, "The lockfile was made with another R version.", [
        S("ana", "Open the project.", "renv warns: the project was created with R 4.3.2 but you are using 4.4.1.", "Console", "restarted", obj=["session","library"], tr=["session:idle>starting","session:starting>idle"])], 2, "condition:r-version-mismatch"),
    X("3a", 3, "Ana answers n.", [
        S("ana", "Type n.", "Nothing is installed.", "Console", "idle", obj=["session"], tr=["session:awaiting-input>idle"])], ("failure", "Not restored.")),
    X("4a", 4, "An old package version has no binary and fails to compile.", [
        S("system", "The restore stops with a compile error for one package. The others stay installed.", None, "Console", "error", obj=["library","package","session"], tr=["library:restoring>restore-failed","package:installing>not-installed","session:busy>idle"]),
        S("ana", "Install the current version of that package with renv::install and run renv::snapshot.", "The lockfile now records the newer version.", "Packages", "renv-library", obj=["library","package"], tr=["library:restore-failed>restoring","library:restoring>synced"])], 5, "object:library:restore-failed",
        note="Rejoins 5, but the outcome 'same numbers' is no longer promised. An extension that rejoins cannot change the outcome."),
    X("4a.1a", "4a.1", "There is no compiler at all.", [
        S("system", "Every source package fails.", None, "Console", "error", obj=["library","session"])], ("failure", "Not restored."), "condition:no-build-tools"),
    X("4b", 4, "One package comes from a private GitHub repository.", [
        S("system", "The restore fails for that package: authentication required.", None, "Console", "error", obj=["library","session"], tr=["library:restoring>restore-failed","session:busy>idle"]),
        S("ana", "Set a token in .Renviron, restart R.", "R restarts.", "Console", "restarted", obj=["session"], tr=["session:idle>starting","session:starting>idle"])], 2),
    X("5a", 5, "Ana later installs another package.", [
        S("ana", "Install a package from the Packages pane.", "The pane marks the library out of sync with the lockfile.", "Packages", "renv-out-of-sync", obj=["library","package"], tr=["library:synced>out-of-sync"]),
        S("ana", "Run renv::snapshot().", "In sync again.", "Packages", "renv-library", obj=["library"], tr=["library:out-of-sync>synced"])], ("success", "Restored, and the lockfile now differs from the colleague's."), "object:library:out-of-sync")
   ])

# ---------------------------------------------------------------- uc-build-01
UC("uc-build-01", "Change a function in my package and check it still passes", "package", ["dev"], "build",
   "A bug report against the parser.", "The fix is in, tests pass, R CMD check is clean.",
   {"cadence": "daily", "by": "claude", "confirmed": False},
   [
    S("dev", "Edit R/parse.R and save.", "Saved.", "Source", "saved", obj=["script"], tr=["script:saved>unsaved","script:unsaved>saved"]),
    S("dev", "Press Ctrl+Shift+L (Load All).", "The console runs devtools::load_all(); the package is reloaded into the session.", "Console", "idle", obj=["package","session"], tr=["session:idle>busy","session:busy>idle"], note="The package goes loaded > loaded. A self-transition; not declared."),
    S("dev", "Try the function in the console.", "It returns the right value.", "Console", "idle", obj=["session"]),
    S("dev", "Press Ctrl+Shift+T (Test).", "The Build pane streams test output, then: 0 failed.", "Build", "passed", note="The pane is 'running' and then 'passed' inside one step. One screenState per step: 'running' is recorded nowhere."),
    S("dev", "Press Ctrl+Shift+E (Check).", "R CMD check runs in its own process for a few minutes: 0 errors, 0 warnings, 0 notes.", "Build", "passed")
   ],
   [
    X("2a", 2, "The package has C++ code and it does not compile.", [
        S("dev", "Press Ctrl+Shift+L.", "The compiler error is shown; clicking it opens the file at the line with a marker.", "Source", "diagnostics", obj=["script","session"])], 1, "screen:Source:diagnostics"),
    X("2b", 2, "There is no compiler.", [
        S("dev", "Press Ctrl+Shift+L.", "A dialog offers to install the build tools.", "Console", "error")], ("failure", "Cannot build."), "condition:no-build-tools"),
    X("3a", 3, "The session still holds the old function (an installed copy of the package was attached earlier).", [
        S("dev", "Restart R (Ctrl+Shift+F10) and Load All again.", "A clean session with only the development version.", "Console", "restarted", obj=["session","package"], tr=["session:idle>starting","session:starting>idle","package:loaded>installed","package:installed>loaded"])], 3, "object:package:loaded"),
    X("4a", 4, "A test fails.", [
        S("dev", "Press Ctrl+Shift+T.", "The Build pane lists the failure; clicking it opens the test file at the line.", "Build", "failed")], 1, "screen:Build:failed"),
    X("5a", 5, "Dev does not want to wait for the check.", [
        S("dev", "Click Stop in the Build pane.", "The check process is killed.", "Build", "idle")], ("failure", "Not checked.")),
    X("5b", 5, "Check reports a NOTE: a package is used but not declared.", [
        S("dev", "Read the note in the Build pane, add the package to DESCRIPTION, save.", "Saved.", "Source", "saved", obj=["script"], tr=["script:saved>unsaved","script:unsaved>saved"])], 5)
   ])

# ---------------------------------------------------------------- uc-doc-01
UC("uc-doc-01", "Render a Quarto report to HTML and PDF", "report", ["ana"], "doc",
   "The analysis is done and the manager wants a PDF.", "report.html and report.pdf exist and show the current results.",
   {"cadence": "weekly", "by": "claude", "confirmed": False},
   [
    S("ana", "Open report.qmd and run one chunk with its green arrow.", "The chunk's output appears under it, inside the editor.", "Source", "chunk-output", obj=["script","session"], tr=["session:idle>busy","session:busy>idle"]),
    S("ana", "Click Render.", "The file is saved and a render starts in a new R process; the Render tab streams its progress.", "Render", "running", obj=["script","render"], tr=["script:unsaved>saved"], note="The render object comes into being here. No transition can say so."),
    S("system", "The render finishes.", "The Viewer pane shows the HTML.", "Viewer", "html", obj=["render"], tr=["render:running>succeeded"]),
    S("ana", "Pick Render PDF from the Render menu.", "A second render starts.", "Render", "running", obj=["render"], tr=["render:succeeded>running"]),
    S("system", "The render finishes.", "The PDF opens.", "Viewer", "pdf", obj=["render"], tr=["render:running>succeeded"])
   ],
   [
    X("3a", 3, "A chunk throws an error during the render.", [
        S("system", "The Render tab shows the error and the chunk's line range in red.", None, "Render", "failed", obj=["render"], tr=["render:running>failed"]),
        S("ana", "Click the line link, fix the chunk.", "The editor is at the chunk.", "Source", "unsaved", obj=["script"], tr=["script:saved>unsaved"])], 2, "object:render:failed"),
    X("3b", 3, "A chunk that worked when run by hand fails in the render: it used an object that exists only in Ana's interactive session.", [
        S("system", "The Render tab shows: object 'clean' not found.", None, "Render", "failed", obj=["render","session"], tr=["render:running>failed"], note="Two sessions: the interactive one that has 'clean', and the render's, which does not. The model has one 'session' and no way to say which a step means.")], 2),
    X("3c", 3, "Ana clicks Stop.", [
        S("ana", "Click the Stop button on the Render tab.", "The render process is killed.", "Render", "stopped", obj=["render"], tr=["render:running>stopped"])], ("failure", "No output; the old HTML, if any, is still on disk and looks current."), "object:render:stopped"),
    X("3d", 3, "On a server: the browser blocks the preview window.", [
        S("system", "The render finishes; a bar says a pop-up was blocked, with a Try Again button.", None, "Render", "done", obj=["render"], tr=["render:running>succeeded"], surface="browser"),
        S("ana", "Click Try Again.", "The preview opens in a new browser tab.", "Viewer", "html", surface="browser")], 4,
        note="One browser step. It puts both browser-only conditions in scope for the whole use case."),
    X("5a", 5, "No LaTeX is installed.", [
        S("system", "The render fails: No TeX installation was detected. Please run 'quarto install tinytex'.", None, "Render", "failed", obj=["render"], tr=["render:running>failed"]),
        S("ana", "Run the install command in the Terminal pane.", "TinyTeX downloads and installs.", "Terminal", "prompt")], 4),
    X("5a.2a", "5a.2", "There is no internet.", [
        S("ana", "Run the install command.", "The download fails.", "Terminal", "prompt")], ("failure", "HTML only."), "condition:offline"),
    X("5b", 5, "LaTeX fails on the document (a missing .sty, a Unicode character).", [
        S("system", "The Render tab shows a LaTeX error and the path of a .log file.", None, "Render", "failed", obj=["render"], tr=["render:running>failed"])], ("failure", "HTML only."))
   ],
   {
    "object:session:starting": NA("Precondition: a session is idle."),
    "object:session:idle": NA("Main scenario state."),
    "object:session:awaiting-input": NA("Not here."),
    "object:session:debugging": NA("Not here."),
    "object:session:suspended": NA("The model says 'session' and means the interactive one; the render's own R process cannot be suspended."),
    "object:session:disconnected": NA("Covered by rule r-conn for the browser; but the render is a child process and what happens to it on disconnect is a real open question the key does not let me ask."),
    "object:session:ended": NA("Not here."),
    "object:script:untitled": NA("Render asks for a file name first. Real but small."),
    "object:script:saved": NA("Main scenario state."),
    "object:script:unsaved": NA("Main scenario: Render saves."),
    "object:script:changed-on-disk": NA("Rare."),
    "object:script:recovered": NA("As unsaved."),
    "object:render:running": NA("Main scenario state. Real question hidden here: Render clicked while a render is running. The key cannot tell 'is in this state' from 'acts again while in this state'."),
    "object:render:succeeded": NA("Main scenario state."),
    "screen:Source:unsaved": NA("Main."), "screen:Source:debug-line": NA("Other use case."), "screen:Source:breakpoint-deferred": NA("Other use case."),
    "screen:Source:diagnostics": NA("Other use case."), "screen:Source:changed-on-disk": NA("Other use case."), "screen:Source:recovered": NA("Other use case."),
    "screen:Source:missing-package-banner": NA("uc-pkg-01. The render session also needs the package: a real branch that this key only half names."),
    "screen:Source:read-only-code": NA("Other use case."), "screen:Source:conflict-markers": NA("Other use case."),
    "screen:Render:failed": H("3a"), "screen:Render:done": H("3d"), "screen:Render:stopped": H("3c"),
    "screen:Viewer:pdf": NA("Main scenario state (step 5)."),
    "screen:Viewer:shiny-running": NA("Viewer is shared with Shiny; a running app is replaced by the preview. Real, minor."),
    "screen:Viewer:shiny-greyed": NA("As above."),
    "condition:session-timeout": NA("In scope only because of the one browser step in 3d."),
    "condition:no-build-tools": NA("No compiling."), "condition:library-not-writable": NA("No installing."),
    "condition:low-memory": NA("The render fails like 3a."), "condition:workspace-restored": NA("Makes 3b more likely: objects from .RData hide the missing code."),
    "condition:r-version-mismatch": NA("No effect."),
    "persona:tess": NA("Same steps in a browser, plus 3d."),
   })

# ---------------------------------------------------------------- uc-doc-02 plot
UC("uc-doc-02", "Export a plot for a slide", "report", ["ana"], "doc",
   "A slide needs the chart at 16:9.", "A PNG of the right size is in the project folder.",
   {"cadence": "weekly", "by": "claude", "confirmed": False},
   [
    S("ana", "Run the ggplot code.", "The plot is drawn in the Plots pane.", "Plots", "plot", obj=["session"], tr=["session:idle>busy","session:busy>idle"]),
    S("ana", "Click Export > Save as Image.", "A dialog with a preview, format, width and height.", "Export plot dialog", "form"),
    S("ana", "Set 1600 x 900, PNG, a file name; click Save.", "The file appears in the Files pane.", "Files", "list")
   ],
   [
    X("1a", 1, "The Plots pane is too small.", [
        S("ana", "Run the code.", "Error: figure margins too large.", "Plots", "error", obj=["session"]),
        S("ana", "Enlarge the pane.", "Nothing redraws until she runs the code again.", "Plots", "error")], 1, "screen:Plots:error"),
    X("2a", 2, "Ana wants the plot before this one.", [
        S("ana", "Click the back arrow in the Plots pane.", "The earlier plot is shown.", "Plots", "history")], 2, "screen:Plots:history"),
    X("2b", 2, "R was restarted since the plot was drawn.", [
        S("ana", "Look at the Plots pane.", "It is empty and Export is disabled.", "Plots", "empty")], 1, "screen:Plots:empty"),
    X("3a", 3, "A file with that name exists.", [
        S("ana", "Click Save.", "A prompt asks to overwrite.", "Export plot dialog", "overwrite-confirm")], 3, "screen:Export plot dialog:overwrite-confirm"),
    X("3b", 3, "The exported text is tiny compared with the pane.", [
        S("ana", "Open the PNG.", "Text is small: the plot was redrawn at the new pixel size.", "Files", "list"),
        S("ana", "Use ggsave() with width, height and dpi in the console instead.", "A file with readable text.", "Console", "idle", obj=["session"], tr=["session:idle>busy","session:busy>idle"])], ("success", "Exported from code, not from the dialog."))
   ])

# ---------------------------------------------------------------- uc-git-01
UC("uc-git-01", "Commit today's analysis and push it", "repro", ["ana"], "git",
   "End of the day.", "The remote has today's work.",
   {"cadence": "daily", "by": "claude", "confirmed": False},
   [
    S("ana", "Open the Git pane.", "Changed files are listed with their status.", "Git", "changes", obj=["repo"]),
    S("ana", "Tick the files and click Commit.", "The Review Changes window opens with the diff.", "Review changes", "diff", obj=["repo","script"], tr=["repo:modified>staged"]),
    S("ana", "Type a message and click Commit.", "The commit is made.", "Review changes", "diff", obj=["repo"], tr=["repo:staged>ahead"]),
    S("ana", "Click Push.", "A small window shows git's output ending in main -> main.", "Review changes", "pushing", obj=["repo"], tr=["repo:ahead>clean"])
   ],
   [
    X("1a", 1, "The project is not a git repository.", [
        S("ana", "Look for the Git pane.", "There is none.", "Files", "list", obj=["repo"], note="The state is a pane that is absent. Recorded as Git:no-repo in the screen's states, but no step can stand on a screen that is not there."),
        S("ana", "Tools > Version Control > Project Setup, choose Git, confirm.", "git init runs and the IDE restarts the session to show the pane.", "Git", "changes", obj=["repo","session"], tr=["repo:none>clean","repo:clean>modified","session:idle>starting","session:starting>idle"])], 1, "object:repo:none"),
    X("2a", 2, "A file has unsaved edits.", [
        S("ana", "Tick the files and click Commit.", "The diff shows the saved contents only. Nothing warns her.", "Review changes", "diff", obj=["repo","script"], tr=["repo:modified>staged"])], 3, "object:script:unsaved"),
    X("4a", 4, "Git cannot authenticate.", [
        S("ana", "Click Push.", "The output shows: Authentication failed.", "Review changes", "auth-failed", obj=["repo"]),
        S("ana", "Create a token on the host and store it (outside the IDE, or with a console helper).", "Stored.", "Console", "idle")], 4, "screen:Review changes:auth-failed"),
    X("4b", 4, "The remote has commits Ana does not have.", [
        S("ana", "Click Push.", "Rejected: fetch first.", "Review changes", "push-rejected", obj=["repo"], tr=["repo:ahead>diverged"]),
        S("ana", "Click Pull.", "Git merges without conflict.", "Review changes", "diff", obj=["repo","script"], tr=["repo:diverged>ahead","script:saved>changed-on-disk","script:changed-on-disk>saved"])], 4, "object:repo:diverged"),
    X("4b.2a", "4b.2", "The pull conflicts.", [
        S("ana", "Click Pull.", "The Git pane marks the file with an orange U; the editor reloads it with conflict markers.", "Git", "conflict", obj=["repo","script"], tr=["repo:diverged>conflicted","script:saved>changed-on-disk","script:changed-on-disk>saved"]),
        S("ana", "Edit out the markers by hand, save, tick the file.", "It is staged.", "Source", "conflict-markers", obj=["repo","script"], tr=["script:saved>unsaved","script:unsaved>saved","repo:conflicted>staged"])], 3, "object:repo:conflicted"),
    X("4c", 4, "There is no internet.", [
        S("ana", "Click Push.", "Could not resolve host.", "Review changes", "push-rejected", obj=["repo"])], ("failure", "Committed locally, not pushed."), "condition:offline")
   ])

# ---------------------------------------------------------------- uc-shiny-01
UC("uc-shiny-01", "Run a Shiny app and change it until it is right", "report", ["ana"], "shiny",
   "The manager wants to filter the chart herself.", "The app does what is wanted and is stopped.",
   {"cadence": "monthly", "by": "claude", "confirmed": False},
   [
    S("ana", "Open app.R and click Run App.", "The console prints Listening on http://127.0.0.1:4321 and stays busy; the app shows in the Viewer pane.", "Viewer", "shiny-running", obj=["app","session","script"], tr=["app:stopped>running","session:idle>busy"]),
    S("ana", "Use the app.", "It responds.", "Viewer", "shiny-running", obj=["app"]),
    S("ana", "Edit the server code and save.", "Saved. The running app does not change.", "Source", "saved", obj=["script"], tr=["script:saved>unsaved","script:unsaved>saved"]),
    S("ana", "Click Reload App.", "The app restarts with the new code.", "Viewer", "shiny-running", obj=["app"], tr=["app:running>stopped","app:stopped>running"]),
    S("ana", "Click the Stop sign.", "The console prompt returns.", "Console", "idle", obj=["app","session"], tr=["app:running>stopped","session:busy>idle"])
   ],
   [
    X("1a", 1, "The app fails to start.", [
        S("ana", "Click Run App.", "The console shows the error; the Viewer stays as it was.", "Console", "error", obj=["app","session"], tr=["session:idle>busy","session:busy>idle"])], 3, "screen:Console:error"),
    X("1b", 1, "Ana wants the console free while the app runs.", [
        S("ana", "Choose Run App > In Background Job.", "The app runs in a second R process and reloads on save.", "Viewer", "shiny-running", obj=["app","session"], tr=["app:stopped>running"])], ("success", "App running; console free.")),
    X("2a", 2, "A reactive throws an error.", [
        S("ana", "Use the app.", "The app greys out; the console shows the error and a stack trace.", "Viewer", "shiny-greyed", obj=["app","session"], tr=["app:running>greyed"])], 3, "object:app:greyed"),
    X("2b", 2, "Ana runs a line from the editor while the app is running.", [
        S("ana", "Press Ctrl+Enter on a line.", "Nothing happens. The line runs only after the app is stopped.", "Console", "busy", obj=["session"])], 5, "object:session:busy"),
    X("2c", 2, "The server code contains browser().", [
        S("ana", "Use the app.", "The app freezes; the console is at Browse[1]>.", "Console", "browse", obj=["session","app"], tr=["session:busy>debugging"]),
        S("ana", "Press Continue.", "The app answers again.", "Viewer", "shiny-running", obj=["session"], tr=["session:debugging>busy"])], 2, "object:session:debugging")
   ])

# ---------------------------------------------------------------- uc-session-01 server resume
B = "browser"
UC("uc-session-01", "Come back to a server session after the laptop slept", "keep-work", ["tess"], "session",
   "Tess starts a simulation before a lecture and closes the laptop.", "The results are in her environment when she is back.",
   {"cadence": "weekly", "by": "claude", "confirmed": False},
   [
    S("tess", "Start the simulation in the console and close the laptop.", "R is busy.", "Console", "busy", obj=["session"], tr=["session:idle>busy"], surface=B),
    S("system", "The browser loses the server. R keeps running there.", None, None, None, obj=["session"], tr=["session:busy>disconnected"], surface=None, note="The session is busy AND the client is disconnected. One state per object: I had to pick, and 'busy > disconnected' is a lie."),
    S("tess", "Open the laptop.", "The page greys, says it is reconnecting, then shows the console with the output produced meanwhile. R is still busy.", "Reconnect overlay", "reconnecting", obj=["session"], tr=["session:disconnected>busy"], surface=B),
    S("system", "The simulation ends: the prompt returns and Environment shows the results.", None, "Console", "idle", obj=["session"], tr=["session:busy>idle"], surface=B)
   ],
   [
    X("3a", 3, "Her sign-in has expired.", [
        S("tess", "Open the laptop.", "The sign-in page.", "Sign in", "expired", surface=B),
        S("tess", "Sign in.", "She is back in the same session.", "Console", "busy", obj=["session"], tr=["session:disconnected>busy"], surface=B)], 4, "screen:Sign in:expired"),
    X("3b", 3, "The simulation finished long ago and the idle session was suspended to disk.", [
        S("system", "After the idle timeout the server saves the session and stops R.", None, None, None, obj=["session"], tr=["session:busy>idle","session:idle>suspended"], surface=None, note="Happens between steps 2 and 3, with nobody there. Attached 'at 3' because an extension must attach to a step."),
        S("tess", "Open the laptop.", "Resuming session... then the console, with the environment and loaded packages restored.", "Console", "restarted", obj=["session"], tr=["session:suspended>idle"], surface=B)], ("success", "Results are there."), "condition:session-timeout"),
    X("3b.2a", "3b.2", "An object cannot be restored (a database connection, a pointer to C++ memory).", [
        S("tess", "Use the object.", "Error: external pointer is not valid.", "Console", "error", obj=["session"], surface=B)], ("failure", "The environment looks complete and is not.")),
    X("3b.2b", "3b.2", "The saved session cannot be loaded.", [
        S("tess", "Open the laptop.", "An error page offers to start a new session without restoring.", "Server home", "session-suspended", obj=["session"], tr=["session:suspended>ended","session:ended>starting","session:starting>idle"], surface=B)], ("failure", "Results lost.")),
    X("3c", 3, "The server was restarted, or the admin killed the session.", [
        S("tess", "Open the laptop.", "A new session: source tabs are back, the environment is empty.", "Console", "restarted", obj=["session"], tr=["session:disconnected>ended","session:ended>starting","session:starting>idle"], surface=B)], ("failure", "Results lost."), "object:session:ended"),
    X("3d", 3, "The network is still down.", [
        S("tess", "Open the laptop.", "The overlay keeps retrying, then says it cannot connect.", "Reconnect overlay", "failed", surface=B)], ("failure", "Not reconnected yet."), "screen:Reconnect overlay:failed"),
    X("3e", 3, "Tess opens the session on the lecture-room computer instead.", [
        S("tess", "Sign in on the other computer and open the session.", "The session moves there; the laptop's page, when opened, says the session was opened elsewhere.", "Reconnect overlay", "opened-elsewhere", obj=["session"], tr=["session:disconnected>busy"], surface=B)], 4, "screen:Reconnect overlay:opened-elsewhere"),
    X("4a", 4, "The simulation failed while she was away.", [
        S("system", "The replayed console output ends in an error.", None, "Console", "error", obj=["session"], tr=["session:busy>idle"], surface=B)], ("failure", "No results."), "screen:Console:error")
   ],
   {
    "object:session:starting": NA("Precondition."),
    "object:session:idle": NA("Main scenario state."),
    "object:session:busy": {"decision": "not-applicable", "reason": "Main scenario state. Without this entry rule r-busy would 'decide' it, with text about queued console input that has nothing to do with this use case.", "by": "owner"},
    "object:session:awaiting-input": NA("R waiting at a readline prompt when the timeout comes: the session is not suspended. Real, rare."),
    "object:session:debugging": NA("As awaiting-input."),
    "object:session:suspended": H("3b"),
    "object:session:disconnected": NA("Main scenario state."),
    "object:session:crashed": {"decision": "not-applicable", "reason": "Overrides rule r-crash: a crash while nobody is connected shows no dialog on return, only a fresh session (same as 3c). The rule's text is wrong for this use case.", "by": "owner"},
    "screen:Console:busy": NA("Main."), "screen:Console:continuation": NA("Not here."), "screen:Console:browse": NA("Not here."), "screen:Console:restarted": H("3b"),
    "screen:Sign in:refused": NA("Account removed while away. Rare."),
    "screen:Server home:session-suspended": H("3b.2b"),
    "condition:connection-drop": {"decision": "handled", "extension": "main", "by": "owner"},
    "condition:offline": NA("CRAN reachability is irrelevant; and 'offline' for a browser user is connection-drop."),
    "condition:no-build-tools": NA("Irrelevant."), "condition:library-not-writable": NA("Irrelevant."),
    "condition:low-memory": NA("The server kills R: 3c."), "condition:workspace-restored": NA("Irrelevant."),
    "condition:r-version-mismatch": NA("The admin upgraded R while the session was suspended: resume fails as 3b.2b. Real."),
    "condition:same-project-twice": {"decision": "handled", "extension": "3e", "by": "owner"},
    "persona:ana": NA("Same steps for Ana on a server."), "persona:dev": NA("Same steps."),
   })

# ---------------------------------------------------------------- uc-session-02 crash
UC("uc-session-02", "Get back to work after R crashes", "keep-work", ["ana"], "session",
   "R dies in the middle of a computation.", "Ana has her files, with unsaved edits, and has rebuilt her environment.",
   {"cadence": "monthly", "by": "claude", "confirmed": False},
   [
    S("system", "R hits a fatal error. A dialog: R Session Aborted. R encountered a fatal error. The session was terminated.", None, "Session aborted dialog", "aborted", obj=["session"], tr=["session:busy>crashed"], note="The main scenario starts with a failure that can happen in any step of any other use case."),
    S("ana", "Click Start New Session.", "A fresh console. The environment is empty.", "Console", "restarted", obj=["session"], tr=["session:crashed>starting","session:starting>idle"]),
    S("system", "The source tabs are back, with unsaved edits and untitled files restored from autosave.", None, "Source", "recovered", obj=["script"], tr=["script:unsaved>recovered","script:untitled>recovered"]),
    S("ana", "Save the recovered files.", "Saved.", "Source", "saved", obj=["script"], tr=["script:recovered>saved"]),
    S("ana", "Put the cursor at the crash line and choose Run All Chunks/Lines Above.", "The environment is rebuilt.", "Environment", "global", obj=["session"], tr=["session:idle>busy","session:busy>idle"])
   ],
   [
    X("2a", 2, "The new session crashes too, while loading .RData or running .Rprofile.", [
        S("ana", "Click Start New Session.", "The same dialog again.", "Session aborted dialog", "aborted", obj=["session"], tr=["session:crashed>starting","session:starting>crashed"]),
        S("ana", "Delete or rename .RData in the project folder (in the OS file manager) and start again.", "The session starts.", "Console", "restarted", obj=["session"], tr=["session:crashed>starting","session:starting>idle"], note="The fix is outside the product. README says off-surface acts go in a note or lead the next step.")], 3, "condition:workspace-restored"),
    X("3a", 3, "The last edits were made after the last autosave.", [
        S("system", "The tabs come back without the last few seconds of typing.", None, "Source", "recovered", obj=["script"], tr=["script:unsaved>recovered"])], 4),
    X("5a", 5, "The crash happens again at the same line.", [
        S("system", "R Session Aborted.", None, "Session aborted dialog", "aborted", obj=["session"], tr=["session:busy>crashed"])], ("failure", "The code cannot run; the problem is in a package.")),
    X("5b", 5, "The environment held hours of computed results.", [
        S("ana", "Look at Environment.", "Empty. Nothing saved the objects.", "Environment", "empty", obj=["session"])], ("failure", "Files recovered; results lost."), "screen:Environment:empty")
   ])

# ---------------------------------------------------------------- uc-session-03 class
UC("uc-session-03", "Get thirty students into the same project on the class server", "classroom", ["tess", "omar"], "session",
   "First lab of term.", "Every student has the project open and the first chunk runs.",
   {"rate": {"per": "year", "times": 2}, "by": "claude", "confirmed": False},
   [
    S("omar", "Install the course packages into the server's site library, from a shell.", "Installed for every user.", None, None, obj=["package"], tr=["package:not-installed>installing","package:installing>installed"], surface="shell"),
    S("tess", "Sign in and make a new project from the course's git URL.", "The project opens.", "New project wizard", "clone", obj=["repo","session"], surface=B),
    S("tess", "Ask the students to do the same.", "Thirty sessions start.", "New project wizard", "clone", obj=["session"], surface=B, note="The actors are thirty students. They are not a persona (they have no goal of their own here), and 'actor' must be a persona or system. Written as Tess."),
    S("tess", "Ask everyone to run the first chunk.", "Thirty sessions are busy, then show the same table.", "Console", "busy", obj=["session","package"], tr=["session:idle>busy","session:busy>idle","package:installed>loaded"], surface=B)
   ],
   [
    X("2a", 2, "A student is not in the server's user group.", [
        S("tess", "The student tries to sign in.", "Sign-in is refused.", "Sign in", "refused", surface=B),
        S("omar", "Add the account, from a shell.", "The student can sign in.", None, None, surface="shell")], 3, "screen:Sign in:refused"),
    X("2b", 2, "The clone fails (a typo in the URL, or no access).", [
        S("tess", "Click Create Project.", "An error from git; no project is made.", "New project wizard", "clone-failed", obj=["repo"], surface=B)], 2, "screen:New project wizard:clone-failed"),
    X("4a", 4, "One student's session goes over the memory limit.", [
        S("system", "The server kills that R process. The student sees R Session Aborted.", None, "Session aborted dialog", "aborted", obj=["session"], tr=["session:busy>crashed"], surface=B)], 4, "condition:low-memory"),
    X("4b", 4, "A student has an older copy of a package in a personal library, which hides the site copy.", [
        S("tess", "The student runs the chunk.", "Error: namespace 'dplyr' 1.0.0 is being loaded, but >= 1.1.0 is required.", "Console", "error", obj=["package","session"]),
        S("tess", "Have the student remove the personal copy in the Packages pane and restart R.", "The site copy loads.", "Packages", "library", obj=["package","session"], tr=["session:idle>starting","session:starting>idle"], surface=B)], 4, "object:package:outdated"),
    X("4c", 4, "A student's session is stuck and Stop does nothing.", [
        S("omar", "Find the session in the admin dashboard and kill it.", "The session ends; the student's page offers a new one.", "Admin dashboard", "sessions", obj=["session"], tr=["session:busy>ended"], surface=B)], 4, "object:session:ended")
   ])

# ---------------------------------------------------------------- uc-settings-01
UC("uc-settings-01", "Make 'run line' use the keys from my old editor", "answer", ["ana"], "settings",
   "Ana keeps pressing Cmd+R from habit.", "Cmd+R runs the current line.",
   {"cadence": "rarely", "by": "claude", "confirmed": False},
   [
    S("ana", "Tools > Modify Keyboard Shortcuts; search for Run Current Line.", "The command is listed with its current keys.", "Keyboard shortcuts", "list"),
    S("ana", "Click the keys and press the new ones.", "The row shows the new keys, marked as changed.", "Keyboard shortcuts", "modified"),
    S("ana", "Click Apply, then press the keys in the editor.", "The line runs.", "Source", "saved")
   ],
   [
    X("2a", 2, "The keys already belong to another command.", [
        S("ana", "Press the new keys.", "A conflict mark on the row; clicking it lists the other command.", "Keyboard shortcuts", "conflict")], 3, "screen:Keyboard shortcuts:conflict"),
    X("3a", 3, "In a browser: the browser itself takes the keys.", [
        S("ana", "Press the keys in the editor.", "The browser reloads the page. The IDE never sees the keys and gives no warning.", "Source", "saved", surface=B)], ("failure", "Binding saved, cannot work.")),
    X("3b", 3, "On her other computer the binding is missing.", [
        S("ana", "Press the keys on the other computer.", "The default action runs: bindings are stored in a local file.", "Source", "saved")], ("failure", "Works on one machine."))
   ],
   note="No goal fits: settings serve every goal. Filed under 'answer' because 'goal' takes one id.")

os.makedirs(os.path.join(OUT, "use-cases"), exist_ok=True)
json.dump(project, open(os.path.join(OUT, "project.json"), "w"), indent=2)
for uc in UCS:
    json.dump(uc, open(os.path.join(OUT, "use-cases", uc["id"] + ".json"), "w"), indent=2)
print(len(UCS), "use cases")
