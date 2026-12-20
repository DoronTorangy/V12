# Assets — prompts, the core list, and the interim look

Everything the game draws, listed once: what it is, how it is made for now (the `parts` look), and the prompt that
makes the real model later. Nothing here relies on `@v12-engine/assets`; the game ships its own art in
`public/models/`, `public/textures/`, `public/images/`, `public/sounds/`.

The names come from `campaign.md` 1.2. If a name changes there, change it here.

## 1. The pipeline

**Style.** Stylized low-poly, Warcraft III / KayKit-like: chunky proportions, flat-shaded, one hand-painted colour
atlas per model (1024² at most), clean silhouettes readable from the RTS camera 30 m up. The whole game must read as
one style; the preamble below goes in front of every prompt.

**Preamble (paste before every model prompt):**

> Stylized low-poly fantasy RTS game asset, Warcraft III / KayKit style, chunky proportions, flat-shaded with a single
> hand-painted color atlas texture, clean silhouette readable from a top-down camera 30 m away, no background, no base,
> no ground plane, no text, centered, standing on the origin, facing forward.

**Negative:** `realistic, photoreal, high poly, fine detail, noise, text, watermark, base, pedestal, scene, multiple objects`

**Meshy makes one mesh.** So: the **body in A-pose with empty hands**; every held or worn thing as its own prompt;
combine in Blender. Use text → image for anything with a face or a silhouette that matters (iterate the picture until it
is the character), then image → 3D. Buildings and props go text → 3D directly.

**Blender (per `docs/world/assets.md`, "A model from Blender"):** 1 unit = 1 m; a person 1.8 tall, a house 4–6 wide; feet
on the origin, facing −Y in Blender (+Z in glTF) with +Y Up; apply transforms; parent props to bones (`handslot.r`,
`handslot.l`, back); actions named `idle`, `walk`, `attack`, `cast`, `work`, `death`; export **glTF Binary**, textures
inside. Meshy's auto-rig gives a humanoid rig; its auto-animations can be renamed to those actions.

**Into the game:** drop the `.glb` on the editor's Assets panel (Window › Assets) → **Set up as a unit** (scale, turn,
clip names, team colour) writes `looks.json`, which lays over the code's `parts` look field by field. **Make lighter
levels** for anything placed in numbers (Kinsmen, cattle, trees): Meshy meshes come in at tens of thousands of
triangles. The Icon tab makes the unit's picture from the model.

## 2. The interim look: `parts`

Until a model exists, every unit and building is a `UnitLook` with `parts: ShapeDef[]` (shapes `box`, `cylinder`,
`cone`, `sphere`, `pyramid`; `size` w/h/d; `offset` from the ground under the entity; `color` an RGB 0–1 or `'team'`;
`tilt`, `turn`; `carrying` for a part shown only while carrying a resource). No animation: a parts unit does not move its
limbs. That is fine for Book I's first build; a model replaces it with no change to the rules.

**Palette** (`src/look/palette.ts`; every parts look draws from it so the factions read apart):

| Name             | RGB            | Use                         |
| ---------------- | -------------- | --------------------------- |
| `ALDAREN_BLUE`   | 0.36 0.45 0.58 | Aldaren cloth               |
| `UNDYED`         | 0.78 0.74 0.66 | Aldaren wool, canvas        |
| `WHITEWASH`      | 0.9 0.88 0.82  | Aldaren stone               |
| `HEARTH_GOLD`    | 1.0 0.72 0.3   | the Hearth's fire, lanterns |
| `DRIFTWOOD`      | 0.55 0.5 0.44  | Aldaren timber              |
| `RUSSET`         | 0.6 0.3 0.18   | Varrek wool                 |
| `VARREK_BLACK`   | 0.16 0.14 0.13 | Varrek leather, fur         |
| `BRONZE`         | 0.7 0.5 0.25   | Varrek metal                |
| `TURF`           | 0.38 0.42 0.25 | kraal walls                 |
| `IVORY`          | 0.9 0.86 0.74  | Cassandrel stone            |
| `VERDIGRIS`      | 0.35 0.6 0.5   | Cassandrel copper           |
| `BONE_WHITE`     | 0.92 0.9 0.84  | Corvane                     |
| `CORVANE_BRONZE` | 0.62 0.48 0.3  | Corvane metal               |
| `IRON`           | 0.25 0.26 0.28 | the Concord                 |
| `SKIN`           | 0.87 0.68 0.53 | faces, hands                |
| `SKIN_DARK`      | 0.6 0.42 0.3   | faces, hands                |

