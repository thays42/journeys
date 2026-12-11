// validateProduct: errors (each names the file to fix: "project" or a use case id) and warnings.
import { createModel, normState, objType } from "./model.js";
import { mainSteps, extSteps, resolveAt } from "./scenarios.js";
import { ruleMatches } from "./status.js";
import { derive } from "./index.js";
import { schemaErrors } from "./schema-check.js";

const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
/** A not-applicable decision with no reason (spec: "Decisions": not-applicable, with reason). */
const noReason = (dec) => isObj(dec) && dec.decision === "not-applicable" && !(typeof dec.reason === "string" && dec.reason.trim());
/** "limit <id> unknown" for each limit id in a step's checks that project.json limits does not declare (spec: "Limits"). */
const unknownLimits = (m, st) => (Array.isArray(st.checks) ? st.checks : []).filter((c) => typeof c === "string" && !(isObj(m.project.limits) && c in m.project.limits))
  .map((c) => `limit ${c} unknown (declare it in project.json limits)`);
const indexIn = (uc, id) => mainSteps(uc).findIndex((s) => s.id === id);

export function validateProduct(project, useCases) {
  try { return checkProduct(project, useCases); } catch (e) {
    // A wrongly-typed file (steps as a string, a null transition) stops the model being built: the schemas name it.
    const schema = schemaErrors(project, useCases);
    return { errors: schema.length ? [...new Set(schema)] : [`project: the model cannot be read: ${e.message}`], warnings: [] };
  }
}

