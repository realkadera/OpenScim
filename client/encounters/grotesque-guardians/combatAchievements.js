// The Grotesque Guardians' own judges of their combat achievements (the descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Their 15 tasks are the wiki's (client/combatAchievements/tasks.js); the kill
// counts, the speed tasks and the kills without leaving are judged by the shared judges, eight here, each by the
// name its hit has in encounter.js or by the snapshot:
// - Prison Break, Granite Footwork, Static Awareness: no hit of the prison, the rockfall or the lightning;
// - Heal No More: no heal hitsplat on Dawn (only her spheres heal her);
// - Done before Dusk: the kill before a second prison (the snapshot's `prisons`);
// - Don't Look at the Eclipse: no damage from "Dusk's blinding attack";
// - Perfect Grotesque Guardians: all six; Perfect Grotesque Guardians II: five such kills in a row.
import { unless, inARowUnless } from "../../combatAchievements/judges.js";
import { noteAid } from "../../combatAchievements/runs.js";

const dawnActorId = "dawn"; // encounter.js; not imported, as encounter.js imports this
const sources = { prison: "Dusk's prison", rockfall: "Dawn's rockfall", lightning: "Lightning", blinding: "Dusk's blinding attack" };
// A hit that did damage.
const hitBy = (source) => (run) => (run.hits[source]?.damaged ?? 0) > 0;
const healed = (run) => Boolean(run.facts.dawnHealed);
const secondPrison = (run) => Boolean(run.facts.secondPrison);
const imperfect = (run) => Object.values(sources).some((source) => hitBy(source)(run)) || healed(run) || secondPrison(run);
const imperfectReason = "You were hit by the prison, the rockfall, the lightning or the blinding attack, Dawn was healed, or Dusk used his prison twice.";

export const grotesqueGuardiansCombatAchievements = {
  observe(state, facts, { events, run }) {
    // A fight started at a later phase (the practice's "Start phase") is a practice and does not count.
    if (state.startPhase !== undefined && state.startPhase !== "first") noteAid(run, "started at a later phase");
    if (events.some((event) => event.type === "hitsplat_spawned" && event.targetId === dawnActorId && event.hitsplatType === "heal")) facts.dawnHealed = true;
    if ((state.prisons ?? 0) > 1) facts.secondPrison = true;
  },
  judges: {
    "Prison Break": unless(hitBy(sources.prison), "You took damage from Dusk's prison."),
    "Granite Footwork": unless(hitBy(sources.rockfall), "You took damage from the rockfall."),
    "Static Awareness": unless(hitBy(sources.lightning), "You were hit by lightning."),
    "Don't Look at the Eclipse": unless(hitBy(sources.blinding), "You took damage from Dusk's blinding attack."),
    "Heal No More": unless(healed, "Dawn was healed by an orb."),
    "Done before Dusk": unless(secondPrison, "Dusk used his prison a second time."),
    "Perfect Grotesque Guardians": unless(imperfect, imperfectReason),
    "Perfect Grotesque Guardians II": inARowUnless(5, imperfect, imperfectReason),
  },
};
