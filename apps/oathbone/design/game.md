# Oathbone

A real-time strategy campaign on V12: five missions, a grand opening, four races, one land nobody will share. This page is the one
source for names, story, missions, buildings, who may touch which file, and how good is good enough. Where the code and
this page disagree, fix one of them.

## 1. The story

**The land.** Four countries meet in Harrowfell: the salt coast, the kiln mountains, the high grass and the moth woods. In the
middle stands the **Meetstone**. Its heart keeps every border where it is: the sea stays off the grass, the fire stays under its mountain,
the night ends in the morning. Whoever holds a piece of it can move a border. That is what everyone fights for: _ground_.

**What happens.** The Coldforge's mountain is going cold and their children with it. Their forge-queen, Ashka, comes to the Meeting
to ask for warmth and is refused, politely. Somebody in a mask of moth wings told her what to do if she was. She breaks the
Meetstone and takes its heart home. The borders come loose: the tide walks inland, the wind loses its way, the night stops ending.

**What is true.** Malcor Duskregent of the Mothveil told her. He wants the night that does not end; his people see best in it. Ashka wanted
fire for the cold. Merrin wanted peace, and it was his "not this year" that broke it. Nobody here is only good, one of them is only evil.

**Who.** One name, then what they are called (the unit type):

| Who                      | Type            | Side                            | What they are                                                                                                         |
| ------------------------ | --------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| **Orsen Tidesworn**      | `tidesworn`     | Brinehold, the player's         | The old king who kept the peace for thirty years by saying "next year". Dry, tired, does not run. Learns to say sorry |
| **Vaela Krakenbride**    | `krakenbride`   | Brinehold                       | His daughter, given to what lives under the sea to buy that peace. Speaks softly; is right about him                  |
| **Harrow Whalebane**     | `whalebane`     | Brinehold                       | Captain of the last ship. Jokes when frightened, so all the time                                                      |
| **Torrun Stormshepherd** | `stormshepherd` | Windhollow, the player's in III | Keeps the herds and the weather. Trusts nobody who owns a door                                                        |
| **Ilka Skyquiver**       | `skyquiver`     | Windhollow                      | His best eyes. Few words, all true                                                                                    |
| **Bram Herdfather**      | `herdfather`    | Windhollow                      | Older than the borders. Remembers what the stone cost                                                                 |
| **Ashka Cinderhart**     | `cinderhart`    | Coldforge, the enemy            | Broke the world to warm a nursery. Never lies                                                                         |
| **Oma Glazemother**      | `glazemother`   | Coldforge                       | Raised Ashka. The one who will tell her to stop                                                                       |
| **Fusewick**             | `fusewick`      | Coldforge                       | Loves the loud part. No plan after it                                                                                 |
| **Malcor Duskregent**    | `duskregent`    | Mothveil, the true enemy        | Courteous. Has never once raised his voice                                                                            |
| **Vesh Silkreaver**      | `silkreaver`    | Mothveil                        | His knife. Enjoys it                                                                                                  |
| **Sylie Palewing**       | `palewing`      | Mothveil, the player's in IV    | Lamp-bearer who asks what the lamp is for                                                                             |

**How they talk.** Short. A line is one breath: at most twelve words, most of them under eight. At most four lines before something
_happens_; at most six in a mission's talk with nobody moving. No line says what the picture shows. No "thee", no prophecy, no
explaining the plot to somebody who knows it. What can be shown is cut from the words. All names are ours: nothing of any other game.

## 2. The missions

Classic RTS missions: a loading screen, an opening cinematic, a hero, main quests and optional ones, talk with faces, triggers, turns, an
enemy that fights back, an end cinematic, victory. 15–25 minutes each. Difficulties: easy, normal, hard; normal must be able to beat a careless player.

**Opening: "The Breaking"** (3–4 minutes, its own map `meeting`; the best thing in the game). Dawn over the four countries, one shot each, down to the
Meetstone in its ring. The four courts arrive. Ashka asks, Orsen says "next year", a long silence, a snowflake lands on her hand and does not
melt. Then the fight: Ashka and Orsen, hammer and anchor, slow motion on the blows that matter; Torrun's lightning; Vesh out of nowhere; Harrow's lance
passing the lens; the armies behind them. She breaks the stone. The heart comes out. Everything stops. The four borders let go, one shot each: the sea stands up, the
grass burns, the snow falls on fire, the sun goes out like a lamp. Malcor, alone in the dark, applauds quietly. Title.

