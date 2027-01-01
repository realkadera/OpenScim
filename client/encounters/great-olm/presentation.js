// What draws the Great Olm: the default scene on its chamber's map square, and
// the Olm as the game draws it, as locs in the wall's sockets with their
// sequences (the NPCs the player clicks have a placeholder model), with what
// its powers leave on the floor: acid, crystal bombs, the crystal burst's
// crystals and the flame wall's flames. All from the encounter's snapshot;
// the ids are the game cache's (ids.js).
import { buildScene } from "../shared/buildScene.js";
import { greatOlmKind, greatOlmMapSquare, inView } from "./encounter.js";
import { npcTypeIds, locIds, locSeqIds, spotAnims, sides, floorX, floorY, roomEntryY, barrier } from "./ids.js";
import { greatOlmAudio } from "./audio.js";

const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
const loc = (id, locId, [x, y], { rotation = 0, seqId = -1, start, decal = false, menu } = {}) => ({
  id,
  meshId: `${id}-${locId}`,
  materialId: "osrs-npc",
  modelMatrix: identity,
  lifecycle: { kind: "sync" },
  classification: decal ? "groundDecal" : "sceneMesh",
  data: { kind: "loc", locId, modelType: 10, rotation, localX: x, localY: y, level: 0, seqId, ...(start === undefined ? {} : { animationStartTick: start }), ...(menu ? { menu } : {}) },
});
const partLocs = {
  head: { socket: locIds.headSocket, rising: locIds.headRising, active: locIds.head },
  leftClaw: { socket: locIds.leftSocket, rising: locIds.leftRising, active: locIds.leftClaw },
  rightClaw: { socket: locIds.rightSocket, rising: locIds.rightRising, active: locIds.rightClaw },
};
// The map's sockets are not drawn (renderConfig.locRender): each wall's are drawn here, a socket where no part of the
// Olm is up, the part in its place where one is, as the game swaps them (OBS: 29885 gone and 29884 there as the left
// claw rises). Both on one tile, they would flicker through each other.
const socketLocIds = [locIds.headSocket, locIds.leftSocket, locIds.rightSocket];
// The barrier too is drawn here, with its cache name and options ("Pass"), so that it is clicked: the map's own objects
// have no menu. A click on it is a click on its tile (encounter.js, moveDisplacedPlayer). CACHE: it turns, 7503.
const barrierLoc = loc("great-olm-barrier", barrier.locId, [barrier.x[0], barrier.row], { rotation: 2, seqId: 7503, start: 0, menu: true });
const olmObjects = () => ({
  consumeEvents() {},
  update({ state }) {
    const olm = state.encounter?.state;
    const drawn = [barrierLoc];
    for (const [sideName, side] of Object.entries(sides)) {
      for (const name of Object.keys(partLocs)) {
        const look = olm?.side === sideName ? olm.looks?.[name] : null;
        if (look && look.stage !== "socket") {
          drawn.push(loc(`great-olm-${name}`, partLocs[name][look.stage], side.sockets[name], { rotation: side.rotation, seqId: look.seqId, start: look.start }));
        } else {
          drawn.push(loc(`great-olm-socket-${sideName}-${name}`, partLocs[name].socket, side.sockets[name], { rotation: side.rotation }));
        }
      }
    }
    if (!olm) return drawn;
    const tick = state.tick ?? 0;
    for (const [x, y] of olm.pools ?? []) drawn.push(loc(`great-olm-acid-${x}-${y}`, locIds.acidPool, [x, y], { rotation: (x * 7 + y) % 4, decal: true }));
    for (const { tile: [x, y] } of olm.bombs ?? []) drawn.push(loc(`great-olm-bomb-${x}-${y}`, locIds.crystalBomb, [x, y]));
    for (const { tile: [x, y], large } of olm.crystals ?? []) {
      drawn.push(loc(`great-olm-crystals-${x}-${y}`, large ? locIds.largeCrystals : locIds.smallCrystals, [x, y]));
    }
    const wall = olm.wall;
    if (wall && tick >= wall.flamesAt) {
      for (const row of wall.rows) for (let x = floorX[0]; x <= floorX[1]; x++) drawn.push(loc(`great-olm-flame-${x}-${row}`, locIds.flame, [x, row]));
    }
    return drawn;
  },
});

