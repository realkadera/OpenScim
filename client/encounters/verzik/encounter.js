// Verzik Vitur (https://oldschool.runescape.wiki/w/Verzik_Vitur), the last room of the Theatre of Blood, in
// Normal Mode, for one player or two.
//
// Phase 1: she sits on her throne behind a shield that caps every hitsplat (10 melee, 3 ranged or magic) but the
// Dawnbringer's. Every 14 ticks she fires at each player in the open and at each pillar that hides one; a pillar
// that has taken enough collapses on whoever stands by it.
// Phase 2: she hangs in the middle of the room and attacks every 4 ticks: an urn at each player's tile, four
// times, then a ball of lightning that bounces between the players (through her, if she is between them). She
// opens with a wave of nylocas that walk to a player and burst, and a purple projectile that becomes a Nylocas
// Athanatos, which heals her until it is killed or poisoned. At 35% two Nylocas Matomenos come, and she casts a
// blood spell that heals her.
// Phase 3: she walks after one player and attacks every 7 ticks, a magic or ranged projectile at every player, or
// a melee swing at whoever stands by her. After every four attacks comes a special, in a fixed order: nylocas,
// webs, the yellow pools, the green ball. At 20% she enrages: an attack every 5 ticks and a tornado after each
// player.
//
// Sources: WIKI Verzik Vitur and Theatre of Blood/Strategies (the hitpoints, max hits and rules of Normal Mode);
// TABLE the stats (client/data/monsters.js, 8370 to 8385); CACHE the ids (ids.js); OBS the recordings of the room (ids.js: one in Entry
// Mode with three players, which gives the ticks, the tiles and the order of things, and three in Normal Mode with
// four, named where a number is theirs). A number no source gives says "inferred".
// Two sets of recordings are not this project's own, and are read through their published counts: "third-party
// recordings", 16 to 24 Normal Mode raids of three to five players recorded in December 2026; and "Blert",
// blert.io's public recordings (250 Normal Mode raids that reach her, 50 for each party size, archived 2026-12-18),
// which have tiles, hitpoints and attacks but no projectiles. Where one of them disagrees with the wiki, it wins.
import { getMonsterFormulaStats, getMonsterHitpoints } from "../../engine/monsterStats.js";
import { createSeededRandom } from "../../engine/random.js";
import { getArenaDefaultWalkable, isArenaTileWalkable, setArenaConfig } from "../../engine/arena.js";
import { isCorrectProtectionPrayer } from "../../engine/damage.js";
import { isNpcBoundAtTick } from "../../engine/npcState.js";
import { CollisionFlag, createCollisionMap } from "../../engine/collision.js";
import { hasLineOfSight } from "../../engine/attackRange.js";
import { clearPlayerAttackTarget } from "../../engine/playerAttack/launch.js";
import { getCanonicalEquipmentId, getEquipmentDefinition } from "../../data/equipment.js";
import { rollNpcAttack } from "../shared/npcAttack.js";
import { buildActorVisualTarget, faceActorToward, healNpc } from "../shared/npcHelpers.js";
import { getNpcPursuitMoves } from "../shared/npcMovement.js";
import { emitInfernoVisual } from "../inferno/events.js";
import { npcTypeIds, sizes, spotAnims, sounds, mapSquare, floor, tiles, sameTile, edgeDistance, chebyshev, centreOf } from "./ids.js";
import { verzikLoadouts } from "./loadouts.js";
import { recordVerzikDamage, verzikCombatAchievements } from "./combatAchievements.js";

export const verzikKind = "verzik";
export const verzikMapSquare = mapSquare;
// One boss actor at a time: each phase's form is an actor of its own, as its size and stats are.
export const actorIds = { phase1: "verzik-p1", leaving: "verzik-leaving", phase2: "verzik-p2", rising: "verzik-rising", phase3: "verzik-p3" };
export const startPhaseKey = "verzikStartPhase";
export const startPhases = ["p1", "p2", "p3"];
export const dawnbringerId = 22516;
const insulatedBootsId = 7159;
const araneaBootsId = 29806; // TABLE: Aranea boots

// WIKI (Theatre of Blood): the bosses' hitpoints are for five players; with one to three they have 75%. OBS (24
// third-party Normal Mode team recordings, 2026-12): her room's other NPCs scale the same way, rounded down (94
// Matomenos killed: 150 with three players, 175 with four).
const hitpointsShare = 0.75;
const share = (hitpoints) => Math.floor(hitpoints * hitpointsShare);
const scaled = (npcTypeId) => share(getMonsterHitpoints(npcTypeId)); // TABLE 2000, 3500, 3500; 180 (Athanatos), 200 (Matomenos)

