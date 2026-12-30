# The Breaking: the opening's shot list

The film of `src/cinematics/opening.ts` (and `opening/`), 213 seconds, cut to the score's beats (`src/look/breaking.json`). Where the code and this page
disagree, fix one of them. Story: `game.md`, sections 1 and 2.

## What it must tell, without being told

1. Four countries, each beautiful, each different, meet at one stone. It is a morning of peace.
2. The fire-queen asks for something and the old king puts her off, kindly. It is the kindness that breaks it.
3. Winter is already on her: a snowflake does not melt on a hand of fire.
4. She fights him, not to kill him. When she has him down she strikes the stone instead.
5. Everybody is drawn in, each as they are: the storm-shepherd stops it by force, the moth court's knife uses it, the captain saves his king by luck.
6. The stone's heart leaves with her, and the four borders let go: sea, grass, snow, sun.
7. One man in a mask is pleased.

## The ground

The ring is at 100, 100; north is up the map (+z), east is +x. The Meetstone stands in the middle. The four courts keep their quarters: Brinehold
south-west, Coldforge north-east, Windhollow south-east, Mothveil north-west, each come in by its own road.

**The line.** Orsen stands west of the fight, Ashka east, on a line four metres south of the stone. The camera stays south of that line from shot 16 to
shot 50: Orsen is always on the left of the screen looking right, Ashka on the right looking left, the stone behind and between them. Shots straight
down, and straight along the line, are the only ones that cross.

**Depth.** Every shot of people has three layers: something near (a shoulder, a banner, grass, a spear), who it is about, and the land behind (the
stone, a court, a horizon).

## Time

The world runs at the film's speed until 92. In the fight the two come apart (`film.sync`): the world's seconds are slowed where a blow matters,
stand still for a few frames as it lands, and stop altogether from 151 to 154.

| Film      | World does                          | Rate                   |
| --------- | ----------------------------------- | ---------------------- |
| 92–93     | the hammer comes down on the anchor | 0.3                    |
| 93–93.12  | the blow                            | stopped                |
| 108.5–111 | her hammer finds his shoulder       | 0.4                    |
| 120–122   | Vesh in the air behind the king     | 0.2                    |
| 125–127.5 | the lance passes the lens           | 0.2                    |
| 131–146   | the last exchange                   | 0.3, the blows at 0.15 |
| 146–147   | the hammer on its way to the stone  | 0.1                    |
| 151–154   | nothing                             | stopped                |

## Words

Eight lines in the film, none over eight words.

| At    | Who    | Line                              |
| ----- | ------ | --------------------------------- |
| 65.5  | Ashka  | My mountain is going cold.        |
| 69.5  | Ashka  | Our children with it.             |
| 74    | Orsen  | Next year.                        |
| 89.6  | Oma    | Ashka. Don't.                     |
| 112   | Torrun | Enough!                           |
| 128.2 | Harrow | Don't thank me. I closed my eyes. |
| 141.6 | Orsen  | Next year. I swear it.            |
| 199.5 | Malcor | Well struck.                      |

## Light, weather, grade

| Film    | Hour, sky                                                                | Wind, weather                                     | Grade                                                           |
| ------- | ------------------------------------------------------------------------ | ------------------------------------------------- | --------------------------------------------------------------- |
| 0–61    | dawn, 6:10 to 6:50: gold low sun, long shadows, blue haze in the hollows | a light wind in grass and banners                 | warm, saturation 1.12, bloom 0.3                                |
| 61–77   | 6:50                                                                     | the same                                          | the same                                                        |
| 77–89   | 6:50; a cloud's shade comes over                                         | the wind drops to nothing: grass and cloth hang   | saturation down to 0.9, cooler                                  |
| 85      |                                                                          | one snowflake; from 100 a few                     |                                                                 |
| 93–131  | the sun behind thin cloud                                                | wind rises in gusts; snow thickens                | contrast up, grain 0.15                                         |
| 111     | lightning: a white frame, then a storm sky                               | a gale                                            |                                                                 |
| 131–147 | grey, flat                                                               | heavy snow, slow                                  | saturation 0.6, a vignette                                      |
| 147–151 | white                                                                    |                                                   | white flash, 1.6 s to clear                                     |
| 151–161 | no sun: a flat silver light; the heart is the only warm thing            | snow hanging still, then falling                  | saturation 0.35, tinted blue; the heart orange                  |
| 161–182 | a sick yellow evening that came too early                                | sea: gale. Grass: fire and smoke. Then snow on it | each border its own colour: green-grey, orange, white on orange |
| 182–190 | the sun goes out: three flickers, then night in a second and a half      | still                                             | exposure falls to 0.25                                          |
| 190–205 | night; one moth-lamp                                                     | still; moths                                      | violet, vignette 0.6                                            |

