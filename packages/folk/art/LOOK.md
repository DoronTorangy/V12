# How the dark look is made

For whoever makes the next race. The Coldforge (`coldforge.py`, `kiln.py`, `kilngear.py`) are the pattern. Read `kiln.py` first: most of the look is there.

**What it is.** People after thirty years of war. Dark in what happened to them, not in tone. Before you draw one, say in a line what they lost, what they still carry, and who they stand next to: the docstring of each maker is that line, and every piece on the model answers to it.

**Materials.** Real stuffs, each a painter that lays itself on a card in metres (so two pieces side by side have the same grain): fired clay, black iron with rust, hide, felt, rags, fur, split wood, bone. Each has four layers: a dull ground, large clouds of a second tone, its own structure (threads, scales, bricks) broken up by noise so that it never repeats, and what wears it (soot, a pale chipped lip, a worn edge). Write `c.high` too: the light on it comes from there. No gold, no gems, no bright trim. What was once painted is still there, nearly gone.

**Shapes.** Keep the outline and every clip. Nothing whole: `rip` on `robe`, `flap`, `tail`, `cape`, `ragged(u, seed)` on an edge, one shoulder in plate and the other in rags. Fur in tufts that stand out of the edge (`mantle`, `fringe`), strips wound round a limb turn over turn (`bindings`). Cloth has a rim and an inside, and hangs down in the rest pose.

**Wear.** `finish(k)` goes over every card at the end (rime, veins, char, ash, mud from the foot up), so do not paint those by hand. It leaves faces half alone.

**Tiers.** The first tier wears what it owned; the second pieces of armour that do not match; the third and the heroes whole sets that were broken and mended. More battles, not more gold.

**The owner's colour.** Never the strip of cloth in front: each race has its own way. The Coldforge have a glazed plate on one shoulder with the print of a hand, bound rags on the arms, a scarf. One large worn piece on each that is seen from above, small rags beside it. It must look as old as the rest: about a third duller and darker than the pure colour. The look says `teamWorn: 1` (`WORN` in `src/looks.ts`), and then the game lays the colour on what you painted: **what is grey takes the colour**, as light and as dull as the grey is, and **what has a colour of its own keeps it**: mud, a scorched rim, a hole with the lining behind it. So say `team=True`, paint folds, weave and prints in greys, and let `kiln.worn` (from `finish`) darken it and put mud and burns on it in brown. A race that is not remade yet has no `teamWorn` and looks as before.

**Told apart by value.** From the play camera colour is gone and only light and dark is left. So every one of them has three values far apart: something bone pale (a mask, bandages, horn), something nearly black (iron), something in the middle (grey felt, hide). Which of the three is the largest is what tells one kind from the next.

**One strong colour.** Ember orange, and only where something burns (`burns(c, much, around)`). The rest stays between dull brown and grey. In the first state there is little of it, so it counts.

**Faces.** The face is the brightest quiet place on the model: nothing dark within a hand of the eyes. A unit's head is one half, mirrored: whatever you paint near its middle comes twice and reads as a pattern, so put scars and cracks at the sides. A hero's head is not mirrored (`side=1`, `-1` in `heads/looks.py`): give each a wound of their own. Tired: heavy lids, sunk cheeks, a mouth that is shut.

**States.** One maker, asked three times: `now('laststand')` in the middle of it changes a colour, leaves out a plate, adds a bandage. `states.STATES[state] = again(state)` has `build.py` write `<id>.<state>.glb` beside the unit, on its joints and without clips. Keep every chain and joint in all states, with the same names in the same places. What they hold can have a state too: a thing of gear named after it (`ember_brand_laststand`) is put into their hands by itself. In the game: `setState(world, player, 'corrupted')`, `look: 'corrupted'` on one unit, `acting(id, { state })` in a film. For beasts and engines `states.over` (paint over the finished one) is often enough.

**Light.** A unit should be a little lighter than dead ground and never have a black patch: no large area under `#3a3034`; cracks and seams may go down to `#1c1416` because they are thin. `Card.lit` brightens and shifts shadows to violet, so choose colours duller than you want them. What glows gets its strength from the look (`glow: halo(1)`), not from the file.

**What went wrong here, so that it need not again.**

