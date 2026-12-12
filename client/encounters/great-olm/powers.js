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
import { hashInteger } from "../../engine/random.js";
import { isArenaFootprintWalkable } from "../shared/npcMovement.js";
import { buildActorVisualTarget } from "../shared/npcHelpers.js";
import { olmSoundIds } from "./audio.js";
import { spotAnims, floorX, floorY, sameTile, chebyshev, onFloor, barrier } from "./ids.js";

// --- the claw's specials ---------------------------------------------------------
const burstGrowTicks = 4; // OBS (6 of 6): the crystals grow 4 ticks after they are planted
const burstDamage = [10, 40]; // inferred: one hit not cut short by the player's hitpoints, 32; WIKI "heavy damage"
const lightningBolts = { normal: 4, final: 5 }; // OBS: 4 bolts in the first two phases (6 of 6), 5 in the last (4 of 5)
const lightningDamage = [5, 15]; // OBS: 11, 11, 15, 15 and 5 (5 strikes; the 5 at 79 hitpoints, so not cut short); WIKI "moderate damage"
const lightningBindTicks = 6; // OBS: a player struck stood 6 ticks (2794 to 2800)
const lightningPrayerTicks = 6; // inferred: as the bind; WIKI "can't use protection prayers"
const teleportTicks = 8; // OBS (12 of 12): the portal marked 2, 4, 6 ticks on, the player taken on the 8th
// WIKI (Strategies): "5 if adjacent, 10 if two tiles away", 50 at most. OBS (11 portals, both parts): exactly 5 a tile
// of the way it takes him (5, 10, 10, 15, 25, 45 at 1 to 9 tiles); the 5 lower hits were his last hitpoints.
const teleportPerTile = 5;
const teleportMax = 50;
// OBS: the portals' tiles, x 28 to 37 and y 37 to 51 (16 of 16); the bombs', the floor's middle, x 29 to 35 and y 37 to
// 50 (21 of 21). The acid spray's pools are anywhere on the floor (85).
const portalArea = { x: [28, 37], y: [37, 51] };
const portalReach = 10; // WIKI (Strategies): a random tile up to ten tiles from the player; OBS 15 of 16
const bombArea = { x: [29, 35], y: [37, 50] };
// --- the powers --------------------------------------------------------------------
const fallingCrystalCount = 11; // OBS (9 of 11 cries; WIKI 11)
const fallingCrystalEvery = 2; // OBS: one every 2 ticks, from 2 ticks after the cry
const fallingCrystalDamage = [10, 20]; // OBS: 10 to 20 on the tile (25 hits); WIKI "up to 15-20"
const bombCount = 2; // OBS (7 of 7); WIKI two for small teams
const bombFuseTicks = 8; // OBS (7 of 7): it explodes 8 ticks after it lands
const bombDamagePerTile = 15; // OBS: 30 two tiles off, 45 one off; nothing 4 or more off. WIKI "+15 per tile closer"
const bombReach = 4;
const sprayPools = [7, 9]; // OBS: 7 to 9 pools (11 sprays)
const poolTicks = 15; // OBS: 193 of 275 pools lasted 15 ticks (most of the rest went with the phase)
const poolDamage = [3, 6]; // OBS: 105 hits of 3 to 6, in the poison hitsplat; WIKI 3-6
// WIKI: a pool poisons, "starting at 2". OBS (four team raids of 30 November and 2 December 2026): every pool's hit
// on a player not yet poisoned came with "You have been poisoned!" (7 of 7), then 2, 2, 2, 2, 2, 1, 1, 1, 1, 1 every 30
// ticks: a severity of 10. A pool's hit on a poisoned player sets it back to 10 (the hits of 2 go on). The solo recorder, in a
// Tanzanite helm, was never poisoned in 105 pool hits: a serpentine helm keeps it off (WIKI), which the engine does
// not know of itself.
const poolPoison = 10;
const serpentineHelms = new Set([12931, 13197, 13199]); // Serpentine, Tanzanite and Magma helms
const dripTicks = 22; // OBS: a pool under the player each tick for 22 ticks (10 drips)
const wallFlameTicks = 2; // OBS (4 of 4): the flames 2 ticks after the throw
const wallFireTicks = 4; // and the fires that block and can be doused, 4
const wallBurnTicks = 11; // OBS (4 of 4): gone 11 ticks after, burning a player still inside
const wallDamage = [42, 65]; // OBS: 64, 45, 42 and 65 (none cut short by the hitpoints left; five raids); WIKI 50-65
const wallLeapDamage = [7, 10]; // WIKI: a player on a wall's tile leaps out. OBS: 8, the tick after the throw, and 7
const wallLeapTicks = 1;
const burnCount = 6; // OBS (7 of 7) and WIKI: six burns
const burnEvery = 8; // OBS: a burn every 8 ticks
const burnDamage = 5; // OBS, WIKI
const burnDrain = 2; // OBS: Attack, Strength, Defence, Ranged and Magic, 2 each burn; WIKI "by 2"
const siphonTicks = 8; // OBS (1): "Your health is sapped!" 8 ticks after the pools
const siphonDamage = [10, 21]; // OBS: 21 and 10 (at 46 hitpoints, so not cut short); WIKI "moderate damage"
const siphonHealMultiplier = 5; // OBS: 21 taken, 105 healed; WIKI 5x
const shadowTicks = 4; // OBS: a crystal lands 4 ticks after its shadow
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
const onTile = (spotAnimId, position, delayCycles = 0, height = 0) => ({ spotAnimId, target: { kind: "tile", position: [...position] }, height, delayCycles, onGround: true });
const onActor = (spotAnimId, actor, delayCycles = 0, height = 92) => ({ spotAnimId, target: buildActorVisualTarget(actor), height, delayCycles });
// OBS: what the head throws at a tile: from its mouth to the floor, 32 cycles on, slope 5, 10 cycles a tile.
const thrown = (spotAnimId, from, startHeight, to, end) => ({
  spotAnimId, sourcePosition: [from[0] + 0.5, from[1] + 0.5], target: { kind: "tile", position: [...to] },
  startDelayCycles: 32, endDelayCycles: end, slope: 5, startOffset: 0, startHeight, endHeight: 0,
});

