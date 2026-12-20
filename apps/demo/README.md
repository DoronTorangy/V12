# Demo

Characters, one at a time, on an empty field: nothing else in the game yet. The first is **Adam**, Mixamo's Brute with the Great Sword Pack.

| To                  | Run                                                        |
| ------------------- | ---------------------------------------------------------- |
| Play it             | `npm run dev -w demo`, open http://localhost:3200/?play    |
| Edit the field      | the same, and open `/?editor`: Save writes into `src/maps` |
| Test the characters | `npm test -w demo`                                         |
| Check the types     | `npm run typecheck -w demo`                                |

## The field

Adam stands at the bottom, four training dummies above him, a line of four more on the left to Bull Rush through, and two sparring knights on the right that fight back. Their blows slow, and every third one stuns, so there is something to try Iron Hide and Berserk on. What dies stands up again a few seconds later where it stood. The whole field is seen: no fog.

## Adam

| Key     | Ability       | What it does                                                                                                                 |
| ------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| passive | Rend          | His attacks make the struck bleed: 9 every half second for 3 seconds                                                         |
| Q       | Cleaving Blow | His next attack within 5 s deals 110 more and comes at once: his swing resets. Swung with the pack's jump attack             |
| W       | Iron Hide     | 3 s: 60% less damage taken, 40% slower, no attacking or casting                                                              |
| E       | Bull Rush     | 6 s: 60% faster while running at an enemy; within 5 of it, dashes at it, throws who is in the way behind him, stuns it 0.5 s |
| R       | Berserk       | 6 s: 250% attack speed; nothing stuns, slows, roots or holds him                                                             |

All four are his from the start, with no levels to learn them by. Numbers are in `ADAM_TUNING` (`src/adam.ts`).

Bull Rush runs at the enemy you sent him at (right-click it) when it is ahead of him, else at the nearest enemy ahead.

## What is where

- `src/adam.ts`: Adam, his abilities and buffs, as data
- `src/rush.ts`: what data cannot say: Bull Rush's charge and dash, and Berserk keeping slows off (an `unstoppable` unit is still slowed)
- `src/rules.ts`: the game, the empty field, the dummies and sparring knights, getting back up
- `src/view.ts`: how it looks: Adam's clips (walks and runs each way, five idles, five swings, five flinches, two deaths, blends between them), the sword in his hand, what each ability draws
- `public/models/adam/adam.glb`: the Brute and all 51 clips of Mixamo's Great Sword Pack. It is not in the repository (Adobe's terms let a game ship Mixamo's files, not a source tree hand them out): download the Brute (FBX, with skin) and the pack from [Mixamo](https://www.mixamo.com) with your own Adobe account, unzipped into one folder, and make the file with the repository's `scripts/mixamo.mjs`:

```sh
node scripts/mixamo.mjs <the pack, unzipped> apps/demo/public/models/adam/adam.glb --character <folder>/Brute.fbx
```

(it needs FBX2glTF: `npm i fbx2gltf`, or `--fbx2gltf <its program>`)

## The next character

A file of its own beside `src/adam.ts`, its unit and kit given in `src/rules.ts`, its look in `src/view.ts`, and a place for it on the field.