function checkProduct(project, useCases) {
  const errors = [], warnings = [];
  const m = createModel(project, useCases);
  const d = derive(project, useCases);
  const ids = new Set(m.ucs.keys());
  const roles = new Set(Object.values(m.personas).flatMap((p) => (p && p.roles) || []));

  const hasScreens = Object.keys(m.screens).length > 0;
  // A removal is checked against the model before it: the last condition may not go while something names it.
  const hasConditions = isObj(project) && isObj(project.conditions);
  const condOf = (ref) => (typeof ref === "string" && ref.startsWith("condition:") ? ref.slice("condition:".length).split("=")[0] : null);

  // Misspelt keys and bad enum values: the schemas name them (a dropped "when" or "screenState" otherwise passes).
  for (const e of schemaErrors(project, useCases)) errors.push(e);
  for (const e of d.refErrors) errors.push(e);
  for (const u of m.ucs.values()) {
    const exts = (u.extensions || []).filter(isObj);
    if (u.goal && !(u.goal in m.goals)) errors.push(`${u.id}: goal ${u.goal} unknown`);
    for (const p of u.personas || []) if (!(p in m.personas)) errors.push(`${u.id}: persona ${p} unknown`);
    for (const st of [...mainSteps(u), ...exts.flatMap(extSteps)]) {
      const at = `${u.id} ${st.id}`;
      if (st.include && !ids.has(st.include)) errors.push(`${at}: include ${st.include} unknown`);
      if (st.requires && !roles.has(st.requires)) errors.push(`${at}: role ${st.requires} unknown`);
      // Once screens are declared, every screen a step names is one of them (reach.js checks the step's own screen).
      if (hasScreens) {
        const end = (st.ends || {}).screen;
        if (end && !(end in m.screens)) errors.push(`${at}: ends on screen ${end}, which is not declared`);
        for (const v of (st.views || []).filter(isObj)) if (v.screen && !(v.screen in m.screens)) errors.push(`${at}: a view shows screen ${v.screen}, which is not declared`);
      }
      for (const [sc, ss] of [[st.screen, st.screenState], [(st.ends || {}).screen, (st.ends || {}).screenState]]) {
        const states = (m.screens[sc] || {}).states;
        if (ss && states && !(ss in states)) errors.push(`${at}: screenState ${ss} not a state of ${sc}`);
      }
      for (const t of st.transitions || []) {
        const states = (m.objects[objType(t.object)] || {}).states;
        if (!states) continue;
        for (const s of [t.from, t.to]) if (s !== undefined && !["none", "*"].includes(normState(s)) && !(s in states)) errors.push(`${at}: ${t.object} state ${s} unknown`);
      }
    }
    for (const e of exts) {
      const end = e.end || {};
      if (hasConditions && condOf(e.on) && !(condOf(e.on) in m.conditions)) errors.push(`${u.id} ${e.id}: on ${e.on}, which is not declared`);
      if (end.continues && !ids.has(end.continues)) errors.push(`${u.id} ${e.id}: continues ${end.continues} unknown`);
      if (typeof e.at === "string" && e.at.includes("..")) {
        const [a, b] = e.at.split("..");
        if (indexIn(u, a) > indexIn(u, b)) warnings.push(`${u.id} ${e.id}: range ${e.at} is in the wrong order`);
      }
      const r = end.rejoin;
      if (r && !["next", "resume", "retry"].includes(r)) {
        const from = resolveAt(u, Array.isArray(e.at) ? e.at[0] : e.at), to = resolveAt(u, r);
        if (from && to && from.container === "main" && to.container === "main" && to.index < from.index) warnings.push(`${u.id} ${e.id}: rejoin ${r} goes back`);
      }
    }
    for (const st of [...mainSteps(u), ...exts.flatMap(extSteps)]) for (const e of unknownLimits(m, st)) errors.push(`${u.id} ${st.id}: ${e}`);
    for (const [k, dec] of Object.entries(u.decisions || {}))
      if (noReason(dec)) errors.push(`${u.id}: decision ${k} is not-applicable with no reason`);
    for (const [k, dec] of Object.entries(u.decisions || {}))
      if (dec && dec.decision === "elsewhere" && dec.useCase && !ids.has(dec.useCase)) errors.push(`${u.id}: decision ${k} elsewhere ${dec.useCase} unknown`);
    for (const rp of u.repeat || [])
      if (indexIn(u, rp.from) > indexIn(u, rp.to)) warnings.push(`${u.id}: repeat ${rp.from}..${rp.to} is in the wrong order`);
  }
  for (const e of (isObj(project) && Array.isArray(project.extensions) ? project.extensions : []).filter(isObj))
    for (const st of (Array.isArray(e.steps) ? e.steps : []).filter(isObj)) for (const x of unknownLimits(m, st)) errors.push(`project ${e.id} ${st.id || ""}`.trim() + `: ${x}`);
  for (const [k, dec] of Object.entries((isObj(project) && project.decisions) || {}))
    if (noReason(dec)) errors.push(`project: decision ${k} is not-applicable with no reason`);
  for (const [g, gd] of Object.entries(m.goals))
    for (const x of (isObj(gd) && Array.isArray(gd.personas) ? gd.personas : [])) if (!(x in m.personas)) errors.push(`project: goal ${g}: persona ${x} unknown`);
  // Once surfaces or product areas are declared, everything that names one names a declared one.
  const P = isObj(project) ? project : {};
  const hasSurfaces = isObj(P.surfaces);
  const areas = Array.isArray(P.groups) ? new Set(P.groups.filter(isObj).map((g) => g.id)) : isObj(P.groups) ? new Set(Object.keys(P.groups)) : null;
  if (hasSurfaces) {
    for (const [sc, scr] of Object.entries(m.screens)) if (isObj(scr) && scr.surface && !m.surfaces.includes(scr.surface)) errors.push(`project: screen ${sc}: surface ${scr.surface} is not declared`);
    for (const [c, cd] of Object.entries(isObj(P.conditions) ? P.conditions : {}))
      for (const x of (isObj(cd) && Array.isArray(cd.surfaces) ? cd.surfaces : [])) if (!m.surfaces.includes(x)) errors.push(`project: condition ${c}: surface ${x} is not declared`);
    for (const [k, sd] of Object.entries(P.surfaces)) if (isObj(sd) && sd.frame && !m.surfaces.includes(sd.frame)) errors.push(`project: surface ${k}: frame ${sd.frame} is not declared`);
  }
  if (areas) for (const u of useCases) if (isObj(u) && typeof u.group === "string" && !areas.has(u.group)) errors.push(`${u.id}: product area ${u.group} is not declared`);
  for (const [rid, r] of Object.entries(m.rules)) {
    const ap = r.appliesTo || {};
    if (areas) for (const x of ap.groups || []) if (!areas.has(x)) errors.push(`project: rule ${rid} appliesTo product area ${x} is not declared`);
    for (const x of ap.useCases || []) if (!ids.has(x)) errors.push(`project: rule ${rid} appliesTo use case ${x} unknown`);
    for (const x of ap.goals || []) if (!(x in m.goals)) errors.push(`project: rule ${rid} appliesTo goal ${x} unknown`);
    for (const x of ap.surfaces || []) if (!m.surfaces.includes(x)) errors.push(`project: rule ${rid} appliesTo surface ${x} unknown`);
  }
  for (const [sc, scr] of Object.entries(m.screens))
    for (const [k, v] of Object.entries(scr.states || {})) {
      const w = (v || {}).when;
      if (w && !/^(object:[^:]+:[^:]+|condition:[^=]+(=.+)?)$/.test(w)) errors.push(`project: screen ${sc} state ${k} when ${w} is not object:<o>:<s> or condition:<c>`);
      if (hasConditions && condOf(w) && !(condOf(w) in m.conditions)) errors.push(`project: screen ${sc} state ${k} when ${w}, which is not declared`);
    }

  // ---- warnings
  const asked = new Set([...Object.keys(d.screenQuestions), ...Object.keys(d.conditionQuestions)]);
  for (const [id, u] of Object.entries(d.useCases)) {
    for (const c of u.candidates) asked.add(c.key);
    for (const k of u.stale) warnings.push(`${id}: decision on ${k}, which is no longer asked`);
  }
  for (const u of m.ucs.values()) {
    const mine = new Set(d.useCases[u.id].candidates.map((c) => c.key));
    for (const e of (u.extensions || []).filter(isObj))
      if (e.on && !mine.has(e.on) && !(e.on in d.conditionQuestions)) warnings.push(`${u.id} ${e.id}: on ${e.on}, which is not asked here`);
  }
  for (const w of d.warnings) warnings.push(w);
  for (const [rid, r] of Object.entries(m.rules))
    if (r.decides && ![...asked].some((k) => ruleMatches(r, k))) warnings.push(`project: rule ${rid} matches no question`);
  // A rule that decides a condition names it: a condition that is gone leaves the rule deciding nothing.
  for (const [rid, r] of Object.entries(m.rules))
    for (const k of (Array.isArray(r.decides) ? r.decides : [r.decides])) {
      const c = typeof k === "string" && /^condition:([^:@=*]+)/.exec(k);
      if (c && !(c[1] in m.conditions)) errors.push(`project: rule ${rid} decides condition ${c[1]}, which is not declared`);
    }
  // Product questions: a condition is answered only by a rule with no appliesTo; a screen question never by a rule.
  for (const [rid, r] of Object.entries(m.rules)) {
    if (!r.decides) continue;
    for (const k of Object.keys(d.screenQuestions).filter((k) => ruleMatches(r, k)))
      warnings.push(`project: rule ${rid} does not answer product question ${k}: decide a screen question in project.json decisions`);
    if (r.appliesTo) for (const k of Object.keys(d.conditionQuestions).filter((k) => ruleMatches(r, k)))
      warnings.push(`project: rule ${rid} has appliesTo, so it does not answer product question ${k}: remove appliesTo, or decide it in project.json decisions`);
  }
  for (const s of d.unreached) warnings.push(`project: screen state ${s} is unreached`);
  for (const t of d.uncaused) warnings.push(`project: transition ${t} is uncaused`);
  for (const g of Object.keys(m.goals)) if (![...m.ucs.values()].some((u) => u.goal === g)) warnings.push(`project: goal ${g} has no use case`);
  for (const [c, cd] of Object.entries(m.conditions))
    if (!cd.surfaces && !cd.concerns && !cd.everywhere) warnings.push(`project: condition ${c} has no scope`);
  for (const u of useCases) {
    const all = [...(u.steps || []), ...(u.extensions || []).filter(isObj).flatMap((e) => e.steps || [])].filter(isObj);
    const n = all.filter((s) => s.id === undefined).length;
    if (n) warnings.push(`${u.id}: ${n === 1 ? "1 step has" : `${n} steps have`} no id (ids are written on first save; decisions on ${n === 1 ? "it" : "them"} may move)`);
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}