const p1 = {
  firstAttack: 20, // OBS: attackable on tick 46 of the room, her first projectile on 66
  everyTicks: 14, // WIKI, OBS (66, 80)
  windupTicks: 2, // OBS: her sequence 2 ticks before the projectile
  blastClipTicks: 6, // OBS: and for 6 ticks (410 to 416)
  shieldFlashDelay: 20, // OBS: the flash 20 cycles after the attack starts
  shieldFlashHeight: 252, // OBS: its height
  flinchTicks: 3, // OBS: her flinch ran 3 to 5 ticks
  // OBS: Outside vaerric Wn6fybKKdTByz_shIQruCg, ticks 1737–1828, and frog_ntoad _CKSOnJGxD8-mIagtxnfow.
  // Projectile 1580 starts at (32,36), 20 cycles in. At 2/5/6/7/11 tiles it ends at 50/95/110/125/185.
  blastOrigin: [32, 36],
  blastStart: 20,
  blastCyclesPerTile: 15,
  maxHit: 137, // WIKI
  prayedShare: 0.5, // WIKI: Protect from Magic, on before the projectile is launched, halves it
  pulsate: [75, 150], // WIKI, OBS
  // OBS (8 raids): damage to her shield is the game's cyan hitsplat (types 18 and 19, and 44 for a maximum hit); a
  // hit of 0 is the ordinary block (12, 13).
  hitsplat: "shield",
  // OBS (4 Entry Mode raids): type 44 on 5 of a player's own 135 damaging hits on her, of 7, 8, 10, 10 and a Pulsate
  // of 150; no own hit of 10 or 150 was the plain cyan. WIKI: the max-hit hitsplat is for a player's own hit that
  // is the most the attack could deal. That the 7, 8 and 10s were the most those hits could deal is inferred.
  maxHitsplat: "shieldMax",
  meleeCap: 10, // WIKI (Mod Ash): the shield caps a melee hitsplat at 10
  otherCap: 3, // WIKI: a ranged or magic one at 3
  // CACHE: supporting pillar 8379 has 185 base HP. OBS: Outside quartet 251, trio 317.
  // Inferred: add 66 per missing player. OBS: Molgoatkirby -93cSJgLZn0 (19:23–20:13)
  // gives 379–386 for duo. Blert solo 28351297-6c72-49f2-b53d-5bac49536fd6 falls on hit ten.
  soloPillarHitpoints: 449,
  duoPillarHitpoints: 383,
  pillarHit: [40, 60], // OBS: all 29 hits on a pillar (Normal Mode), and Entry Mode's two (44, 54)
  pillarCollapseTicks: 4, // OBS: the collapsing pillar (8377) becomes its rubble (8378) 4 ticks on
  pillarGoneTicks: 6, // OBS: and is gone 2 ticks after
  collapseMaxHit: 70, // WIKI: "up to 70 damage ... to anyone next to them"
  // WIKI: "pushing them a few tiles away and stunning them". inferred: how far and how long, as her slam's.
  collapseKnockback: 3,
  collapseStunTicks: 5,
  // OBS, from the tick her shield breaks: her leaving form 4 ticks on, as the pillars start to fall; the Dawnbringer
  // "falls apart" 7 ticks on; she is in the middle, in phase 2's form, 17 ticks on, and attacks 3 ticks after.
  leaveTicks: 4,
  staffGoneTicks: 7,
  phase2Ticks: 17,
};
const p2 = {
  firstAttack: 3, // OBS: the form on 108, the first attack on 111
  everyTicks: 4, // WIKI, OBS
  bombsBetweenLightning: 4, // WIKI "every five attacks"; OBS: four urns, then the ball, five times over
  // OBS (18 raids): a projectile of hers leaves 21 cycles into her sequence and lands 2 ticks on at up to 4 tiles
  // from her middle, 3 at 5, 4 at 6 and 7, 5 at 8 (her lightning 105 of 105, her blood spell 363 of 363, a lone urn
  // 403 of 403): two thirds of the distance, rounded down. The urns of one volley all take the flight of one of them
  // (850 of 850 volleys). inferred: which one.
  projectileStartCycles: 21,
  // OBS (21 Normal Mode recordings, repeats removed): 30 to 50 without Protect from Missiles (29 hits), 15 to 25 with it
  // (98), none a 0. WIKI: up to 44. inferred: an even roll.
  bombHit: [30, 50],
  bombPrayedShare: 0.5, // WIKI: Protect from Missiles as it lands
  // WIKI: with a player in melee range "there is a very high chance for her to do a body slam instead". OBS (18
  // raids, a player beside her at the end of the tick before her attack): alone he is slammed (31 of 31, Entry
  // Mode); among three or four it is a slam 70 times in 158; a player who steps beside her on the attack's own tick
  // is not (0 of 986). inferred: with others in the room, that share as a chance.
  slamChance: 0.44,
  slamHitTicks: 1, // OBS (18 raids): the hitsplat (99 of 102) and the throw (101 of 102) the tick after her sequence
  slamMaxHit: 45, // WIKI: rolls against crush defence; Protect from Melee does nothing (OBS: 73 of 102 slams hit 0; one 46)
  slamKnockback: 3, // WIKI
  // WIKI: stunned for "3 seconds". OBS (16 third-party Normal Mode team recordings, 2026-12): the player stands from
  // the tick of her sequence (59 of 59 kept their tile through it, 19 of them clicking), and eats and changes prayer
  // while he is thrown (food and an overhead took effect 2 ticks into it). OBS (Blert, 250 Normal Mode raids archived
  // 2026-12-18): he attacks again 4 ticks after the throw at the earliest (17 players, none sooner:
  // blert.io/raids/tob/ff196fc1-fefe-4c13-8656-67d28890e2e2 her sequence on tick 470, the throw 471, his attack
  // 475), and steps 6 ticks after it (all 25 lone players at that or later).
  slamAttackTicks: 4,
  slamStunTicks: 6,
  stompMaxHit: 82, // WIKI: under her, always a hit
  lightningBounces: 4, // WIKI
  // WIKI (Strategies): a distant teammate cannot take the ball. OBS: 55 player-to-player
  // bounces, longest 9 tiles (Outside vaerric Wn6fybKKdTByz_shIQruCg tick 1984).
  lightningRange: 9, // inferred cutoff; OBS: stops at 10 if the previous sender is excluded
  // OBS: early stops hit 45–47, fourth hits 48 and 49 (Outside vaerric
  // 5RUD1_2obS0KtnzjOkfsVA 2265 and 2291). Shared range and upper bound inferred.
  lightningTerminalHit: [45, 50],
  lightningInsulatedHit: [0, 25], // WIKI: cap of 25. Inferred: uniform roll from zero.
  // WIKI (Jagex, May 2024): a lone player's ball is capped. OBS (Blert, 250 Normal Mode raids archived 2026-12-18,
  // the solo ones): 473 losses on the ball's landing tick, 10 to 14 in ordinary boots at 3 to 11 tiles, as
  // blert.io/raids/tob/ff196fc1-fefe-4c13-8656-67d28890e2e2 and 73846f37-2aca-4c57-9458-4d75fe4615d7.
  lightningSoloHit: [10, 14],
  // WIKI (Insulated boots): 40% less. inferred: of the lone player's roll, rounded down; no recording wears them.
  lightningSoloInsulatedHit: [6, 8],
  lightningBounceHit: [3, 7], // OBS: all 27 hits on a player it went on from (Normal Mode); Entry Mode's were 4 to 6
  lightningOnHer: [15, 20], // WIKI (Mod Ash)
  // OBS (18 raids): the first wave came with her 1st attack (5 raids), 2nd (4), 3rd (4), 4th, 5th, 6th, 7th or 14th
  // (one each). inferred: a chance at each attack until it has come, to fit that spread.
  firstWaveChance: 0.3,
  // OBS (21 Normal Mode raids): the second wave 21 attacks after the first (7 raids), 22 (4), 23 (3), 24 (6) or 27
  // (one), and none after the reds. inferred: a chance at each attack from the 21st, to fit that spread and the three
  // attacks past the 20th that brought no wave before the reds; any later wave as the second.
  nextWaveAttacks: 21,
  nextWaveChance: 0.36,
  purpleFlightTimes: 3, // OBS (18 raids): three times her other projectiles' flight: 180 cycles (42), 270 at 5 tiles, 450 at 8
  purpleMaxHit: 78, // WIKI: on its tile as it lands
  // OBS (Blert, 250 Normal Mode raids archived 2026-12-18): a player a tile from it as it lands loses 8 to 12 (30 of
  // 30). OBS (16 third-party Normal Mode team recordings, 2026-12): 7 of 7.
  purpleNearHit: [8, 12],
  athanatosFirstHeal: 2, // OBS (18 raids): its first projectile 2 ticks after it lands (42 of 45)
  athanatosHealEvery: 4, // OBS
  athanatosHeal: [9, 11], // OBS (Normal Mode): 9, 10 and 11 (27, 21 and 27 heals); WIKI 9 to 10
  // OBS (Normal Mode, 35 of 35): poisoned, its next projectile on its 4-tick turn is its last, and she takes 65 to
  // 75 with it. WIKI: "up to 70".
  athanatosBurst: [65, 75],
  athanatosDeathTicks: 1, // OBS: its death sequence the tick after its last projectile
  athanatosGoneTicks: 3, // OBS: gone 2 ticks after that
  nylocasWaitTicks: 3, // OBS (18 raids): its first step 3 ticks after it comes in (81 of 85)
  // OBS (18 raids): the burst's sequence 2 ticks after it first ends a tick within a tile of a player (31 times; 3
  // ticks 14 times), the players' hitsplats with the sequence.
  // OBS (8 raids read 2026-12-31, 43 bursts): it bursts 2 ticks after its last step (38), which it takes the tick
  // after it first ends a tick within 2 tiles of a player (29; the others had passed another player on the way), and
  // where the players have gone by then does not stop it: 13 burst with no one within 2 tiles. That is the game's
  // "popping" (WIKI: "letting them approach within three tiles, then running away from them").
  nylocasArmDistance: 2,
  // OBS (16 third-party Normal Mode team recordings, 2026-12): none of 95 burst before its 7th tick in the room.
  // OBS (Blert, solo): one beside its player on its 3rd tick went on after him and armed on its 8th. So it arms from
  // its 5th tick.
  nylocasArmFrom: 5,
  nylocasFuseTicks: 2,
  // OBS (18 raids): all 85 ended in their bursting sequence, the last two 26 ticks after they came in. WIKI: "~15
  // seconds of movement", and one that reaches no one dies without bursting.
  nylocasLifeTicks: 26,
  // The burst is no roll: it deals by the tiles between the nylocas and the player, here under it, then 1, 2 and 3
  // tiles off. OBS (24 third-party Normal Mode team recordings, 2026-12): with three players 40, 24 and 7 (13 of 15,
  // 36 of 40 and 69 of 71 hits with those of four and five players, whose own are 46, 27, 8 and 54, 32, 10: WIKI's
  // 46 and "up to 8 if three tiles away" are a party of four's). OBS (Blert, one to three players): 24 at two tiles
  // (14 of 15), 7 at three (131 of 141), as blert.io/raids/tob/ee45b760-d107-4f8e-8ac2-b84c27c33b9c tick 146.
  // inferred: 56 under it, in proportion; no recording shows it cleanly.
  nylocasBlast: [56, 40, 24, 7],
  nylocasGoneTicks: 3, // OBS: gone 3 ticks after it bursts
  // WIKI (Strategies): 25 with five players, not the table's 11. OBS (third-party recording, four players): a full one
  // died to a single hitsplat of 21 (87.5% of 25), and bars of 2, 12 and 27 thirtieths fit 21. inferred: 75% for one
  // to three, as the others; none of 97 solo ones in the Blert recordings was attacked.
  nylocasHitpoints: share(25),
  redsShare: 0.35, // WIKI
  redsPauseTicks: 12, // OBS: 259 to 271, 311 to 323
  // WIKI: "During the first three seconds after she summons them, any damage inflicted will heal her". OBS (16
  // third-party Normal Mode team recordings, 2026-12): it is longer, a hit on her still heals her 10 ticks after she
  // summons them and deals damage again on the 11th (121 of 123 hitsplats on her over those ticks).
  redsHealTicks: 11,
  redsAgainTicks: 44, // OBS (Normal Mode): 4 of 4; Entry Mode's one was 52
  // OBS (Normal Mode): a Matomenos left alive plays its death sequence 40 ticks on (15 times; 41 to 43, 12 times).
  // WIKI: "she will kill off if they persist too long". inferred: she is healed by what it has left.
  redsAbsorbTicks: 40,
  bloodChance: 0.75, // WIKI (Mod Ash); OBS 15 of 18 after the reds
  bloodMaxHit: 45, // WIKI: everyone within a tile of its target; Protect from Magic stops it
  bloodHealShare: 0.5, // WIKI: half of what it dealt, counting a prayed hit as half its roll
  // OBS, from her death in phase 2: the changing form 2 ticks on, phase 3's 6 ticks on, its first attack 12 on.
  riseTicks: 2,
  phase3Ticks: 6,
  phase3FirstAttack: 12,
};
const p3 = {
  everyTicks: 7, // WIKI, OBS
  enragedEveryTicks: 5, // WIKI, OBS
  autosBetweenSpecials: 4, // WIKI, OBS
  specials: ["nylocas", "webs", "yellows", "greenBall"], // WIKI, OBS: in this order
  maxHit: 33, // WIKI
  // OBS: Outside vaerric JaO3N3mzb0D-8fwLP5zF_g 2641–2646. An unprotected 35
  // on the ranged impact tick, without a tornado heal. Inferred ranged cap.
  enragedMaxHit: { magic: 34, range: 35 }, // WIKI: magic
  prayedShare: 0.5, // WIKI
  meleeMaxHit: 63, // WIKI: everyone beside her, no prayer
  // OBS (14 Normal raids, 31 swings): 68 hitsplats 2 ticks after her sequence, on everyone beside or under her as she
  // swings (68 of 68; nobody farther off, 0 of 29). 30 were a 0, the others 1 to 59, prayer or not: inferred, an
  // accuracy roll against crush, as her slam's.
  meleeHitTicks: 2,
  // OBS (17 distinct Normal raids): after the opener, 30 swings in 62 attacks
  // with the tank beside her before and after movement, none in 36 moving into range.
  meleeChance: 30 / 62, // inferred from eligible attacks
  sameStyleChance: 312 / 433, // OBS: consecutive projectile styles, excluding green balls
  // OBS (18 raids): a projectile leaves this many cycles into her sequence (665 and 527 of them) and lands 15 cycles
  // a tile later, by the tiles from her middle, 179 at most; the hit on the tick after those cycles end.
  rangedFlightBase: 62,
  magicFlightBase: 53,
  flightCap: 179,
  // WIKI: "more than 10 seconds" out of melee distance. OBS (Blert, 250 Normal Mode raids archived 2026-12-18): it is
  // 10 ticks: she changed target in all 20 stretches of 11 ticks or more out of reach and in 4 of 2,573 of 9 or
  // fewer. OBS (24 third-party Normal Mode team recordings, 2026-12): 38 of 41 changes on the 9th or 10th tick, and
  // no tank kept her through 10. In reach is beside one of her four sides; under her is out of it. Her webs and her
  // pools keep her tank (Blert: 177 of 178 and 127 of 131): the ticks she stands still for them are not counted.
  aggroTicks: 10,
  // OBS (18 raids, 30 web specials): she is immune and walks to the middle a tile a tick, and plays her throwing
  // sequence the tick after she is there, 7 to 17 ticks after her last attack; from that sequence, the webs from 3
  // ticks on (19; 4 ticks, 10), three a tick for 28 ticks (17; 27, 9), and her next attack 40 on (24 of 28).
  websThrowFrom: 3,
  websThrowTicks: 28,
  websNextAttack: 40,
  websPerTick: 3,
  // OBS: all 687 regular Normal volleys fit this spread around a player.
  webSpread: [-3, 2],
  // Inferred from 11 distant opening volleys. The three row sets with middle
  // row 22, 23 or 24 fit equally well. Use the evenly spaced set.
  webOpeningRows: [21, 24, 27],
  webOpeningWest: 20,
  webOpeningEast: 45,
  webLifeTicks: 14, // OBS: each web's object 14 ticks
  // WIKI: 10, with five players. OBS (third-party recordings): webs broke to 5 + 2 and to 7 with three players, to
  // 3 + 1 + 4 with four.
  webHitpoints: share(10),
  // OBS (Normal Mode, 10 snaps on a bound player): 30, 31, 34, 40, 41, 51, 52, 56, 58 and 60. WIKI: "the web will snap,
  // dealing high damage". inferred: an even roll.
  webSnapHit: [30, 60],
  araneaCooldown: 8, // WIKI: Aranea boots, snapping webs
  yellowsBlastTicks: 14, // OBS: 506 to 520
  yellowsNextAttack: 21, // OBS; WIKI "7 ticks between the end of this special attack and Verzik's next auto-attack"
  // WIKI: up to 80. OBS (Blert, 250 Normal Mode raids archived 2026-12-18): all 14 players caught off a pool with 70
  // hitpoints or more lost 50 to 78 (as blert.io/raids/tob/78978e54-cf22-4b43-a156-69dc479441a9 ticks 506 to 520,
  // 86 to 36), which an even roll from 0 would do once in 700,000. inferred: the least, and an even roll between.
  yellowsHit: [50, 80],
  greenBallFlightTicks: 8, // OBS: 555 to 563
  // OBS: Outside vaerric o5v2UdneiSgAXW_7x4J0_g 2418-2425, 7C85Sw_r89sClSngCsxwUw
  // 2496-2503 and -vXSjf7SwfFTpto44Hv37A 2774-2781. First pass spans (39,28) to (41,26).
  greenPassRange: 2, // inferred upper limit from the longest observed pass
  // OBS: the passer took 6, 9 and 10. Both adjacent receivers took matching hits,
  // while the receiver two tiles away took none. Range and shared splash are inferred.
  greenPassHit: [5, 10],
  greenPassRadius: 1,
  greenPassCycles: 205, // OBS: effect 1600 and sound 1418 seven ticks after each pass
  greenBallNextAttack: 12, // OBS
  greenBallShare: 0.75, // WIKI: 75% of the Hitpoints level, 74 at 99
  enrageShare: 0.2, // WIKI
  // OBS (Normal Mode): her next attack 5 ticks after the shout, whenever her last was (14 of 15). OBS (Blert, 250
  // Normal Mode raids archived 2026-12-18): an attack due on the tick of the shout goes ahead, and her next is 5 on
  // (20 of 20: blert.io/raids/tob/73846f37-2aca-4c57-9458-4d75fe4615d7 attacks on ticks 1159, 1166 and 1171). The 5
  // ticks also replace what is left of the 21 after her pools' blast (13 of 13:
  // blert.io/raids/tob/6bf521d1-4d18-4fcb-b2e4-a0146b2dc165 pools on 488, shout on 508, attack on 513). While she
  // stands still for her webs, or her pools charge, the special keeps its own time.
  enrageNextAttack: 5,
  tornadoShare: 0.5, // WIKI: half the player's current hitpoints
  tornadoMinimum: 5, // WIKI
  tornadoHealTimes: 3, // WIKI
  tornadoAgainTicks: 16, // WIKI; OBS (18 raids): 23 of 31
  // OBS: 51 of 54 initial tornadoes appeared west of their inferred owner.
  // Inferred: use the pooled rate for solo and duo. Too few edge cases to
  // force an eastern spawn at a wall or with only one player left.
  initialTornadoWestChance: 51 / 54,
  // Inferred: reversing the first chase step in 42 recordings with a heading
  // puts the origin 3–8 tiles from the owner's pre-movement tile.
  initialTornadoMin: 3,
  initialTornadoMax: 8,
  // OBS: in 2 of 17 Normal raids all initial tornado indices preceded
  // Verzik's and their headings were unset (vaerric dYSQdDcwyLlOY2UBP1CPVw
  // 3051 and AAOXjw1zqyps-L3U742qag 2359). Inferred wave-level turn order.
  initialTornadoDelayChance: 2 / 17,
  // OBS: Outside, all 29 respawns wait at +1 and all 28 still visible at +2 move then.
  tornadoRespawnFirstMove: 2,
  // OBS: 25/25 later spawns with an inferred owner were 3–5 tiles from
  // their prior server tile, including Outside frog_ntoad fqqgQsCDUqnwO-ajNgSr9A 3091 and 3164.
  tornadoRespawnMin: 3,
  tornadoRespawnMax: 5,
  // OBS: Outside vaerric Wn6fybKKdTByz_shIQruCg 2255–2264 and JaO3N3mzb0D-8fwLP5zF_g
  // 2669–2678. On another attack's kill the tornado stands still, then vanishes without a heal.
  tornadoAfterDeath: 9,
  deathTicks: 8, // OBS: dying 636, gone 644
};

const defaultMechanics = { [startPhaseKey]: "p1" };
const rollBetween = (random, [low, high]) => low + Math.floor(random() * (high - low + 1));
const pick = (random, list) => list[Math.floor(random() * list.length)];
const key = ([x, y]) => `${x},${y}`;
// The ticks a projectile of phase 2 flies, by the tiles it crosses (p2.projectileStartCycles).
const flightTicks = (distance, least = 2) => Math.max(least, Math.floor((distance * 2) / 3));
// The tiles of the straight line between two tiles, both ends included.
function lineTiles(from, to) {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1])) * 2;
  const line = [];
  for (let i = 0; i <= steps; i++) {
    const tile = [Math.round(from[0] + ((to[0] - from[0]) * i) / (steps || 1)), Math.round(from[1] + ((to[1] - from[1]) * i) / (steps || 1))];
    if (!line.length || !sameTile(line[line.length - 1], tile)) line.push(tile);
  }
  return line;
}
// Beside one of its four sides: not at a corner, not under it.
const besideSide = (position, size, [x, y]) => edgeDistance(position, size, [x, y]) === 1 && ((x >= position[0] && x < position[0] + size) || (y >= position[1] && y < position[1] + size));
const inFootprint = (position, size, [x, y]) => x >= position[0] && x < position[0] + size && y >= position[1] && y < position[1] + size;
const lineCrosses = (from, to, position, size) => lineTiles(from, to).some((tile) => inFootprint(position, size, tile));
// OBS: Outside, 55 player passes and 104 interceptions. Inferred from the
// endpoints: step a whole tile on the longer axis, truncating displacement
// toward the source on the other. P1 pillar cover uses its own rounded line.
function lightningIntercept(from, to, npc) {
  const steps = chebyshev(from, to);
  for (let i = 0; i <= steps; i++) {
    const tile = from.map((start, axis) => start + Math.trunc(((to[axis] - start) * i) / (steps || 1)));
    if (inFootprint(npc.position, npc.size, tile)) return tile;
  }
}
// A weapon that poisons or envenoms (WIKI: what bursts the Nylocas Athanatos), by its name in the item table.
const poisons = (itemId) => /\((p|p\+|p\+\+|kp)\)|toxic|serpentine|swamp|venom/i.test(getEquipmentDefinition(itemId)?.name ?? "");