const renderConfig = {
  terrainMapSquare: greatOlmMapSquare,
  // The whole map square's scenery, not only what is near the walkable area: the walls, the sockets and the floor's
  // rubble all round (CACHE: 22652 to 22655 and 30036 to 30045, which the recordings show over the whole floor).
  locRender: { bounds: null, excludedLocIds: [...socketLocIds, barrier.locId] },
  createSceneObjectController: olmObjects,
  spotAnimIds: [...new Set(Object.values(spotAnims))],
  preloadNpcTypes: [
    { npcTypeId: npcTypeIds.head, attackClips: {} },
    { npcTypeId: npcTypeIds.leftClaw, attackClips: {} },
    { npcTypeId: npcTypeIds.rightClaw, attackClips: {} },
    { npcTypeId: npcTypeIds.fire, idleSeqId: locSeqIds.fire, attackClips: {} },
  ],
};

// Build the visible floor once per wall and facing. Keep user markers on top.
const bands = new Map();
export function visionMarkers(input) {
  const view = input.simulationState;
  const state = view?.encounter?.state;
  if (!view?.mechanicsConfig?.greatOlmVision || state?.phase !== "active") return input;
  const key = state.side + state.facing;
  if (!bands.has(key)) {
    const tiles = [];
    for (let y = floorY[0]; y <= floorY[1]; y++) {
      if (!inView(state.side, state.facing, y)) continue;
      for (let x = floorX[0]; x <= floorX[1]; x++) tiles.push({ x, y, color: "#EF984B", opacity: 0.28 });
    }
    bands.set(key, tiles);
  }
  const own = input.options?.showTileMarkers ? input.tileMarkers ?? [] : [];
  return { ...input, options: { ...input.options, showTileMarkers: true }, tileMarkers: [...bands.get(key), ...own] };
}

const specialNames = { crystalBurst: "Burst", lightning: "Lightning", teleport: "Portal", healingHand: "Healing hand" };
export function cycleText(view) {
  const state = view?.encounter?.state;
  if (!view?.mechanicsConfig?.greatOlmCycle || state?.phase !== "active" || !state.cycle) return "";
  if (view.playerPosition[1] < roomEntryY) return "";
  const { step, special, catchUp, last, autos, powers } = state.cycle;
  const next = [];
  if (step === "S" || catchUp) {
    if (autos) next.push(catchUp ? "Catch-up" : "Attack");
    else next.push(powers ? "Power roll" : "Dry run");
  }
  if (step === "X" && special && !state.clenched) next.push(specialNames[special]);
  const seen = inView(state.side, state.facing, view.playerPosition[1]);
  const lines = [
    (next.join(" + ") || "Scan") + " in " + (state.nextStepAt - view.currentTick) + "t",
    seen ? "In sight" : "Out of sight",
  ];
  if (last?.missed) lines.push(catchUp && !autos ? "Turn, catch-up beat" : catchUp ? "Turn, shot queued" : "Turn, no shot owed");
  else if (last?.held) lines.push("Claw cycle held");
  else if (last?.facing && last.facing !== state.facing) lines.push("Turn while in sight");
  else if (last?.catchUp) lines.push("Catch-up resolved");
  return lines.join("\n");
}

export const presentation = (BaseScene) => ({
  kind: greatOlmKind,
  renderConfig,
  sceneBuilder(context) {
    class OlmScene extends BaseScene {
      build(input, ...rest) {
        const text = cycleText(input.simulationState);
        if (!text) {
          this.olmPanel?.remove();
          this.olmPanel = null;
        } else if (typeof document !== "undefined") {
          if (!this.olmPanel) {
            this.olmPanel = document.createElement("div");
            this.olmPanel.className = "olm-cycle";
            this.olmPanel.style.cssText = "position:fixed;top:18%;left:12px;pointer-events:none;z-index:5;white-space:pre; background:#151713df;color:#ffe6ad;border-left:3px solid #ef984b;padding:7px 10px;font:600 14px/1.45 system-ui;font-variant-numeric:tabular-nums";
            document.body.append(this.olmPanel);
          }
          if (this.olmPanel.textContent !== text) this.olmPanel.textContent = text;
        }
        return super.build(visionMarkers(input), ...rest);
      }
      dispose(...rest) {
        this.olmPanel?.remove();
        this.olmPanel = null;
        return super.dispose?.(...rest);
      }
    }
    return buildScene(OlmScene, renderConfig, context);
  },
  audio: greatOlmAudio,
  // The player comes in from the south: the camera looks north, up the chamber, both walls in sight.
  defaultCamera: { yaw: 0, pitch: -58, zoom: 300 },
  presentation: {
    title: "Great Olm",
    tagline: "Chambers of Xeric",
    blurb: "Solo, three phases: orbs and spheres, crystal bursts, lightning and portals, falling crystals, acid and the flame wall.",
    wikiUrl: "https://oldschool.runescape.wiki/w/Great_Olm",
  },
});