- A sine wave for threads, or rings for bandages: fishnet and mummies from the play camera. Break every repeat with noise.
- Frost on every upward face: they look dusted with flour. Little, in specks, on edges.
- Plates in a pale colour with dark spots: a cow. Worn places belong at edges and must be close in tone to the glaze.
- Glowing cracks everywhere: lava people. Most cracks are dark and as thin as a hair.
- Even cracks round every plate: a giraffe. Few and large plates, cracks that run out and begin again, dark brown and not black; they gape only at joints (`clay(…, joints=(.46, .54))`) and where something struck.
- The owner's colour as a clean, even patch: put on yesterday.
- Pale hands with a hard edge at the wrist: white gloves. Soot on them, pale only at the knuckles (`bare` in `coldforge.py`).
- The body's own pattern (brick, plate) down to between the legs: underpants. Close the apron, or put a short fauld over it.
- Anything thin and many (feathers, straps): ropes from above. Fewer, broader, some broken, with gaps.
- Hair in a few thick pale locks: claws. Many thin ones, darker at the root.
- A great block of pale fire: the game's glow turns it into a white hole, and nobody looks at the face. Dark between the tongues, pale only at the heart of each (`burning_hair`).
- A great weapon held upright at rest hides who holds it. Low and to the side: `clips.two_handed(r, rh=…, rw=…)` with `rw` pointing down; the talking clips follow it.
- A state that is only another paint: from above nobody sees it. Change the outline too (more hair and feathers gone, a bound shoulder instead of a plate, horn standing out).
- Judging it on a grey ground from close: look at it from the play camera, on `blight` and `coldmountain`, walking.

**A second face.** A hero whose face is modelled with something on it, or who once needs another one, gets joints for it, not another head. `sober` in a `Look` (`heads/sober.py`) takes a grin off in every film clip and leaves it in play (Fusewick). `smile` (`heads/smile.py`) is turned by one clip alone, `Sit_Warm` (Ashka). At rest the face is as it was. Both change the joints, so build the model in all its states and then its acting clips. A smile needs the frown to let go as well, or it is a sneer.

**Their halls** (`halls/coldforge.py`). The part's own picture keeps what is large (soot, light, the sign), and `over(…)` lays the near surface on it: `kilned` (slag for great walls, brick for small ones), `hewn`, `glazed`, `horned`, `iron`, `timber`, `ashes`. Every fire put in writes itself into `b.soots`, and the walls blacken over it by themselves. `worn: true` in the race's `builders(…)` is the halls' `teamWorn`: paint cloth in greys, burns and signs in brown. What is built is grey and cold (slag, soot, `COLD` blue-black in the joints): their fire is going out, so the fire and the one worn cloth are the only orange. Every fire is painted by `burning(t, heat)`, yellow-white low down and deep red to dark at its edge, and darker than seems right: daylight comes on top, and a bright one turns salmon. What went wrong: cloth in one even grey becomes a sheet of pure colour; brown over most of it, and nobody sees whose hall it is. A fire painted white goes flat in the glow: tongues, and white only at the foot. Chips from round noise are spots; flakes have corners (`cells`).

## Brinehold (`brinehold.py`, `brine.py`, `brinegear.py`)

Everything has been under water and somebody went down and fetched it. `brine.py` is their `kiln.py`: the stuffs (`bronze`, `iron`, `gilt`, `oilskin`, `canvas`, `fishskin`, `whalebone`, `planks`, `roped`, `ropeturns`), what grows (`barnacled` painted, `barnacles`, `coral`, `weed` standing out), what hangs (`rings`, `cable`, `hung`), and `finish(k, tide)`: salt in specks, a crooked white line where the last tide stood, dark and green under it, burnt cloth in `laststand`.

**The owner's colour** is an old flag: `owners(folds, …)` paints one, bleached, brown with old water from the foot up, holes near its hem. It is worn as a cloak, a cowl, a stole, wound about the hips or the rim of a wheel. A cloak is cut in one piece (`cloak`): `Kin.cape` mirrors one half, and stains that come twice side by side look like an ink blot. `sign`: the lamp over three waves, painted on it once.

**Green is theirs, light is rare.** Cold sea green (`BRONZE`, `gilt`: dark, with brass left along the edges alone) is only in the bronze and in the flags; the oilskin is black and brown and never yellow again; heroes are dyed like their soldiers and told from them by size and one thing each (the wheel, the jaw and the hat with teeth, the arms of the kraken); the pale light (`drowned_light`) only where there is magic: a lure, a lamp, the ring in a seer's hand, never on a soldier.

