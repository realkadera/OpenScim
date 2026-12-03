// Verzik Vitur's own judges of the Theatre of Blood's combat achievements (her descriptor's `combatAchievements`,
// client/combatAchievements/tracker.js). Her room is one of the Theatre's six, so its 24 tasks are listed with her
// and only the two that are about her room alone are judged (bosses.js: `shared: false`):
// - Pop It (WIKI: "Kill Verzik without any Nylocas being frozen and without anyone taking damage from the
//   Nylocas"): no nylocas frozen (the snapshot's `nylocasFrozen`) and no hit of a nylocas's burst on the player;
// - Perfect Verzik (WIKI: "without anyone in the team taking damage from Verzik Vitur's attacks other than her
//   spider form's correctly prayed against regular magical and ranged attacks"): no hit of any other attack of
//   hers (their names, encounter.js), and none of phase 3's magic or ranged attacks off the prayer (the snapshot's
//   `unprayedAutos`). inferred: the collapsing pillars and the nylocas count as hers, and a kill counts from
//   phase 1 only (a run that starts in a later phase has not fought all of her).
// With two players the tracker follows the first: the second's hits are not judged.
import { unless } from "../../combatAchievements/judges.js";

const nylocasHits = ["Nylocas explosion"];
const herHits = [
  "Verzik Vitur's blast", "Collapsing pillar", "Verzik Vitur's urn", "Verzik Vitur's stomp", "Verzik Vitur's slam", "Verzik Vitur's lightning",
  "Verzik Vitur's purple bomb", "Verzik Vitur's blood spell", "Verzik Vitur's melee", "Verzik Vitur's web", "Verzik Vitur's power blast",
  "Verzik Vitur's green ball", "Verzik Vitur's tornado", ...nylocasHits,
];
const took = (run, sources) => sources.some((source) => (run.hits[source]?.count ?? 0) > 0);

export const verzikCombatAchievements = {
  observe(state, facts) {
    if (state.startPhase !== "p1") facts.startedLate = true;
    if (state.unprayedAutos > 0) facts.unprayedAutos = true;
    if (state.nylocasFrozen) facts.nylocasFrozen = true;
  },
  judges: {
    "Pop It": unless(
      (run) => Boolean(run.facts.startedLate) || Boolean(run.facts.nylocasFrozen) || took(run, nylocasHits),
      "You froze a nylocas or took damage from one, or did not start in phase 1.",
    ),
    "Perfect Verzik": unless(
      (run) => Boolean(run.facts.startedLate) || Boolean(run.facts.unprayedAutos) || took(run, herHits),
      "You took damage from one of her attacks, or did not start in phase 1.",
    ),
  },
};
