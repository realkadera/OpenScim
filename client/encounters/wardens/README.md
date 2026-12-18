# The Wardens

Open `/wardens/` for solo practice. Choose Phase 1 (the full fight),
Phase 2, Phase 3 or Last row in setup. The route setting breaks a tie at the obelisk and picks
the phase two opponent when jumping ahead. **Invocation presets** sets
the level and the room mechanics together. You can also edit them separately.

**Practice markers** and **Overhead hints** are independent and default
to off. The normal attack graphics and sounds still play. The setup
switch for last-row phantoms controls the attacking pair. The figure
behind the platform is scenery.

The Budget setup starts with a rune crossbow and diamond bolts (e).
Use the trident with mystic robes for magic shields and the tentacle
or dagger with a defender on the core. The Bow of Faerdhinen and
Shadow presets remain available.

1. Attack the obelisk. Intercept energy in the east trough to fight
   Elidinis next, or the west trough to fight Tumeken. Watch the floor
   and dodge the drones. Charged shots are unavoidable in solo play.
   Keep enough health for up to 45 from Elidinis and 30 from Tumeken.
2. Switch between magic and ranged for the shield. Avoid the pillar's
   beams and melee the exposed core. Save dagger specials for the core.
3. The other Warden restores. Move between the safe lanes, melee the
   siphons and watch for the two phantoms. During enrage, move south
   as the floor disappears and dodge the marked lightning.

## Raid supplies

All three solo presets carry the same raid supplies. The quantities are
practice choices, independent of the Helpful Spirit and supply invocations.
The three-tick shared potion delay and removal of empty containers are
inferred. Only the Wardens room enables these items. Smelling salts and
Liquid adrenaline display separate HUD timers while active. Reusing an
item updates its timer. Both timers follow the simulated effects in replays.