**Part recipes** (`src/look/parts.ts` builds looks from these so a roster is a few lines each):

- `person(cloth, { height = 1.7, hood?, pack?, hat? })`: a cylinder body (0.5 × 0.9), a sphere head (0.35) in SKIN, a cone
  hood or a box hat, a box pack on the back; team colour as a sash (a thin box across the chest).
- `withSpear(look)`, `withBow(look)`, `withShield(look, color)`, `withHoe(look)`, `withLantern(look)`: a thin cylinder or
  box in the right/left hand offset; the lantern a small HEARTH_GOLD sphere that `ModelLightDef` lights at night.
- `horse(coat)`: a box body, a cylinder neck, a box head, four thin cylinders; `rider(person, horse)` stacks them.
- `cow()`: a long box, a box head, two cones for horns, RUSSET.
- `hut(w, h, color, roof)`: a cylinder or box body and a cone or pyramid roof; `hall(w, d, h)`: a box with a pyramid roof
  and a box chimney; `wallSegment(len)`: a long box; `tower(h)`: a cylinder with a cone; `tent(w)`: a pyramid in UNDYED.
- Heroes: the same with a 1.9 height, a cape (a tilted thin box behind), a colour of their own, and a `UnitHudPlate` of the
  hero kind.

The Hearth: a cylinder of grey stone (1.6 × 0.6), a copper bowl (a short wide cylinder in VERDIGRIS… no: in BRONZE), a
flame (a HEARTH_GOLD cone that the fx layer animates), four thin posts and a pyramid roof. Its `lights`: one warm light,
range 10, flicker.

## 3. Ground

The engine paints the ground with tiles. For now each tile is a **code pattern** (`GameView.ground.tiles[id] = { color,
pattern, recipe }`): no files. The engine's patterns: grass, gravel, rock, cobbles, planks, ice, lava, sand, dirt, snow and
more (`TILE_PATTERNS`), each with a `recipe` (second colour, specks, strength, params). Later each tile gets a 1024²
seamless hand-painted texture in `public/textures/ground/<id>.png` (a prompt per tile below; generate with an image model,
tile it with a seamless pass, keep the palette).

