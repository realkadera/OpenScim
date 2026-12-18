// The Royal Titans' elementals in the sandbox (client/encounters/sandbox/): their catalog entries, in the format
// sandbox/catalog.js describes. Here they are the plain monsters: they walk up and hit. Their blowing up, the walls
// that kill them and the spells that always hit them are the titans' fight's, which never reads this file. The
// titans themselves are left out, with their reason (sandboxCatalogExclusions, sandbox/catalog.js).
import { npcTypeIds, seqIds } from "./ids.js";

const elemental = (id, name, key) => ({
  id, name, group: "Royal Titans", npcTypeId: npcTypeIds[key], size: 1, attackSpeed: 4, // TABLE
  attacks: [{ style: "melee", range: 1, clip: "attack", maxHit: 4 }], // TABLE: up to 4
  idleSeqId: seqIds[key].idle, walkSeqId: seqIds[key].walk, deathSeqId: seqIds[key].death, clips: { attack: seqIds[key].attack },
});

export const royalTitansSandboxEntries = [
  elemental("royal_titans.fire_elemental", "Fire elemental (Royal Titans)", "fireElemental"),
  elemental("royal_titans.ice_elemental", "Ice elemental (Royal Titans)", "iceElemental"),
];