**Light from above.** Dark is what they are, not how they are painted: `soaked` lifts all that is high on a body and looks up (helm, shoulders, hat, upper back) by half, and lays salt on it; the lower parts stay dark. The oilskin is wet slate and never black, the face of a shield the clearest piece of the owner's colour, and each kind has one pale thing seen from above (coral on a shoulder, harpoon heads of bone, a straw hat, a jaw). Tried with twenty of them in a fight on the causeway, from the play camera. `k.lift` is how much of it a body takes (1 by itself): little for who wears long pale cloth or is all back, or they are white in cold light (pearlseer .35, deepcaller .08, villagers .12). Look at them on the causeway and not only on grey: linen that is grey there is white here.

**States.** `laststand` for all who fight: burnt patches and soot from `soaked`, a `sling` of torn sail across the chest (`bandage` is for a limb: across a chest its strips are a zigzag). `refugee` for the three of the harbour in `townsfolk.py`: one blanket in one piece (`mantle`, not mirrored: a mirrored one is a breastplate), a load on the back, mud to the knee. They stand by `waiting`: arms close, a hand at the throat, a shiver, a look back; people with nothing in their hands stand like wrestlers otherwise. Which states townsfolk can have: `STATES` there.

**What went wrong here.** Rust and verdigris from a small, sharp noise: leopards. Large and soft, thick at the edges, running downward. Holes strewn evenly over a cloak: print. A few, together, near the hem. Ribs of a shell in black and white: a zebra. White barnacles: pearls. Eyes with white all round them: a king who is startled and not one who frightens.

**Their halls** (`halls/brinehold.py`). One value runs up all of them: `drowned` paints how high the sea stood (`TIDE`): black-green and slick below, broken lines of salt there, bleached and rusty above. Then each stuff its own: `tarred` wreck timber with rust out of its nails, `whale` bone gone yellow, `iron`, `bronze`, `wet_stone`, `reef`, dead `shell`. The owner's cloth (`pennant`, `canvas`) is grey washed out in folds, brown and slimed from its foot, its light dim and green (`LIT`). Cruelty is hung up, where the play camera sees it: cages with what is left of somebody (`gibbet`), split fish (`drying`), rings on a string (`ringed`), a chain that holds the great shell. Known by their outline: the coiled shell, one storey more each tier; a rack of fish; a rock with a nest and half a ship; a turtle's back; a fan behind a globe; a kettle and a crooked chimney; a coil on a roof; a ship's ribs under a crane; a horn on a neck; a basin of red water. What went wrong: the surface `reef` on rock is a polka dot from near (it is for coral), `bone` on a shell made it wood, and what is pale in `view.py` is white in the game.

## Mothveil (`mothveil.py`, `moth.py`, `mothgear.py`, `mothfolk.py`)

Nothing of theirs was forged, tanned or cut from a tree: they have spun it or shed it. `moth.py` is their `kiln.py`: old silk (`silked`), cocoon torn off in a sheet and felted (`matted`), web drawn tight over something dark (`netted`), silk wound round a limb (`wound`), the shell of what is grown (`husked`: nearly black, their throats, forearms and hands), the brown shell a moth came out of (`pupa`), `needle` (bone), `wing`, `down`; what stands out (`antennae`, `ruff`, `needles`, `webbing`), `overcoat` (a second silk over a robe, open before), `amber`, and `finish(k)`: dust, and earth at the foot. No two of the three silks on neighbours: who stands beside a smooth sleeve has a felted one.

**Three values, or they are one lilac cloud.** The first Malcor was beautiful on grey and a pale smear in the mist. Since then each has ivory, something nearly black beside it (shell at the throat and to the elbows, the robe under the coat, the feelers) and the owner's colour. The light of their wood is violet and dyes every shadow, so the dark tones are mixed warm (`#271f21`, not `#28212d`) and the silk is ivory, never lilac: the race's violet is the owner's colour and the light's work.

**One warm thing.** `AMBER`: the iris of the eye-spots on their wings, and a drop of resin with something small in it at the throat. The only fire they have is in the lamp cocoons (`ember`): lampkeeper, lullwing. Everything else of theirs that gives light is their eyes.