| Supply | Effect at level 99 |
| --- | --- |
| [Smelling salts](https://oldschool.runescape.wiki/w/Smelling_salts) | Crush for 125 in all five combat stats and 25% run energy. Repeats every 15 seconds for eight minutes. Eligible for automatic pre-pot. |
| [Liquid adrenaline](https://oldschool.runescape.wiki/w/Liquid_adrenaline) | Halves special costs for 150 seconds. A dagger special spends 12.5%. Use manually before a down. |
| [Nectar](https://oldschool.runescape.wiki/w/Nectar) | Heals 17 HP up to 116. Drains 5% of each current combat stat plus five, rounded down. |
| [Ambrosia](https://oldschool.runescape.wiki/w/Ambrosia) | Fills HP to 125, prayer to 123 and run energy to full. Cures venom and poison. |

## Fight breakdown

Expand **Fight breakdown** after a victory or death. The clock stops on
the decisive tick, excluding the ending animation. P1 includes waking,
P2 includes restoration, and P3 includes siphons. Enrage is shown separately.
Practice starts show only the time played. Each down shows the actual
core HP removed, the percentage of its maximum, and the delay from the
first hittable tick to the first damaging hit. A zero delay is on time.

The Energy Siphon section shows how many skulls you reversed in each
wave. For a clear, it shows ticks from landing to your final skull hit
and the HP reflected on arrival. A missed deadline shows whether the
shockwave hit you or you skipped it. An unfinished wave keeps its
current status. Reflected HP is separate from your own attack total.

Damage taken is grouped by mechanic and uses the engine's effective damage,
including damage with infinite health enabled. Only attacks with a prayer
check count toward misses. Chip damage through the correct prayer is still
damage. The victory total counts player hits across all phases, capped at
the HP remaining on each target.

The report shows the two solo task criteria. The Perfect Wardens practice
section shows missing settings, the number of avoidable damage events and
the first source and time. It excludes absorbed energy, solo charged shots
and residual damage on correctly protected attacks. This classification is
inferred. The team achievement stays locked in solo play.

The review shows the first three missed prayers, including zeroes, with
the prayer active on impact and the one needed. Damage on avoidable hits
is the HP lost on those hits. Some damage may still get through prayer.
Weapon idle time counts ticks that ended ready with a live target, including
movement and gear changes. Cooldowns, binds, skull waves, non-targetable
drills and transitions are excluded. The denominator is the target window
including attacks and cooldowns. Core DPS starts on the first damageable
tick and ends at closure, the killing hit or the end of a partial drill.
Several splats on the same tick contribute all their HP and one hit tick.

## Focused practice

Use **Start at** to begin at Phase 1, 2 or 3, or at the last row. A start
saved from an earlier version that is no longer offered begins Phase 1.
Ctrl+R retries with the selected setup. Clear a saved practice restart
point first if you want the original starting position. Only **Phase 1**
counts for room achievements.

Remaining core health at ejection selects the 21, 29 or 37 tick exposure
window. Individual hits of a dagger special transfer damage separately,
capped at the remaining HP. The two landing ticks precede each window.

Tumeken uses the arena's melee route search to reach a cardinal edge
of the player's tile without moving its five-by-five footprint through
the obelisk. The route and one-tile pursuit speed are inferred. The
scripted approach from the alcove still runs first.

## Last row practice

Choose **Last row** to begin at (32, 37) with nine walkable tiles and
the Warden at 25% health. The two drill settings apply only to this start.
Try Light lightning with phantoms off to practise movement, then turn
on the phantoms to add prayer switches and targeted impacts.

| Setting | Options |
| --- | --- |
| Lightning | Off, Light (3 tiles per burst), Normal (6), Heavy (8) |
| Phantoms | Off, Slow (every 8 ticks), Normal (every 5 ticks) |

These are practice presets. The available recordings end before the last row.
Each six-tick lightning burst marks three successive groups and strikes
each group three ticks after its warning. Lightning can hit you once per
burst. Other hazards resolve independently. A tile clear of lightning can
still be targeted by a phantom.

## Raid level and skull practice

The presets are an inferred progression for this room. They leave the
route, practice start, markers and supplies alone. Choosing a lower preset
also clears the higher preset's invocations. A manual edit clears the
selection whenever the settings no longer match a preset.

| Level | Floor slams | Other invocations |
| --- | --- | --- |
| 150 | Overclocked | None |
| 300 | Overclocked 2 | Ancient Haste, Acceleration, Penetration |
| 400 | Insanity | Same as 300 |
| 450 | Insanity | Same as 400 plus Stay Vigilant |
| 500 | Insanity | Same as 450 plus Aerial Assault |

Raid level defaults to 0. Pick 150, 300, 350, 400, 450, 500, 540 or 600
to scale the room. The total is independent of the practice toggles so
you can rehearse Insanity at any level. The engine scales defence rolls
without raising drainable Defence. The [Wiki DPS calculator](https://github.com/weirdgloop/osrs-dps-calc/blob/main/src/lib/scaling/TombsOfAmascut.ts)
gives the HP rounding rules and the slower core scaling. The standard
Tombs damage multiplier stops growing at raid level 375. Energy absorption
stays fixed and solo charged shots retain their individual caps.

Each [Energy Siphon](https://oldschool.runescape.wiki/w/Energy_Siphon)
threshold starts a skull wave. The Warden channels for two ticks before
launching the skulls. New phantoms join at launch. With practice markers enabled, numbering starts from the closer
end at launch. It stays fixed while you move. The tiles appear four
ticks before you can melee the skulls. Step off them
before they land to avoid displacement.
Melee every skull for reflected damage. Alternatively, stand on a blue
skip marker (26, 42) or (38, 42). Click two tiles toward the centre
as the skulls burst. Walking one tile or waiting a tick gets you hit.
A successful skip
avoids the hit but gives no reflected damage. The timeline marks the
outcome. Insanity preserves the next slam direction.

The practice routes use [solo markers](https://pastebin.com/UAe5QF0D),
[sidb's tiles](https://www.youtube.com/watch?v=e980Qf-I87E) and
[skip lanes](https://pastebin.com/Kr0t9emh). The skip cue and positions
come from the [solo guide description](https://www.youtube.com/watch?v=sNjEZ09ZRR4).
The [two-tick model](https://www.reddit.com/r/ironscape/comments/1my59ig/)
checks the centre first (x28–36), then the sides. These are player markers.
The exact NPC placements, timers, displacement direction, shockwave
geometry and damage per missed skull are inferred.

## Evidence

The local replay index (OBS) covers [clear one](https://outside.wiki/uim_evelyn/fight/cWzt-Ete93nYAkePYl1PvA),
[clear two](https://outside.wiki/uim_evelyn/fight/YHu-m-uO7KTxa6SzUn-2Rw)
and [clear three](https://outside.wiki/laie/fight/D_NXF4SgHCWCqT0aI_-2DQ).
All three follow obelisk 11751, shield 11753 and restored Warden 11762.
The restoration delay from the message is 15 ticks. Each clear has four
siphon groups. The cores appear three, three and two times respectively.
These are observations of individual clears, not a fixed number of downs.

The [OSRS Wiki strategy guide](https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens)
and [Core](https://oldschool.runescape.wiki/w/Core) inform the mechanics
and equipment. The [Wardens walkthrough](https://www.youtube.com/watch?v=83-tTv7tGd4)
and [Bowfa three-down guide](https://www.youtube.com/watch?v=sNjEZ09ZRR4)
provided chapter and description context only. No timings came from video.

The [Wiki DPS calculator](https://github.com/weirdgloop/osrs-dps-calc/blob/main/src/lib/PlayerVsNPCCalc.ts)
provides the shield formula and the second twisted bow accuracy multiplier.
For a uniform ranged or magic hit, subtract a third of the defence roll
from the attack roll. The lower damage bound scales from 15% to 40% of
the ordinary maximum over the first 42,000 points. The upper bound is
20 percentage points higher. Both bounds round down before the roll.
Gear and prayers are evaluated at launch. The Tombs equipment bonuses
apply throughout the encounter. The earth weakness comes from the monster table.

The [calculator's bolt rules](https://github.com/weirdgloop/osrs-dps-calc/blob/main/src/lib/dists/bolts.ts)
use the adjusted shield maximum for diamond and onyx bolts. Ruby bolts
retain their HP-based effect. The Dark bow special rolls both arrows
in the shield range and caps each at 48. These are calculator-based
rules. For standard spells the shield replaces the original minimum
along with the maximum. A protected hit or zero leaves the idle shield
timer running. The available recordings do not confirm proc frequencies.

The 13 recordings that reach this room (checked 18 December) hold one
crossbow with known bolts and no Dark bow. In
[UIM Evelyn's two raids](https://outside.wiki/uim_evelyn/fight/YHu-m-uO7KTxa6SzUn-2Rw)
(levels 370 and 355) an Armadyl crossbow with ruby bolts (e), Rigour and
Ranged 125 hit the shield 22 times for 19 to 29: 29 came as a maximum
hitsplat (type 55) three times and 19 twice. That is the shield range of
an ordinary maximum of 50 once a third of the raid-scaled defence roll
is taken off (38% to 58%). One shot at a drained Ranged level showed a
maximum of 25, which the same rule gives at the Ranged 114 of that tick. None of
her 29 shots in the room set off the ruby effect, so the effect on the
shield stays the calculator's. Other players' ammunition is not recorded.

## Phase one and two replay checks

In [UIM Evelyn's recording](https://outside.wiki/uim_evelyn/fight/cWzt-Ete93nYAkePYl1PvA),
tick zero is the appearance of 11751. Blocking the east feed at (35, 34)
through tick 31 gives 15 three-damage hits on odd ticks from 3 through 31.
The west and east drones appear at ticks 31 and 46. West launches 2238
at 55 and east launches 2237 at 71. Each shot travels for 14 ticks.
The simulator fits a charge meter to these events. Each statue's bar,
recorded as hp out of 100 in all 23 recordings, is that meter. It climbs
about 2.4 a tick in the solo raid and jumps about 7 when a packet
arrives, which is the fit's one unit a tick and two per packet at its
threshold of 42. It shows full from the release tick until the meter
restarts four ticks later. The statue draws it as the yellow charge bar.

All 12 distinct raids add three rules for the obelisk:

- Each side turns through its three lanes in a fixed order, one lane per
  two-tick period, counting periods without a packet: 846 of 846
  consecutive pairs. Both orders and every first lane occur, so the
  encounter seed picks them.
- The killing hit lands one tick before the broken obelisk 11752
  appears (4 of 4 raids that record it). The wake-up and first step
  follow 11752 by 2 and 16 ticks in all 12.
- The discharge 2196 shows on 22 tiles of the east trough, not its mouth
  at (34, 34), as 11752 appears. East was the side blocked more in all
  12 raids, so tying it to the blocked side is inferred, and no player
  stood there to show its damage.

They add two for phase two. Ordinary casts switch style in 71 of 190
consecutive pairs (solo 6 of 17), so each keeps the last style and
switches with chance 0.37. Imprisonment's stone 9713–9715 holds the
player for 8 ticks in all 3 raids that show it.

The group recordings cover Elidinis in phase two. In the accelerated
sequence, attack animations start six ticks apart. Normal projectiles
launch two ticks into the animation and fly for three ticks. Divine
projectiles fly for four. Timing the first down from the shield break,
2240 launches at +5, core 11771 appears at +7 and recorded melee hits
span +9 through +29. The core disappears at +30. In
[nepp's recording](https://outside.wiki/nepp/fight/Y3k7Kc7xmn5NN4hLyC94WQ)
and UIM Evelyn's, the restoration message follows the last core splat
by four ticks. That splat is often not the kill: the killing hit shows
on the Warden 11755, which dies on that tick, and the message follows it
by one tick in 9 of 12 raids and on the same tick in 3. Animation
9734 starts nine ticks after the message, and the restored form six
ticks after that.

Shields reformed at 60.7% health or more used divine projectiles (10
shields). All 13 below 60%, including 56.4% and 58.6%, used Imprisonment.
The simulation switches at 60%, not the wiki's 55%. Ordinary shield casts
still dealt 0–9 through the correct prayer (257 hits) against 15–44
through the wrong one. Practice lets a fifth through. Divines were always
blocked (66 hits). After [the 15 December duo](https://outside.wiki/laie/fight/HZBO722IUL1TfbDWUIzAYA)'s
first down left five ticks of charge, the beam fired one tick after
reformation. A resumed beam can now wait as little as one tick. The charge
runs on through the down in steps of two: of 15 downs that left a charge
running, the 12 with an odd number of ticks left lost four of them and the
three with an even number lost six. The third of these came from
[vaerric's five-player raid](https://outside.wiki/vaerric/fight/uPPI1QZxPR73oSvGR9_CAQ)
of 16 December (level 440, Elidinis in phase two), whose shields also
switched from divines (72.8% health) to Imprisonment (36.9%) as the 60%
rule expects.

### Standard-speed checks

On 13 December 2026 the 30 public Outside profile lists contained 828
fight entries. Fourteen were Tombs recordings. The two additions were
[nepp's first trio](https://outside.wiki/nepp/fight/IkFDNM835zIRvN5Ctdqq1Q)
and [second trio](https://outside.wiki/nepp/fight/cd96OVMmCrNFZgFdwVULBQ).
Both show two other players and Elidinis (11753) in phase two.

In both, the first energy packets appear at +2 and repeat every two
ticks. The unblocked west Warden starts 9667 at +38 and in the longer
opening again at +72. Leaving (34, 34) at +38 or +42 lets the first
east packet through at +40 or +44. East starts 9667 at +58 or +60
respectively. The west shot at +75 waits 30 client cycles before
moving and arrives 420 cycles after creation.

Both trios show seven ticks between phase two casts. All twelve
Imprisonment projectiles (2210) last 120 cycles, compared with 90
in the faster recordings. The first pillar attack starts 37 or 38
ticks after activation. Across the recordings the pillar cycles from
converging beams to windmill to skulls, starting at different points.
Repeated standard cycles build 22 ticks and peak 10 ticks before the beam
(four cycles). Three downs that left a charge running put the next beam
where the fast gaps plus eight ticks predict. After an interrupted special
the next beam came 28 ticks after the rise (a skull, cd96) and 31 (a
windmill, IkFD); standard recharges before a windmill are inferred as 28.
In the 8 recorded interruptions the special cools 0–2 ticks into the
down, the simulation uses one, and recharges at the rise or a tick later
(6 of 8).
Cooldowns and recharges already due within four ticks still play.

The pillar's lightning skulls (2225) are not aimed at players. In 12 raids
all 131 landed 4 to 10 tiles from the pillar's centre, and none of 117
consecutive pairs in a volley landed within five tiles of each other (a
uniform draw would put 17 there). The simulation draws uniformly within
those limits; 8.6% of its pairs then share a quadrant, against 8.5%
recorded.

The speed settings are inferred from timing. The recordings do not
establish the party's full invocation list.

## Solo and Tumeken checks

The [strategy guide](https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens)
gives the solo shot caps and the stair-side refuge during paired drone
attacks. The two practice tiles (31, 46) and (33, 46) are inferred from
the region 15184 markers in [sidb's YouTube guide description](https://www.youtube.com/watch?v=e980Qf-I87E).
They remain vulnerable to phase two beams. The markers do not establish
the full collision boundary or the exact drone footprint.

The recordings carry the raid level in varbit 14380: 150 to 370 in the
group raids, missing from the solo raid. Group hits from the west shot
(2238) were floor(12 x (250 + level) / 250) in 7 of 8 raids: 26 at 300 and
305 (four raids), 27 at 330 and 29 at 355 and 370. At 280 the hit was 26,
where the formula gives 25. No raid shows a second value, so the shot does
not roll; the simulation deals the solo maximum (base 18 for Elidinis, 12
for Tumeken, capped at 45 and 30), which matches the solo raid's 42. Each
hit also drained a fifth of its damage in prayer on the same tick: 5 for
26 to 29 (7 of 9 hits, the others 6, where the normal drain likely fell
on that tick) and 9 for the solo 42. The simulation drains floor(damage /
5). In the group raids none of the 22 east
shots (2237) hurt anyone, although each shot that landed put 1605 on its
target. The solo raid's east shot came too late to land, so the simulation
keeps the wiki's Tumeken cap. Drone hits were floor(3 x scale), 6 at 280
to 300 and 7 at 355, one to three per strike in the four strikes recorded.
The simulation deals one or two such hits.

Three more values follow the same raid levels. Every skull (2225) hit at
level 300 was 26 (three hits, two raids), so skulls deal floor(12 x scale)
without a roll. One hit on a teammate at level 200 was 18 where this gives
21; Penetration skulls are unrecorded and keep their inferred roll. Of 81
Imprisonment projectiles (2210), three landed on the recording player, and
none of them produced a hit: the stone binds without damage. The only
divine projectile that got through dealt 34 at level 200, base 18.9, so
divines use the cast's 6-22 rather than 26-48.

Ba-Ba's rock (2250) hit on the sixth tick: of 20 rocks with the recording
player on the tile that tick, 11 hit then and none hit earlier. Most
misses were passes through the tile on one tick, while two ticks on it hit
8 times in 9. The 11 hits were 20-37 at levels 150-305 whatever the
protection prayer, base 12.5-17.5, so the rock now rolls base 12-18 in
place of 10-28.

The shield's bar (hp out of 140, counting damage taken) never fell while
the shield stood, and no raid left it unhit for more than 10 ticks, so
regeneration (12 idle ticks, then 2 every 4) is still unconfirmed.

Elidinis keeps her target within four tiles of her edge. After walking
out she stood still while her target stayed within four, and stepped
toward it a tick or two after it moved farther: 18 steps in 8 raids, each
ending with the target four tiles away. In 13 raids she never stood
farther than four from her target for more than two ticks. The simulation
gives her an attack range of 4 and the engine's pursuit.

Her casts check prayer on the tick they land, three after launch. Among
casts where the right prayer went up or down within two ticks of landing,
112 of 114 with it up on that tick dealt 0-9 or nothing (the other two
dealt 10 or more, perhaps with another attack that tick), and both that
got it only a tick later hit in full.

The restored Warden's bar at the start of each wave was 108-113, 81-86,
54-58 and 26-28 of 140 in 12 raids: the 80, 60, 40 and 20% thresholds
within a tick or two of rounding, lower when the wave waited for a slam.

Starting facings match the recordings: the statues face 1536 and 512,
the obelisk 0, the restored Warden 1024 and the background figure 1030.
The phantoms show 736 and 1312 on their first tick, then 703 and 1345
for the rest of the fight, which the simulation uses throughout. Energy
packets face outward along their lane, 512 on the west and 1536 on the
east, from the tick they appear, and keep it on diagonal steps.

[Tumeken's Warden](https://oldschool.runescape.wiki/w/Tumeken%27s_Warden)
starts with melee and magic protection. Open with ranged. Tumeken pursues
into melee distance, so protect against melee before contact. Switch prayer
for a divine projectile. Its launch switches your protection prayer off
(33 of 33 recorded divines; offensive prayers stay on), so turn it back on
before it lands four ticks later. For Imprisonment, moving during the wind-up leaves
the targeted tile behind if you move after the lock. The simulator samples
the position one tick before launch, as measured below.
The [Core page](https://oldschool.runescape.wiki/w/Core) identifies Tumeken's
core as 11770. The current table gives 21, 29 and 37 attackable ticks
based on HP at ejection. The fivefold damage transfer applies to both routes.

### Additional trio replay

[Nepp's later
clear](https://outside.wiki/nepp/fight/0BroP9WsrWeD8xn5aRj1Lg) brings the
public sample to 15 Tombs recordings, 11 reaching Wardens. All 11 are
group perspectives on Elidinis P2. The three players' positions match all
three Imprisonment destinations at +313. One player moves from (26, 41) at
+312 to (28, 41) at +313 and (30, 41) at +314. The projectile appears at
+314 targeting (28, 41). Another player reaches (25, 46). The phase two
floor includes the outer beam tiles. Beam graphics (2234-2236) fill the
whole 23 by 25 rectangle, each corner 54 times, so the corners are part of
it. The recorded collision maps agree in all 11 raids that reached phase
two: every tile of the rectangle is open except the obelisk's 3 by 3, and
every tile just outside it is blocked, exactly the simulation's walkable
floor. Phase one has the same collision in all 12 raids, and players stood
at x 21 and at (32, 46) during it, so the simulation now uses that
rectangle there too instead of a smaller inferred one.

Zebak's phantom spits that got past prayer dealt 6-37 at raid levels 150
to 370 (29 hits besides some 0s); the 24 with a known raid level are base
3.3-17.5. The 37 came at level 280, where the previous base maximum of 17
allows 36, so the maximum is now 18.

The core drops three tiles from the Warden's centre in the octant she
faces, in 36 of 36 downs. She faces her target, so in a group the drop
can point away from the recording player (5 of 36); solo, the simulation
aims it at the player.

The first shield breaks at +143. A skull launched at +141 still bursts
at +145. Returning cores appear as projectile 2240 at +172 and +270,
with 60 cycles of delay and 90 cycles to arrival. Both arrivals coincide
with the shield reforming. Tumeken uses the same timing by inference.

### Two more duos

The next scan on 13 December 2026 found five more Tombs entries among
878 listings on 30 public profiles. Only [nepp's first duo](https://outside.wiki/nepp/fight/nC5KYKvTjgglNMFMhjRfQQ)
and [second duo](https://outside.wiki/nepp/fight/xxu3uGr2SMplZGVEySOUUw)
reached Wardens. Both show a teammate and Elidinis (11753) in P2.
That brings the total to 20 Tombs entries and 13 Wardens perspectives.
Ticks below count from the first appearance of the obelisk in each run.

- In both runs the teammate arrived at +2 and absorbed 20 pulses. At
  (35, 34) they took three damage on odd ticks +3 through +41. At
  (34, 34) they took three on even ticks +4 through +42. East drones
  appeared at +48 and +46 respectively. Both east shots launched at +73.
- In the first duo the first divine shot launched at +176, two ticks
  after the eighth wind-up. In both duos the third shield used
  Imprisonment on casts five and nine. All eight projectile destinations
  match the last completed player positions before release. The simulation
  samples these positions before movement on the launch tick.
- In the second duo, the vertical line (2234) covered 22 tiles at +160,
  the horizontal line 20 at +166. The returning fronts (2235) began one
  tick later on each axis, with 274 and 272 tiles. This repeated at
  +302 and +308. All four lines use two client cycles per tile of distance.
- The windmill warned 108 tiles at +194, the shield broke at +196,
  and the same sector fired at +197. The next pillar attack began 20
  ticks after reformation. After a later break at +323 the shield rose
  at +363 and the pillar fired at +368. At +429 the shield broke just
  before the skull flashes at +430. The pillar cooled without firing.
  The simulation infers damage on committed sectors and approximates
  charge progress across interruptions.
- The two duos add eight skull waves, 13,422 slam graphics and 957
  lightning warnings. Both show warnings on tiles removed that same
  tick and strikes over newly opened gaps. In the combined sample,
  70 of 73 player positions on a strike tile immediately before the
  impact tick coincided with positive damage on that tick. The hits
  lack a unique cause. This supports the existing pre-movement check.

### 14 December 2026 replay check

The 30 public Outside profiles listed 847 fights, including 21 Tombs
recordings. [Laie's new solo run](https://outside.wiki/laie/fight/aHnN_Ac3JE7nuu4O2jBrGA)
ended at Zebak. On 15 December 2026 the relay held 14 Wardens
recordings of 12 distinct clears, all with Elidinis in P2. Two are second
views of clears above (laie OYdSJoeAGkSKRpiDIXElgg of nepp f80owdSvb7LROafrZYCnyg,
nepp -ae753c843x2Hh75d-smDg of laie 1aBHM8OCUbpTnu9ffYNXmA). The twelfth,
[Laie's solo clear](https://outside.wiki/laie/fight/HZBO722IUL1TfbDWUIzAYA),
is the first solo Wardens recording: no other player appears until the
chest. None shows Tumeken's P2 approach, melee timing or core drop.

Both duos and trios used the same four sets of 9, 10, 13 and 15 skulls.
All 517 positions across 44 waves matched a returning projectile (2226).
The last skull can disappear before a tick shows it reversed (11773).
Counting reversed forms alone would misclassify successful clears.
The solo clear used four sets of 4, 5, 6 and 7 skulls, now the
simulation's layouts. No wave was missed, so the skip deadline and the
shockwave remain estimates. The slowest group clear took 17 ticks from
landing to the last hit (13 skulls) and the slowest solo wave 10.
The solo player struck a skull every tick. In the simulation a click
takes effect on the next tick, so the two- and three-tile gaps between
recorded skulls cost a step and a hit each. The inferred Insanity
deadline allows two ticks per skull plus three; the others allow the
skull count plus 15.

Reflected damage was the same for every wave of a clear: 100 at 2,080
health (solo), 180–220 at 3,680–4,440 and 280 at 5,420. That is five
percent of the restored Warden's maximum in steps of 20.

## Phase three arena

The 3D scene loads both lower planes of region 15696 from the local cache.
Plane 0 provides the steps, broken floor, stonework and the ground under
the Warden and phantoms. Plane 1 provides the pillars, floating debris and
147 removable floor decorations (45646–45648). Both use the region's own
height data, aligned to the last row. Only the removable floor is walkable.
Rows 37 through 45 are 9, 11,
13, 15, 17, 19, 21, 21 and 21 tiles wide. The Warden's southwest corner
is (30, 32). The two phantoms appear at (39, 33) and (21, 33). Use the
tick after the scene transition for coordinates, since the NPC spawn
event can still reference the previous map. The 2D view uses tile markers.

The replay checks below cover eleven distinct group fights. Some public
recordings show different perspectives on the same raid.
Examples include [nepp](https://outside.wiki/nepp/fight/Y3k7Kc7xmn5NN4hLyC94WQ),
[laie](https://outside.wiki/laie/fight/1aBHM8OCUbpTnu9ffYNXmA) and
[nepp's earlier raid](https://outside.wiki/nepp/fight/f80owdSvb7LROafrZYCnyg).
See also [nepp's three-player clear](https://outside.wiki/nepp/fight/0BroP9WsrWeD8xn5aRj1Lg).

- OBS Tumeken (11762) uses 9675 east, 9677 west and 9679 on both sides.
  All 60,090 slam graphics (2220–2223) fit a delay of 60 client cycles
  plus six per tile of Chebyshev distance from (32, 37). Damage lands on
  the whole tick at or before the graphic, against the tile held before
  that tick's step: of the players whose tile was unsafe for only one of
  the two rules, the 4 the earlier tick named were hit and the 59 the
  later one named were not.
- OBS slam hits are 19–37 in 17 hits across 9 raids, Expert ones
  included, so the 18–38 base is not scaled by raid level.
- OBS on the four-tick cycle Tumeken first slams six ticks after appearing.
- OBS all 44 group waves use the same channel and return sequence.
  See the timing table below. Zebak attacks 8, 4 and 5
  ticks after the second, third and fourth skull markers respectively.
  Ba-Ba starts 8 and 5 ticks after the third and fourth. Both attack every
  eight ticks during uninterrupted P3 attacks and every five in enrage.
  The pot splits after four ticks and the
  fragments arrive three ticks later.
- OBS all 827 Ba-Ba warnings (2250) match a player's last tile before
  the throw. Excluding the Warden's death animation, damage coincided
  with 16 of 16 players on marked tiles immediately before tick +6,
  including eight who moved off on that tick. At +4 it was 0 of 59.
  Hits lack a source tag. The simulation checks the original tile
  before movement at +6, even if the next rock is already falling.
  Applying this group timing to solo play is inferred.
- OBS 9684 precedes the first warning by five ticks. Each six-tick
  burst has three warning ticks followed by three impact ticks.
  No tile repeated within a burst across 5,374 warnings (1446).
  Practice uses observed burst counts and seeded tile selection.
  Of 884 eligible player positions immediately before a warning, 318
  were marked. Uniform sampling would predict about 145. West and east
  neighbours were close to uniform. The inferred 2.5 selection weight
  applies to the player's tile until drawn. Last row drills stay uniform.
  Only [one clear](https://outside.wiki/laie/fight/1aBHM8OCUbpTnu9ffYNXmA)
  reached bursts 19–21. Later counts are inferred. The burst counts
  include a twelfth clear, [a duo on 15 December](https://outside.wiki/laie/fight/HZBO722IUL1TfbDWUIzAYA),
  which reached burst 14.
- OBS lightning dealt 11–27 in 35 hits across 11 distinct clears, about 19
  on average. Normal and Expert raids hit alike, so the damage does not
  scale with raid level. Solo and low-level values are unrecorded.
- OBS three players occupied a second strike tile within the same burst
  at replay ticks 3560, 4096 and 3756. Each took damage on the first
  strike only. The simulation still renders every subsequent strike.
- OBS the first row starts one tick after the first lightning warning.
  Every 18 ticks another row breaks over four ticks, starting with a
  group that includes the centre tile. Collision changes with each
  group. The fragments follow the three-tick 2228 flight toward (32, 10).
  Across 56 complete rows, none of the 922 neighbouring pairs away
  from the centre fell together. The simulator draws each next batch
  using the frequencies recorded for that neighbour's previous batch.
- [Insanity](https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens)
  speeds up the final phase. Practice infers an opening of four ticks
  and two lightning bursts between rows instead of three. It retains
  the [six-tick dodge cycle](https://www.reddit.com/r/ironscape/comments/1u0a9s7/toa_insanity_help/).

### Energy Siphon timing

The eleven distinct group clears and the solo clear include [a trio](https://outside.wiki/nepp/fight/0BroP9WsrWeD8xn5aRj1Lg)
and [a duo](https://outside.wiki/nepp/fight/xxu3uGr2SMplZGVEySOUUw).
All use Tumeken in P3. The solo clear matched every offset below in its
four waves. The other route is inferred. The skip deadline remains an
estimate.

| Reference tick | Offset | Observation |
| --- | --- | --- |
| Last slam | +3 | The channel starts, 0–3 ticks after the hit that crossed the threshold (48 of 48 waves). |
| Channel starts | 0 | Tumeken changes to 11764 and plays 9682. No new attack can target him. |
| Channel starts | +2 to +6 | Hits launched before the channel still land: 70 hits in all 12 raids, none from +7. |
| Channel starts | +2 | Landing markers 1447 and outbound flights 2226 appear. |
| Channel starts | +6 | The first skull 11772 appears after one tick of launch delay and three in flight. |
| Last skull hit | +1 | The set disappears and 2226 flies back. |
| Return launch | +1 | Tumeken changes to 11762 and recoils. |
| Return launch | +2 | Reflected damage appears in 47 of 48 waves. One shows +1. The simulation follows the 58-cycle flight. |
| Return launch | +10 | The next slam starts on the observed four-tick route. |

OBS enrage starts on the tick a hit takes Tumeken to 5% or below. The
hit keeps its overkill and the 20% heal lands on the same tick: the bar
then read 32–34 of 140 in 6 of 12 raids, under the 35 a 5% floor would
leave. The simulation only keeps one hitpoint before enrage (inferred).

OBS struck skulls change to untargetable 11773 on the following tick
while the set is incomplete. Active skulls face away from the Warden.
Reversed skulls turn back toward it. All 216 recorded volleys of 2227 before
the return tick include every position, including reversed skulls. The
two-tick pulse clock continues across all four waves in each clear.
The starting offset varies, so practice picks it from the encounter seed.
Partial pulses on the return tick are omitted.

## Route differences

[Nepp's group clear](https://outside.wiki/nepp/fight/0BroP9WsrWeD8xn5aRj1Lg)
shows Elidinis walking from x16 to x21 one tile at a time at ticks
2297–2301. Tumeken follows a mirrored path before chasing the player.
Starting directly at Phase 2 skips the walk.

The [strategy guide](https://oldschool.runescape.wiki/w/Tombs_of_Amascut/Strategies#The_Wardens)
describes Akkha's phantom opening with ranged and switching every
three attacks unless Stay Vigilant is enabled. Protect before launch.
[Kephri's fireball](https://oldschool.runescape.wiki/w/Kephri%27s_Phantom)
uses magic and gains a larger hit and a three-by-three area with Aerial
Assault. In [Akkha's room](https://outside.wiki/nepp/fight/0BroP9WsrWeD8xn5aRj1Lg),
9772 and 9774 precede projectile release by two ticks. The phantom
checks protection at release and signals a change with a spear animation.
In [Kephri's room](https://outside.wiki/laie/fight/aHnN_Ac3JE7nuu4O2jBrGA),
all 50 paired fireballs rose for three ticks (1481), then locked the
player's last completed tile before falling for three ticks (2266).
Move after the shadow appears. Transferring those clips and timings
to the phantoms, damage bands and residual damage through prayer are inferred.

[Down Do Specs](https://oldschool.runescape.wiki/w/Down_Do_Specs) and
[Better get movin'](https://oldschool.runescape.wiki/w/Better_get_movin%27)
require the full fight at raid level 150 or higher. Perfect Wardens
requires a team. Dropped the ball and No skipping allowed belong to
Akkha and Ba-Ba, and Helpful spirit who? checks the whole raid.

## Effects and timing

The energy packets are NPC 11769, as recorded: first seen on their first
tile, looping 7571, and playing 9735 on their last tile in all 23
recordings. A statue shows 2215 as it releases a charged shot (30 of 33)
and 2214 as it releases drones (46 of 46). The drones appear at the
observed anchors, as the game's objects (objects.js): 45748 on 9525 four
ticks before the strike, then 45750 on 9527, 9524 from the strike and 9526
four ticks after it, gone the tick after (Tumeken's 45749 and 45751 the
same), in all 23 recordings. The recorded object tile is the middle of the
drone's 3x3, as the plinths show. Each statue's plinth 45605 steps through
45606 to 45625, one per twentieth of the meter, drops to 45606 when the
statue releases drones and shows 45626 from a charged shot's release until
the meter restarts. Every effect in the 3D view is a cache model or
graphic seen in the recordings; nothing is drawn by hand. Attack tiles are
highlighted only with Practice markers on, and always in flat mode, which
has no models. The floor tiles (45643-45645, and 45699 and 45702-45709 in
the final room) are objects with a pattern on their own base at the same
height; they are named in locRender.layeredFloorLocIds so the pattern is
drawn just above the base instead of flickering through it. The statues'
plinths (45605-45626) carry their meter the same way and get the same
lift, and are nudged toward the camera over the squares 45589 beneath
them, which the game draws first. The obelisk's base 45627 holds the bone
pile that the live obelisk also carries, so objects.js draws the base's
ring always and its bones only while that obelisk is absent.

In the first nine distinct Outside group runs, player-targeted shots supported
three ticks of flight for ordinary attacks (188 of 204) and four for
divine attacks (19 of 20). The first divine attack appeared on casts
four through seven when the shield lasted long enough. The later duos
extend the observed range to cast eight. The simulator samples four
through eight uniformly. The weights and alternate route are inferred.

Later divines follow the core's health when the shield reforms, not the
group's size: every cast hits all players at once, and a trio at 61.4%
spaced them like the solo clear.

| Core health | Raid | Casts from one divine to the next |
| --- | --- | --- |
| 60.7% | HZBO (solo) | 4, 4, 4 |
| 61.4% | 1aBH (trio) | 4, 6, 4 |
| 61.4% | cd96 (trio) | more than 4; the shield broke first |
| 64.3% | f80o (trio) | 7 |
| 67.1% | nC5K, xxu3 (duos) | 8; 8, 5 |
| 70.0%, 71.4% | YHu, cWzt (duos) | 8; 8 |

The simulation uses 4 below 63% and 8 from there; the cut is inferred.

On a reformed shield the first divine fell on cast 1, 2 (five shields),
3 (two) or 6, and one shield had none in its 6 casts. The count does
not carry over from the shield before. The simulation draws from those
ten, taking the last as 7. First binds fell on casts 1–5 in 14 shields
and stay uniform.

Each pillar special begins with three flashes per tick for four ticks. The
floor slams, siphon flights, lightning and flying debris use cache
graphics. Animation sounds accompany the separate recorded sound cues for
core exposure, skulls, collapse, lightning and transitions. The background
form changes four ticks after the first lightning warning. In the two
duos, the attacking phantoms disappear three ticks after defeat. The five
sections disappear at +22, then the background figure finishes at +25.
Elidinis mirrors that timing by inference.

A fallen tile shows the game's void objects (45720 to 45738). Plane 2 of
map 15696 holds them as a template: two rows for each floor row, north
first, one used as the tile falls and one once the tile south of it has
fallen too. In 14 recorded enrages they appear tile for tile on each fall
tick.

The Wardens carry the recorded spot animations (14 raids). The dormant
statue shows 2216 as it sleeps, then 2217 every tick from ten ticks later
until the final core falls, when 2218 starts 120 cycles late. The restored
Warden shows 2219 every three ticks from the tick after it arrives until
it dies. At enrage the background figure plays 2231. Its enraged form
shows 2229 every two ticks from its arrival until 22 ticks after the kill,
2230 two ticks before each later row breaks, and 2232 30 cycles into its
end animation.

Rocks 2156 to 2159 fall at three moments, at the recorded places and
delays (14 raids). As 11752 appears, seven fall in a column 11 to 13 tiles
east of the obelisk's centre. When the final core falls, one falls at once
on the west side. Six ticks later 21 fall around the core, three a tick
over seven ticks: half on the ring three tiles out and the rest farther
out. Five more fall on the ring two tiles out over ticks 9 to 12. Four fall
two tiles in front of the restored Warden as it recoils. The variant and
the scattered places are chosen without combat random draws.

## Sound and rendering checks

The mix uses the nearest skull for each simultaneous landing or pulse.
All skulls still emit their visuals. The gains are inferred from the
cached samples. Lightning accents the first impact in each burst and
attenuates the next two because the previous samples are still playing.
Run `node test/test-wardens-audio.mjs` to check peak and sustained levels
for the fourth wave, core, awakening, collapse, lightning and victory.
This check excludes player sounds, music and sounds from animation frames.

The 3D scene omits the transparent part of Ba-Ba's falling rock (2250)
because it projects a vertical streak over the void. The opaque rock and
the separate target warning remain. The ruins, pillars, rows, tile and
void templates each have a distinct mesh source ID so they can stay in the
GPU cache together. Animated scenery is culled only when the full
animation bounds are outside the camera view.

To profile with a local test server running, set `TEST_ORIGIN` to its
origin and `WARDENS_PROFILE=1`, then run `node test/test-wardens.mjs`. The
test reports the WebGL renderer, viewport, average FPS, 95th percentile
frame interval, median and 95th percentile build times, median command
count, projectile launches per tick and reset time for P1 drones, P2
windmill, fourth skull wave, enrage and last row. Compare runs on the same
hardware and viewport with similar system load. Frame intervals measure
time between successive scene builds.

## Inferred or missing

- Verify Tumeken's exact start, pursuit around obstacles, melee frequency,
  solo drone hits, skull damage away
  from level 300, divine damage (one hit),
  drone damage frames and charge meter under other blocking patterns.
  Shield regeneration, special selection, the standard recharge before a
  windmill,
  beam damage boundaries and timing on later downs remain approximate.
- No recording shows a bolt effect going off on the shield (29 ruby
  shots, none), diamond or onyx bolts, or a Dark bow: those rules stay
  the calculator's. Other non-uniform specials need individual checks.
- Verify threshold caps, skull skip timing, phantom targeting, the
  alternate route and exact damage checks. The solo layouts come from
  one clear. Each wave began three ticks after a slam in all 48 waves,
  all on the four-tick cycle; the simulation does the same at every
  speed, and a crossing after that tick waits for the next slam. On
  Insanity the channel takes the tick of the next slam. Zebak's phantom
  switched style on 27% of spits; the 0.3 chance and its damage range
  are inferred from group clears near raid level 300. The order of tiles
  within a row, displacement, exact Insanity acceleration, lightning
  placement and density after the first 21 bursts are inferred.
  The shockwave draws the floor slam's own graphics (2220-2223) on every
  standing tile, from the centre columns out to the edges over the two
  damage ticks. The wiki says only that it comes from the centre of the
  arena. No recording shows it, so the graphics and timing are inferred.
- Solo practice omits team mechanics, path levels and supply selection.
  The level-zero regression keeps the original non-raid potions. Run
  `node test/test-wardens-levels.mjs` for seeded finite-health clears
  with the Shadow preset on both routes at 150, 300 and 500, plus 500
  with Ancient Haste, Acceleration, Penetration and Insanity. The scripts
  use regular inputs and inspect simulated warnings. These are regression
  checks and do not verify the inferred mechanics against live play.
- The room judges Down Do Specs and Better get movin'. The remaining
  normal Tombs tasks are untracked here, including Perfect Wardens,
  Dropped the ball, No skipping allowed, Helpful spirit who?, Hardcore
  Raiders, Hardcore Tombs, Perfect Het, Perfect Apmeken, Perfect Crondis,
  I'm in a rush, Tomb Explorer, Tombs Speed Runner, You are not prepared,
  Chompington, Perfect Akkha, Perfect Ba-Ba, Perfect Zebak, Perfect
  Scabaras, Perfect Kephri, Tomb Looter and Tomb Raider. Expert tasks and
  raid completions are outside the room's achievement tracking.
