// A scene that is only a cinematic, on melee's view (`./melee`)
import { cinematicScene } from '@v12-engine/client/app'
import { meleeLoaded } from './melee'
import { melee } from '#example/games/melee/index'
import { sandboxWorld } from './sandboxWorld'

/**
 * The intro: a scene that is only a cinematic (`cinematicScene`), over the sandbox's map, made to show every lane of a
 * cinematic at work. It plays melee's cinematic `intro` (`games/melee/view/intro.tsx`: its file, its hooks, its
 * parts of interface). Six sections over 32 s: dawn over the player's base (a fade from black, a cold tint, a title
 * card, the hour at six), the hero (followed by the camera, in focus, tinted, cheering, a label pinned over her, her live
 * face as she speaks), the battle (a dissolve and a whoosh, a wait for a key that gives up, a horn, the camera held on a
 * creep camp as it blows up: an explosion with a shockwave, the ground cracked and burning, rubble, fire and smoke, then
 * four more and a lightning strike, with slow motion, flashes, shakes and drums, the player's side cheering through
 * melee's own lane), the river (a wipe, the music ducked under a line, a peasant hidden), the march (the world let
 * run while the army goes for the river, the camera following five of them) and the enemy (an iris on their town
 * hall, a choice that answers itself, the evening, a fade out). The world stands still but for the march
 */
export const introScene = cinematicScene({
	id: 'intro',
	name: 'Intro',
	game: meleeLoaded,
	world: async () => (await sandboxWorld(melee, { full: true })).world,
	cinematic: 'intro',
	then: {}
})
