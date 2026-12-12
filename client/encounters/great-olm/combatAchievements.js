// The Great Olm's own judges of its combat achievements (its descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Its tasks are the wiki's "Chambers of Xeric" ones
// (client/combatAchievements/tasks.js); this fight is the raid's last room only (bosses.js, `shared: false`), so
// the raid's own tasks (points, times, the other rooms) are not tracked. Two are about the Olm alone:
// - Perfect Olm (Solo) (WIKI: "without taking damage from any of the following: Teleport portals, Fire Walls,
//   Healing pools, Crystal Bombs, Crystal Burst or Prayer Orbs. You also cannot let his claws regenerate or take
//   damage from the same acid pool back to back"): no hit of those sources (encounter.js and powers.js name them;
//   the prayer orbs are the spheres), no claw grown back, and no acid hit on two ticks running from one pool (the
//   encounter's snapshot). There are no healing pools solo.
// - A Not So Special Lizard (WIKI: "without letting him use any of the following special attacks in his second to
//   last phase: Crystal Burst, Lightning Walls, Teleportation Portals or left-hand autohealing"): WIKI counts four
//   phases solo, the head phase last, so the second to last is the one with every power and the left claw's healing:
//   here the last phase before its final stand (encounter.js). No special of the left claw in it (the snapshot's count).
import { unless } from "../../combatAchievements/judges.js";

const perfectSources = ["Teleport", "Flame wall", "Crystal bomb", "Crystal burst", "Sphere of magic", "Sphere of ranged", "Sphere of melee"];

export const greatOlmCombatAchievements = {
  observe(state, facts) {
    if (state.regrowths > 0) facts.regrown = true;
    if (state.acidBackToBack) facts.acidBackToBack = true;
    if (state.lastPhaseSpecials > 0) facts.lastPhaseSpecial = true;
  },
  judges: {
    "Perfect Olm (Solo)": unless(
      (run) => perfectSources.some((source) => (run.hits[source]?.count ?? 0) > 0) || Boolean(run.facts.regrown) || Boolean(run.facts.acidBackToBack),
      "You were hit by a portal, fire wall, crystal bomb, crystal burst or sphere, let a claw regrow, or stood in one acid pool twice.",
    ),
    "A Not So Special Lizard": unless((run) => Boolean(run.facts.lastPhaseSpecial), "The Olm used a special of its left claw in its last phase."),
  },
};