export class VerzikEncounter {
  kind = verzikKind;
  runStartMechanicsKeys = [startPhaseKey];
  constructor() {
    this.startPhase = "p1";
    this.arenaSet = false;
    this.reset();
  }
  reset(seeds) {
    this.seed = seeds?.encounterSeed ?? Math.floor(Math.random() * 2 ** 32);
    this.startRun();
  }
  startRun() {
    this.random = createSeededRandom(this.seed);
    this.outcome = { phase: "active" };
    this.now = 0;
    this.context = null;
    this.tasks = [];
    this.pending = [];
    this.nextId = 0;
    this.phase = this.startPhase; // "p1" | "leaving" | "p2" | "rising" | "p3" | "dead"
    delete this.earlyPillarAt;
    this.nextAttackAt = this.startPhase === "p1" ? p1.firstAttack : this.startPhase === "p2" ? p2.firstAttack : p2.phase3FirstAttack - p2.phase3Ticks;
    this.pillars = new Map(tiles.pillars.map((position, index) => [`verzik-pillar-${index}`, { position, standing: this.startPhase === "p1" }]));
    this.held = new Map(); // a player's id -> { until, web? }: stunned, or bound in a web
    this.pushes = new Map(); // a player's id -> the tile she throws him to, at his step of this tick
    // Phase 2.
    this.waveAt = null; // the first tick her next wave of nylocas can come; null until the first has come
    this.bombs = 0;
    this.redsAt = null;
    this.nylocas = new Map(); // actor id -> { targetId, moveFrom, dieAt, fuseAt, burstAt }
    this.athanatos = null; // { id, nextHealAt, poisoned?, burst? }
    this.matomenos = new Map(); // actor id -> absorb tick
    this.bloodDrains = new Map(); // a player's id -> the Prayer points her blood spell takes as it lands
    // Phase 3.
    this.tankId = null;
    this.tankAwaySince = null;
    this.autos = 0;
    this.lastStyle = null; // her last projectile's style
    delete this.hasCastWebs;
    this.specialIndex = 0;
    this.special = null; // { name, startedAt, ... } while one runs
    this.enraged = false;
    this.webs = new Map(); // "x,y" -> { id, position, until }
    this.araneaReady = new Map(); // player id -> first tick the boots can protect again
    this.pools = []; // the yellow pools' tiles
    this.tornadoes = new Map(); // actor id -> { playerId, firstMoveAt, goneAt }
    this.nylocasDamage = false;
    this.verzikDamage = false;
    this.nylocasFrozen = false; // a nylocas was frozen (combatAchievements.js: Pop It)
    this.forced = { special: null, reds: false, enrage: false }; // the practice actions' requests, taken at her next attack
    this.unprayedAutos = 0; // phase 3's magic and ranged attacks that hit a player off his prayer (combatAchievements.js)
    this.refreshArena();
  }
  getSeeds() {
    return { encounterSeed: this.seed };
  }
  getDefaultMechanicsConfig() {
    return { ...defaultMechanics };
  }
  getDefaultPlayerStart() {
    return [...tiles.playerStart];
  }
  getIntroConfig() {
    return null;
  }
  // The floor (ids.js), less the tiles of the pillars that stand. The map's own collision does not give it: the
  // room's floor is made of objects, on tiles the map has no ground under. A standing pillar's tiles also stop
  // projectiles, so that the engine's line of sight is the game's: a player behind a pillar cannot attack her from
  // there (he walks to where he sees her), as her blast cannot reach him.
  getArenaConfig() {
    const closed = [...this.pillars.values()].filter((pillar) => pillar.standing).flatMap(({ position }) => footprintTiles(position, sizes.pillar));
    const closedKeys = new Set(closed.map(key));
    const walkableTiles = new Set();
    for (let x = floor.minX; x <= floor.maxX; x++) for (let y = floor.minY; y <= floor.maxY; y++) if (!closedKeys.has(`${x},${y}`)) walkableTiles.add(`${x},${y}`);
    const collisionMap = createCollisionMap(64, 64);
    for (const [x, y] of closed) collisionMap.flag(x, y, CollisionFlag.OBJECT | CollisionFlag.OBJECT_PROJECTILE_BLOCKER);
    // WIKI: Verzik is solid during webs. Leave line of sight open for attacks.
    if (this.phase === "p3" && this.special?.name === "webs" && this.now < this.special.solidUntil) {
      for (const tile of footprintTiles(tiles.webs, sizes.phase3)) {
        walkableTiles.delete(key(tile));
        collisionMap.flag(...tile, CollisionFlag.OBJECT);
      }
    }
    return { bounds: { ...floor, width: floor.maxX - floor.minX + 1, height: floor.maxY - floor.minY + 1 }, collisionMap, walkableTiles };
  }
  refreshArena() {
    if (this.arenaSet) setArenaConfig(this.getArenaConfig(), getArenaDefaultWalkable());
  }
  configureRunStart(mechanics, context) {
    const phase = startPhases.includes(mechanics?.[startPhaseKey]) ? mechanics[startPhaseKey] : "p1";
    if (phase === this.startPhase && this.now === 0 && !context?.world) return;
    this.startPhase = phase;
    if (context?.world) this.arenaSet = true; // the engine has set the arena by now
    this.startRun();
    // The NPCs of the phase the run starts in, in place of those the engine made before it knew.
    if (!context?.world || !context.spawnNpc) return;
    for (const npc of context.world.getNpcs()) context.despawnNpc(npc.id);
    for (const npc of this.createNpcs()) context.spawnNpc(npc);
  }

  // --- the actors ---------------------------------------------------------------------
  actor({ id, role = "minion", npcTypeId, statTypeId = npcTypeId, size, position, hp, extra = {} }) {
    const formulaStats = getMonsterFormulaStats(statTypeId);
    return {
      id, kind: "npc", role, npcTypeId, archetypeId: id.replace(/-\d+$/, ""), size, alive: true,
      position: [...position], previousPosition: [...position], facing: 0, history: new Map(),
      vitals: { hp, maxHp: hp },
      ...(formulaStats ? { formulaStats: structuredClone(formulaStats) } : {}),
      combat: {
        attackSpeed: 0, attackRange: 0, attackStyle: "typeless", nextActionTick: Infinity, targetId: null, lastAttackTick: null,
        animations: { idle: null, walk: null, run: null, attack: null, death: null },
      },
      ...extra,
    };
  }
  prop(id, npcTypeId, size, position, extra = {}) {
    return this.actor({ id, npcTypeId, statTypeId: -1, size, position, hp: 1, extra: { untargetable: true, blocksNpcMovement: false, passThruNpcs: true, ...extra } });
  }
  boss(phase) {
    const form = { p1: ["phase1", npcTypeIds.phase1, sizes.phase1, tiles.phase1], p2: ["phase2", npcTypeIds.phase2, sizes.phase2, tiles.phase2], p3: ["phase3", npcTypeIds.phase3, sizes.phase3, tiles.phase3] }[phase];
    const [name, npcTypeId, size, position] = form;
    // WIKI: "Her defence cannot be lowered", and she "will absorb any Defence-draining specials": the engine keeps a
    // drain above an NPC's `defenceDrainFloor`, here her whole level.
    return this.actor({ id: actorIds[name], role: "boss", npcTypeId, size, position, hp: scaled(npcTypeId), extra: { defenceDrainFloor: getMonsterFormulaStats(npcTypeId).levels.defence, ...(phase === "p1" ? { damageHitsplatType: p1.hitsplat } : {}), combat: {
      attackSpeed: phase === "p1" ? p1.everyTicks : phase === "p2" ? p2.everyTicks : p3.everyTicks, attackRange: phase === "p3" ? 1 : 30,
      attackStyle: "magic", nextActionTick: Infinity, targetId: "player", lastAttackTick: null,
      animations: { idle: null, walk: null, run: null, attack: null, death: null },
    } } });
  }
  createNpcs() {
    const npcs = [this.boss(this.startPhase)];
    if (this.startPhase === "p1") for (const [id, pillar] of this.pillars) npcs.push(this.pillarActor(id, pillar));
    return npcs;
  }
  pillarActor(id, pillar) {
    return this.prop(id, npcTypeIds.pillar, sizes.pillar, pillar.position, { vitals: { hp: p1.soloPillarHitpoints, maxHp: p1.soloPillarHitpoints }, blocksNpcMovement: true, healthBarWhenUntargetable: true });
  }
  verzik(context = this.context) {
    const id = { p1: actorIds.phase1, p2: actorIds.phase2, p3: actorIds.phase3 }[this.phase];
    const npc = id ? context?.world.getNpc(id) : null;
    return npc?.alive ? npc : null;
  }