| #   | id, map        | Name                   | Player                                                   | Enemy                                    | Kind                            | What happens                                                                                                                                                                                                                                                                                                         |
| --- | -------------- | ---------------------- | -------------------------------------------------------- | ---------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I   | `drowned`      | **The Drowned Road**   | Orsen (Brinehold), no base                               | Coldforge raiders                        | A hero and a band on the move   | The sea is coming in behind them. March the causeway to Lantern Harbor before it drowns; save the villagers on the way (optional: all three families; the bell on the skerry); Harrow joins at the wreck. At the harbour gate Fusewick is blowing the wall. The tide really rises behind the player                  |
| II  | `harbor`       | **Lantern Harbor**     | Brinehold base                                           | Coldforge, two bases                     | Build, hold, then break them    | Hold the harbour while the great lamp is relit; three attacks; then the counter-attack on Fusewick's powder camp. Orsen must ask Vaela for help: she comes out of the sea when the sea-gate is opened (optional: before the third attack). Ends with him saying he is sorry                                          |
| III | `windsteads`   | **What the Wind Owes** | Torrun and Ilka (Windhollow) base                        | Coldforge base, creeps                   | Territory: hold the markstones  | Five markstones in the high grass; who holds one owns the ground round it (income, sight, healing; the ground turns to their land). Hold four of five for a time. Optional: free Bram and his herd from the pens; he joins with a stampede. Ends with Orsen asking for the storm's help, and paying for it with land |
| IV  | `mothwood`     | **The House of Moths** | Sylie Palewing (Mothveil), few                           | Mothveil                                 | Stealth, then turning the house | The night that does not end. Lamps show who is fading: put them out or go round. Find out who told Ashka what to break. Free the lampkeepers, each brings hers; take one small base and light the moon-lamp against Malcor's own people. Vesh hunts her through the map. Ends with Sylie carrying the truth out      |
| V   | `coldmountain` | **The Cold Mountain**  | Orsen, with Torrun, Sylie, Vaela; a big base, all heroes | Coldforge and Mothveil, two strong bases | The siege                       | The Black Furnace heats up on a clock: when it is full, the borders burn away. Two bases to break, three ways up the mountain. Turn at the gate: Oma opens it. Ashka fights until Sylie tells her who the mask was. Then all of them against Malcor, in the dark                                                     |

**Ending.** The heart goes back cracked. The borders hold, but not where they were. Orsen gives the Coldforge a piece of warm coast: this year. Malcor's mask lies on the snow,
and is not there in the last shot.

## 3. Buildings (`packages/folk`)

Every race: a hall in three tiers, and nine more. Each set is built _another way_, from another idea; if two races' buildings
have the same outline in black at the size of a thumb, one of them is wrong.

|                                      | Brinehold                                                              | Coldforge                                                                    | Windhollow                                                                      | Mothveil                                                                   |
| ------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **Made of**                          | what the sea grew: shell, coral, pearl, wreck timber, wet stone, pools | what the fire made: brick, glazed tile, iron hoops, chimneys, glowing mouths | what can be carried: hide, canvas, poles, wheels, rope, feathers, banners, bone | what was spun: silk, cocoons, bent living trees, lamps, wing panes, thorns |
| **Outline**                          | round, heavy, spiralled, low; one tall lamp                            | square, stacked, chimneys, smoke                                             | pointed, leaning, flying cloth, nothing touches the ground by more than a leg   | hanging, drooping, thin legs, lit from inside                              |
| **How they work**                    | wear a shell that takes the first blows; it grows back by a Bloodpool  | `stoke`: works 50% faster for 20 s and burns itself for it                   | pack up and walk (all but the hall); weak on the move                           | cheap and frail; by a Blind Lantern they fade from sight                   |
| Hall, tier 1 → 2 → 3 (4×4)           | `tidehold` → `brinekeep` → `drownedthrone`                             | `ashhall` → `ironhearth` → `blackfurnace`                                    | `hidehall` → `stormhall` → `thunderseat`                                        | `silkhollow` → `duskcourt` → `palepalace`                                  |
| Supply (2×2)                         | `saltinghouse`                                                         | `cinderstore`                                                                | `carrioncart`                                                                   | `larderweb`                                                                |
| Tier 1 troops (3×3)                  | `pressyard`: shoalguard, barbcaster, reefpiker (2)                     | `slagpit`: shardrunner, slagbarrel, embermaw (2)                             | `bloodingring`: gustcleaver, kitelancer, hawkflint (2)                          | `needlehouse`: gloomstitch, duskneedle, veildancer (2)                     |
| Heroes (3×3)                         | `kingsgrave`                                                           | `pyreofnames`                                                                | `skyburial`                                                                     | `palecradle`                                                               |
| Upgrades (3×3)                       | `rustworks`                                                            | `quenchworks`                                                                | `bonecarver`                                                                    | `poisonloom`                                                               |
| Magic, tier 2 (3×3)                  | `drowningwell`: pearlseer, deepcaller (3)                              | `burningchapel`: emberwright, pyrecantor (3)                                 | `skindrum`: drumcaller, galesinger (3)                                          | `whispershrine`: lampkeeper, hushweaver (3)                                |
| Tier 2 (3×3)                         | `wreckpen`: brinewing, clawtide (3)                                    | `smeltyard`: kilnhurler, slagdrifter                                         | `vultureroost`: cragtalon, stormroc (3)                                         | `cocoonnursery`: lullwing, sporelobber                                     |
| Tier 2 or 3 (3×3; `breakerdock` 4×3) | `breakerdock`: conchbreaker, harborshell (3)                           | `giantmould` (3): kilnback, glazewarden                                      | `breakingpen`: boltwain, thunderram (3)                                         | `thorncage` (3): thornmantle, gloomstag                                    |
| Tower (2×2)                          | `gibbetlight`: slows                                                   | `slagspout`: burns ground                                                    | `impaler`: long, one target, air                                                | `watchingtree`: fast, unseen until it shoots                               |
| Theirs alone (2×2)                   | `bloodpool`                                                            | `bellows`                                                                    | `howlingmast`                                                                   | `blindlantern`                                                             |