| Tile id       | Where                                 | Now (pattern, colour)                   | Texture prompt (seamless, hand-painted, top-down, 1024²)                                   |
| ------------- | ------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `saltMud`     | the Reclaimed, undrained              | `dirt`, 0.42 0.4 0.38, wet sheen recipe | "Grey-blue wet tidal mud with thin salt crust lines and small pools, stylized"             |
| `saltCrust`   | the Reclaimed, drying                 | `sand`, 0.74 0.72 0.66, specks white    | "Cracked pale salt crust over dark mud, polygonal cracks, stylized"                        |
| `wetEarth`    | drained, not yet field                | `dirt`, 0.3 0.26 0.2                    | "Dark freshly turned black earth, damp, a few straw bits, stylized"                        |
| `field`       | Aldaren fields                        | `grass`, 0.55 0.6 0.3, rows recipe      | "Young barley field in neat rows, green-gold, stylized top-down"                           |
| `stubble`     | after harvest                         | `sand`, 0.76 0.66 0.4                   | "Cut barley stubble, pale gold with brown earth lines, stylized"                           |
| `meadow`      | the Salt Meadow                       | `grass`, 0.6 0.66 0.45, specks white    | "Salt-meadow grass, pale green-grey with tiny white flowers, stylized"                     |
| `hillTurf`    | the Harrow Hills                      | `grass`, 0.4 0.47 0.28                  | "Short upland turf, green with grey-brown patches and small stones, stylized"              |
| `heather`     | the hills, the moors                  | `grass`, 0.45 0.34 0.42                 | "Purple-brown heather clumps on dark peat, stylized"                                       |
| `bog`         | the Redhand Moors                     | `dirt`, 0.28 0.3 0.25, sheen            | "Dark peat bog with black water patches and sphagnum moss, stylized"                       |
| `scree`       | the Tor, hillsides                    | `rock`, 0.5 0.48 0.46                   | "Loose grey scree stones on rock, stylized"                                                |
| `torStone`    | the Tor's top                         | `rock`, 0.2 0.18 0.17                   | "Black fire-scorched volcanic rock, cracked, stylized"                                     |
| `cobble`      | Aldaren streets, the quay             | `cobbles`, 0.6 0.58 0.54                | "Grey rounded cobblestones with moss in the joints, stylized"                              |
| `dykeStone`   | dyke tops                             | `cobbles`, 0.55 0.53 0.48, large        | "Flat grey flagstones with sand in the joints, stylized"                                   |
| `marble`      | Cassandrel streets                    | `cobbles`, 0.85 0.82 0.72, fine         | "Ivory marble paving with faint green veins and worn gold inlay lines, stylized"           |
| `corvaneRoad` | Corvane roads                         | `gravel`, 0.78 0.75 0.68                | "Straight bone-white compacted road with a central drainage line, stylized"                |
| `sand`        | beaches, the Horn                     | `sand`, 0.8 0.74 0.56                   | "Pale wet beach sand with ripple lines, stylized"                                          |
| `shallows`    | (water cells; the engine draws water) | —                                       | — (water is the engine's; `MapEnvironment.water` sets its colour per map: grey-green here) |
| `snow`        | Vellmark (Book IV)                    | `snow`                                  | "Trodden snow over cobbles, grey-blue, stylized"                                           |

The Reclaimed's terraform states (`saltMud` → `saltCrust` → `wetEarth` → `field`) are four tiles the Pump system repaints;
the editor paints any of them by hand too.

**Cliffs.** The engine draws cliff walls from the tile on top (`wall`). A per-map `MapEnvironment` sets sky, sun, mist,
water colour: `reach-dawn`, `reach-noon`, `reach-storm`, `hills-evening`, `tor-night`, `city-glare`, `ascar-noon`,
`north-winter` (in `src/look/environments.ts`).

## 4. Trees, vegetation, rocks

Trees are map doodads (and `tree` units where they are cut). The Lowmarch is windblown coast and bare hill: few trees,
all leaning.

| Id                  | Prompt (after the preamble)                                                                           | Scale | Where                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------- | ----- | --------------------------------------------------- |
| `seaThorn`          | "A small wind-bent hawthorn tree leaning hard to one side, sparse dark leaves, grey twisted trunk"    | 3 m   | the Reach's edges                                   |
| `saltPine`          | "A short twisted coastal pine, flat wind-sheared crown, orange-grey bark"                             | 5 m   | dunes, the Horn                                     |
| `hillBirch`         | "A slender birch with white bark and a small yellow-green crown"                                      | 6 m   | the Harrow Hills                                    |
| `bogOak`            | "A dead black oak trunk with two bare branches, no leaves, half sunk"                                 | 4 m   | the moors                                           |
| `reedClump`         | "A clump of tall marsh reeds with brown seed heads, swaying"                                          | 2 m   | the Caul, the Reclaimed (concealment layer `reeds`) |
| `heatherClump`      | "A low rounded clump of purple heather on dark peat"                                                  | 0.8 m | hills, moors                                        |
| `driftwood`         | "A bleached driftwood log with roots, grey-white"                                                     | 3 m   | the Reach                                           |
| `cypressCassandrel` | "A tall narrow dark cypress, formal, slightly leaning"                                                | 9 m   | Cassandrel                                          |
| `orchardApple`      | "A small gnarled apple tree in a square-cut hedge style, with fruit"                                  | 3 m   | the Reach, late                                     |
| `rockSalt`          | "A low grey boulder with a white salt rim at its base, flat top"                                      | 1.5 m | the Reclaimed                                       |
| `rockHill`          | "A rounded grey granite boulder with moss on the north side"                                          | 2 m   | hills                                               |
| `standingStone`     | "A single tall rough standing stone, grey, lichen, slight lean"                                       | 3.5 m | the Tor, the ford                                   |
| `drownedWall`       | "A ruined wall of large dark stone blocks, half sunk in mud, seaweed on the lower blocks, broken top" | 2 m   | the Reclaimed                                       |
| `drownedPillar`     | "A broken stone column stump with carved spiral bands, barnacles"                                     | 2.5 m | the Spire's shoal                                   |
| `tideline`          | "A line of wet seaweed, shells and small driftwood, flat"                                             | decal | beaches                                             |

For now: trees are a cone on a cylinder (`treeParts(kind)`), rocks a grey sphere, reeds a cluster of thin cylinders.

## 5. Buildings

Each building has a footprint in cells (w × d), a height, its parts look now, its prompt later.

**Aldaren, early (Book I)**

| Id          | Footprint  | Parts now                                             | Prompt                                                                                                               |
| ----------- | ---------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `hearth`    | 2×2        | stone cylinder, bronze bowl, flame cone, posts, roof  | "A low round stone hearth with a copper fire-bowl, a small timber roof on four posts, lanterns hanging, stone steps" |
| `tentHall`  | 4×4        | large UNDYED pyramid, a DRIFTWOOD ridge pole          | "A large sail-canvas tent hall patched with grey cloth, driftwood poles, rope stays, a lantern at the door"          |
| `tent`      | 2×2        | UNDYED pyramid                                        | "A small canvas tent with driftwood poles, rope and stones"                                                          |
| `hall`      | 4×6        | WHITEWASH box, DRIFTWOOD pyramid roof, chimney        | "A long low hall of weathered grey timber and whitewashed stone, sail-cloth patching the roof, a lantern, a bell"    |
| `house`     | 2×2        | WHITEWASH box, grey pyramid roof                      | "A small whitewashed stone cottage with a steep grey slate roof, blue door, a lantern"                               |
| `granary`   | 3×3        | DRIFTWOOD box on stilts, pyramid roof                 | "A timber granary on short stone stilts, steep thatched roof, a ladder"                                              |
| `dyke`      | 1×1 (line) | long grey box, DRIFTWOOD piles                        | "A straight earthen sea-dyke segment faced with grey stone and wooden piles, flat walkway, ends cut flat, modular"   |
| `sluice`    | 1×1        | box frame, a thin box gate, a small wheel             | "A wooden sluice gate with an iron chain wheel set in a stone frame"                                                 |
| `pump`      | 2×2        | stone box, a cylinder wheel on the side, a trough box | "A small stone pump house with a wooden water-wheel on one side and a broad timber trough"                           |
| `watchPost` | 1×1        | DRIFTWOOD cylinder, a box platform, a lantern sphere  | "A tall driftwood watch-post with a small platform, ladder and a hanging lantern"                                    |
| `quay`      | 2×6        | long dykeStone box over water, posts                  | "A stone quay on timber piles with mooring posts and coiled rope"                                                    |
| `workshop`  | 3×3        | box, pyramid, an anvil box                            | "A timber workshop with an open side, a forge chimney, tools on the wall"                                            |
| `hospital`  | 3×4        | WHITEWASH box, blue door, lanterns both sides         | "A whitewashed long house with wide windows, a blue door, two lanterns, a bench outside"                             |

**Aldaren, late (Books II–VIII, listed for the prompt file; not built in Book I):** `mill` (a stone windmill), `bellTower`,
`school`, `longGunTower`, `thunderRam` (a wheeled bronze siege-mortar with a lantern), `breakwaterGate`, `harbourCrane`,
`ascarHall` (Corvane's, reused).

**Varrek**

| Id          | Footprint  | Parts now                                                        | Prompt                                                                                          |
| ----------- | ---------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `kraalWall` | 1×1 (line) | TURF long box, thin VARREK_BLACK posts                           | "A curved turf-and-stone wall segment with a wooden palisade on top and hide hangings, modular" |
| `kraalGate` | 2×1        | two TURF boxes, a bronze-tipped bar                              | "A kraal gate of two turf pillars with a horse-skull lintel and a bronze-bound bar"             |
| `hut`       | 2×2        | TURF cylinder, dark cone roof, smoke hole                        | "A round hill-clan hut of turf with a smoke-hole and a horse-skull over the door"               |
| `chiefHut`  | 3×3        | larger, RUSSET hangings (thin boxes)                             | "A large round turf hall with russet hide hangings, bronze shields on the posts, a fire glow"   |
| `beacon`    | 2×2        | stone cylinder, a thin cylinder tower, a HEARTH_GOLD sphere cage | "A tall stone-and-timber beacon tower with an iron fire-cage on top, flames, on rock"           |
| `kraalFire` | 1×1        | stones ring, flame cone                                          | "A ring of stones with a fire, a tripod and a hanging pot"                                      |
| `hillFort`  | 4×4        | TURF box with a palisade of thin boxes                           | "A square turf-and-timber hill fort with a palisade and a watch platform"                       |
| `cattlePen` | 3×3        | thin DRIFTWOOD boxes                                             | "A rough timber cattle pen with a gate"                                                         |

**Cassandrel** (Books I.6, II.2 need a galley and an envoy's pavilion only): `galley` (a 12 m ivory galley with a green
sail and twenty oars), `pavilion` (a green-and-gold tent), later `tower`, `countingHouse`, `contractHall`, `cityWall`,
`cityGate`, `slumHouse`, `harbourLight`.

**Corvane** (Book I needs a clerk, a mule, a legion tent and an awning): `legionTent` (square bone-white), `awning` (a
white square canopy on four poles), later `fortWall`, `fortGate`, `whiteHall`, `customsHouse`, `roadStation`, `ballista`.

## 6. Units

Body prompts (A-pose, empty hands) and props. Parts-now in brackets.

**Aldaren**

| Id           | Prompt                                                                                      | Props                                    | Parts now                                 |
| ------------ | ------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------- |
| `kinsman`    | "A farmer-settler in undyed wool, grey-blue hood, rolled sleeves, plain boots"              | hoe (iron edge); grain sack (`carrying`) | person(UNDYED, hood) + withHoe            |
| `kinswoman`  | the same, a long skirt (one body, two looks by scale/colour)                                | basket                                   | person(UNDYED, hood)                      |
| `warden`     | the kinsman armed: a round wooden shield painted with a flame, a short spear, a leather cap | shield, spear                            | withSpear(withShield(kinsman))            |
| `shieldward` | "A spearman in a quilted grey-blue coat, iron cap, tall rectangular wooden shield"          | tall shield (flame), spear               | person(ALDAREN_BLUE) + big shield         |
| `mereguard`  | "An archer in grey-blue with a hooded cloak and a quiver"                                   | longbow                                  | withBow                                   |
| `tidecaller` | "A robed figure in layered blue-grey, bare feet, sea-glass beads"                           | driftwood staff with a glass float       | person(ALDAREN_BLUE, no hood) + staff     |
| `surgeon`    | "A healer in a long grey coat with a satchel strap"                                         | satchel                                  | person(0.5 0.5 0.55) + pack               |
| `dredger`    | "A worker in waders and a leather apron, sleeves rolled"                                    | long shovel                              | person(DRIFTWOOD) + shovel                |
| `boatman`    | "A rower in a short oilskin coat and a knit cap"                                            | oar                                      | person(VARREK_BLACK) + oar                |
| `rowboat`    | "A clinker-built wooden rowboat, 5 m, grey weathered planks, two thwarts, oars"             | —                                        | a long DRIFTWOOD box, tapered (two boxes) |
| `civilian`   | the kinsman/kinswoman look without tools (the counted crowd)                                | —                                        | person(UNDYED)                            |
| `elder`      | "An old man in a long grey robe with a staff, white beard"                                  | staff                                    | person(0.6 0.6 0.62) + staff              |

**Varrek**

| Id             | Prompt                                                                                  | Props                    | Parts now                           |
| -------------- | --------------------------------------------------------------------------------------- | ------------------------ | ----------------------------------- |
| `herder`       | "A hill-clan herder in russet wraps, a crook, a wide hat"                               | crook                    | person(RUSSET, hat) + crook         |
| `spearman`     | "A hill-clan warrior in russet wool wraps, bare arms with blue tattoos, bronze cap"     | spear, round hide shield | person(RUSSET) + spear + shield     |
| `horseArcher`  | "A rider in a fur-lined half-cloak with a bow case"                                     | horse-bow                | rider(person, horse(dun))           |
| `oathRider`    | "A heavy rider in bronze scale, horsehair crest"                                        | long spear, shield       | rider(person(BRONZE), horse(black)) |
| `pony`         | "A stocky shaggy hill pony, dun with a dark mane, leather saddle, bronze-fitted bridle" | —                        | horse(0.6 0.5 0.35)                 |
| `cow`          | "A long-horned shaggy highland cow, russet"                                             | —                        | cow()                               |
| `wiseWoman`    | "An old woman in black with bone beads and a staff of antler"                           | antler staff             | person(VARREK_BLACK) + staff        |
| `beaconKeeper` | "A clan youth with a torch and a leather fire-pot on a strap"                           | torch                    | person(RUSSET) + torch              |

**Cassandrel** (Book I): `agent` ("a lean figure in a dark green hooded cloak, soft boots"; knife), `envoy` ("a man in
green velvet with gold trim, a feathered cap"), `guildGuard` (ivory-and-green tabard, halberd), `citizen`. Later:
`crossbow`, `alchemist`, `galleyCrew`.

**Corvane** (Book I): `clerk` ("a thin man in bone-white robes with a satchel of scrolls, on a mule"), `legionary`
("a soldier in bone-white tunic and bronze cuirass, a large rectangular shield with an eagle… no eagle: with a plain
bronze boss, a short spear"), `prefect` (the same with a crest and a cloak). Later: `scutarius`, `ballista crew`,
`engineer`.

**Concord** (not Book I): `blank` ("a grey-clad soldier with a smooth iron mask with no eye holes"), `ironEngine`,
`magister`.

## 7. Characters (the cast)

Text → image → 3D. Faces matter; iterate the image.

| Hero             | Body prompt                                                                                                                                                                                                                             | Props                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Edrin Vale, Y0   | "A young physician, mid-twenties, lean, tired kind face, short dark hair, grey-blue wool coat to the knee with many small pockets, leather satchel strap across the chest, rolled sleeves, plain boots, no weapon, hands empty, A-pose" | "Worn leather doctor's satchel with brass buckle" · "Small brass hand-lantern with a glass pane and a ring handle" |
| Edrin Vale, Y19  | the same face older, grey at the temples, a long dark grey coat with a high collar, no weapon, A-pose                                                                                                                                   | "A thick leather-bound ledger book with a brass clasp"                                                             |
| Sera Marchant    | "A woman engineer, early thirties, strong arms, hair tied back under a kerchief, leather apron over a grey-blue tunic, tool belt, rolled sleeves, muddy boots, A-pose, empty hands"                                                     | "Long-handled sledgehammer" · "Surveyor's tripod with a brass sight"                                               |
| Anneth Vale      | "A woman, late twenties, long loose dark hair with a thin cord of sea-glass beads, pale blue-grey layered robe that moves like water, bare feet, A-pose"                                                                                | "A staff of driftwood with a glass float lashed to the top"                                                        |
| Tomas Reyne      | "A broad ship's mate in his forties, grey-streaked beard, oilskin coat over a wool jersey, sea boots, A-pose, empty hands"                                                                                                              | "A boarding spear with a hook" · "A ship's door used as a shield" (I.5's joke, worth modelling)                    |
| Halvan Brae      | "An old man, seventy, white hair and beard, a long grey robe with a blue hem, stooped, A-pose"                                                                                                                                          | "A clay pot with a lid, glowing at the seams"                                                                      |
| Tarin Harrow     | "A broad hill-clan chieftain, thirty, bare muscular arms, russet and black wool wrapped and belted, bronze arm-rings, a horsehair-crested cap, short beard, scar across one eyebrow, fur boots, A-pose, empty hands"                    | "Bronze-headed boar spear" · "Round hide shield with an iron harrow (rake) branded on it"                          |
| Brannoc Redhand  | "A heavy war-chief, forty, shaved head with a black braid, red-painted right hand and forearm, black wolf-fur cloak, bronze scale over the chest, grim face, A-pose, empty hands"                                                       | "Long single-edged bronze sword" · "Round hide shield with a red hand print"                                       |
| Caddoc Fen       | "A gaunt soldier in his thirties, close-cropped hair, hard face, long dark northern greatcoat with iron buttons, grey scarf, tall boots, A-pose, empty hands"                                                                           | "Long-barrelled flintlock-style musket, fantasy" · "A burning torch"                                               |
| Wren Harrow (19) | "A young hill-clan rider, lean, dark braid with a bone clasp, russet riding leathers, fur-lined half-cloak, bow case at the hip, A-pose"                                                                                                | "Short recurve horse-bow"                                                                                          |
| Ysolt            | "A very old woman, hunched, black wool, bone beads, white hair loose, A-pose"                                                                                                                                                           | "A staff of antler"                                                                                                |
| Kesh             | "A calm man of fifty in flowing bone-white robes with a thin bronze circlet, clean-shaven, holding nothing, A-pose"                                                                                                                     | "A white folding camp chair" · "A square white awning on four poles"                                               |
| Maelis           | "A queen of forty, ivory gown with verdigris embroidery, a gold-leaf diadem gone green, sharp face, A-pose"                                                                                                                             | "A thin gold sceptre" (later)                                                                                      |
| Vey              | "A woman captain in an ivory-and-green tabard over a cuirass, short dark hair, A-pose"                                                                                                                                                  | "A straight sword" · "A kite shield with a tower device"                                                           |

Parts now: `person` at 1.9 with the faction colour, a cape, the hero nameplate; Edrin carries a HEARTH_GOLD lantern sphere
on a thin cylinder (lit at night); Anneth a staff with a glass sphere; Tarin a spear and a RUSSET cape; Brannoc a red
sphere for the hand (a small sphere at the right hand offset) and a VARREK_BLACK cape.

## 8. Props and doodads

`hearthPot` (the clay pot), `lantern` (hanging), `cart` (a two-wheel farm cart), `tithe cart` (the same with sacks),
`stoneOfTheCompact` (the standing stone with four carved lines; four looks, one per line cut), `patienceWreck` (a broken
ship's hull on a bar, 25 m), `galleyWreck`, `drownedTable` (I.4: a stone table with six skeletons and jars), `jar`,
`book` (wax-wrapped), `door` (a house door used as a barricade: a flat box), `stakes`, `nets`, `mule`, `torch`,
`beaconCage`, `horseSkull`, `cattleBones`, `scaffold`, `ladder`, `bucket`.

## 9. Effects (`fx.json` styles; the engine's particle styles)

`hearthFlame` (a soft HEARTH_GOLD glow, slow particles rising), `hearthLight` (the warm circle on the ground: a ground
decal that scales with the radius — new: a decal the Hearth system sizes), `noHarm` (a pale ring at the feet of everyone
in it, pulsing), `fieldDressing` (small white crosses rising), `triage` (three thin beams), `readTide` (blue lines on the
water where it will stand), `seaFog` (a drifting grey cloud), `ebb` (water draining: foam lines), `floodCall` (a wave front),
`raiseDyke` (dust and a thud), `pump` (water spray), `survey` (a yellow grid on the ground), `rally` (a short gold flash
on each Kinsman), `boardingCharge` (a dust wedge), `fire` (buildings burning: orange particles and black smoke; three
sizes), `douse` (steam), `torch` (a flame on a unit), `beaconFire` (large, visible across a map), `tideFoam` (the water's
edge as it moves), `alarmCone` (a translucent wedge on the ground: the patrol cone), `footprint` (a small dark decal
that fades), `blood` (none: the game shows no blood; a unit dying falls and fades).

## 10. Pictures (2D, an image model; `public/images/`)

Portraits 256² for every speaker (the cast and a generic per faction/unit), in one style: "painted portrait, three-quarter
view, warm side light, flat background in the faction colour, stylized". Campaign chapter pictures 1024×512 (eight: a
fire on a stone on a mud flat; a burning farm; a bone-white hall; a feast table at night; a hill with a fire; a dyke across
a valley; a city wall under siege; an open ledger). Mission pictures 512×256 (one each). Unit icons 64² are made by the
editor from the model (the Icon tab) — for parts looks, a flat coloured glyph (a script draws them: `scripts/icons.mjs`).
Until any of this exists: a script generates a coloured initial-letter portrait per speaker (`scripts/portraits.mjs`).

## 11. Audio (for later; the game ships silent until then)

Music: _The Hearth_ (drone + reed; one voice per peace), _The Tor_ (drums + horn), _The Counting-House_ (clavier),
Corvane's march that stops. Ambience per environment: surf, wind, reeds, gulls, cattle, a city, rain. Unit barks: twenty
lines per faction (select, move, attack, die, idle). SFX: bell, horn, the tide, fire, a sluice chain, a hoe, oars, a
chisel on stone. Voice: none planned for volume 1.

## 12. Order for Book I

What each mission needs beyond the rosters above, in build order (see `book-one.md`):

1. **I.2** Hearth, tentHall, tent, house, granary, dyke, sluice, pump, watchPost; kinsman/kinswoman, dredger, elder;
   tiles saltMud→field; seaThorn, reedClump, rockSalt, drownedWall; clerk + mule; cow; `reach-dawn/noon` environments.
2. **I.1** rowboat, boatman, civilian, patienceWreck, drownedPillar; torch-bearing `horseArcher` on the dunes; `reach-storm`.
3. **I.3** kraalWall, kraalGate, hut, chiefHut, kraalFire, cattlePen, beacon (unlit), pony, cow, herder, spearman,
   oathRider, wiseWoman; Tarin, Brannoc, Ysolt, Mael, Pell (a child: `person` at 0.9); `hills-evening`.
4. **I.4** the spire's halls (a dungeon map of `torStone`/`cobble` with water): drownedTable, jar, book; `eel` and `crab`
   creeps ("a thick grey-green eel", "a dog-sized crab, dark red").
5. **I.5** warden (the armed kinsman), door, stakes, nets, fire fx, torch; the Wick farm (house, granary, `byre`: a low
   DRIFTWOOD box).
6. **I.6** agent, envoy, galley, pavilion; footprint decal; the Wick dogs ("a shaggy grey sheepdog").
7. **I.7** bridge (a stone arch: two cylinders and a box), legionary, prefect, awning; flood fx.
8. **I.8** stoneOfTheCompact (four states), reeds, Kesh, legion squares, `oathRider`.
