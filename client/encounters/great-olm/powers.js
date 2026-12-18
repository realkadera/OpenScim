// The Great Olm's specials: what its left claw does on its turn (crystal
// burst, lightning, teleport, the healing hand) and the powers of its phases,
// thrown by its head in place of a standard attack (falling crystals, crystal
// bombs, acid spray, acid drip, the flame wall, Deep Burn, Life Siphon), with
// the crystals that fall as it sinks and in its final stand.
//
// Each is a method installed on the encounter (encounter.js), which keeps the
// tasks, the random generator and the hits; the state of the floor is
// `this.floor`. Hazards are judged on the tile the player stood on as the
// tick began (resolveHazards runs before the player steps), as the recording
// shows for the bombs.
//
// Sources: OBS the recorder's solo raid (ids.js); WIKI Great Olm (read 30
// November 2026). Counts are of that raid.
import { createSeededRandom, hashInteger } from "../../engine/random.js";
import { isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { olmSoundIds } from "./audio.js";
import { spotAnims, floorX, floorY, sameTile, chebyshev, onFloor, barrier, roomEntryY } from "./ids.js";

// --- the claw's specials ---------------------------------------------------------
// OBS: 28 Outside shunts for 20-40. The 16 at TVY-_WiA 8678 killed
// the player at 0 HP. Inferred: the same range in solo.
const burstDamage = [20, 40];
const lightningBolts = { normal: 4, final: 5 }; // OBS: 4 bolts in the first two phases (6 of 6), 5 in the last (4 of 5)
// OBS: 5 in solo (cEhyuva1WCW_xiAkqWPluA 3051), 16 in a team of
// five (9QVnHWI21O2QgM5UJYZEdA 4626, HP 90 to 74). Solo maximum inferred.
const lightningDamage = [5, 16];
// OBS: bjNXGuNOT-6ao4RxdC03KQ 2759-2763 and Cd7I0k8VVNrSzDj0KXx8Ew
// 6818-6822 both ran two tiles at +4. Inferred: earliest movement in solo.
const lightningBindTicks = 4;
const lightningPrayerTicks = 8; // OBS: bjNXGuNOT-6ao4RxdC03KQ denied at 3076 (+7), protection visible at 2513 (+8)
const teleportTicks = 8; // OBS (12 of 12): the portal marked 2, 4, 6 ticks on, the player taken on the 8th
// WIKI (Strategies): "5 if adjacent, 10 if two tiles away", 50 at most. OBS (11 portals, both parts): exactly 5 a tile
// of the way it takes him (5, 10, 10, 15, 25, 45 at 1 to 9 tiles); the 5 lower hits were his last hitpoints.
const teleportPerTile = 5;
const teleportMax = 50;
// OBS: Outside cEhyuva1WCW_xiAkqWPluA 3249–3257 marked [37,35]
// four times. Include the intervening row 36 (inferred).
// Acid spray and crystal bombs can reach the full floor (Outside: 136 bombs, 59 outside the middle).
const portalArea = { x: floorX, y: [floorY[0], 51] };
const portalReach = 10; // WIKI (Strategies): a random tile up to ten tiles from the player; OBS 15 of 16
// --- the powers --------------------------------------------------------------------
const fallingCrystalCount = 11; // OBS (9 of 11 cries; WIKI 11)
const fallingCrystalEvery = 2; // OBS: two ticks between shots in all 61 Outside volleys.
const fallingCrystalDamage = [10, 20]; // OBS: 10 to 20 on the tile (25 hits); WIKI "up to 15-20"
// OBS: Outside, 32 single casts in phases one and two. All 37 phase-three
// casts split the facing's rows into two bands, including after claw deaths.
// Inferred centre split from 2w8tgpdA 3383 (rows 43 and 45).
// OBS: all 15 Life Siphon pairs also used these bands.
const facingRows = {
  south: [[35, 39], [40, 44]],
  mid: [[39, 44], [45, 49]],
  north: [[44, 47], [48, 52]],
};
// OBS: 741/741 three-shot volleys after filtering out same-tick bombs
// by launch height. The two boundary rows belong to adjacent bands.
const roofRows = [[35, 40], [40, 46], [46, 52]];
const bombExplosionTicks = 11; // OBS: from launch, 61 slow throws at +11 and 75 fast at +10.
const bombDamagePerTile = 15; // OBS: 30 two tiles off, 45 one off; nothing 4 or more off. WIKI "+15 per tile closer"
const bombReach = 4;
const sprayPools = [7, 9]; // OBS: 7 to 9 pools (11 sprays)
const sprayPoolTicks = 14; // OBS: 548 of 550 matched spray pools in Outside
const dripPoolTicks = 15; // OBS: 1,114 of 1,117 matched drip pools
const poolDamage = [3, 6]; // OBS: 105 hits of 3 to 6, in the poison hitsplat; WIKI 3-6
// WIKI: a pool poisons, "starting at 2". OBS (four team raids of 30 November and 2 December 2026): every pool's hit
// on a player not yet poisoned came with "You have been poisoned!" (7 of 7), then 2, 2, 2, 2, 2, 1, 1, 1, 1, 1 every 30
// ticks: a severity of 10. A pool's hit on a poisoned player sets it back to 10 (the hits of 2 go on). The solo recorder, in a
// Tanzanite helm, was never poisoned in 105 pool hits: a serpentine helm keeps it off (WIKI), which the engine does
// not know of itself.
const poolPoison = 10;
const serpentineHelms = new Set([12931, 13197, 13199]); // Serpentine, Tanzanite and Magma helms
// OBS: Outside AkqWPluA 3109, RxdC03KQ 3316 and 3484. UxIVThQg 7535
// placed acid at the teleport destination before the last glowing tick.
const dripTicks = { normal: 20, glowing: 23, finalStand: 24 };
const wallFlameTicks = 2; // OBS (4 of 4): the flames 2 ticks after the throw
const wallFireDuration = 7; // OBS: burn at +10 or +11, seven ticks after the fires appear
const wallDamage = [41, 65]; // OBS: mMv5E4-0B-rd_huuHn1a_w tick 5790, 103 to 62 HP; previous maximum 65
const wallLeapDamage = [7, 10]; // OBS: 7 and 8 on landing; inferred upper bound
const burnCount = 6; // OBS (7 of 7) and WIKI: six burns
const burnEvery = 8; // OBS: a burn every 8 ticks
const burnDamage = 5; // OBS, WIKI
const burnDrain = 2; // OBS: Attack, Strength, Defence, Ranged and Magic, 2 each burn; WIKI "by 2"
const siphonTicks = 8; // OBS (1): "Your health is sapped!" 8 ticks after the pools
// Inferred: take a fifth of current HP, then add a ninth of that integer.
// OBS: 79 -> 16, frog_ntoad 6732 80 -> 17, 91 -> 20, 99 -> 21.
// The exact breakpoint between 80 and 91 and low-HP behaviour are inferred.
function siphonDamage(hp) {
  const fifth = Math.floor(hp / 5);
  return fifth + Math.floor(fifth / 9);
}
const siphonHealMultiplier = 5; // OBS: 21 taken, 105 healed; WIKI 5x
const fallingDirect = [16, 25]; // WIKI: 16-25 on its tile; OBS: 22
const fallingBeside = [10, 16]; // WIKI: 10-16 beside it; OBS: 10 to 16 (9 hits)

const water = /Water|Ice /; // WIKI: the flame wall is doused by water and ice spells

// OBS (Outside, 76 rows): each far end sends nine flames back towards Olm, with these slopes in distance order.
const flameSlopes = [50, 44, 38, 33, 27, 22, 16, 11, 5];
// OBS (605 targeted crystals and 2,821 falling during transitions or the final stand): all eight neighbours
// occur. The client starts the projectile 64 units towards the landing tile, half a tile along its path.
const crystalOffsets = [[0, -1], [1, 0], [1, 1], [0, 1], [1, -1], [-1, -1], [-1, 1], [-1, 0]];
function fallingShot(spotAnimId, tile, endDelayCycles, [dx, dy]) {
  return {
    spotAnimId, sourcePosition: [tile[0] + dx + 0.5, tile[1] + dy + 0.5], target: { kind: "tile", position: [...tile] },
    startDelayCycles: 0, endDelayCycles, slope: 10, startOffset: 64, startHeight: 1000, endHeight: 0,
  };
}
const key = (tile) => tile.join(",");
const inDoorway = ([x, y]) => y === roomEntryY && x >= barrier.x[0] && x <= barrier.x[1];
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const onActor = (spotAnimId, actor, delayCycles = 0, height = 92) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
// OBS: what the head throws at a tile: from its mouth to the floor, 32 cycles on, slope 5, 10 cycles a tile.
const thrown = (spotAnimId, from, startHeight, to, end) => ({
  spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...to] },
  startDelayCycles: 32, endDelayCycles: end, slope: 5, startOffset: 0, startHeight, endHeight: 0,
});