export const powers = {
  newFloor() {
    return {
      pools: [], // { tile, until }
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
    return [31, 43];
  },

  // --- the left claw's specials ----------------------------------------------------
  crystalBurst(context) {
    const tile = [...context.world.getPlayer().position];
    // inferred: planted in the floor only, not in the barrier's row (34) a player may stand in.
    if (!onFloor(tile)) return;
    const crystal = { tile, large: false };
    this.floor.crystals.push(crystal);
    this.later(burstGrowTicks, (ctx) => {
      crystal.large = true;
      const player = ctx.world.getPlayer();
      if (player.alive && sameTile(player.position, tile)) {
        this.message(ctx, "The crystal beneath your feet grows rapidly and shunts you to the side.");
        const to = this.shuntTile(tile);
        if (to) this.movePlayer(ctx, to);
        this.hurt("Crystal burst", burstDamage);
      }
      this.later(1, (next) => {
        this.animate(next, [], [onTile(spotAnims.burst, tile)]);
        this.floor.crystals = this.floor.crystals.filter((entry) => entry !== crystal);
      });
    });
  },
  // OBS: shunted a tile off, diagonally (2 of 3) or straight; inferred: towards the room's middle where it can.
  shuntTile([x, y]) {
    const towards = [Math.sign(32.5 - x), Math.sign(43 - y)];
    const tries = [[towards[0], towards[1]], [towards[0], 0], [0, towards[1]], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of tries) {
      const tile = [x + dx, y + dy];
      if ((dx || dy) && onFloor(tile) && isArenaFootprintWalkable(tile, 1)) return tile;
    }
    return null;
  },
  // OBS: each bolt runs down a column of the floor from one end to the other, a tile a tick. The doorway's columns
  // run on into its row (34: as many bolts there as on row 35, in each of x 31 to 34, four recordings), and the last
  // column stops a row short (no bolt on 37, 52 in 10 of that column's).
  boltRows(x) {
    return [x >= barrier.x[0] && x <= barrier.x[1] ? floorY[0] - 1 : floorY[0], x === floorX[1] ? floorY[1] - 1 : floorY[1]];
  },
  lightning(context) {
    const count = this.phaseIndex === 2 ? lightningBolts.final : lightningBolts.normal;
    const columns = [];
    for (let x = floorX[0]; x <= floorX[1]; x++) columns.push(x);
    for (let i = 0; i < count && columns.length; i++) {
      const x = columns.splice(Math.floor(this.random() * columns.length), 1)[0];
      const north = this.random() < 0.5;
      const rows = this.boltRows(x);
      this.floor.bolts.push({ x, y: north ? rows[1] : rows[0], dy: north ? -1 : 1, rows, struck: false, bornAt: context.tick });
    }
    // OBS: the bolts' first tiles on the claw's own tick (2789, its sequence and the bolts together); a tile a tick
    // from there, each judged as it comes: the first tile here, the rest in tickBolts.
    this.strikeBolts(context, this.floor.bolts.filter((bolt) => bolt.bornAt === context.tick));
  },
  tickBolts(context) {
    // A bolt thrown this tick has had its first tile already.
    this.strikeBolts(context, this.floor.bolts.filter((bolt) => bolt.bornAt !== context.tick));
  },
  strikeBolts(context, bolts) {
    if (bolts.length === 0) return;
    const player = context.world.getPlayer();
    const graphics = [];
    let struck = false;
    for (const bolt of bolts) {
      graphics.push(onTile(spotAnims.lightning, [bolt.x, bolt.y]));
      if (player.alive && sameTile(player.position, [bolt.x, bolt.y])) struck = true;
      bolt.y += bolt.dy;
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
  // The healing hand (last phase): the claw's damage heals it until its next special.
  // OBS: 13 heals, each between a 7357 and the claw's next special.
  healingHand() {
    this.floor.healingHand = true;
  },

  // --- the powers ------------------------------------------------------------------------
  fallingCrystals(context) {
    this.message(context, "The Great Olm sounds a cry...");
    this.sound(context, olmSoundIds.cry, 12);
    this.message(context, "The Great Olm has chosen you as its target - watch out!");
    const life = this.deaths;
    for (let i = 1; i <= fallingCrystalCount; i++) {
      this.later(i * fallingCrystalEvery, (ctx) => {
        const you = ctx.world.getPlayer();
        if (!you.alive || this.phase !== "active" || !this.inRoom || this.deaths !== life) return;
        // OBS: aimed at the player's tile, landing 60 cycles on. Infer the direction from the seed and tick
        // so that this cosmetic choice never consumes a combat roll.
        const tile = [...you.position];
        const offset = crystalOffsets[hashInteger(this.seed ^ ctx.tick) % crystalOffsets.length];
        this.animate(ctx, [], [], [fallingShot(spotAnims.fallingCrystal, tile, 60, offset)]);
        this.later(2, (landed) => {
          this.animate(landed, [], [onTile(spotAnims.fallingCrystalImpact, tile)]);
          if (sameTile(landed.world.getPlayer().position, tile)) {
            this.message(landed, "The falling crystal shatters into you.");
            this.hurt("Falling crystal", fallingCrystalDamage);
          }
        });
      });
    }
  },
  // OBS (four recordings): what the head throws leaves its mouth as it faces, 2 rows to that side, as its orbs do
  // (bombs 59 of 59, acid 351 of 351, the flame wall 30 of 30, Life Siphon 10 of 10).
  crystalBombs(context) {
    const mouth = this.mouth(this.facing);
    for (let i = 0; i < bombCount; i++) {
      const tile = this.randomFloorTile(bombArea);
      const end = 32 + 14 + 10 * chebyshev(mouth, tile);
      this.animate(context, [], [], [thrown(spotAnims.bomb, mouth, this.mouthHeight(), tile, end)]);
      const bomb = { tile, landsAt: context.tick + Math.ceil(end / 30), explodesAt: context.tick + Math.ceil(end / 30) + bombFuseTicks };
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
    const taken = new Set();
    const projectiles = [];
    for (let i = 0; i < count; i++) {
      const tile = this.randomFloorTile();
      if (taken.has(key(tile))) continue;
      taken.add(key(tile));
      // OBS: 10 cycles a tile from 46, as the bombs; the pool is down as it lands.
      const end = 32 + 14 + 10 * chebyshev(mouth, tile);
      projectiles.push(thrown(spotAnims.acid, mouth, this.mouthHeight(), tile, end));
      this.later(Math.ceil(end / 30), (ctx) => this.addPool(tile, ctx.tick));
    }
    this.animate(context, [], [], projectiles);
  },
  acidDrip(context, landTicks) {
    this.message(context, "The Great Olm has smothered you in acid. It starts to drip off slowly.");
    const life = this.deaths; // thrown at this life of his: nothing if he has died since
    this.later(landTicks, (ctx) => {
      if (this.deaths !== life) return;
      this.floor.dripUntil = ctx.tick + dripTicks;
    });
  },
  addPool(tile, tick) {
    // OBS: the 307 pools recorded are all on the floor (rows 35 to 52); inferred: none in the barrier's row or past it.
    if (!onFloor(tile)) return;
    const existing = this.floor.pools.find((pool) => sameTile(pool.tile, tile));
    if (existing) existing.until = tick + poolTicks;
    else this.floor.pools.push({ tile: [...tile], until: tick + poolTicks });
  },
  // The acid under the player, and the drip's pools where he stands.
  tickAcid(context) {
    const floor = this.floor;
    floor.pools = floor.pools.filter((pool) => pool.until > context.tick);
    const player = context.world.getPlayer();
    if (!player.alive) return;
    const pool = floor.pools.find((each) => sameTile(each.tile, player.position));
    if (pool) {
      const immune = serpentineHelms.has(player.equipment?.head);
      if (!immune && player.poisonState?.poisonVarp === 0) this.message(context, "You have been poisoned!");
      this.hurt("Acid", poolDamage, { hitsplatType: "poison", noBlockAnimation: true, ...(immune ? {} : { applyPoison: poolPoison }) });
      // WIKI (Perfect Olm): damage "from the same acid pool back to back" is a failure.
      if (floor.lastAcid && floor.lastAcid.pool === pool && floor.lastAcid.tick === context.tick - 1) floor.acidBackToBack = true;
      floor.lastAcid = { pool, tick: context.tick };
    }
    // OBS: a pool on every tile the player was on: those of his last step (both of a run) and the one he stands on.
    if (context.tick < floor.dripUntil) {
      let [x, y] = player.previousPosition ?? player.position;
      const [toX, toY] = player.position;
      this.addPool([x, y], context.tick);
      for (let guard = 0; guard < 4 && (x !== toX || y !== toY); guard++) {
        x += Math.sign(toX - x);
        y += Math.sign(toY - y);
        this.addPool([x, y], context.tick);
      }
    }
  },
  flameWall(context) {
    const player = context.world.getPlayer();
    // OBS: the rows either side of the targeted player's as the Olm acts, across the floor (4 of 4 solo; in two-player
    // raids, about the teammate it took).
    // WIKI: it "requires a certain amount of space to deploy", failing otherwise: on the floor's first or last row, one
    // wall would be off it, and nothing comes.
    const y = player.position[1];
    if (!onFloor(player.position) || y - 1 < floorY[0] || y + 1 > floorY[1]) return;
    const rows = [y - 1, y + 1];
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
    const wall = { rows, middle: y, flamesAt: context.tick + wallFlameTicks, firesAt: context.tick + wallFireTicks, until: context.tick + wallBurnTicks };
    this.floor.wall = wall;
    // WIKI: a player on a wall's tile leaps out of it, away from the trap, burnt. OBS (1 of 1): on the tick after the
    // throw ("You leap away from the flame, getting slightly scorched in the process.", 8). Again as the flames land,
    // for one who stepped onto a wall's row after it; from then on the rows hold (the flames, then their fires), and a
    // player still between them is trapped.
    const leap = (ctx) => {
      if (this.floor.wall !== wall) return;
      const you = ctx.world.getPlayer();
      if (!you.alive || !rows.includes(you.position[1]) || !onFloor(you.position)) return;
      // inferred: with no tile beyond the wall to land on (the floor's edge), he leaps the other way, between the walls.
      const away = you.position[1] > y ? 1 : -1;
      const out = [[you.position[0], you.position[1] + away], [you.position[0], y]].find((tile) => isArenaFootprintWalkable(tile, 1));
      if (out) this.movePlayer(ctx, out);
      this.message(ctx, "You leap away from the flame, getting slightly scorched in the process.");
      this.hurt("Flame wall", wallLeapDamage);
    };
    this.later(wallLeapTicks, leap);
    this.later(wallFlameTicks, (ctx) => {
      leap(ctx);
      if (this.floor.wall === wall) this.updateArena();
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
    this.later(1, () => this.deaths === life && this.hurt("Deep Burn", burnDamage, { noBlockAnimation: true }));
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
    const tiles = [this.randomFloorTile(), this.randomFloorTile()];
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
      const damage = this.randomInt(siphonDamage);
      this.hurt("Life Siphon", damage);
      this.healHead(ctx, damage * siphonHealMultiplier);
    });
  },
  // A crystal falling from the roof: its shadow, then 4 ticks on the crystal. While the Olm sinks and in its final stand.
  dropCrystal(context, tile) {
    // OBS (348 of 350): from 1,000 high over a tile beside its own, 120 cycles, as its shadow appears.
    const offset = crystalOffsets[Math.floor(this.random() * crystalOffsets.length)];
    const falling = fallingShot(spotAnims.bomb, tile, 120, offset);
    this.animate(context, [], [onTile(spotAnims.crystalShadow, tile)], [falling]);
    this.floor.shadows.push({ tile, landsAt: context.tick + shadowTicks });
    this.later(shadowTicks, (ctx) => {
      this.floor.shadows = this.floor.shadows.filter((shadow) => shadow.tile !== tile);
      this.animate(ctx, [], [onTile(spotAnims.crystalImpact, tile)]);
      const you = ctx.world.getPlayer();
      if (!you.alive) return;
      const distance = chebyshev(you.position, tile);
      if (distance === 0) this.hurt("Falling crystal", fallingDirect);
      else if (distance === 1) this.hurt("Falling crystal", fallingBeside);
    });
  },
  // OBS: every other tick, one and three by turns (51 in 48 ticks of the final stand, 29 in 28 as it sank); one of
  // them now and then on the player's tile (7 of 51), inferred as a chance.
  rainCrystals(context, since) {
    const elapsed = context.tick - since;
    if (elapsed % 2 !== 0) return;
    const count = (elapsed / 2) % 2 === 0 ? 3 : 1;
    const player = context.world.getPlayer();
    for (let i = 0; i < count; i++) {
      const atPlayer = i === 0 && player.alive && onFloor(player.position) && this.random() < 0.15;
      this.dropCrystal(context, atPlayer ? [...player.position] : this.randomFloorTile());
    }
  },
};