**The owner's colour** is dyed silk or the scales of a wing (`owners`, `wing(team=True)`), so it has veins, bands and an eye-spot in amber that `teamWorn` leaves alone. Where: hind wings (Sylie, lullwing), wing cases (gloomstitch, thornmantle, lampkeeper), the mantle that closes about him (Malcor), a cape cut like two wings (duskneedle, hushweaver), a veil from the crown to the heels (veildancer), a kerchief (silkspinner), the cloth over the back (Vesh, gloomstag), a girth (sporelobber).

**Eyes.** Dark all through with one light far in (`shining`, painted, for soldiers); the heroes have eyeballs with a white that is nearly black and `shine` (`heads/paint.py`), so they look at who speaks and still light up. White all round the iris was a startled doll. Malcor has a face, not a mask: he carries the heaviest scenes. The mask is pushed up on his brow, where the play camera meets it first; in `laststand` he has left it behind.

**Told apart from above:** two standing wings and a ring of glass (Malcor), four wings flat out (Sylie), black and eight legs (Vesh), a bent back between two wing cases (gloomstitch), a cocoon as large as she is (silkspinner), a hoop of web (hushweaver), a lamp on a pole (lampkeeper), a veil and tails (veildancer), a cape like a moth at rest (duskneedle).

**States.** `scarred` for all who fight, from the night their village burnt: `burnt()` is asked by the stuffs themselves (holes with a black edge and a brown one, soot from below, shells split and drawn together with web) and by each maker for what is gone from the outline (a wing half as long, a hoop open on one side, Sylie's hair burnt short). `laststand`: the same people, what is left sewn with thick thread, ash drawn over the eyes with three fingers.

**What went wrong here.** `fur()` of `stuff.py` on anything pale: the scales of a fish; `quiet` in `mothveil.py` paints a short coat that lies one way. Wrinkles or warts from a small sharp noise: camouflage. Bits of bark strewn evenly over felt: a leopard; they drift now, thick here and none there. Needles or down in even rows over the mouth: teeth. A torn edge out of one sine: a flower. Silk in vertical stripes on a bodice: a zebra.

**A state is painted late.** The cards are painted after the world is itself again, so a stuff that asks `burnt()` while painting got no answer: whole wings on a burnt shape, and the trial pictures did not show it. `painted_as` in `mothveil.py` (as in `coldforge.py`) paints each card in its own state. Look at states only in files that came out of the real build.

**Their Unburied** (`dead` in `mothveil.py`) are made out of a body that is torn already (state `unburied` in `moth.py`), then gone over by `unburied.py`. What makes them moths yet is done last: wings that stood up hang, the left one from its root, one feeler is broken in the middle, the down moults from over the ribs. No violet in what is dead (`unviolet`), of the owner's colour one rag (`one_rag`): many small spots of it were a cow.

**The mouth in a film.** An open jaw on a narrow face is a square hole. `corners` in `heads/sculpt.py` says how much of the mouth's width drops with the jaw (small: the corners stay shut), long upper teeth and a dark gum hide the roots, and `MUTTERS` in the film kit (`apps/oathbone/src/cinematics/kit/looks.ts`) halves the reach of Malcor's and Sylie's jaw in speech; a shout keeps all of it.

**Villagers** (`mothfolk.py`: `wood_mother`, `wood_elder`, `wood_child_1`, `wood_child_2`) wear nobody's colour, and a pupa's felt where the soldiers have shell. The silks of the fighters made lilac statues of them; so their clothes are wool, each dyed its own (wine, slate, moss, old ochre), their shawls ivory, their hair brown, ash or black, and `living` takes the violet out of every shadow, last of all. A child is not a small woman: its `Kin` has no waist.

## Hair of strands

Ashka's is the first (`ashkas_mane` in `coldforge.py`): `Hair.ribbon` lays flat ribbons over the close cap (`roots`), each painted as single hairs with nothing between them (`wisps`), in layers: from the scalp, then combed over the crown. They go with chains of their own by how far down the ribbon one is (`Along`), not by which joint is near. The client swings those chains by itself: `HAIR` in `src/looks.ts` names them (`ModelDef.hangs`). Keep the same chains in every state, and make `acting.py` and `duel.py -- bake` again when they change.

The other heroes' came from the locks they had: after `Hair.strands` a `lock` is laid as ribbons (`parted`) along the same line, on the chains `hang` and `along` give it; a stub shorter than half a head stays a solid rope, for ribbons that short show the skin. `beard` keeps a thinner rope under its hairs. Built small, a model does not fit the lighter levels of the full one: build it in full and run `lod.mjs` before judging it from afar.