## Sound

The score in its eight parts on cue (`breaking-dawn` … `breaking-dark`). Over it: the land's air until 88; from 88 the air is taken out with the
wind (the long quiet); `snowflake` at 96.8; `hammer-on-anchor` at every blow that meets iron; `time-slows` at 142, `heartbeat` under 142–158;
`stone-breaks` at 158, then nothing at all until `heart-comes-out` at 165; `sea-stands-up` 172, `grass-burns` 179, `snow-on-fire` 186,
`sun-goes-out` 193; `clap` alone from 204.

## The shots

Lens in degrees top to bottom (20 long, 34 the game's, 60 wide); `h` is the height of what is looked at, the camera's own height where it says "cam".

### I. Dawn (0–33)

| #   | Film  | Lens, height                        | What moves                                                                                            | Light and colour                                           | Sound         | What we learn                             |
| --- | ----- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------- | ----------------------------------------- |
| 1   | 0–3   | 50, cam 0.5 m in the meadow, level  | fade from black; flowers and grass near, the stone small and dark far behind; the camera rises a hand | first gold on the grass tips                               | air, one bird | it is morning, and quiet                  |
| 2   | 3–9   | 28, cam 3 m over the bay, flying in | over the water to the shore, shingle and salt grass rising to meet us                                 | sea green-gold, sun low to the right                       | score: coast  | the salt coast: the sea keeps to its side |
| 3   | 9–15  | 18 long, cam 14 m                   | a slow rise up the cinder road to the snow shoulders, firs passing near                               | blue shadow, white snow, black slag                        | score: kiln   | the kiln mountains: high and cold         |
| 4   | 15–21 | 34, cam 2 m, sideways               | a track along the top of the gold grass, wind running through it toward us, gold trees behind         | yellow under a wide sky                                    | score: grass  | the high grass: open, restless            |
| 5   | 21–27 | 26, cam 1.8 m, pushing in           | under the moth trees along the moth road, glow plants and petals near                                 | violet shade, green and rose lights                        | score: wood   | the moth wood: it keeps its own dusk      |
| 6   | 27–33 | 30, cam 70 m down to 16 m           | a crane down, turning a third of a circle, to the stone in its ring with the four roads running to it | all four colours in one frame, the ring pale at the middle | score: stone  | they all meet here                        |

### II. The courts (33–65)

| #   | Film    | Lens, height                                                  | What moves                                                                                  | Light and colour                | Sound         | What we learn                                  |
| --- | ------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------- | ------------- | ---------------------------------------------- |
| 7   | 33–36.5 | 30, cam 0.6 m on the salt road, looking up it                 | the Brinehold walk at the lens: shells, spears, Orsen at their head                         | backlit, long shadows toward us | horn; feet    | the sea people, and their king                 |
| 8   | 36.5–40 | 55, h 2.2, beside him                                         | a track with Orsen's face in profile; Harrow a step behind, soft                            | sea-light on an old face        |               | he is old, and tired, and unhurried            |
| 9   | 40–43.5 | 20 long, from the ring up the kiln road                       | the Coldforge come down out of the firs, packed by the lens, Ashka's wings over them        | orange in blue shade; embers    | drums under   | the fire people come from the cold             |
| 10  | 43.5–47 | 50, h 2.3, before her, backing away                           | Ashka three-quarter front; Oma at her shoulder, out of focus                                | her own glow on her face        |               | the forge-queen; somebody older keeps near her |
| 11  | 47–50.5 | 28, cam 2 m, across their way                                 | the Windhollow cross the frame through tall grass, Torrun with his crook, Ilka, Bram        | gold, backlit dust              | wind, kites   | the people of the grass travel light           |
| 12  | 50.5–54 | 60, h 2, low                                                  | Torrun stops, looks up at the sky; the grass leans the other way for a moment               |                                 |               | he reads weather, and something is off         |
| 13  | 54–58   | 24, cam 1.2 m inside the wood, looking out at the bright ring | the Mothveil pass the lens as shapes against the light, lamps swinging, Malcor tallest      | violet near, gold beyond        |               | the moth court comes out of the dark           |
| 14  | 58–61   | 70, h 2.5, a slow push                                        | Malcor's mask, close; Vesh behind his shoulder, soft, smiling at nothing                    | lamp green on the mask          |               | the mask of moth wings                         |
| 15  | 61–65   | 30, cam 45 m, nearly straight down, turning slowly            | the four courts take their quarters round the stone; Ashka and Orsen walk out to the middle | four colours, one pale ring     | score settles | who stands where; two of them step forward     |

### III. The asking (65–93)

| #   | Film    | Lens, height                                         | What moves                                                                   | Light and colour                        | Sound                          | What we learn                        |
| --- | ------- | ---------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------- | ------------------------------ | ------------------------------------ |
| 16  | 65–69   | 35, h 1.7, from the south, Windhollow shoulders near | the two face each other across the frame, the stone between them; she speaks | warm, even                              | "My mountain is going cold."   | she has come to ask                  |
| 17  | 69–73   | 50, over Orsen's shoulder                            | Ashka; her free hand opens toward him                                        | her face lit                            | "Our children with it."        | what she asks for, and why           |
| 18  | 73–77   | 60, over Ashka's wing                                | Orsen looks at the ground, then at her; a small shake of the head            | his face in his own shadow              | "Next year."                   | he refuses, gently, as he always has |
| 19  | 77–80   | 28, cam 9 m behind the Coldforge line                | nobody moves. The banners sink. The grass stops                              | a cloud's shade crosses the ring        | the wind dies; the score stops | the peace was only ever a delay      |
| 20  | 80–82.5 | 70, h 2                                              | Oma's face: her eyes go to Ashka                                             | cooler                                  | nothing                        | the one who knows her is afraid      |
| 21  | 82.5–85 | 50, low under Torrun                                 | he looks straight up                                                         | grey above him                          | nothing                        | something is coming down             |
| 22  | 85–89   | 70 very close, h her hand                            | one snowflake falls through the frame and lands on her open palm. It stays   | the flake white on a glowing hand       | `snowflake`                    | her fire can no longer melt snow     |
| 23  | 89–91   | 75, her eyes                                         | from her hand up to him                                                      |                                         | "Ashka. Don't."                | she has decided                      |
| 24  | 91–93   | 24, cam 0.5 m behind Orsen's legs                    | the hammer rises over her against the pale sun and comes down, slowing       | the sun's flare round the hammer's head | a breath in                    | here it comes                        |

### IV. The fight (93–147)

| #   | Film      | Lens, height                        | What moves                                                                                           | Light and colour                      | Sound                                             | What we learn                               |
| --- | --------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------- | ------------------------------------------- |
| 25  | 93–94.6   | 28, h 1.6, square on from the south | hammer on anchor: sparks, a ring of dust, both held four frames; the camera jolts                    | a white spark frame                   | `hammer-on-anchor`                                | he can stop her, for now                    |
| 26  | 94.6–97   | 40, hand-held beside them           | she drives him: a cut from the side that he turns, a step back each time                             |                                       | iron, breath                                      | she attacks, he only guards                 |
| 27  | 97–99     | 24, cam 0.3 m                       | his heels slide back over the flags toward the lens; her feet follow                                 | dust in the low sun                   | scrape                                            | he is giving ground                         |
| 28  | 99–101    | 30, cam 6 m, three-quarters         | his one answer: the anchor in a wide arc; she springs back; it bites the flags and chips fly         |                                       | a heavy thud                                      | he can still hit; he missed                 |
| 29  | 101–104   | 24, cam 18 m, craning sideways      | the Brinehold and Coldforge lines run at each other across the ring's east side                      | snow starts across the frame          | score: armies                                     | it has spread                               |
| 30  | 104–106   | 35, hand-held at shoulder height    | shields meet blades; a man goes down past the lens                                                   |                                       | iron, shouts                                      | this is what a war looks like from inside   |
| 31  | 106–108.5 | 50, h 1.8                           | Orsen swings too far; she slips it and is inside his guard                                           |                                       |                                                   | his mistake                                 |
| 32  | 108.5–111 | 60, on him                          | her hammer on his shoulder, slowed; he folds and staggers                                            | sparks on shell armour                | `hard-blow`                                       | he is hurt                                  |
| 33  | 111–113   | 24, cam 5 m behind Torrun           | his crook goes up; the bolt comes down between them; she is thrown                                   | one white frame, then storm blue      | `forklight`; "Enough!"                            | the storm-shepherd ends fights his way      |
| 34  | 113–115   | 35, cam 0.4 m                       | Ashka slides to a stop on one knee, embers streaming from her wings; her head comes up               | orange on grey                        |                                                   | she is not ended                            |
| 35  | 115–117   | 60, on Torrun                       | wind tears at him; he lowers the crook                                                               |                                       | the gale arrives                                  | the weather he called will not go back      |
| 36  | 117–119   | 40, behind Orsen                    | he leans on the anchor, breathing. The air behind him fills with moths                               | violet creeping into the frame's edge | a soft flutter                                    | something is behind him                     |
| 37  | 119–122   | 35, hand-held, pushing in           | Vesh out of nowhere, in the air, both hooks high, slowed at the top                                  | violet on steel                       | `redthread`                                       | the moth court's knife was waiting for this |
| 38  | 122–123   | 80, Orsen's eye                     | he sees it, too late                                                                                 |                                       |                                                   |                                             |
| 39  | 123–125   | 60 long, down the line to Harrow    | forty metres off, Harrow winds up and throws                                                         |                                       | `throw`                                           | somebody saw                                |
| 40  | 125–127.5 | 30, on the lance's line             | the lance comes from him to us and past the lens, slowed as it passes                                | steel across the whole frame          | a long whistle                                    |                                             |
| 41  | 127.5–129 | 35, cam 1.5 m                       | it takes Vesh out of the air; Vesh bursts into moths; the lance stands shaking in the ground         |                                       | `runthrough`; "Don't thank me. I closed my eyes." | the captain saved his king, by luck         |
| 42  | 129–131   | 24, cam 30 m, pulling back          | all four courts in it now; lightning far off; snow                                                   | grey-white                            | score swells and breaks off                       | nobody is outside it any more               |
| 43  | 131–135   | 35, behind Ashka, shallow focus     | slowed: she walks through the fighting toward him, nothing touching her                              | colour draining                       | `time-slows`, `heartbeat`                         | only the two of them matter                 |
| 44  | 135–137   | 28, cam 0.7 m before Orsen          | he sets his feet with the stone at his back, anchor across him                                       | the stone huge and dark over him      |                                                   | he will not run                             |
| 45  | 137–139   | 40, side on                         | her spinning blow on his guard; sparks hang in the air                                               |                                       | `hammer-on-anchor`, low                           | he holds once more                          |
| 46  | 139–141   | 24, cam 0.5 m                       | the overhead blow: the guard breaks, he goes down against the stone; time comes back with the impact | dust, a jolt                          | `lastiron-hit`                                    | the anchor fails                            |
| 47  | 141–143.5 | 40, over her shoulder, looking down | Orsen on the ground under the stone, a hand up                                                       |                                       | "Next year. I swear it."                          | the same answer, even now                   |
| 48  | 143.5–145 | 70, her face from below             | her eyes leave him and go up to the stone                                                            | snow on her lashes                    | heartbeat                                         | not him. That                               |
| 49  | 145–147   | 28, cam 1 m, wide of both           | the hammer goes up, very slowly; Oma reaches; Malcor does not move                                   | flat grey                             | heartbeat slowing                                 | everyone sees what she will do              |
| 50  | 147–148   | 20, square on                       | the hammer meets the stone                                                                           | white                                 | `stone-breaks`                                    |                                             |

### V. Nothing, and the heart (148–161)

| #   | Film      | Lens, height                          | What moves                                                                                                                      | Light and colour                   | Sound                          | What we learn             |
| --- | --------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------ | ------------------------- |
| 51  | 148–151   | 34, cam 40 m, straight down           | out of the white: a ring of force runs outward through the courts and the grass; everybody is thrown flat, away from the middle | white clearing to silver           | the break's tail, falling away | it reached everyone       |
| 52  | 151–154   | 35, cam 1.4 m, a slow drift           | nothing moves but the camera: shards and snowflakes hang in the air among the fallen                                            | silver, no shadows                 | nothing at all                 | the world has stopped     |
| 53  | 154–157.5 | 28, cam 0.6 m, looking up             | the heart rises out of the broken stone, turning, beating light                                                                 | the only warm thing in the picture | `heart-comes-out`              | what the stone held       |
| 54  | 157.5–161 | 50, Orsen's fallen hand near and soft | Ashka takes it out of the air and walks away up the kiln road; the light goes with her                                          | warm shrinking into grey           | her steps                      | she has what she came for |

### VI. The borders let go (161–190)

| #   | Film    | Lens, height                                  | What moves                                                                                         | Light and colour                                             | Sound           | What we learn          |
| --- | ------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------- | ---------------------- |
| 55  | 161–168 | 22, cam 1.2 m on the shore                    | the sea draws back off the sand, then stands up, a wall, and walks in over us                      | green-black water, white top                                 | `sea-stands-up` | the tide walks inland  |
| 56  | 168–175 | 30, cam 3 m, sideways                         | fire runs through the gold grass with the wind, faster than the camera                             | orange under black smoke                                     | `grass-burns`   | the grass burns        |
| 57  | 175–182 | 35, tilting up from the fire to the mountains | snow comes down thick into the flames                                                              | white on orange on black                                     | `snow-on-fire`  | snow falls on fire     |
| 58  | 182–190 | 24, cam 90 m over the ring                    | the whole Oathbone; the sun gutters three times and goes out; night crosses the land in a breath | gold to nothing; the fire a red line, the wood's lamps green | `sun-goes-out`  | the night will not end |

### VII. The dark (190–213)

| #   | Film    | Lens, height                      | What moves                                                                   | Light and colour       | Sound                         | What we learn       |
| --- | ------- | --------------------------------- | ---------------------------------------------------------------------------- | ---------------------- | ----------------------------- | ------------------- |
| 59  | 190–193 | none                              | black                                                                        |                        | nothing                       |                     |
| 60  | 193–197 | 40, cam 6 m from the broken stone | out of black: a lamp's glow on the broken stone; somebody stands by it       | violet on black        | one slow `clap`, then another | somebody is pleased |
| 61  | 197–203 | 50 to 70, a slow push             | Malcor, alone, in his mask, clapping slowly; moths round the lamp            | lamp green on the mask | "Well struck."                | he wanted this      |
| 62  | 203–205 | 80, the mask                      | the lamp goes out                                                            | black                  | the last clap                 |                     |
| 63  | 205–213 | none                              | the title, **Oathbone**, and under it _The Breaking_; then to the menu | pale gold on black     | score: the last chord         |                     |

## As it was built, where it left the list

- **Dawn (3–27)**: each country is two and a half seconds of land and three and a half of its people doing one thing (`opening/lands.ts`): a net hauled on the
  shingle by the wreck, the lighthouse behind; kiln children round a fire that dies; the rams run through the high grass with two herders;
  a spinner at the lamp on the moth road.
- **Light**: the sun is low and behind the Meetstone from the first second (`weather.ts`, `LOW_SUN`): whoever stands in the ring has a rim
  and a long shadow toward the lens. Grey and cold after the break.
- **Her first two lines** are both on her face, from her front quarter (67.6–73), not over his shoulder.
- **The fight's one rule**: the lens stays on his free side, the side away from the anchor, so his face is open and the wheel is behind
  his head. On the east-west line (93–111) that is the north, the Meetstone's edge dark at one side of the picture; in the last stand
  (131–147), where he has the stone at his back and she is south of him, it is the east. Two-shots are low and far, framed on the
  heads; between them a single on his face (his answer, 99–101; 131) or on hers (106–108.5). "Next year. I swear it." is on his face,
  and the hammer going up is seen from the stone's foot, on hers.
- **Harrow** does not go into the melee: he steps into the king's empty place at the ring's south-west gap, sees the knife from there,
  and throws; the camera rides the lance (125–127.5).
- **After the bolt** she gets up out of the picture; the shot is Oma's face, who told her not to.
- **No picture from straight above**; the break is seen from the ground before the stone, its pieces hanging: the courts taking their places are a crane that rises from the
  grass south of the ring (61–65), his one answer a medium shot (99–101).
- **The heart and her leaving** are seen from her front: beside the broken stone as she comes to it, then backing away up her road
  before her, the stone and the fallen behind.
- **The grass fire** has a herd of rams running out of the smoke at the lens (168–175).
- **The palm** is two seconds (85–87), then her face.
- **Behind the black** before the first frame the film shows one second of every place it cuts to and each effect once (`film.warm`),
  so no cut waits for ground or an effect's first use.
- **The sea** comes in at the lighthouse, its lamp lit, seen from the shore behind five netmenders who run; cut as it falls.
- **The break** throws everybody, the king too.
- **The skip hint** shows as the film begins and after a key or the mouse, not over the whole of it (`quietSkip` in the kit).

## What stands in for what

Kept in one place each (`opening/cast.ts`): a stand-in is a line there, swapped when the real thing lands.

| In the film now                                                                                                    | Where                  | What it stands in for                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `campfire`, `embers` lit again every 2.6 s at sixty-four places                                                    | `after.ts`, `BURNS`    | grass that burns (the engine's fire is the rules' and the film's world stands still)                    |
| a snowflake drawn by the page, pinned over her palm                                                                | `asking.ts`            | a flake in the world, with depth of field on it                                                         |
| the title card drawn by the page                                                                                   | `kit.ts`, `title`      | the game's own title lettering, when there is one                                                       |
| the game's clips for most blows (`Melee_2H_Attack_*`, `Hit_A`, `Death_A` forwards and backwards, `Throw`, `Cheer`) | `fight.ts`             | clips made for the film, as the seven in `art/film.py` are (ask, palm, take, refuse, guard, down, clap) |
| the game's `skybreak`, `lightning`, `thread-drawn`, `veil-dust`, `sunburst`, `essence`, `highwater`                | `fight.ts`, `after.ts` | the heroes' new effects from the spells' work, where they are better                                    |
| no banners, seats, tents or arms in the ground beyond what the map has                                             | `cast.ts`, `THINGS`    | the scenery of `public/models/harrowfell`, set by the map or added here as things                           |
| `heartstone_cracked.glb` is not used                                                                               |                        | the heart that cracks in her hand as she leaves, if the story wants it seen                             |

What was built differs from the list above in places: the numbers that hold are the code's (`opening/*.ts`), each shot under its number.