  // --- the players --------------------------------------------------------------------
  // A run with two players has `context.players`; a solo run's context has none.
  players(context = this.context) {
    return (context.players ?? [context.world.getPlayer()]).filter((player) => player?.alive);
  }
  player(id, context = this.context) {
    return this.players(context).find((player) => player.id === id) ?? null;
  }
  // Damage to one player. `attackType` other than "typeless" is judged against his prayer as it lands.
  hurt(player, source, baseDamage, attackType = "typeless", extra = {}) {
    if (!player?.alive) return;
    this.pending.push({ source, baseDamage, attackType, playerPosition: [...player.position], ...(this.context.players ? { targetPlayerId: player.id } : {}), ...extra });
  }
  flush() {
    const damages = this.pending;
    this.pending = [];
    return damages;
  }
  later(ticks, task) {
    this.tasks.push({ tick: this.now + ticks, task });
  }
  runTasks(context) {
    for (;;) {
      const index = this.tasks.findIndex((entry) => entry.tick <= this.now);
      if (index < 0) return;
      this.tasks.splice(index, 1)[0].task(context);
    }
  }
  show(context, { animations = [], projectiles = [], graphics = [] }) {
    if (animations.length || projectiles.length || graphics.length) emitInfernoVisual(context.tickEvents, { animations, projectiles, graphics });
  }
  // A sound the server sends on a tile (ids.js, `sounds`), for the audio layer (audio.js).
  sound(context, name, position, delayCycles = 0) {
    const [id, range] = sounds[name];
    emitInfernoVisual(context.tickEvents, { animations: [], projectiles: [], graphics: [], verzikSounds: [{ id, range, position: [position[0], position[1]], delayCycles }] });
  }
  clip(context, actorId, clipId) {
    this.show(context, { animations: [{ actorId, clipId, delayCycles: 0 }] });
  }
  message(context, text, color) {
    context.tickEvents.emit({ type: "game_message", kind: "game", segments: [color ? { text, color } : { text }] });
  }
  say(context, actorId, overheadText) {
    context.tickEvents.emit({ type: "overhead_text", anchor: { kind: "actor", actorId }, overheadText, overheadCycle: 5 });
  }
  onTile(spotAnimId, position, delayCycles = 0) {
    return { spotAnimId, target: { kind: "tile", position: [...position] }, height: 0, delayCycles };
  }
  onActor(spotAnimId, actor, delayCycles = 0, height = 0) {
    return { spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles };
  }
  projectile(spotAnimId, from, target, cycles, { startHeight = 280, endHeight = 0, slope = 12, startCycles = 0 } = {}) {
    return { spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target, startDelayCycles: startCycles, endDelayCycles: cycles, slope, startOffset: 0, startHeight, endHeight };
  }
  toTile(position) {
    return { kind: "tile", position: [...position] };
  }
  // Damage to her that is no player's hit: it leaves her at least 1 (inferred).
  wound(context, npc, amount, hitsplatType = "damage") {
    const dealt = Math.min(amount, npc.vitals.hp - 1);
    if (dealt <= 0) return;
    npc.vitals = { ...npc.vitals, hp: npc.vitals.hp - dealt };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: npc.id, amount: dealt, hitsplatType });
  }
  // A walkable tile up to `tiles` away from `from`, away from `origin` (a knock-back), along one of the 8 directions.
  // OBS (16 third-party Normal Mode team recordings, 2026-12, all 76 slams on a player beside her): the direction
  // from her middle to the player, turned on to the next of the 8 in the game's angles (south, west, north, east):
  // from 30,25 he goes due west, from 34,25 south-east, from 34,28 north-east to 37,31. OBS (Blert, 5 of 5): from her
  // very middle, south.
  pushedFrom(origin, from, distance) {
    const turn = Math.atan2(origin[0] - from[0], origin[1] - from[1]) / (Math.PI / 4); // 0 south, 2 west, 4 north, -2 east
    const [dx, dy] = [[0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1]][(Math.ceil(turn - 1e-9) + 8) % 8];
    let tile = [...from];
    for (let i = 0; i < distance; i++) {
      const next = [tile[0] + dx, tile[1] + dy];
      if (!isArenaTileWalkable(next[0], next[1])) break;
      tile = next;
    }
    return tile;
  }

  // --- every tick ---------------------------------------------------------------------
  resolveHazards(context) {
    this.now = context.tick;
    this.context = context;
    this.arenaSet = true;
    // The engine adds the second player after creating NPCs. Size the pillars once,
    // before the first attack, using the starting party even if a player later dies.
    if (this.now === 1 && this.phase === "p1" && context.players?.length === 2) {
      for (const id of this.pillars.keys()) {
        const actor = context.world.getNpc(id);
        if (actor) actor.vitals = { hp: p1.duoPillarHitpoints, maxHp: p1.duoPillarHitpoints };
      }
    }
    this.runTasks(context);
    if (this.phase === "p2") this.tickPhase2(context);
    if (this.phase === "p3") this.tickPhase3(context);
    for (const [id, hold] of this.held) {
      const player = this.player(id);
      if (this.now >= hold.until || !player) this.held.delete(id);
      else if (hold.stunned) {
        // Stunned, he eats and prays (p2.slamStunTicks). His click on an NPC waits for `attackFrom`.
        if (this.now < hold.attackFrom) {
          if (player.attackTarget) hold.click = { attackTarget: player.attackTarget, manualCastSpell: player.manualCastSpell };
          clearPlayerAttackTarget(player);
        } else if (hold.click) {
          if (!player.attackTarget) Object.assign(player, hold.click, { attackInteractionActive: true });
          delete hold.click;
        }
      }
    }
    return this.flush();
  }
  processNpcTick(npc, context) {
    this.now = context.tick;
    this.context = context;
    if (this.outcome.phase === "active" && npc.alive && npc.id === this.verzik(context)?.id && this.players(context).length) {
      if (this.phase === "p1") this.turnPhase1(npc, context);
      else if (this.phase === "p2") this.turnPhase2(npc, context);
      else if (this.phase === "p3") this.turnPhase3(npc, context);
    }
    return { environmentalDamages: this.flush(), npcAttacks: [] };
  }
  processPostTick(context) {
    this.context = context;
    // Thralls skip onPlayerAttackStarted. Their hits are queued under the owner's
    // id after the NPC turns (engine/thralls.js), even when they roll zero.
    if (this.phase === "p1" && this.nextAttackAt === context.tick + 1 && context.world.pendingHits.some((hit) =>
      hit.launchTick === context.tick && hit.targetId === actorIds.phase1 &&
      hit.ignoresFlatArmour && this.player(hit.sourceId, context)?.thrall
    )) this.earlyPillarAt = this.nextAttackAt;
    for (const state of this.tornadoes.values()) {
      if (state.goneAt === null && !this.player(state.playerId, context)) state.goneAt = context.tick + p3.tornadoAfterDeath;
    }
    if (this.outcome.phase === "resolving" && context.tick >= this.outcome.completionTick) this.outcome = { ...this.outcome, phase: "victory" };
    return this.flush();
  }
  moveNpc(npc, context) {
    this.context = context;
    if (this.nylocas.has(npc.id)) return this.nylocasStep(npc, context);
    const tornado = this.tornadoes.get(npc.id);
    if (tornado) {
      if (tornado.goneAt !== null || this.now < tornado.firstMoveAt) return [];
      return this.tornadoStep(npc, this.player(tornado.playerId, context)?.position);
    }
    if (npc.id !== actorIds.phase3 || !npc.alive || this.phase !== "p3") return [];
    if (this.special?.name === "webs") return this.stepToward(npc, this.special.castAt === null ? tiles.webs : null);
    if (this.special?.name === "yellows") return [];
    const tank = this.player(this.tankId, context);
    if (!tank) return [];
    npc.combat.targetId = tank.id;
    // With a player under her she steps off him, a way drawn from the encounter's own generator.
    return getNpcPursuitMoves(npc, { ...context, random: this.random });
  }
  // OBS: 1,699 Outside chase steps. Inferred: move along the dominant axis
  // beyond a 2:1 slope. At the boundary the choice depends on the quadrant.
  tornadoStep(npc, target) {
    if (!target || !npc.alive || sameTile(npc.position, target)) return [];
    const [x, y] = npc.position;
    const dx = target[0] - x;
    const dy = target[1] - y;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    const horizontal = ax > 2 * ay || (ax === 2 * ay && dx * dy > 0);
    const vertical = ay > 2 * ax || (ay === 2 * ax && dx * dy < 0);
    const tile = [vertical ? x : x + Math.sign(dx), horizontal ? y : y + Math.sign(dy)];
    return [{ npcId: npc.id, path: [tile] }];
  }
  // One step (or `speed`) straight toward a tile, through anything: the nylocas and her walk to the middle.
  stepToward(npc, tile, speed = 1) {
    if (!tile || !npc.alive) return [];
    const path = [];
    let at = npc.position;
    for (let i = 0; i < speed && !sameTile(at, tile); i++) {
      at = [at[0] + Math.sign(tile[0] - at[0]), at[1] + Math.sign(tile[1] - at[1])];
      path.push(at);
    }
    return path.length ? [{ npcId: npc.id, path }] : [];
  }
  // A player she throws (her slam, her stomp, a falling pillar, her turning solid for the webs) goes there at his own
  // step of the tick, through the engine's `place`: he is seen to move there, not to vanish and appear.
  // A player who is stunned or bound does not move; a stunned one does not attack either (resolveHazards). His last
  // step is cleared too: left as it was, the scene drew him going back and forth between its two tiles every tick.
  moveDisplacedPlayer(player, targetTile, place) {
    const push = this.pushes.get(player.id);
    this.pushes.delete(player.id);
    if (push && !sameTile(push, player.position)) {
      place(push, player.facing ?? 0);
      return true;
    }
    if (!this.held.has(player.id)) return undefined;
    player.previousPosition = [...player.position];
    player.movementPath = [];
    player.isMoving = false;
    return false;
  }
  getEngineRules() {
    return {
      onPlayerDamageTaken: (hit, { player } = {}) => {
        recordVerzikDamage(this, hit);
        const drain = hit.source === "Verzik Vitur's blood spell" && this.bloodDrains.get(player?.id);
        if (!drain) return;
        this.bloodDrains.delete(player.id);
        return { prayerPointsDelta: -drain };
      },
      // WIKI: the Dawnbringer "ignores accuracy rolls" against her shield.
      playerAlwaysAccurate: ({ player }, { target }) => target?.id === actorIds.phase1 && player?.equipment?.weapon === dawnbringerId,
      playerDamageOnNpc: (damage, { attacker, target, attack }) => this.playerHit(damage, attacker, target, attack),
      // Each of a player's hits comes with the most it could have rolled, for the max hit on her shield.
      playerHitMaximums: true,
    };
  }
  // A player's hit on one of her room's NPCs, as it lands.
  playerHit(damage, attacker, target, attack) {
    if (target.id === actorIds.phase1) {
      const pulsate = attack.weaponId === dawnbringerId && attack.usingSpecialAttack;
      const dealt = this.shieldHit(damage, attack, pulsate);
      // The most this hit could have been: the special's 150, or what the engine says the attack could roll.
      if (dealt > 0 && dealt === (pulsate ? p1.pulsate[1] : attack.maximumRolledDamage)) attack.hitsplatType = p1.maxHitsplat;
      return dealt;
    }
    if (target.id === actorIds.phase2 && this.redsAt !== null && this.now < this.redsAt + p2.redsHealTicks) {
      healNpc(target, damage, this.context.tickEvents);
      return 0;
    }
    // The weapon the hit was launched with, never the one held as it lands: a thrall's hit carries none (its source
    // is the player), so a poisoned weapon equipped before it lands must not poison the Athanatos.
    if (target.id === this.athanatos?.id && !this.athanatos.burst && poisons(attack.weaponId)) {
      // OBS: a graphic on it as the poisoned hit lands; it bursts with its next projectile (tickPhase2).
      if (!this.athanatos.poisoned) this.show(this.context, { graphics: [this.onActor(spotAnims.athanatosPoisoned, target, 0, 64)] });
      this.athanatos.poisoned = true;
      return 0;
    }
    return damage;
  }
  shieldHit(damage, attack, pulsate) {
    // WIKI: its special deals 75 to 150 to her shield, whatever the player's Magic. OBS: 102, 104, 125, 147, 150.
    if (attack.weaponId === dawnbringerId) return pulsate ? rollBetween(this.random, p1.pulsate) : damage;
    // WIKI: Maximum damage cap. Only hits over the limit reroll, once per hitsplat.
    const cap = attack.style === "melee" ? p1.meleeCap : p1.otherCap;
    return damage > cap ? rollBetween(this.random, [0, cap]) : damage;
  }
  onNpcDefeated(defeat, context, ownership) {
    this.context = context;
    this.now = context.tick ?? defeat.tick;
    if (defeat.npcId === actorIds.phase1 && this.phase === "p1") this.endPhase1(context);
    else if (defeat.npcId === actorIds.phase2 && this.phase === "p2") this.endPhase2(context);
    else if (defeat.npcId === actorIds.phase3 && this.phase === "p3") {
      this.phase = "dead";
      if (this.special?.name === "webs") this.refreshArena();
      this.clearAdds(context);
      this.clip(context, actorIds.phase3, "death");
      this.sound(context, "death", context.world.getNpc(actorIds.phase3)?.position ?? tiles.phase3);
      if (ownership !== "encounter-owned") return;
      this.outcome = { phase: "resolving", decisiveTick: defeat.tick, completionTick: defeat.tick + p3.deathTicks, primaryActorId: actorIds.phase3, completionActorIds: [actorIds.phase1, actorIds.phase2, actorIds.phase3] };
    } else if (this.webs.size && [...this.webs.values()].some((web) => web.id === defeat.npcId)) this.removeWeb(context, defeat.npcId);
    else if (defeat.npcId === this.athanatos?.id) this.athanatos = null;
    else if (this.matomenos.has(defeat.npcId)) this.matomenos.delete(defeat.npcId);
    else if (this.nylocas.has(defeat.npcId)) this.nylocas.delete(defeat.npcId);
  }
  despawn(context, id) {
    if (context.world.getNpc(id)) context.despawnNpc(id);
  }
  clearAdds(context) {
    for (const id of [...this.nylocas.keys(), ...this.matomenos.keys(), ...this.tornadoes.keys(), ...[...this.webs.values()].map((web) => web.id), ...(this.athanatos ? [this.athanatos.id] : [])]) this.despawn(context, id);
    this.nylocas.clear();
    this.matomenos.clear();
    this.tornadoes.clear();
    this.webs.clear();
    this.athanatos = null;
    this.pools = [];
    this.held.clear();
  }

  // --- phase 1 ------------------------------------------------------------------------
  // The pillar that stands between her and a tile, if any. OBS: one player hid south-west of the north-west pillar
  // (26, 29), and the projectile went to the pillar; the two in front of her (30, 34) were hit. inferred: the rule,
  // no line of sight between the player and her past the standing pillars.
  pillarHiding(position) {
    // OBS: Outside vaerric Wn6fybKKdTByz_shIQruCg tick 1779, the player at (27,29)
    // was hit alongside the standing pillar. (26,29) is covered. Inferred: mirror
    // the exposed inside corner at the north-east pillar. Player attacks still use engine sight.
    if (position[1] === 29 && Math.abs(position[0] - p1.blastOrigin[0]) === 5) return null;
    const clamp = (value, low) => Math.max(low, Math.min(low + sizes.phase1 - 1, value));
    if (hasLineOfSight(position[0], position[1], clamp(position[0], tiles.phase1[0]), clamp(position[1], tiles.phase1[1]))) return null;
    // Which pillar takes it: the one between her middle and him, or else the nearest that stands.
    const from = centreOf(tiles.phase1, sizes.phase1);
    const standing = [...this.pillars].filter(([, pillar]) => pillar.standing);
    const between = standing.find(([, pillar]) => lineCrosses(from, position, pillar.position, sizes.pillar));
    const nearest = standing.sort(([, one], [, other]) => chebyshev(centreOf(one.position, sizes.pillar), position) - chebyshev(centreOf(other.position, sizes.pillar), position))[0];
    return (between ?? nearest)?.[0] ?? null;
  }
  onPlayerAttackStarted({ targetId, tick, sourceId, usingSpecialAttack }, context) {
    if (targetId !== actorIds.phase1) return;
    if (this.nextAttackAt === tick + 1) this.earlyPillarAt = this.nextAttackAt;
    if (this.phase === "p1" && context?.tickEvents) this.shieldStruck(context, sourceId, tick);
    // OBS (21 of 21 Pulsates in 4 raids, none of the staff's 4 ordinary attacks): the message on the tick of the cast.
    if (this.phase === "p1" && context?.tickEvents && usingSpecialAttack && context.world.actors?.get(sourceId)?.equipment?.weapon === dawnbringerId) {
      this.message(context, "The spell strikes to the heart of Verzik Vitur's shield!");
    }
  }
  // OBS (8 raids read 2026-12-31): her shield flashes on her tile, 20 cycles in, with every attack on her that is not
  // the Dawnbringer's (346 of 346; the Dawnbringer has its own graphic on her), and she flinches as an attack starts
  // while she plays nothing else (39 of her 42 flinches came with a player's attack; each ran 3 to 5 ticks).
  shieldStruck(context, sourceId, tick) {
    const weapon = context.world.actors?.get(sourceId)?.equipment?.weapon;
    if (weapon !== dawnbringerId) {
      this.show(context, { graphics: [{ spotAnimId: spotAnims.shieldFlash, target: { kind: "tile", position: [...tiles.phase1] }, height: p1.shieldFlashHeight, delayCycles: p1.shieldFlashDelay }] });
    }
    const charging = tick >= this.nextAttackAt - p1.windupTicks || tick < (this.blastClipUntil ?? 0);
    if (charging || tick < (this.flinchUntil ?? 0)) return;
    this.flinchUntil = tick + p1.flinchTicks;
    this.clip(context, actorIds.phase1, "flinch");
  }
  turnPhase1(npc, context) {
    if (this.now === this.nextAttackAt - p1.windupTicks) {
      this.clip(context, npc.id, "attack");
      this.blastClipUntil = this.now + p1.blastClipTicks;
    }
    if (this.now < this.nextAttackAt) return;
    this.nextAttackAt = this.now + p1.everyTicks;
    const from = p1.blastOrigin;
    const projectiles = [];
    const struck = new Set();
    const blast = (actor, position, endHeight) => {
      const cycles = p1.blastStart + p1.blastCyclesPerTile * chebyshev(from, position);
      projectiles.push(this.projectile(spotAnims.p1Projectile, from, buildActorVisualTarget(actor), cycles, { startHeight: 400, endHeight, slope: 20, startCycles: p1.blastStart }));
      this.sound(context, "blastLands", position, cycles);
      return cycles;
    };
    for (const player of this.players(context)) {
      const pillarId = this.pillarHiding(player.position);
      if (pillarId) {
        struck.add(pillarId);
        continue;
      }
      // WIKI: the prayer counts as the projectile is launched, and the hit cannot be tick-eaten.
      const rolled = rollBetween(this.random, [0, p1.maxHit]);
      const damage = isCorrectProtectionPrayer("magic", player.activePrayer) ? Math.floor(rolled * p1.prayedShare) : rolled;
      const cycles = blast(player, player.position, 100);
      // OBS: player hits 1/3/3/4 ticks after launch at 50/95/110/125 cycles.
      this.later(Math.floor(cycles / 30), (ctx) => {
        this.hurt(player, "Verzik Vitur's blast", damage);
        this.show(ctx, { graphics: [this.onActor(spotAnims.p1Hit, player)] });
      });
    }
    for (const pillarId of struck) {
      const actor = context.world.getNpc(pillarId);
      const cycles = blast(actor, centreOf(actor.position, actor.size), 150);
      this.show(context, { graphics: [this.onActor(spotAnims.pillarHit, actor, cycles)] });
      const damage = rollBetween(this.random, p1.pillarHit);
      // OBS: 34/146 Normal 110-cycle shots landed in 3 ticks, the rest in 4.
      // Inferred: an attack on Verzik the previous tick predicts 32 of those 34
      // with no false positives. Only damage moves earlier, not the projectile.
      const early = cycles === 110 && this.earlyPillarAt === this.now;
      this.later(early ? 3 : Math.ceil(cycles / 30), (ctx) => this.damagePillar(ctx, pillarId, damage));
    }
    delete this.earlyPillarAt;
    this.show(context, { projectiles });
  }
  damagePillar(context, id, damage) {
    const pillar = this.pillars.get(id);
    const actor = context.world.getNpc(id);
    if (!pillar?.standing || !actor) return;
    const hp = Math.max(0, actor.vitals.hp - damage);
    actor.vitals = { ...actor.vitals, hp };
    context.tickEvents.emit({ type: "hitsplat_spawned", targetId: id, amount: damage, hitsplatType: "damage" });
    if (hp === 0) this.collapsePillar(context, id);
  }
  // OBS: the pillar becomes a collapsing one a tile wider each way, its rubble 4 ticks on, nothing 2 ticks after.
  collapsePillar(context, id) {
    const pillar = this.pillars.get(id);
    if (!pillar?.standing) return;
    pillar.standing = false;
    this.despawn(context, id);
    const position = [pillar.position[0] - 1, pillar.position[1] - 1];
    const fallingId = `${id}-falling`;
    context.spawnNpc(this.prop(fallingId, npcTypeIds.collapsing, sizes.collapsing, position));
    this.clip(context, fallingId, "fall");
    this.later(p1.pillarCollapseTicks, (ctx) => {
      const falling = ctx.world.getNpc(fallingId);
      if (falling) falling.npcTypeId = npcTypeIds.rubble;
      this.clip(ctx, fallingId, "rubble");
      for (const player of this.players(ctx)) {
        if (!inFootprint(position, sizes.collapsing, player.position)) continue;
        this.hurt(player, "Collapsing pillar", [0, p1.collapseMaxHit]);
        this.knockBack(ctx, { position: pillar.position, size: sizes.pillar }, player, p1.collapseKnockback, p1.collapseStunTicks);
      }
    });
    this.later(p1.pillarGoneTicks, (ctx) => {
      this.despawn(ctx, fallingId);
      this.refreshArena();
    });
  }
  endPhase1(context) {
    this.phase = "leaving";
    this.clip(context, actorIds.phase1, "end");
    this.later(p1.leaveTicks, (ctx) => {
      this.despawn(ctx, actorIds.phase1);
      ctx.spawnNpc(this.prop(actorIds.leaving, npcTypeIds.leaving, sizes.phase1, tiles.phase1, { role: "boss" }));
      for (const id of this.pillars.keys()) this.collapsePillar(ctx, id);
    });
    this.later(p1.leaveTicks + 1, (ctx) => this.say(ctx, actorIds.leaving, "You think you can defeat me?"));
    this.later(p1.staffGoneTicks, (ctx) => this.takeDawnbringers(ctx));
    this.later(p1.phase2Ticks, (ctx) => {
      this.despawn(ctx, actorIds.leaving);
      ctx.spawnNpc(this.boss("p2"));
      this.phase = "p2";
      this.waveAt = null;
      this.nextAttackAt = this.now + p2.firstAttack;
    });
  }
  // OBS: "The weapon falls apart in your hand as Verzik's shield is destroyed."
  takeDawnbringers(context) {
    for (const player of this.players(context)) {
      let had = false;
      if (player.equipment?.weapon === dawnbringerId) {
        player.equipment = { ...player.equipment, weapon: undefined };
        had = true;
      }
      if (Array.isArray(player.inventory) && player.inventory.some((held) => held?.id === dawnbringerId)) {
        player.inventory = player.inventory.map((held) => (held?.id === dawnbringerId ? null : held));
        had = true;
      }
      if (had) this.message(context, "The weapon falls apart in your hand as Verzik's shield is destroyed.");
    }
  }

  // --- phase 2 ------------------------------------------------------------------------
  turnPhase2(npc, context) {
    if (this.now < this.nextAttackAt) return;
    this.nextAttackAt = this.now + p2.everyTicks;
    const players = this.players(context);
    const hpShare = npc.vitals.hp / npc.vitals.maxHp;
    if (this.forced.reds || (hpShare <= p2.redsShare && (this.redsAt === null || this.now >= this.redsAt + p2.redsAgainTicks))) {
      this.forced.reds = false;
      return this.summonReds(npc, context);
    }
    // OBS (18 raids): before each later coming of the reds her last attack is 8 ticks earlier, not 4 (54 of 54).
    if (this.redsAt !== null && hpShare <= p2.redsShare && this.now + p2.everyTicks >= this.redsAt + p2.redsAgainTicks) return;
    // The waves of nylocas (p2.firstWaveChance, p2.nextWaveChance). WIKI: none while an Athanatos is there.
    if (this.redsAt === null && !this.athanatos && (this.waveAt === null ? this.random() < p2.firstWaveChance : this.now >= this.waveAt && this.random() < p2.nextWaveChance)) return this.summon(npc, context);
    const at = centreOf(npc.position, npc.size);
    const under = players.filter((player) => inFootprint(npc.position, npc.size, player.position));
    const beside = players.filter((player) => edgeDistance(npc.position, npc.size, player.position) === 1);
    if (!under.length && beside.length && (players.length === 1 || this.random() < p2.slamChance)) return this.slam(npc, context, pick(this.random, beside));
    this.clip(context, npc.id, "attack");
    this.sound(context, "p2Attack", at);
    if (under.length) return this.stomp(npc, context, under);
    // WIKI (Mod Ash): after the reds the blood spell three times in four. OBS (18 raids): her other attacks go on as
    // before, a ball of lightning after every four volleys of urns, counted through the reds (177 of 182 balls).
    if (this.redsAt !== null && this.random() < p2.bloodChance) return this.blood(npc, context, pick(this.random, players));
    if (this.bombs === p2.bombsBetweenLightning) {
      this.bombs = 0;
      return this.lightning(npc, context, pick(this.random, players));
    }
    this.bombs++;
    this.throwBombs(npc, context, players);
  }
  throwBombs(npc, context, players) {
    const from = centreOf(npc.position, npc.size);
    const landings = players.map((player) => [...player.position]);
    const ticks = flightTicks(chebyshev(from, landings.length > 1 ? pick(this.random, landings) : landings[0]));
    this.show(context, { projectiles: landings.map((tile) => this.projectile(spotAnims.bomb, from, this.toTile(tile), ticks * 30, { startCycles: p2.projectileStartCycles })) });
    this.later(ticks, (ctx) => {
      this.show(ctx, { graphics: landings.map((tile) => this.onTile(spotAnims.bombBurst, tile)) });
      for (const tile of landings) this.sound(ctx, "urnBurst", tile);
      // WIKI: "The damage is calculated on impact", and so is the prayer.
      for (const player of this.players(ctx)) {
        if (landings.some((tile) => sameTile(tile, player.position))) this.hurt(player, "Verzik Vitur's urn", p2.bombHit, "range", { prayerReduction: { type: "reduce", value: p2.bombPrayedShare } });
      }
    });
  }
  knockBack(context, npc, player, distance, stunTicks) {
    const to = this.pushedFrom(centreOf(npc.position, npc.size), player.position, distance + (inFootprint(npc.position, npc.size, player.position) ? 2 : 0));
    if (!sameTile(to, player.position)) this.pushes.set(player.id, to);
    if (stunTicks) this.held.set(player.id, { until: this.now + stunTicks, stunned: true, attackFrom: this.now + stunTicks });
  }
  stomp(npc, context, under) {
    // OBS (2 Entry Mode stomps): her words. Not seen in the Normal Mode recordings read (no stomp among them is known).
    this.say(context, npc.id, "There's nothing under there for you!");
    for (const player of under) {
      this.hurt(player, "Verzik Vitur's stomp", [0, p2.stompMaxHit]);
      this.knockBack(context, npc, player, p2.slamKnockback, 0);
    }
  }
  // OBS (18 raids, 102 slams): her own sequence, with no projectile (100 of 102); the tick after, the hitsplat, the
  // throw of 3 tiles, a graphic on the player and two sounds. (His own sequence then, 1157, is not played here.)
  slam(npc, context, player) {
    faceActorToward(npc, player);
    const at = centreOf(npc.position, npc.size);
    this.clip(context, npc.id, "slam");
    this.sound(context, "p2Attack", at, 10);
    this.sound(context, "slamSwing", at, 25);
    const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: p2.slamMaxHit, impactDelayTicks: p2.slamHitTicks, sourceDeathPolicy: "persist" } });
    const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
    const thrownAt = this.now + p2.slamHitTicks;
    this.held.set(player.id, { until: thrownAt + p2.slamStunTicks, stunned: true, attackFrom: thrownAt + p2.slamAttackTicks });
    this.later(p2.slamHitTicks, (ctx) => {
      const struck = this.player(player.id, ctx);
      const her = this.verzik(ctx);
      if (!struck || !her || this.phase !== "p2") return;
      this.hurt(struck, "Verzik Vitur's slam", damage);
      this.show(ctx, { graphics: [this.onActor(spotAnims.slamStun, struck, 0, 124)] });
      this.sound(ctx, "slamLands", struck.position);
      this.sound(ctx, "slamThrown", struck.position);
      this.knockBack(ctx, her, struck, p2.slamKnockback, 0);
    });
  }
  // The ball: it lands on a player, then goes on to another; she takes it if she is between them.
  lightning(npc, context, target) {
    const from = centreOf(npc.position, npc.size);
    const ticks = flightTicks(chebyshev(from, target.position));
    this.show(context, { projectiles: [this.projectile(spotAnims.lightning, from, buildActorVisualTarget(target), ticks * 30, { endHeight: 96, startCycles: p2.projectileStartCycles })] });
    this.sound(context, "lightningCast", from, 21);
    this.later(ticks, (ctx) => this.lightningLands(ctx, target.id, 1));
  }
  lightningLands(context, playerId, bounce, senderId) {
    const player = this.player(playerId, context);
    const npc = this.verzik(context);
    if (!player || !npc || this.phase !== "p2") return;
    this.sound(context, "lightningLands", player.position);
    // OBS: Outside vaerric 7C85Sw_r89sClSngCsxwUw 2166 and 5RUD1_2obS0KtnzjOkfsVA 2312
    // stop with only the sender in range. Inferred: earlier recipients remain eligible.
    const living = this.players(context);
    const others = living.filter((other) =>
      other.id !== playerId && other.id !== senderId && chebyshev(player.position, other.position) <= p2.lightningRange);
    if (!others.length || bounce === p2.lightningBounces) {
      const boots = player.equipment?.boots === insulatedBootsId || player.equipment?.feet === insulatedBootsId;
      // WIKI (Theatre of Blood/Strategies): no cap for the last survivor of
      // a Normal team. Inferred: use the ordinary terminal roll in that case.
      const lastSurvivor = context.players?.length > 1 && living.length === 1;
      // A run that never had a second player (p2.lightningSoloHit); a team's last survivor is not one.
      if (!(context.players?.length > 1)) return this.hurt(player, "Verzik Vitur's lightning", boots ? p2.lightningSoloInsulatedHit : p2.lightningSoloHit);
      return this.hurt(player, "Verzik Vitur's lightning", boots && !lastSurvivor ? p2.lightningInsulatedHit : p2.lightningTerminalHit);
    }
    this.hurt(player, "Verzik Vitur's lightning", p2.lightningBounceHit);
    const next = pick(this.random, others);
    // OBS: 104 interceptions end on a footprint tile. Inferred: the first such tile on the line.
    // Outside vaerric AAOXjw1zqyps-L3U742qag 2018-2020 and frog_ntoad KAUvfhCgGPOTTbe9FE8i0Q
    // 2537-2541. Projectile and sound 1583 use the player bounce flight time to that tile.
    const intercept = lightningIntercept(player.position, next.position, npc);
    if (intercept) {
      const ticks = flightTicks(chebyshev(player.position, intercept), 1);
      this.show(context, { projectiles: [this.projectile(spotAnims.lightning, player.position, this.toTile(intercept), ticks * 30, { startHeight: 96, endHeight: 260, slope: 32 })] });
      this.sound(context, "lightningOnHer", intercept, ticks * 30);
      this.sound(context, "lightningLands", intercept, ticks * 30);
      return this.later(ticks, (ctx) => {
        const her = this.verzik(ctx);
        if (her && this.phase === "p2") this.wound(ctx, her, rollBetween(this.random, p2.lightningOnHer));
      });
    }
    // OBS (18 raids, 148 of 148): from player to player as her own (flightTicks), but a tick to one 1 or 2 tiles off.
    const ticks = flightTicks(chebyshev(player.position, next.position), 1);
    this.show(context, { projectiles: [this.projectile(spotAnims.lightning, player.position, buildActorVisualTarget(next), ticks * 30, { startHeight: 96, endHeight: 96, slope: 32 })] });
    this.later(ticks, (ctx) => this.lightningLands(ctx, next.id, bounce + 1, playerId));
  }
  // The nylocas and the purple projectile.
  summon(npc, context) {
    this.waveAt = this.now + p2.nextWaveAttacks * p2.everyTicks;
    this.clip(context, npc.id, "attack");
    this.sound(context, "p2Attack", centreOf(npc.position, npc.size));
    this.sound(context, "purpleCast", centreOf(npc.position, npc.size), 21);
    this.spawnNylocas(context);
    const target = [...pick(this.random, this.players(context)).position];
    const ticks = p2.purpleFlightTimes * flightTicks(chebyshev(centreOf(npc.position, npc.size), target));
    this.show(context, { projectiles: [this.projectile(spotAnims.purple, centreOf(npc.position, npc.size), this.toTile(target), ticks * 30, { endHeight: 5, slope: 0, startCycles: p2.projectileStartCycles })] });
    this.later(ticks, (ctx) => {
      if (this.phase !== "p2" || this.athanatos) return;
      this.show(ctx, { graphics: [this.onTile(spotAnims.purpleBurst, target)] });
      this.sound(ctx, "purpleLands", target);
      this.sound(ctx, "crabRises", target);
      for (const player of this.players(ctx)) {
        const distance = chebyshev(player.position, target);
        if (distance <= 1) this.hurt(player, "Verzik Vitur's purple bomb", distance ? p2.purpleNearHit : [0, p2.purpleMaxHit]);
      }
      const id = `verzik-athanatos-${this.nextId++}`;
      ctx.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.athanatos, size: sizes.athanatos, position: [target[0] - 1, target[1] - 1], hp: scaled(npcTypeIds.athanatos), extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      // OBS (2 of 2): it turns to her as it lands, and plays its rising sequence for 2 ticks.
      const crab = ctx.world.getNpc(id);
      const her = this.verzik(ctx);
      if (crab && her) faceActorToward(crab, her);
      this.clip(ctx, id, "spawn");
      this.athanatos = { id, nextHealAt: this.now + p2.athanatosFirstHeal };
    });
  }
  // OBS (15 distinct Normal raids, trios and quartets): a wave is one nylocas up to one a living player (full in 7 of
  // 27 phase 2 waves with everyone alive), and two of a wave often go for the same player. One with a lone player.
  // inferred: each size as likely, each target picked on its own, and the same for a duo.
  spawnNylocas(context) {
    const spawns = [...tiles.nylocasSpawns];
    const players = this.players(context);
    const count = players.length > 1 ? rollBetween(this.random, [1, players.length]) : players.length;
    // OBS (Blert, 250 Normal Mode raids archived 2026-12-18, the solo ones): a lone player's comes in north in all 169
    // waves of phase 2. In phase 3 it does in all 93 with her 3 tiles or more from that tile, and at 41,31 in all 4
    // with her within 2 of it (blert.io/raids/tob/ec102d3a-8b18-4f56-b0de-ce985706e294 tick 1150, her at 26,26).
    const her = this.verzik(context);
    const loneSpawn = this.phase === "p3" && her && edgeDistance(her.position, her.size, tiles.loneNylocasSpawn) <= 2 ? tiles.nylocasSpawns[0] : tiles.loneNylocasSpawn;
    for (let i = 0; i < count; i++) {
      const player = players.length > 1 ? pick(this.random, players) : players[0];
      const position = players.length === 1 ? loneSpawn : spawns.splice(Math.floor(this.random() * spawns.length), 1)[0];
      const type = pick(this.random, ["ischyros", "toxobolos", "hagios"]);
      const id = `verzik-nylocas-${this.nextId++}`;
      context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds[type], size: sizes.nylocas, position, hp: p2.nylocasHitpoints, extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      this.nylocas.set(id, { type, targetId: player.id, moveFrom: this.now + p2.nylocasWaitTicks, armFrom: this.now + p2.nylocasArmFrom, dieAt: this.now + p2.nylocasLifeTicks, fuseAt: null, burstAt: null });
    }
  }
  nylocasStep(npc, context) {
    const state = this.nylocas.get(npc.id);
    const target = this.player(state.targetId, context) ?? this.players(context)[0];
    if (!npc.alive || state.burstAt !== null || this.now < state.moveFrom || !target) return [];
    // WIKI: they can be frozen ("making Ice Barrage a viable option"): a bound one stands, its time running on.
    if (isNpcBoundAtTick(npc, this.now)) {
      this.nylocasFrozen = true;
      return [];
    }
    // Armed, it takes the one step of that tick and stands.
    if (state.fuseAt !== null && this.now > state.armedAt) return [];
    if (edgeDistance(npc.position, npc.size, target.position) <= 1) return [];
    return this.stepToward(npc, target.position);
  }
  tickNylocas(context) {
    for (const [id, state] of this.nylocas) {
      const npc = context.world.getNpc(id);
      if (!npc?.alive) {
        if (!npc) this.nylocas.delete(id);
        continue;
      }
      if (state.burstAt !== null) {
        if (this.now >= state.burstAt + p2.nylocasGoneTicks) {
          this.despawn(context, id);
          this.nylocas.delete(id);
        }
        continue;
      }
      const target = this.player(state.targetId, context) ?? this.players(context)[0];
      // It arms as it comes within p2.nylocasArmDistance of its player, steps once more this tick, and bursts
      // p2.nylocasFuseTicks after that step, or as its time is up, on whoever is near it then.
      const reached = target && this.now >= state.armFrom && edgeDistance(npc.position, npc.size, target.position) <= p2.nylocasArmDistance;
      if (reached && state.fuseAt === null) {
        state.armedAt = this.now;
        state.fuseAt = this.now + p2.nylocasFuseTicks;
      }
      if (this.now < Math.min(state.fuseAt ?? Infinity, state.dieAt)) continue;
      state.burstAt = this.now;
      npc.untargetable = true;
      this.clip(context, id, "explode");
      for (const player of this.players(context)) {
        const damage = p2.nylocasBlast[edgeDistance(npc.position, npc.size, player.position)];
        if (damage) this.hurt(player, "Nylocas explosion", damage);
      }
    }
  }
  tickPhase2(context) {
    this.tickNylocas(context);
    const npc = this.verzik(context);
    if (!npc) return;
    if (this.athanatos && !this.athanatos.burst && this.now >= this.athanatos.nextHealAt) {
      const crab = context.world.getNpc(this.athanatos.id);
      if (!crab?.alive) this.athanatos = null;
      else if (this.athanatos.poisoned) this.burstAthanatos(context, crab);
      else {
        this.athanatos.nextHealAt = this.now + p2.athanatosHealEvery;
        this.sound(context, "athanatosHeal", centreOf(crab.position, crab.size));
        this.show(context, { projectiles: [this.projectile(spotAnims.athanatosHeal, centreOf(crab.position, crab.size), buildActorVisualTarget(npc), 24, { startHeight: 20, endHeight: 280, slope: 2 })] });
        healNpc(npc, rollBetween(this.random, p2.athanatosHeal), context.tickEvents);
      }
    }
    for (const [id, absorbAt] of this.matomenos) {
      const crab = context.world.getNpc(id);
      if (!crab?.alive) this.matomenos.delete(id);
      else if (this.now >= absorbAt) {
        healNpc(npc, crab.vitals.hp, context.tickEvents);
        this.clip(context, id, "death");
        this.despawn(context, id);
        this.matomenos.delete(id);
      }
    }
  }
  // WIKI: hit with poison or venom, it bursts. OBS (18 raids, 38 of 38): its next projectile on its 4-tick turn, 1 to
  // 4 ticks after the hit, is its last, with a graphic on its tile and her hitsplat on that tick; its death sequence
  // the tick after, and it is gone 3 ticks after the projectile (36 of 38).
  burstAthanatos(context, crab) {
    const npc = this.verzik(context);
    const state = this.athanatos;
    state.burst = true;
    crab.untargetable = true;
    const graphics = [this.onTile(spotAnims.athanatosBurstTile, centreOf(crab.position, crab.size))];
    const projectiles = npc ? [this.projectile(spotAnims.athanatosBurst, centreOf(crab.position, crab.size), buildActorVisualTarget(npc), 24, { startHeight: 20, endHeight: 280, slope: 2 })] : [];
    this.show(context, { graphics, projectiles });
    this.sound(context, "athanatosBurst", centreOf(crab.position, crab.size));
    this.sound(context, "athanatosBurstLate", centreOf(crab.position, crab.size), 20);
    // OBS (19 Normal and Entry bursts in 8 raids): hitsplat type 65 on her, the one a poison hit on a Nylocas
    // Matomenos has (CACHE: it draws hitsplat 68, the poison one).
    if (npc) this.wound(context, npc, rollBetween(this.random, p2.athanatosBurst), "poison");
    this.later(p2.athanatosDeathTicks, (ctx) => this.clip(ctx, state.id, "death"));
    this.later(p2.athanatosGoneTicks, (ctx) => {
      this.despawn(ctx, state.id);
      if (this.athanatos === state) this.athanatos = null;
    });
  }
  summonReds(npc, context) {
    this.redsAt = this.now;
    this.nextAttackAt = this.now + p2.redsPauseTicks;
    this.clip(context, npc.id, "reds");
    // WIKI: two, "one when only a single player is alive".
    const count = Math.min(2, this.players(context).length);
    for (const position of tiles.matomenos.slice(0, count)) {
      const id = `verzik-matomenos-${this.nextId++}`;
      context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.matomenos, size: sizes.matomenos, position, hp: scaled(npcTypeIds.matomenos), extra: { blocksNpcMovement: false, passThruNpcs: true } }));
      this.clip(context, id, "spawn");
      this.sound(context, "crabRises", position);
      this.matomenos.set(id, this.now + p2.redsAbsorbTicks);
    }
  }
  blood(npc, context, target) {
    faceActorToward(npc, target);
    // WIKI: the prayer is "calculated during her attack animation", unlike the urns'.
    const struck = this.players(context).filter((player) => chebyshev(player.position, target.position) <= 1);
    const ticks = flightTicks(chebyshev(centreOf(npc.position, npc.size), target.position));
    const hits = struck.map((player) => {
      // OBS (16 third-party Normal Mode team recordings, 2026-12): 29 of 184 casts splashed, a 0 with no heal for her.
      // inferred: her ordinary magic accuracy roll.
      const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: { formulaStyle: "magic", damageType: "magic", attackKind: "magic_fire", maxHit: p2.bloodMaxHit, impactDelayTicks: ticks, sourceDeathPolicy: "persist" } });
      const landed = roll?.accuracySucceeded === true;
      const rolled = landed ? roll.rolledDamage : 0;
      const prayed = isCorrectProtectionPrayer("magic", player.activePrayer);
      // OBS (the same recordings, 19 protected casts): it drains a Prayer point for every 10 of its roll, rounded up
      // (1, 3 and 5 points seen), on the tick of her sequence.
      // ponytail: drained as it lands, 2 to 4 ticks later (the engine takes a drain with a hit); at her sequence if
      // that matters.
      return { player, landed, damage: prayed ? 0 : rolled, counted: prayed ? Math.floor(rolled / 2) : rolled, drain: prayed ? Math.ceil(rolled / 10) : 0 };
    });
    this.show(context, { projectiles: [this.projectile(spotAnims.blood, centreOf(npc.position, npc.size), buildActorVisualTarget(target), ticks * 30, { endHeight: 96, slope: 8, startCycles: p2.projectileStartCycles })] });
    this.sound(context, "bloodCast", centreOf(npc.position, npc.size), 21);
    this.later(ticks, (ctx) => {
      for (const { player, landed, damage, drain } of hits) {
        if (!player.alive) continue;
        if (drain) this.bloodDrains.set(player.id, drain);
        this.hurt(player, "Verzik Vitur's blood spell", damage);
        if (landed) this.show(ctx, { graphics: [this.onActor(spotAnims.bloodHit, player)] });
      }
      const her = this.verzik(ctx);
      if (her && this.phase === "p2") healNpc(her, Math.floor(hits.reduce((sum, hit) => sum + hit.counted, 0) * p2.bloodHealShare), ctx.tickEvents);
    });
  }
  endPhase2(context) {
    this.phase = "rising";
    this.clearAdds(context);
    this.clip(context, actorIds.phase2, "death");
    this.later(p2.riseTicks, (ctx) => {
      this.despawn(ctx, actorIds.phase2);
      ctx.spawnNpc(this.prop(actorIds.rising, npcTypeIds.rising, sizes.phase3, tiles.phase3, { role: "boss" }));
      this.clip(ctx, actorIds.rising, "rise");
    });
    this.later(p2.phase3Ticks, (ctx) => {
      this.despawn(ctx, actorIds.rising);
      ctx.spawnNpc(this.boss("p3"));
      this.phase = "p3";
      this.say(ctx, actorIds.phase3, "Behold my true nature!");
      this.nextAttackAt = this.now + p2.phase3FirstAttack - p2.phase3Ticks;
    });
  }

  // --- phase 3 ------------------------------------------------------------------------
  // WIKI: she keeps one player as her target, and takes another when hers has been out of melee distance for more
  // than 10 seconds.
  chooseTank(npc, context) {
    const players = this.players(context);
    let tank = this.player(this.tankId, context);
    const away = tank && !besideSide(npc.position, npc.size, tank.position);
    const still = this.heldStill();
    if (still) {
      if (this.tankAwaySince !== null) this.tankAwaySince++;
    } else if (!away) this.tankAwaySince = null;
    else if (this.tankAwaySince === null) this.tankAwaySince = this.now;
    if (!tank || (away && !still && this.now - this.tankAwaySince + 1 >= p3.aggroTicks && players.length > 1)) {
      const others = players.filter((player) => player.id !== this.tankId);
      tank = pick(this.random, others.length ? others : players);
      this.tankId = tank.id;
      this.tankAwaySince = null;
    }
    return tank;
  }
  turnPhase3(npc, context) {
    const tank = this.chooseTank(npc, context);
    if (!this.enraged && (this.forced.enrage || npc.vitals.hp <= npc.vitals.maxHp * p3.enrageShare)) this.enrage(npc, context);
    if (this.special?.name === "webs" && this.special.castAt === null) return this.websTurn(npc, context);
    if (this.now < this.nextAttackAt) return;
    this.special = null;
    npc.untargetable = false;
    const every = this.enraged ? p3.enragedEveryTicks : p3.everyTicks;
    this.nextAttackAt = this.now + every;
    if (this.forced.special || this.autos === p3.autosBetweenSpecials) {
      this.autos = 0;
      // A practice action's special comes now and leaves her rotation where it was.
      const name = this.forced.special ?? p3.specials[this.specialIndex++ % p3.specials.length];
      this.forced.special = null;
      // OBS: vaerric AAOXjw1zqyps-L3U742qag, 2210 with nylocas, then four more
      // attacks through 2238 before webs. The spawn turn does not count toward the next special.
      if (name === "nylocas") this.spawnNylocas(context);
      else return { webs: () => this.throwWebsSpecial(npc, context), yellows: () => this.yellows(npc, context), greenBall: () => this.greenBall(npc, context) }[name]();
    } else this.autos++;
    const players = this.players(context);
    const beside = (player) => edgeDistance(npc.position, npc.size, player.position) === 1;
    // OBS (25 raids): her first attack of the phase is never a swing (0 of 15 with her target beside her).
    const wasBeside = edgeDistance(npc.previousPosition ?? npc.position, npc.size, tank.position) === 1;
    if (this.lastStyle !== null && wasBeside && beside(tank) && this.random() < p3.meleeChance) {
      faceActorToward(npc, tank);
      this.clip(context, npc.id, "melee");
      for (const player of players.filter((other) => edgeDistance(npc.position, npc.size, other.position) <= 1)) {
        const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: { formulaStyle: "melee_crush", damageType: "melee", attackKind: "melee_crush", maxHit: p3.meleeMaxHit, impactDelayTicks: p3.meleeHitTicks, sourceDeathPolicy: "persist" } });
        const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
        this.later(p3.meleeHitTicks, (ctx) => {
          const struck = this.player(player.id, ctx);
          if (struck) this.hurt(struck, "Verzik Vitur's melee", damage);
        });
      }
      return;
    }
    // p3.sameStyleChance: her last style again, more often than not.
    const style = this.lastStyle === null ? (this.random() < 0.5 ? "magic" : "range") : this.random() < p3.sameStyleChance ? this.lastStyle : this.lastStyle === "magic" ? "range" : "magic";
    this.lastStyle = style;
    faceActorToward(npc, tank);
    const from = centreOf(npc.position, npc.size);
    const projectiles = [];
    for (const player of players) {
      const base = style === "magic" ? p3.magicFlightBase : p3.rangedFlightBase;
      const cycles = Math.min(p3.flightCap, base + 15 * chebyshev(from, player.position));
      const delay = 1 + Math.floor(cycles / 30);
      const roll = rollNpcAttack({ attacker: npc, target: player, random: this.random, plan: {
        formulaStyle: style === "magic" ? "magic" : "ranged", damageType: style, attackKind: style === "magic" ? "magic_fire" : "range_arrow",
        maxHit: this.enraged ? p3.enragedMaxHit[style] : p3.maxHit, impactDelayTicks: delay, sourceDeathPolicy: "persist",
      } });
      const damage = roll?.accuracySucceeded ? roll.rolledDamage : 0;
      // OBS (16 third-party Normal Mode team recordings, 2026-12): the prayer is judged the tick before the hitsplat.
      // All 595 hits with the matching prayer up a tick earlier are within the halved cap; 5 with it first up on the
      // hitsplat's own tick are over it. So the engine is told the damage (bypass), not asked to judge the prayer,
      // and the attacks off the prayer (combatAchievements.js) are counted here.
      let prayed = false;
      this.later(delay - 1, (ctx) => {
        prayed = isCorrectProtectionPrayer(style, this.player(player.id, ctx)?.activePrayer);
      });
      this.later(delay, (ctx) => {
        const struck = this.player(player.id, ctx);
        if (!struck) return;
        if (damage > 0 && !prayed) this.unprayedAutos++;
        this.hurt(struck, style === "magic" ? "Verzik Vitur's magic attack" : "Verzik Vitur's ranged attack", prayed ? Math.floor(damage * p3.prayedShare) : damage, style, { prayerReduction: { type: "bypass" } });
      });
      projectiles.push(this.projectile(style === "magic" ? spotAnims.p3Magic : spotAnims.p3Ranged, from, buildActorVisualTarget(player), cycles, { startHeight: 400, endHeight: 100, slope: 20, startCycles: Math.min(base, cycles) }));
    }
    this.show(context, { animations: [{ actorId: npc.id, clipId: style === "magic" ? "magic" : "ranged", delayCycles: 0 }], projectiles });
  }
  beginSpecial(npc, name, nextAttack) {
    this.special = { name, startedAt: this.now };
    this.nextAttackAt = this.now + nextAttack;
  }
  // OBS: immune as she walks to the middle (moveNpc); once there she throws three webs a tick at the players
  // (p3.websThrowFrom).
  throwWebsSpecial(npc, context) {
    this.beginSpecial(npc, "webs", Infinity);
    // The straight walk takes diagonal steps first. Only a longer horizontal
    // displacement can end with a due east or west step.
    const dx = tiles.webs[0] - npc.position[0];
    const dy = tiles.webs[1] - npc.position[1];
    // OBS: 9 distant first openings after at least two steps ending horizontally.
    // Inferred: skip +3 on the other 8 approaches. No sample starting at centre.
    if (!this.hasCastWebs && (dx || dy)) {
      this.special.openingColumn = Math.abs(dx) >= 2 && Math.abs(dx) > Math.abs(dy)
        ? (dx > 0 ? p3.webOpeningEast : p3.webOpeningWest)
        : null;
    }
    this.immune(npc, context);
    // The tick she was first seen on the middle tile; her sequence comes the tick after (at once, if she stood there).
    this.special.thereAt = sameTile(npc.position, tiles.webs) ? this.now - 1 : null;
    this.special.castAt = null;
    this.websTurn(npc, context);
  }
  // OBS (11 messages in 6 raids): "Verzik Vitur is currently immune!" as she leaves for the middle before her webs
  // (5 ticks before her sequence) and as her yellow pools come. inferred: it goes to a player whose target she is
  // as she turns immune; the game sends it as his next attack on her is refused.
  immune(npc, context) {
    npc.untargetable = true;
    if (this.players(context).some((player) => player.attackTarget === npc.id)) this.message(context, "Verzik Vitur is currently immune!");
  }
  websTurn(npc, context) {
    if (!sameTile(npc.position, tiles.webs)) return;
    if (this.special.thereAt === null) this.special.thereAt = this.now;
    if (this.now <= this.special.thereAt) return;
    this.special.castAt = this.now;
    this.hasCastWebs = true;
    const openingColumn = this.special.openingColumn;
    // OBS: frog_ntoad KAUvfhCgGPOTTbe9FE8i0Q, 2832–2863. Players can step
    // under her again 31 ticks from the cast, before her next regular attack.
    this.special.solidUntil = this.now + p3.websThrowFrom + p3.websThrowTicks;
    // OBS: vaerric Wn6fybKKdTByz_shIQruCg tick 2157 and 5RUD1_2obS0KtnzjOkfsVA
    // tick 2582. She pushes players to a side's midpoint, the nearest. OBS (16 third-party Normal Mode team
    // recordings, 2026-12, 7 players under her): east in both that were as near another side. inferred: west before
    // south and north.
    const [cx, cy] = centreOf(npc.position, npc.size);
    const radius = Math.ceil(npc.size / 2);
    const exits = [[cx + radius, cy], [cx - radius, cy], [cx, cy - radius], [cx, cy + radius]];
    for (const player of this.players(context)) {
      if (!inFootprint(npc.position, npc.size, player.position)) continue;
      const nearest = exits.reduce((a, b) => chebyshev(player.position, b) < chebyshev(player.position, a) ? b : a);
      this.pushes.set(player.id, nearest);
      // OBS (3 of 3 recorded by a player under her): the message on the tick of her sequence.
      this.message(context, "Verzik Vitur forces you out from beneath her.");
    }
    this.refreshArena();
    this.nextAttackAt = this.now + p3.websNextAttack;
    npc.untargetable = false;
    this.clip(context, npc.id, "webs");
    // OBS: Outside, 687 regular Normal volleys and 81 Entry volleys have a target
    // event one tick before launch. The opening volley has no such event.
    // Queue only the id. resolveHazards reads the tile before this tick's movement.
    let queuedId;
    for (let i = 0; i < p3.websThrowTicks; i++) {
      this.later(p3.websThrowFrom + i, (ctx) => {
        if (i === 0 && openingColumn !== undefined) {
          if (openingColumn !== null) this.throwWebs(ctx, undefined, [openingColumn, pick(this.random, p3.webOpeningRows)]);
        } else {
          this.throwWebs(ctx, queuedId);
        }
        if (i + 1 < p3.websThrowTicks && this.phase === "p3") {
          queuedId = this.pickWebPlayer(this.players(ctx))?.id;
        }
      });
    }
  }
  pickWebPlayer(players) {
    // OBS: Outside frog_ntoad fqqgQsCDUqnwO-ajNgSr9A 3081-3082 targets the same
    // survivor twice. Inferred: sample independently each tick.
    return players.length > 1 ? pick(this.random, players) : players[0];
  }
  throwWebs(context, queuedId, openingTile) {
    const npc = this.verzik(context);
    const players = this.players(context);
    if (!npc || this.phase !== "p3" || !players.length) return;
    const from = centreOf(npc.position, npc.size);
    // Inferred: later openers and dead queued targets use a live player at launch.
    const aim = openingTile ?? (players.find((candidate) => candidate.id === queuedId) ?? this.pickWebPlayer(players)).position;
    const targets = [];
    for (let tries = 0; targets.length < p3.websPerTick && tries < 20; tries++) {
      const tile = [aim[0] + rollBetween(this.random, p3.webSpread), aim[1] + rollBetween(this.random, p3.webSpread)];
      if (isArenaTileWalkable(tile[0], tile[1]) && !inFootprint(npc.position, npc.size, tile) && !targets.some((other) => sameTile(other, tile))) targets.push(tile);
    }
    const projectiles = [];
    for (const tile of targets) {
      // OBS (18 raids, 2229 of 2229 webs): 2 ticks to a tile up to 5 off, 3 to one 6 or 7 off, and so on to 7 at 14.
      const ticks = Math.max(2, Math.floor(chebyshev(from, tile) / 2));
      projectiles.push(this.projectile(spotAnims.web, from, this.toTile(tile), ticks * 30, { startHeight: 350, endHeight: 0, slope: 15 }));
      this.later(ticks, (ctx) => this.webLands(ctx, tile));
    }
    this.show(context, { projectiles });
  }
  webLands(context, tile) {
    if (this.phase !== "p3" || this.webs.has(key(tile))) return;
    const id = `verzik-web-${this.nextId++}`;
    context.spawnNpc(this.actor({ id, npcTypeId: npcTypeIds.web, statTypeId: npcTypeIds.ischyros, size: 1, position: tile, hp: p3.webHitpoints, extra: { blocksNpcMovement: false, passThruNpcs: true } }));
    this.webs.set(key(tile), { id, position: tile, until: this.now + p3.webLifeTicks });
  }
  removeWeb(context, id) {
    for (const [tile, web] of this.webs) if (web.id === id) this.webs.delete(tile);
    for (const [playerId, hold] of this.held) if (hold.web === id) this.held.delete(playerId);
    this.later(1, (ctx) => this.despawn(ctx, id));
  }
  tickWebs(context) {
    for (const [tile, web] of this.webs) {
      // WIKI: a player on a web is bound until another breaks it; "if not freed in time, the webs will snap".
      for (const player of this.players(context)) {
        if (sameTile(player.position, web.position) && !this.held.has(player.id)) this.held.set(player.id, { until: web.until, web: web.id });
      }
      if (this.now < web.until) continue;
      for (const [playerId, hold] of this.held) {
        if (hold.web !== web.id) continue;
        const player = this.player(playerId, context);
        if (!player) continue;
        // WIKI: the boots prevent the snap, not the initial bind.
        const boots = player.equipment?.boots ?? player.equipment?.feet;
        if (getCanonicalEquipmentId(boots) === araneaBootsId && this.now >= (this.araneaReady.get(playerId) ?? 0)) {
          this.araneaReady.set(playerId, this.now + p3.araneaCooldown);
          this.message(context, "Your Aranea boots let you avoid the spider-based attack.");
        } else this.hurt(player, "Verzik Vitur's web", p3.webSnapHit);
      }
      this.webs.delete(tile);
      this.despawn(context, web.id);
    }
  }
  // OBS: the pools at once, one a living player; the blast 14 ticks on. WIKI: a pool holds one player.
  yellows(npc, context) {
    this.beginSpecial(npc, "yellows", p3.yellowsNextAttack);
    this.immune(npc, context);
    this.clip(context, npc.id, "yellows");
    const players = this.players(context);
    const pools = [];
    for (let tries = 0; pools.length < players.length && tries < 200; tries++) {
      // OBS: Outside vaerric Wn6fybKKdTByz_shIQruCg tick 2223 (44,17), frog_ntoad
      // KAUvfhCgGPOTTbe9FE8i0Q tick 2900 (40,15). OBS: vaerric -vXSjf7SwfFTpto44Hv37A
      // 2725 has (42,32) and (43,33). Inferred: uniform sampling without replacement.
      const tile = [rollBetween(this.random, [floor.minX, floor.maxX]), rollBetween(this.random, [floor.minY, floor.maxY])];
      if (isArenaTileWalkable(tile[0], tile[1]) && !inFootprint(npc.position, npc.size, tile) && !pools.some((other) => sameTile(other, tile))) pools.push(tile);
    }
    this.pools = pools;
    const from = centreOf(npc.position, npc.size);
    this.show(context, { projectiles: players.map((player) => this.projectile(spotAnims.yellowBlast, from, buildActorVisualTarget(player), p3.yellowsBlastTicks * 30 - 15, { startHeight: 1000, endHeight: 120, slope: 50, startCycles: 261 })) });
    // OBS (18 raids, 22 of 22): the pools' graphic at once and 2, 5, 8 and 11 ticks on; the blast leaves her 261
    // cycles in and lands at 405 (59 of 59).
    const showPools = (ctx) => this.show(ctx, { graphics: pools.map((tile) => this.onTile(spotAnims.yellowPool, tile)) });
    showPools(context);
    for (const at of [2, 5, 8, 11]) this.later(at, showPools);
    this.later(p3.yellowsBlastTicks, (ctx) => {
      const standing = this.players(ctx);
      for (const player of standing) {
        const pool = pools.find((tile) => sameTile(tile, player.position));
        const alone = pool && standing.filter((other) => sameTile(other.position, pool)).length === 1;
        if (alone) {
          this.message(ctx, "The power resonating here protects you from the blast.");
          this.show(ctx, { graphics: [this.onActor(spotAnims.yellowSafe, player)] });
        } else this.hurt(player, "Verzik Vitur's power blast", p3.yellowsHit);
      }
      this.pools = [];
      const her = this.verzik(ctx);
      if (her) her.untargetable = false;
    });
  }
  // WIKI: it bounces to a player near the one it reaches, never to the same one twice; with no one new to go to
  // it lands, for 75% of his Hitpoints level. inferred: once every player has had it, it is gone.
  greenBall(npc, context) {
    this.beginSpecial(npc, "greenBall", p3.greenBallNextAttack);
    this.clip(context, npc.id, "ranged"); // OBS: the sequence of her ranged attack (ids.js)
    const target = pick(this.random, this.players(context));
    this.message(context, "Verzik Vitur fires a powerful projectile in your direction...", "#0a721f");
    this.throwGreenBall(context, centreOf(npc.position, npc.size), target, [target.id]);
  }
  throwGreenBall(context, from, target, had) {
    // OBS: the opening projectile starts at cycle 62 and ends at 242. The three
    // passes cited above start immediately, with both heights 100 and slope 50.
    const first = had.length === 1;
    const cycles = first ? p3.greenBallFlightTicks * 30 + 2 : p3.greenPassCycles;
    const arc = first ? { startHeight: 400, endHeight: 120, slope: 20, startCycles: 62 } : { startHeight: 100, endHeight: 100, slope: 50 };
    this.show(context, { projectiles: [this.projectile(spotAnims.greenBall, from, buildActorVisualTarget(target), cycles, arc)] });
    this.later(first ? p3.greenBallFlightTicks : Math.ceil(cycles / 30), (ctx) => {
      const player = this.player(target.id, ctx);
      if (!player || this.phase !== "p3") return;
      const everyone = this.players(ctx);
      const next = everyone.find((other) => !had.includes(other.id) && chebyshev(other.position, player.position) <= p3.greenPassRange);
      if (next) {
        const damage = rollBetween(this.random, p3.greenPassHit);
        for (const other of everyone) {
          if (chebyshev(other.position, player.position) <= p3.greenPassRadius) {
            this.hurt(other, "Verzik Vitur's green ball", damage);
          }
        }
        // OBS: Outside vaerric o5v2UdneiSgAXW_7x4J0_g 2418, on the passer at height 100.
        this.show(ctx, { graphics: [this.onActor(spotAnims.greenBallPass, player, 0, 100)] });
        return this.throwGreenBall(ctx, player.position, next, [...had, next.id]);
      }
      if (had.length > 1 && everyone.every((other) => had.includes(other.id))) return;
      this.show(ctx, { graphics: [this.onActor(spotAnims.greenBallHit, player)] });
      this.sound(ctx, "greenBallLands", player.position);
      this.hurt(player, "Verzik Vitur's green ball", Math.floor((player.stats?.hitpoints?.level ?? player.vitals.maxHp) * p3.greenBallShare));
    });
  }
  // She stands still: on her way to the middle and as she throws her webs, and while her yellow pools charge.
  heldStill() {
    if (this.special?.name === "webs") return this.special.castAt === null || this.now < this.special.solidUntil;
    return this.special?.name === "yellows" && this.now < this.special.startedAt + p3.yellowsBlastTicks;
  }
  enrage(npc, context) {
    this.enraged = true;
    this.say(context, npc.id, "I'm not finished with you just yet!");
    if (this.now < this.nextAttackAt && !this.heldStill()) this.nextAttackAt = this.now + p3.enrageNextAttack;
    const players = this.players(context);
    // Inferred: if their turns already passed, wait until the next NPC band.
    const firstMoveAt = this.now + (this.random() < p3.initialTornadoDelayChance ? 1 : 0);
    for (const player of players) {
      const candidates = this.tornadoTiles(players, player.position, p3.initialTornadoMin, p3.initialTornadoMax);
      const west = this.random() < p3.initialTornadoWestChance;
      const preferred = candidates.filter(([x]) => west ? x < player.position[0] : x > player.position[0]);
      // At a wall the preferred side can be entirely outside the room.
      if (candidates.length) this.spawnTornado(context, player.id, pick(this.random, preferred.length ? preferred : candidates), firstMoveAt);
    }
  }
  // OBS: an initial spawn inside her footprint at (28,29), Outside vaerric
  // Wn6fybKKdTByz_shIQruCg 2213. Exclude players, but allow Verzik's tiles.
  tornadoTiles(players, position, minDistance, radius) {
    const [x, y] = position;
    const candidates = [];
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        const tile = [x + dx, y + dy];
        if (chebyshev(position, tile) < minDistance) continue;
        if (isArenaTileWalkable(...tile) && !players.some((player) => sameTile(player.position, tile))) candidates.push(tile);
      }
    }
    return candidates;
  }
  respawnTornado(context, playerId) {
    const owner = this.player(playerId, context);
    if (this.phase !== "p3" || !owner) return;
    // Inferred: sample uniformly among open tiles around the owner at respawn.
    const candidates = this.tornadoTiles(this.players(context), owner.position, p3.tornadoRespawnMin, p3.tornadoRespawnMax);
    if (candidates.length) this.spawnTornado(context, playerId, pick(this.random, candidates), this.now + p3.tornadoRespawnFirstMove);
  }
  // A respawn has its own delay, independent of the initial wave.
  spawnTornado(context, playerId, position, firstMoveAt = this.now) {
    if (this.phase !== "p3" || !this.player(playerId, context)) return;
    const id = `verzik-tornado-${this.nextId++}`;
    context.spawnNpc(this.prop(id, npcTypeIds.tornado, 1, position));
    this.tornadoes.set(id, { playerId, firstMoveAt, goneAt: null });
  }
  tickTornadoes(context) {
    const npc = this.verzik(context);
    for (const [id, { playerId, goneAt }] of this.tornadoes) {
      const tornado = context.world.getNpc(id);
      if (!tornado || (goneAt !== null && this.now >= goneAt)) {
        this.despawn(context, id);
        this.tornadoes.delete(id);
        continue;
      }
      const player = this.player(playerId, context);
      if (goneAt !== null || !player || !sameTile(tornado.position, player.position)) continue;
      const damage = Math.max(p3.tornadoMinimum, Math.floor(player.vitals.hp * p3.tornadoShare));
      this.hurt(player, "Verzik Vitur's tornado", damage);
      this.message(context, "Verzik Vitur saps your health and powers up!");
      this.show(context, { graphics: [this.onActor(spotAnims.tornadoHit, player)] });
      this.sound(context, "tornadoHit", player.position);
      if (npc) healNpc(npc, damage * p3.tornadoHealTimes, context.tickEvents);
      this.despawn(context, id);
      this.tornadoes.delete(id);
      this.later(p3.tornadoAgainTicks, (ctx) => this.respawnTornado(ctx, playerId));
    }
  }
  tickPhase3(context) {
    if (this.now === this.special?.solidUntil) this.refreshArena();
    this.tickNylocas(context);
    this.tickWebs(context);
    this.tickTornadoes(context);
  }

  // --- what the interface asks ----------------------------------------------------------
  getOutcome() {
    return this.outcome;
  }
  getSnapshot() {
    return {
      kind: verzikKind,
      state: {
        phase: this.phase,
        startPhase: this.startPhase,
        nextAttackAt: this.nextAttackAt,
        pillars: [...this.pillars.values()].filter((pillar) => pillar.standing).map((pillar) => [...pillar.position]),
        bombs: this.bombs,
        redsAt: this.redsAt,
        tankId: this.tankId,
        autos: this.autos,
        special: this.special?.name ?? null,
        nextSpecial: p3.specials[this.specialIndex % p3.specials.length],
        enraged: this.enraged,
        pools: this.pools.map((tile) => [...tile]),
        webs: [...this.webs.values()].map((web) => [...web.position]),
        held: [...this.held.keys()],
        unprayedAutos: this.unprayedAutos,
        nylocasFrozen: this.nylocasFrozen,
        nylocasDamage: this.nylocasDamage,
        verzikDamage: this.verzikDamage,
      },
      visuals: {},
    };
  }
  // The practice actions (the definition's `debugActions`): a special or the reds at her next attack, the nylocas
  // at once, the enrage on her next turn. Each answers only in the phase it belongs to.
  executeCommand(command, context) {
    if (command.encounter !== verzikKind) return null;
    this.context = { ...this.context, ...context };
    this.now = context.tick ?? this.now;
    const npc = this.verzik(this.context);
    if (!npc) return null;
    const p3Special = { "special-webs": "webs", "special-yellows": "yellows", "special-green-ball": "greenBall", "special-nylocas": "nylocas" }[command.type];
    if (p3Special && this.phase === "p3" && !this.special) this.forced.special = p3Special;
    else if (command.type === "reds" && this.phase === "p2") this.forced.reds = true;
    else if (command.type === "nylocas" && this.phase === "p2" && context.spawnNpc) this.spawnNylocas(this.context);
    else if (command.type === "enrage" && this.phase === "p3" && !this.enraged) this.forced.enrage = true;
    else return null;
    return { gameEvents: [] };
  }
  getAutoMarkers() {
    const markers = [];
    if (this.phase === "p2" || this.phase === "rising" || this.phase === "p3") markers.push({ id: "verzik-p2", label: "Phase 2" });
    if (this.redsAt !== null) markers.push({ id: "verzik-reds", label: "Nylocas Matomenos" });
    if (this.phase === "p3") markers.push({ id: "verzik-p3", label: "Phase 3" });
    if (this.enraged) markers.push({ id: "verzik-enrage", label: "Enrage" });
    return markers;
  }
  getNpcDamageSourceLabel() {
    return "Verzik Vitur";
  }
}

