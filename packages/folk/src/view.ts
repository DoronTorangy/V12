import type { GameView } from '@v12-engine/client'

/** How the five races look: their models, how they strike and bleed and die (`looks.ts`), and their effects (`effects/`) */
export { effects, PICTURES, spells, wildsSpell } from './effects'
export { looks, setDownLooks, townLooks } from './looks'
export { hallLooks } from './halls'
export { builders, type HallFacts } from './halls/look'
export { cloud, flames, motes, steam } from './halls/effects'
export { iconOf, icons } from './icons'
export { risen } from './risen'
export { stateModel, statesOf } from './states'
export { acting, type ActingClip, actingClips, actingStrides, beside, evened } from './acting'
export { moved, moves, type Move } from './moves'

/** Q and E are abilities and tools of theirs: the camera, which turns by them, does so with Alt held alone */
export const input: GameView['input'] = {
	keys: { actions: { change: { 'camera.turnLeft': { default: ['Alt+KeyQ'] }, 'camera.turnRight': { default: ['Alt+KeyE'] } } } }
}
