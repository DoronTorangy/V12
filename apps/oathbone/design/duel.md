# The Hill: a duel, a rescue, two armies

A film of two and a half minutes, without a spoken word. It plays at `/?duel` (`&t=62` starts it at its 62nd second) and is rendered to a video file by V12.

One rule over all others: **weight**. Every blow has a wind-up, a moment where it lands and stops, and a body that carries what is left of it. Nobody
stands and waits for a turn. Whoever is hit pays for it for the rest of the film: limps, bleeds, holds the arm closer.

## Who

- **Ashka** of Coldforge (`cinderhart`), the ember brand in both hands. She has already lost the battle around her. She does not step back.
- **Skarneth** (`skarneth`), the vow cleaver in one hand. Drawn 1.45 times as tall as she. He is never in a hurry. He begins by playing with her.
- **Orsen** of Brinehold (`tidesworn`), the anchor maul: slow, each blow moves the earth.
- **Sylie** of the Mothveil (`palewing`), the wing blade: fast, in the air half the time.
- At the end **Torrun** of the Windhollow and every other hero, at the head of what is left of four peoples.

## Where

The map `duel`. A bare hill, its top flat for 18 metres round the middle **C**, then falling away on all sides, about 9 metres high.
East (+x) is Skarneth's side: his army comes out of the fog there. West (−x) is theirs. The camera likes to look north (yaw 0) with Ashka left, him right.

- The top and the slopes are **covered with the dead** of all five peoples, broken shields, planted spears, torn banners, skulls, ribs. Within 9 m of C they lie
  flat and low enough to fight over (nothing higher than 0.35 m); further out they are heaped, up to 1.5 m.
- Heavy rain, puddles that hold the light, mud. Fog closes the world at about 45 m; behind it, now and then, lightning draws the outline of dead trees and
  of siege works. Lightning is the key light: cold, from the north-east, three or four hard blinks. Between: blue-black, the only warmth is Ashka's brand.
- **Loose things**: about sixty skulls, helmets and bones on the top that are pushed, kicked and rolled by feet, by who falls and who slides, by the ring of a
  hard blow, and that roll down where the hill does. Worked out before the film is shown, so it is the same every time and in slow motion too.

## The film

| from | what happens                                                                                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Black. Rain. Thunder. Low over the dead: a skull fills with water, a hand, a banner that will not lie still.                                                                     |
| 8    | Lightning: two stand on the hill, twelve metres apart. Her breath. His head comes up.                                                                                            |
| 11   | **They run.** The first blow: blade on blade, the rain thrown off in a ring, half a second that lasts three.                                                                     |
| 15   | **Five blows, no pause.** High, low, a spin; she goes under the wide one and opens his thigh.                                                                                    |
| 22   | **The lock.** Blades crossed at their faces. He leans. Her heels plough a furrow through skulls. She lets go sideways and he falls past her.                                     |
| 30   | **Thrown.** His backhand takes her off her feet. She lands, rolls, the brand is gone. She crawls for it; the cleaver splits the ground where she was.                            |
| 38   | **Fury.** She has it again, and it burns. Three blows drive him back, the last across his face. He goes to one knee. He touches the blood, and gets up.                          |
| 49   | **He stops playing.** He catches her wrist, breaks her guard, a knee, and the cleaver through her side. She is on her knees. He raises it for the last blow.                     |
| 61   | It comes down **and is stopped**: an anchor maul, out of the fog, a hand's breadth over her head.                                                                                |
| 63   | Orsen heaves it off. White wings behind Skarneth: Sylie's blade across his back. Orsen's second blow puts him six metres away. Sylie has Ashka by the arm. She stands.           |
| 73   | **Three against one.** Orsen low, Sylie high from behind his shoulder, Ashka through the middle. He holds all three.                                                             |
| 78   | **He hits back.** Orsen by the collar and into the mud; Sylie struck out of the air; Ashka slides beneath the cleaver, over the bones, and cuts the tendon.                      |
| 89   | Orsen's blow from below: a horn breaks. Sylie comes down with both feet. All three at once: he slides, on his heels, through the dead.                                           |
| 99   | **Step by step** they drive him back, a blow to each step, to the edge of the fog.                                                                                               |
| 108  | He stands there, bent, bleeding. His shoulders shake. **He is laughing.** Behind him, in the fog, eyes: ten, a hundred, all of it. The dead army walks out and stops behind him. |
| 123  | The three do not move. The ground trembles. Behind them horns; banners of four peoples come through the fog, Torrun first.                                                       |
| 132  | **Face to face**, from the side, long lens: his head right, theirs left, one behind the other, each a little further on. Rain between them. Closer. Lightning.                   |
| 140  | They break forward. **Black.**                                                                                                                                                   |
| 142  | One stroke of iron: **OATHBONE**, in black iron, thrown in on chains that snap taut and swing; blood hits it, runs down, drips. The last chain settles.                        |
| 152  | End.                                                                                                                                                                             |

## Places and measures

Everything two bodies do together is played in one frame, the **stage**: metres of the rigs, its middle at C, `K = 1.7` metres of the map to one of the stage.
A clip `Duel_<part>_<who>` starts and ends where the script says and moves over the place on the ground where the hips are; the film has every one of them go along those (`way` in `fight.ts`), facing 0, scale K.

## Making it again

```bash
# the fight: its clips, then what the film knows of it (`src/cinematics/duel/fight.json`)
blender --background --factory-startup --python packages/folk/art/duel.py -- bake
blender --background --factory-startup --python packages/folk/art/duel.py -- tell
# the video, with the game's server running (from `apps/oathbone`)
node ../../packages/create/v12.mjs film 'http://localhost:3527/?duel' --out duel.mp4 --size 1920x1080 --fps 60 --quality best
```

`/?duel&alone` leaves out the armies and the name, for looking at the fight. `npx tsx --conditions=@v12-engine/source scripts/blocked.ts` tells in which shots
somebody stands before who they are of, and from where the way is clear.