export const powers = {
  // OBS: 143 of 320 Outside bursts and walls resolved after 3 ticks, the rest after 4.
  // Inferred: start from that split and use a separate stream so timing cannot consume combat rolls.
  resetStanceTiming() {
    this.fastStance = hashInteger(this.seed ^ this.startPhase) % 320 < 143;
    this.stanceRandom = createSeededRandom(hashInteger(this.seed ^ 0x6f6c6d));
  },
  tickStanceTiming() {
    // OBS: between nearby head actions in 17 raids, 18 changes over 7,636 fast ticks
    // and 16 over 8,796 slow ticks. Changes also occur during transition rain.
    // Inferred: constant chance per tick; the trigger is unknown. Already scheduled
    // impacts keep the delay sampled at launch.
    const chance = this.fastStance ? 18 / 7636 : 16 / 8796;
    if (this.stanceRandom() < chance) this.fastStance = !this.fastStance;
  },
  stanceTicks() {
    return this.fastStance ? 2 : 3;
  },
  newFloor() {
    return {
      pools: [], // { tile, until, drip }
      dripStart: -1,
      dripUntil: -1,
      bombs: [], // { tile, landsAt, explodesAt }
      crystals: [], // the crystal burst's: { tile, large }
      bolts: [], // lightning: { x, y, dy, until }
      portal: null, // { tile, at }
      wall: null, // { rows, flamesAt, firesAt, until }
      fires: [], // the actor ids of the wall's fires
      burn: null, // { next, left }
      siphon: null, // { tiles, at }
      shadows: [], // { tile, landsAt }
      boundUntil: -1,
    };
  },
  randomFloorTile(area = { x: floorX, y: floorY }) {
    for (let guard = 0; guard < 64; guard++) {
      const tile = [this.randomInt(area.x), this.randomInt(area.y)];
      if (isArenaFootprintWalkable(tile, 1)) return tile;
    }
    // Keep even a repeated blocked-corner roll inside the requested area.
    for (let y = area.y[0]; y <= area.y[1]; y++) {
      for (let x = area.x[0]; x <= area.x[1]; x++) {
        if (isArenaFootprintWalkable([x, y], 1)) return [x, y];
      }
    }
    return [31, 43];
  },

  // --- the left claw's specials ----------------------------------------------------
  crystalBurst(context) {
    const tile = [...context.world.getPlayer().position];
    // inferred: planted in the floor only, not in the barrier's row (34) a player may stand in.
    if (!onFloor(tile)) return;
    const crystal = { tile, large: false };
    this.floor.crystals.push(crystal);
    this.later(this.stanceTicks() + 1, (ctx) => {
      crystal.large = true;
      const player = ctx.world.getPlayer();
      if (player.alive && sameTile(player.position, tile)) {
        this.message(ctx, "The crystal beneath your feet grows rapidly and shunts you to the side.");
        const to = this.shuntTile(tile);
        // OBS: Cd7I0k8VVNrSzDj0KXx8Ew 6505, 7253, 7317 and 7381:
        // each new destination after a shunt moved the player on the next tick.
        if (to) this.movePlayer(ctx, to, { allowNextInput: true });
        this.hurt("Crystal burst", burstDamage);
      }
      this.later(1, (next) => {
        this.animate(next, [], [onTile(spotAnims.burst, tile)]);
        this.floor.crystals = this.floor.crystals.filter((entry) => entry !== crystal);
      });
    });
  },
  // OBS: bjNXGuNOT-6ao4RxdC03KQ shunted from [28,50] to [29,50] at
  // 2540 and [28,49] at 3308. Inferred: equal odds among open neighbours.
  shuntTile([x, y]) {
    const open = [];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const tile = [x + dx, y + dy];
        if (onFloor(tile) && isArenaFootprintWalkable(tile, 1)) open.push(tile);
      }
    }
    return open.length ? open[Math.floor(this.random() * open.length)] : null;
  },
  // OBS: each bolt runs down a column of the floor from one end to the other, a tile a tick. The doorway's columns
  // run on into its row (34: as many bolts there as on row 35, in each of x 31 to 34, four recordings), and the last
  // column stops a row short (no bolt on 37, 52 in 10 of that column's).
  boltRows(x) {
    return [x >= barrier.x[0] && x <= barrier.x[1] ? floorY[0] - 1 : floorY[0], x === floorX[1] ? floorY[1] - 1 : floorY[1]];
  },
  lightning(context) {
    const count = this.phaseIndex === 2 ? lightningBolts.final : lightningBolts.normal;
    const first = this.floor.bolts.length;
    const columns = [];
    for (let x = floorX[0]; x <= floorX[1]; x++) columns.push(x);
    for (let i = 0; i < count && columns.length; i++) {
      const x = columns.splice(Math.floor(this.random() * columns.length), 1)[0];
      const north = this.random() < 0.5;
      const rows = this.boltRows(x);
      this.floor.bolts.push({ x, y: north ? rows[1] : rows[0], dy: north ? -1 : 1, rows, struck: false, bornAt: context.tick });
    }
    // OBS: Outside bjNXGuNOT-6ao4RxdC03KQ 2312. Fast stance covers two
    // tiles on launch. The last observed stance predicts 115 of 116 openings.
    this.strikeBolts(context, this.floor.bolts.slice(first), this.fastStance ? 2 : 1);
  },
  tickBolts(context) {
    // New bolts already covered their opening tiles.
    this.strikeBolts(context, this.floor.bolts.filter((bolt) => bolt.bornAt !== context.tick));
  },
  strikeBolts(context, bolts, steps = 1) {
    if (bolts.length === 0) return;
    const player = context.world.getPlayer();
    const graphics = [];
    let struck = false;
    for (const bolt of bolts) {
      for (let step = 0; step < steps; step++) {
        const tile = [bolt.x, bolt.y];
        graphics.push(onTile(spotAnims.lightning, tile));
        if (player.alive && sameTile(player.position, tile)) struck = true;
        bolt.y += bolt.dy;
      }
    }
    this.animate(context, [], graphics);
    this.floor.bolts = this.floor.bolts.filter((bolt) => bolt.y >= bolt.rows[0] && bolt.y <= bolt.rows[1]);
    if (struck && this.floor.boundUntil < context.tick) {
      this.message(context, "You've been electrocuted to the spot!");
      this.message(context, "You've been injured and can't use protection prayers!", "ff0000");
      this.floor.boundUntil = context.tick + lightningBindTicks;
      this.hurt("Lightning", lightningDamage, { disablesProtectionPrayersForTicks: lightningPrayerTicks });
    }
  },
  // Solo there is nobody to swap with: a portal to a tile anywhere in the chamber (WIKI "If alone").
  teleport(context) {
    const player = context.world.getPlayer();
    const [px, py] = player.position;
    const near = {
      x: [Math.max(portalArea.x[0], px - portalReach), Math.min(portalArea.x[1], px + portalReach)],
      y: [Math.max(portalArea.y[0], py - portalReach), Math.min(portalArea.y[1], py + portalReach)],
    };
    const tile = this.randomFloorTile(near.x[0] <= near.x[1] && near.y[0] <= near.y[1] ? near : portalArea);
    this.message(context, "The Great Olm had no one to pair you with! The magical power will enact soon...");
    this.animate(context, [], [onActor(spotAnims.teleport, player)]);
    this.floor.portal = { tile, at: context.tick + teleportTicks };
    const life = this.deaths; // a portal is his: a death in between takes it away
    for (let step = 2; step <= teleportTicks; step += 2) {
      this.later(step, (ctx) => {
        if (this.deaths !== life) return;
        const you = ctx.world.getPlayer();
        this.animate(ctx, [], [onTile(spotAnims.teleport, tile), ...(step < teleportTicks ? [onActor(spotAnims.teleport, you)] : [])]);
        if (step < teleportTicks) return;
        this.floor.portal = null;
        if (!you.alive) return;
        if (sameTile(you.position, tile)) {
          this.message(ctx, "The teleport attack has no effect!");
          return;
        }
        const distance = chebyshev(you.position, tile);
        this.message(ctx, "As you had no pairing... you are taken to a random spot.");
        this.movePlayer(ctx, tile);
        this.sound(ctx, olmSoundIds.taken);
        this.animate(ctx, [], [onActor(spotAnims.teleport, you)]);
        const damage = Math.min(teleportPerTile * distance, teleportMax);
        this.later(1, () => this.deaths === life && this.hurt("Teleport", damage));
      });
    }
  },
  // --- the powers ------------------------------------------------------------------------
  fallingCrystals(context) {
    this.message(context, "The Great Olm sounds a cry...");
    this.sound(context, olmSoundIds.cry, 12);
    this.message(context, "The Great Olm has chosen you as its target - watch out!");
    const life = this.deaths;
    // OBS: the first shot follows the cry by one tick in fast stance or two
    // in slow stance. Later stance changes do not shift an ongoing volley.
    const first = this.fastStance ? 1 : 2;
    for (let i = 0; i < fallingCrystalCount; i++) {
      this.later(first + i * fallingCrystalEvery, (ctx) => {
        const you = ctx.world.getPlayer();
        // OBS: nUVpLsgA 6287/6289, an ongoing volley finishes during collapse.
        if (!you.alive || (this.phase !== "active" && this.phase !== "dead") || !this.inRoom || this.deaths !== life) return;
        // OBS: aimed at the player's tile, landing 60 cycles on. Infer the direction from the seed and tick
        // so that this cosmetic choice never consumes a combat roll.
        const tile = [...you.position];
        const offset = crystalOffsets[hashInteger(this.seed ^ ctx.tick) % crystalOffsets.length];
        this.animate(ctx, [], [], [fallingShot(spotAnims.fallingCrystal, tile, 60, offset)]);
        this.later(2, (landed) => {
          this.animate(landed, [], [onTile(spotAnims.fallingCrystalImpact, tile)]);
          if (this.phase !== "dead" && sameTile(landed.world.getPlayer().position, tile)) {
            this.message(landed, "The falling crystal shatters into you.");
            this.hurt("Falling crystal", fallingCrystalDamage);
          }
        }, { duringCollapse: true });
      }, { duringCollapse: true });
    }
  },
  // OBS (four recordings): what the head throws leaves its mouth as it faces, 2 rows to that side, as its orbs do
  // (bombs 59 of 59, acid 351 of 351, the flame wall 30 of 30, Life Siphon 10 of 10).
  facingBands() {
    if (this.facing === "mid") return facingRows.mid;
    return this.sees(this.facing, [floorX[0], floorY[0]]) ? facingRows.south : facingRows.north;
  },
  crystalBombs(context) {
    const mouth = this.mouth(this.facing);
    // OBS: Outside object 29766 appeared one tick earlier in fast stance.
    // Bombs thrown together disappear together even when their flights differ.
    const early = this.fastStance ? 1 : 0;
    const explodesAt = context.tick + bombExplosionTicks - early;
    const bands = this.facingBands();
    const rows = this.phaseIndex === 2 ? bands : [[bands[0][0], bands[1][1]]];
    for (const y of rows) {
      const tile = this.randomFloorTile({ x: floorX, y });
      const end = 32 + 14 + 10 * chebyshev(mouth, tile);
      this.animate(context, [], [], [thrown(spotAnims.bomb, mouth, this.mouthHeight(), tile, end)]);
      const bomb = { tile, landsAt: context.tick + Math.ceil(end / 30) - early, explodesAt };
      this.floor.bombs.push(bomb);
      this.later(bomb.explodesAt - context.tick, (ctx) => {
        this.floor.bombs = this.floor.bombs.filter((entry) => entry !== bomb);
        this.animate(ctx, [], [onTile(spotAnims.bombExplosion, tile)]);
        const you = ctx.world.getPlayer();
        const distance = chebyshev(you.position, tile);
        if (distance < bombReach) this.hurt("Crystal bomb", bombDamagePerTile * (bombReach - distance));
      });
    }
  },
  acidSpray(context) {
    const mouth = this.mouth(this.facing);
    const count = this.randomInt(sprayPools);
    // OBS: 70 Outside sprays, including six solo. Rows progress across
    // the facing, sometimes one row beyond it (5UJYZEdA 4612, row 50).
    // Inferred: divide the rows into overlapping strips. All ten north
    // sprays of eight shots used exactly rows 44 through 51.
    const bands = this.facingBands();
    const first = bands[0][0];
    const last = Math.min(floorY[1], bands[1][1] + 1);
    const span = last - first;
    // OBS: spray lands one tick earlier during the fast stance (557/570 with
    // the previous head return). Keep the recorded projectile cycles unchanged.
    const early = this.stanceTicks() === 2 ? 1 : 0;
    const taken = new Set();
    const projectiles = [];
    for (let guard = 0; taken.size < count && guard < 64; guard++) {
      const i = taken.size;
      const low = first + Math.floor(i * span / count);
      const high = span === count ? low : first + Math.round((i + 1) * span / count);
      const tile = this.randomFloorTile({ x: floorX, y: [low, high] });
      if (taken.has(key(tile))) continue;
      taken.add(key(tile));
      // OBS: 10 cycles a tile from 46, as the bombs; the pool is down as it lands.
      const end = 32 + 14 + 10 * chebyshev(mouth, tile);
      projectiles.push(thrown(spotAnims.acid, mouth, this.mouthHeight(), tile, end));
      this.later(Math.ceil(end / 30) - early, (ctx) => this.addPool(tile, ctx.tick, sprayPoolTicks), { duringCollapse: true });
    }
    this.animate(context, [], [], projectiles);
  },
  acidDrip(context, landTicks) {
    // Lock in the casting phase even if the last claw falls during the drip.
    const duration = this.finalStand ? dripTicks.finalStand : this.phaseIndex === 2 ? dripTicks.glowing : dripTicks.normal;
    this.message(context, "The Great Olm has smothered you in acid. It starts to drip off slowly.");
    const life = this.deaths; // thrown at this life of his: nothing if he has died since
    this.later(landTicks, (ctx) => {
      if (this.deaths !== life) return;
      this.floor.dripStart = ctx.tick;
      this.floor.dripUntil = ctx.tick + duration;
    });
  },
  addPool(tile, tick, duration = dripPoolTicks) {
    // OBS: -25VcTB57JPaaJfR7ONEKA, ticks 2730–2733. Drip follows the player
    // into the doorway. Keep the barrier itself and the antechamber clear.
    if (!onFloor(tile) && !inDoorway(tile)) return;
    // OBS: a spray over existing acid kept the original expiry (cEhyuva1WCW_xiAkqWPluA
    // 3129–3144 and EoxO6hOlK6iPQ5Zk121ncw 11425–11440). Repeated drips do too.
    // A spray can land before tickAcid has removed a pool expiring this tick.
    if (this.floor.pools.some((pool) => pool.until > tick && sameTile(pool.tile, tile))) return;
    this.floor.pools.push({ tile: [...tile], until: tick + duration, drip: duration === dripPoolTicks });
  },
  // The acid under the player, and the drip's pools where he stands.
  tickAcid(context) {
    const floor = this.floor;
    // OBS: t3Evy97Q 3529, damage on removal even without a new drip.
    // AkqWPluA 3335, just one hit when a fresh pool replaces it.
    const active = floor.pools;
    floor.pools = active.filter((pool) => pool.until > context.tick);
    const player = context.world.getPlayer();
    if (!player.alive) return;
    const pool = active.find((each) => (each.until > context.tick || (each.drip && each.until === context.tick)) && sameTile(each.tile, player.position));
    if (pool) {
      const immune = serpentineHelms.has(player.equipment?.head);
      if (!immune && player.poisonState?.poisonVarp === 0) this.message(context, "You have been poisoned!");
      this.hurt("Acid", poolDamage, { hitsplatType: "poison", noBlockAnimation: true, ...(immune ? {} : { applyPoison: poolPoison }) });
      // WIKI (Perfect Olm): damage "from the same acid pool back to back" is a failure.
      if (floor.lastAcid && floor.lastAcid.pool === pool && floor.lastAcid.tick === context.tick - 1) floor.acidBackToBack = true;
      floor.lastAcid = { pool, tick: context.tick };
    }
    // OBS: Zk121ncw 11195 left [30,52] as its pool expired. Drip did
    // not replace it. Only deposit on tiles entered, including the middle
    // of a run (fR7ONEKA 2439), or under a stationary player.
    if (context.tick >= floor.dripStart && context.tick < floor.dripUntil) {
      const path = player.movementPath;
      if (path?.length && sameTile(path.at(-1), player.position)) {
        for (let i = 0; i < path.length - 1; i++) this.addPool(path[i], context.tick);
      }
      this.addPool(player.position, context.tick);
    }
  },
  flameWall(context) {
    const player = context.world.getPlayer();
    // OBS: the rows either side of the targeted player's as the Olm acts, across the floor (4 of 4 solo; in two-player
    // raids, about the teammate it took).
    // WIKI: it "requires a certain amount of space to deploy", failing otherwise: on the floor's first or last row, one
    // wall would be off it, and nothing comes.
    const y = player.position[1];
    if (!onFloor(player.position) || y - 1 < floorY[0] || y + 1 > floorY[1]) return false;
    const rows = [y - 1, y + 1];
    // Inferred from 55 walls and 22 head animations without projectiles:
    // both rows must be in sight and clear across the floor. OBS: Outside
    // EoxO6hOlK6iPQ5Zk121ncw 12321, row 51 would cross the blocked corner.
    for (const row of rows) {
      if (!this.sees(this.facing, [player.position[0], row])) return false;
      for (let x = floorX[0]; x <= floorX[1]; x++) {
        if (!isArenaFootprintWalkable([x, row], 1)) return false;
      }
    }
    const mouth = this.mouth(this.facing);
    const far = this.side === "west" ? floorX[1] : floorX[0];
    const shots = rows.map((row) => thrown(spotAnims.flameWall, mouth, this.mouthHeight(), [far, row], 60));
    const direction = this.side === "west" ? -1 : 1;
    // OBS: both rows spread simultaneously from cycle 60 to 90, at floor height.
    for (const row of rows) {
      flameSlopes.forEach((slope, i) => shots.push({
        spotAnimId: spotAnims.flameSpread, sourcePosition: [far + 0.5, row + 0.5],
        target: { kind: "tile", position: [far + direction * (i + 1), row] },
        startDelayCycles: 60, endDelayCycles: 90, slope, startOffset: 0, startHeight: 0, endHeight: 0,
      }));
    }
    this.animate(context, [], [], shots);
    const wallFireTicks = this.stanceTicks() + 1;
    const wallBurnTicks = wallFireTicks + wallFireDuration;
    const wall = { rows, middle: y, flamesAt: context.tick + wallFlameTicks, firesAt: context.tick + wallFireTicks, until: context.tick + wallBurnTicks };
    this.floor.wall = wall;
    // OBS: check once as the flames land. In bjNXGuNOT-6ao4RxdC03KQ the
    // player stood on the row at 3092 and 3093 but took only one hit at 3094.
    const leap = (ctx) => {
      const you = ctx.world.getPlayer();
      if (!you.alive || !rows.includes(you.position[1]) || !onFloor(you.position)) return;
      // inferred: with no tile beyond the wall to land on (the floor's edge), he leaps the other way, between the walls.
      const away = you.position[1] > y ? 1 : -1;
      const out = [[you.position[0], you.position[1] + away], [you.position[0], y]].find((tile) => isArenaFootprintWalkable(tile, 1));
      // OBS: MBd3Q6gA 2675, uuHn1a_w 5473 and QsO0PodA 5131.
      // Scorch now, displace next tick only if still on the flame row.
      const life = this.deaths;
      if (out) this.later(1, (next) => {
        const player = next.world.getPlayer();
        if (this.floor.wall === wall && this.deaths === life && player.alive && rows.includes(player.position[1])) {
          this.movePlayer(next, out, { allowNextInput: true });
        }
      });
      this.message(ctx, "You leap away from the flame, getting slightly scorched in the process.");
      this.hurt("Flame wall", wallLeapDamage);
    };
    this.later(wallFlameTicks, (ctx) => {
      // OBS: bjNXGuNOT-6ao4RxdC03KQ, tick 3342. Flames clear the acid
      // on their rows as they land, before this tick's pool damage.
      if (this.floor.wall !== wall) return;
      this.floor.pools = this.floor.pools.filter((pool) => !rows.includes(pool.tile[1]));
      leap(ctx);
      this.updateArena();
    });
    this.later(wallFireTicks, (ctx) => {
      if (this.floor.wall !== wall) return;
      for (const row of rows) for (let x = floorX[0]; x <= floorX[1]; x++) this.spawnFire(ctx, [x, row]);
      this.updateArena();
    });
    this.later(wallBurnTicks, (ctx) => {
      if (this.floor.wall !== wall) return;
      const you = ctx.world.getPlayer();
      if (you.alive && you.position[1] === y && onFloor(you.position)) {
        this.message(ctx, "You are scorched by the imbued flames.");
        this.hurt("Flame wall", wallDamage);
      }
      this.clearWall(ctx);
    });
  },
  clearWall(context) {
    for (const id of this.floor.fires) if (context.world.getNpc(id)) context.despawnNpc(id);
    this.floor.fires = [];
    this.floor.wall = null;
    this.updateArena();
  },
  // A fire put out: its tile opens. OBS: the fires are NPCs with "Douse".
  douse(fire) {
    this.floor.fires = this.floor.fires.filter((id) => id !== fire.id);
    this.updateArena();
  },
  isDousing(attack) {
    return water.test(attack?.spellId ?? "");
  },
  blockedTiles() {
    // The barrier is solid: he goes through only by clicking it (encounter.js, moveDisplacedPlayer).
    const blocked = new Set();
    for (let x = barrier.x[0]; x <= barrier.x[1]; x++) blocked.add(key([x, barrier.row]));
    const world = this.world;
    for (const id of this.floor.fires) {
      const fire = world?.getNpc(id);
      if (fire?.alive) blocked.add(key(fire.position));
    }
    // The flame wall's rows from as its flames land until its fires are there (then each fire holds its own tile, and
    // one doused opens).
    const wall = this.floor.wall;
    if (wall && this.now >= wall.flamesAt && this.now < wall.firesAt) {
      for (const row of wall.rows) for (let x = floorX[0]; x <= floorX[1]; x++) blocked.add(key([x, row]));
    }
    return blocked;
  },
  deepBurn(context, landTicks) {
    const life = this.deaths; // thrown at this life of his: nothing if he has died since
    this.later(landTicks, (ctx) => {
      if (!ctx.world.getPlayer().alive || this.deaths !== life) return;
      this.message(ctx, "The Great Olm infects you with a burning overwhelming power.");
      this.floor.burn = { next: ctx.tick, left: burnCount };
      this.tickBurn(ctx);
    });
  },
  tickBurn(context) {
    const burn = this.floor.burn;
    if (!burn || context.tick < burn.next) return;
    const player = context.world.getPlayer();
    if (!player.alive) {
      this.floor.burn = null;
      return;
    }
    this.say(context, "Burn with me!");
    this.animate(context, [], [onActor(spotAnims.burning, player)]);
    // OBS: the hit a tick after the shout, an ordinary hitsplat.
    const life = this.deaths; // a death in between ends the burn with its hit
    this.later(1, () => this.deaths === life && this.hurt("Deep Burn", burnDamage, { noBlockAnimation: true }), { duringCollapse: true });
    this.pendingDrain = burnDrain;
    burn.left--;
    burn.next = context.tick + burnEvery;
    if (burn.left <= 0) {
      this.floor.burn = null;
      this.message(context, "You feel the deep burning inside dissipate.");
    }
  },
  lifeSiphon(context) {
    const mouth = this.mouth(this.facing);
    const tiles = this.facingBands().map(y => this.randomFloorTile({ x: floorX, y }));
    this.message(context, "The Great Olm prepares to absorb energy from anyone unprotected...");
    // OBS: 26 of 26 pools appear as their own projectile lands, 46 cycles plus 10 per tile.
    const shots = tiles.map((tile) => thrown(spotAnims.siphon, mouth, this.mouthHeight(), tile, 46 + 10 * chebyshev(mouth, tile)));
    const pools = tiles.map((tile, i) => onTile(spotAnims.siphonPool, tile, shots[i].endDelayCycles));
    this.animate(context, [], pools, shots);
    this.floor.siphon = { tiles, at: context.tick + siphonTicks };
    this.later(siphonTicks, (ctx) => {
      this.floor.siphon = null;
      const you = ctx.world.getPlayer();
      if (!you.alive || !this.inRoom || tiles.some((tile) => sameTile(tile, you.position))) return;
      this.message(ctx, "Your health is sapped!");
      const damage = siphonDamage(you.vitals.hp);
      this.hurt("Life Siphon", damage);
      this.healHead(ctx, damage * siphonHealMultiplier);
    });
  },
  // Roof crystals fall during the transition and final stand.
  dropCrystal(context, tile) {
    // OBS (348 of 350): from 1,000 high over a tile beside its own, 120 cycles, as its shadow appears.
    // Drawn from the seed, tick and tile (several fall in one tick), as fallingCrystals does: a cosmetic choice that
    // takes no combat roll.
    const offset = crystalOffsets[hashInteger(this.seed ^ hashInteger(context.tick * 4096 + tile[0] * 64 + tile[1])) % crystalOffsets.length];
    const falling = fallingShot(spotAnims.bomb, tile, 120, offset);
    this.animate(context, [], [onTile(spotAnims.crystalShadow, tile)], [falling]);
    // OBS: 3,258 impacts after 3 ticks and 2,788 after 4 (Outside, 1357 to 1358).
    // Inferred from the preceding head stance, as for burst. Keep the recorded flight cycles.
    const shadowTicks = this.stanceTicks() + 1;
    this.floor.shadows.push({ tile, landsAt: context.tick + shadowTicks });
    this.later(shadowTicks, (ctx) => {
      this.floor.shadows = this.floor.shadows.filter((shadow) => shadow.tile !== tile);
      this.animate(ctx, [], [onTile(spotAnims.crystalImpact, tile)]);
      // OBS: 47 post-kill impacts. Adjacent players at 7S_fBFiQ 9478
      // and 2w8tgpdA 3816 lost no HP. Infer visual-only on the tile too.
      if (this.phase === "dead") return;
      const you = ctx.world.getPlayer();
      if (!you.alive) return;
      const distance = chebyshev(you.position, tile);
      if (distance === 0) this.hurt("Falling crystal", fallingDirect);
      else if (distance === 1) this.hurt("Falling crystal", fallingBeside);
    }, { duringCollapse: true });
  },
  // OBS: all 1,485 single shots in Outside targeted a player's tile before
  // movement, including the doorway (bjNXGuNOT-6ao4RxdC03KQ tick 3384).
  rainCrystals(context, headBeat) {
    const offset = Math.abs(context.tick - headBeat) % 4;
    if (offset === 0) {
      const player = context.world.getPlayer();
      const target = player.alive && (onFloor(player.position) || inDoorway(player.position));
      this.dropCrystal(context, target ? [...player.position] : this.randomFloorTile());
    } else if (offset === 2) {
      // OBS: the bands overlap, but no two crystals share a tile.
      const taken = new Set();
      for (let guard = 0; taken.size < 3 && guard < 64; guard++) {
        const tile = this.randomFloorTile({ x: floorX, y: roofRows[taken.size] });
        if (taken.has(key(tile))) continue;
        taken.add(key(tile));
        this.dropCrystal(context, tile);
      }
    }
  },
};

