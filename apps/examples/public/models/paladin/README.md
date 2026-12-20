# The Oathbound's characters (showcase-paladin)

The six characters of the Paladin's fight are Mixamo's. Adobe's terms let a game ship them, but not a source tree
hand them out as files, so the repository does not carry them (`.gitignore`). Without them the example opens and says so
over an empty glade; the docs' banner does not need them (it draws the shared art's knight).

To make them, download each from [Mixamo](https://www.mixamo.com) with your own Adobe account (FBX, with skin), with
the animation packs below (unzipped, one folder each), and make each one GLB with all its clips:

```sh
npm i fbx2gltf   # once: what reads FBX (an x86 program on a Mac, which runs under Rosetta)
node scripts/mixamo.mjs <folder> apps/examples/public/models/paladin/<file>.glb --character <folder>/<character>.fbx
```

| File            | Character             | Clips                                                                                                                                                                                                                 |
| --------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paladin.glb`   | Paladin (Sir Aldric)  | Pro Sword And Shield Pack, and Battlecry, Big Hit, Draw Sword (2), Falling To Knees In Prayer, Ghost Floating Pose, Kneeling Prayer To Standing, Long Yell, Sheath Sword (2), Shield Throw, Spin Attack, Stand Up From Back |
| `swordsman.glb` | Castle Guard 01       | Pro Sword And Shield Pack, Draw Sword (2), Sheath Sword (2)                                                                                                                                                           |
| `knight.glb`    | Knight D Pelegrini    | Great Sword Pack, Draw A Great Sword (2), Spell Cast, Two Handed Sword Death (2)                                                                                                                                       |
| `archer.glb`    | Erika Archer          | Pro Longbow Pack                                                                                                                                                                                                      |
| `sorceress.glb` | Medea or Maria J J Ong | Pro Magic Pack                                                                                                                                                                                                        |
| `priestess.glb` | the other of the two  | Pro Magic Pack                                                                                                                                                                                                        |

Put each extra clip's FBX in the character's folder with its pack. A clip is named after its file, in lower case with
`_` for what is not a letter or a digit (`Sword And Shield Slash (2).fbx` is `sword_and_shield_slash_2`): the example
asks for its clips by those names (`src/examples/showcase/paladin/looks.ts`). A character in dark plate may want
`--lift 2.5` to be seen at dusk.