The number in brackets is the hall tier it needs. Nobody's: `goldvein` (the mine), `markstone` (what is held in III), `meetstone` and `heartstone`.

Files: `packages/folk/public/models/folk/<id>.glb`. The front of a building is −Y in Blender (as a unit's), its middle at the origin, on the ground, as big as its footprint
in cells (a cell is 1 m), up to 10% over it above the height of a head. Height: hall 5 → 7 → 9.5 m, others 3–6 m, towers 5–6.5 m.
A unit stands about 1.9–2.4 m.

## 4. The look

- **Style**: painted, heavy, saturated, a little larger than life; what the folk already are (`packages/folk`). Mean and weighty, never cute, never murky: a
  shadow is a colour, not black.
- **Ground**: photographed materials from ambientCG (CC0) with normal maps, graded towards the painted models so that the two belong together.
- **Dense**: nowhere on a map is there a screenful of bare ground that is not bare on purpose. Trees in woods with an edge, a floor and a middle; paths worn where people walk; things left behind by who lives there.
- **Alive**: something moves in every shot: water, smoke, cloth, birds, insects, embers, people at work.
- **No end**: a map is played inside bounds; past them the land goes on (its scenery, then a horizon of mountains, sea or wood, then haze). No shot, menu or play camera ever sees an edge.
- **Every mission another hour, weather and palette**: I storm at dawn, grey-green sea and orange lamps · II evening gold into blue night, clear · III noon, high wind, yellow grass under running cloud shadows · IV violet night, mist, green and rose lamps · V snow, ash and furnace red.

## 5. How the code is laid

```
packages/folk/        the races: rules (src), looks (src/view.ts), art (art/), models (public/)
apps/oathbone/
  design/             this page
  art/                Blender and Python scripts of what is this game's alone (scenery, ground, sounds)
  public/             its models, textures, sounds, images
  scripts/maps/       the maps, written by scripts (one a map) with scripts/maps/lib
  src/game/           rules: the game, difficulty, AI, missions/<id>.ts
  src/look/           the view: ground, environments, horizon, HUD
  src/cinematics/     one file a cinematic, and what they share
  src/menu/           the menus in their scenes
  src/maps/           <id>.vgmap.json, written by the scripts
  src/words/en.ts     every word shown
```

House style (read a few files of `apps/wilds/src` and `packages/folk/src` first): TypeScript, tabs, no semicolons, single quotes, 160 columns; names say what a thing is in the game's own words; a comment says why, in a
plain sentence; small modules; data as data; no copies: what two places need is one thing they both take. No dead code, no TODOs, no debugging left behind.
The engine is read by its public names (`@v12-engine/engine`, `/client`, …). What is missing or broken in it is fixed _in it_, small, with a test and a changeset (`.changeset/<two-words>.md`), never worked around in the game.
Maths in rules: no `Math.sin`, `Math.random` and so on (`npm run lint` says what): the simulation is deterministic.
