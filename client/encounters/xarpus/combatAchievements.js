// Xarpus's own judges of the Theatre of Blood's combat achievements (his descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). His room is one of the Theatre's six, so its tasks are listed with him and
// only those about his room alone are judged:
// - Perfect Xarpus (WIKI: "Kill Xarpus without anyone in the team taking any damage from Xarpus' attacks and
//   without letting an exhumed heal Xarpus more than twice"): no hit of his (their names, encounter.js) and no
//   exhume that healed him three times (the snapshot's `overhealed`). inferred: a kill counts from phase 1 only (a
//   run that starts later has not fought the exhumes) and only in Normal Mode (Hard and Entry have tasks of their
//   own);
// - Can You Dance? (WIKI: "Kill Xarpus without anyone in the team using a ranged or magic weapon"): no ranged or
//   magic attack of the player's.
import { unless } from "../../combatAchievements/judges.js";

// His hits' names, as encounter.js gives them; not imported, as encounter.js imports this.
const hisHits = ["Xarpus' acid splash", "Xarpus' acid pool", "Xarpus' guano", "Xarpus' retaliation"];
const took = (run, names) => names.some((name) => (run.hits[name]?.count ?? 0) > 0);

export const xarpusCombatAchievements = {
  observe(state, facts, { events }) {
    if (state.startPhase !== "p1") facts.startedLate = true;
    if (state.mode !== "normal") facts.otherMode = true;
    if (state.overhealed) facts.overhealed = true;
    if (events.some((event) => event.type === "attack_started" && event.sourceId === "player" && (event.style === "range" || event.style === "ranged" || event.style === "magic"))) facts.rangedOrMagic = true;
  },
  judges: {
    "Perfect Xarpus": unless(
      (run) => Boolean(run.facts.startedLate) || Boolean(run.facts.otherMode) || Boolean(run.facts.overhealed) || took(run, hisHits),
      "You took damage from him, let an exhume heal him three times, or did not start in phase 1 of Normal Mode.",
    ),
    "Can You Dance?": unless(
      (run) => Boolean(run.facts.otherMode) || Boolean(run.facts.rangedOrMagic),
      "You attacked with ranged or magic, or the fight was not Normal Mode.",
    ),
  },
};