function footprintTiles(position, size) {
  const list = [];
  for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) list.push([position[0] + dx, position[1] + dy]);
  return list;
}

const startPhaseChoices = [
  { value: "p1", label: "Phase 1" },
  { value: "p2", label: "Phase 2" },
  { value: "p3", label: "Phase 3" },
];

export const definition = {
  kind: verzikKind,
  factory: () => new VerzikEncounter(),
  players: { min: 1, max: 2 },
  descriptor: {
    kind: verzikKind,
    displayName: "Verzik Vitur",
    description: "The last room of the Theatre of Blood: her shield and the pillars, the urns and the lightning, then her true form.",
    seo: {
      title: "OSRS Verzik Vitur Simulator",
      description: "Practice Verzik Vitur, the final boss of the Theatre of Blood, in your browser: the pillars of phase 1, the urns, lightning and nylocas of phase 2, and the webs, yellow pools, green ball and tornadoes of phase 3.",
      h1: "Verzik Vitur Simulator",
      intro: "Verzik Vitur is the final boss of the Theatre of Blood in OSRS. This sim puts you in her throne room in Normal Mode with the gear you choose, from her shield to her last form, or from the phase you pick.",
      keywords: ["Verzik Vitur", "Verzik simulator", "Theatre of Blood simulator", "ToB practice", "OSRS Verzik P3"],
    },
    mapSquare,
    playerStart: tiles.playerStart,
    loadsMapLocs: true,
    collision: { mode: "custom" },
    isWorkInProgress: true,
    loadouts: verzikLoadouts,
    tileMarkerPresets: [
      {
        id: "verzik_p1_tiles",
        name: "Phase 1 tiles",
        description: "Where a pillar hides you from her blast, and where to stand to hit her",
        link: "https://oldschool.runescape.wiki/w/Theatre_of_Blood/Strategies#Verzik_Vitur_-_phase_1",
        markers: [
          [26, 29, "#FF00FFFF", "Hide"], // OBS: a player hid here, behind the north-west pillar
          [38, 29, "#FF00FFFF", "Hide"], // inferred: its mirror, behind the north-east pillar
          [30, 34, "#FFFFFF00", "Melee"], // OBS: two players stood here to hit her
          [34, 34, "#FFFFFF00", "Melee"], // inferred: its mirror
        ],
      },
    ],
    // Its own judges of its combat achievements (client/combatAchievements/tracker.js).
    combatAchievements: verzikCombatAchievements,
    victory: { title: "VICTORY", narrative: "VERZIK VITUR DEFEATED", accent: "blood" },
  },
  controls: {
    defaultMechanicsConfig: { ...defaultMechanics },
    mechanicsToggles: [{ key: startPhaseKey, label: "Starting phase", setup: true, choices: startPhaseChoices }],
    debugActions: [
      { command: { encounter: verzikKind, type: "nylocas" }, label: "Phase 2: nylocas now" },
      { command: { encounter: verzikKind, type: "reds" }, label: "Phase 2: Nylocas Matomenos at her next attack" },
      { command: { encounter: verzikKind, type: "special-nylocas" }, label: "Phase 3: nylocas at her next attack" },
      { command: { encounter: verzikKind, type: "special-webs" }, label: "Phase 3: webs at her next attack" },
      { command: { encounter: verzikKind, type: "special-yellows" }, label: "Phase 3: yellow pools at her next attack" },
      { command: { encounter: verzikKind, type: "special-green-ball" }, label: "Phase 3: green ball at her next attack" },
      { command: { encounter: verzikKind, type: "enrage" }, label: "Phase 3: enrage now" },
    ],
  },
};
export const order = 86;
