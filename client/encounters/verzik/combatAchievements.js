// Verzik Vitur's own judges of the Theatre of Blood's combat achievements (her descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Her room is one of the Theatre's six, so its 24 tasks are listed with her
// and only the two that are about her room alone are judged (bosses.js: `shared: false`):
// - Pop It (WIKI: "Kill Verzik without any Nylocas being frozen and without anyone taking damage from the
//   Nylocas"): no nylocas frozen (the snapshot's `nylocasFrozen`) and no burst damage to either player;
// - Perfect Verzik (WIKI: "without anyone in the team taking damage from Verzik Vitur's attacks other than her
//   spider form's correctly prayed against regular magical and ranged attacks"): no damage from any other attack of
//   hers (their names, encounter.js), and none of phase 3's magic or ranged attacks off the prayer (the snapshot's
//   `unprayedAutos`). inferred: the collapsing pillars and the nylocas count as hers, and a kill counts from
//   phase 1 only (a run that starts in a later phase has not fought all of her).
// The shared hit history follows player one. The encounter receives resolved damage for both.
import { unless } from "../../combatAchievements/judges.js";

const nylocasHits = ["Nylocas explosion"];
const herHits = [
  "Verzik Vitur's blast", "Collapsing pillar", "Verzik Vitur's urn", "Verzik Vitur's stomp", "Verzik Vitur's slam", "Verzik Vitur's lightning",
  "Verzik Vitur's purple bomb", "Verzik Vitur's blood spell", "Verzik Vitur's melee", "Verzik Vitur's web", "Verzik Vitur's power blast",
  "Verzik Vitur's green ball", "Verzik Vitur's tornado", ...nylocasHits,
];
// Called after prayer and other reductions. A zero hitsplat is not damage.
export function recordVerzikDamage(fight, { source, effectiveDamage, prayedCorrectly }) {
  if (!(effectiveDamage > 0)) return;
  if (nylocasHits.includes(source)) fight.nylocasDamage = true;
  if (herHits.includes(source)) fight.verzikDamage = true;
  if ((source === "Verzik Vitur's magic attack" || source === "Verzik Vitur's ranged attack") && !prayedCorrectly) fight.unprayedAutos++;
}

export const verzikCombatAchievements = {
  observe(state, facts) {
    if (state.startPhase !== "p1") facts.startedLate = true;
    if (state.unprayedAutos > 0) facts.unprayedAutos = true;
    if (state.nylocasDamage) facts.nylocasDamage = true;
    if (state.verzikDamage) facts.verzikDamage = true;
    if (state.nylocasFrozen) facts.nylocasFrozen = true;
  },
  judges: {
    "Pop It": unless(
      (run) => Boolean(run.facts.startedLate) || Boolean(run.facts.nylocasFrozen) || Boolean(run.facts.nylocasDamage),
      "A team member froze a nylocas or took damage from one, or the fight started after phase 1.",
    ),
    "Perfect Verzik": unless(
      (run) => Boolean(run.facts.startedLate) || Boolean(run.facts.unprayedAutos) || Boolean(run.facts.verzikDamage),
      "A team member took disqualifying damage from Verzik, or the fight started after phase 1.",
    ),
  },
};
