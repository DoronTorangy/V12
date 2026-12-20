import type { Cut } from '@v12-engine/client'
import { type GameMap, mapsFrom } from '@v12-engine/engine'
import { asGameScene, cinematicScene, type GameScene } from '@v12-engine/client/app'
import reach from './menu-reach.vgmap.json'

/*
 * The menus' living scene (`book-two.md` D20, §7b, T51): Hollin's Reach at dusk in Year 8 (`menu-reach.vgmap.json`,
 * made by `scripts/maps/menu-reach.ts`), the world running — the Hearth's fire, smoke from the roofs, people between
 * the houses, gulls over the quay — under a camera that drifts slowly through five shots and round again: the Hearth,
 * the quay, the dyke and the sea, the fields with people in them, the hall's lanterns coming on. Played behind the
 * start screen's and the campaign menu's panels; a chapter hovered on the campaign menu cuts to its shot
 * (`cueShot`). The game's code is fetched as the scene first plays (the start screen shows at once), at the lowest
 * quality, and the client stops drawing it while the page is hidden. One scene per book's people: Books I–II the Reach
 */

/** The menu's map, read as a map file is, framed: its bounds' corner is where the shots' places start */
const map: GameMap = mapsFrom({ './menu-reach.vgmap.json': reach })['menu-reach']
const corner = { x: map.bounds?.x ?? 0, z: map.bounds?.z ?? 0 }

/** A shot of the scene: where it looks, from how far and which way, how long it drifts, and the hour it eases to */
interface Shot {
	at: { x: number; z: number }
	distance: number
	yaw: number
	pitch: number
	seconds: number
	hour?: number
}

/** The five shots, in the play area's own cells */
export const SHOTS: Record<string, Shot> = {
	hearth: { at: { x: 48, z: 101 }, distance: 20, yaw: 0.5, pitch: 0.5, seconds: 11, hour: 18.6 },
	quay: { at: { x: 40, z: 9 }, distance: 24, yaw: 2.6, pitch: 0.45, seconds: 10 },
	dyke: { at: { x: 62, z: 34 }, distance: 36, yaw: 3.2, pitch: 0.42, seconds: 10 },
	fields: { at: { x: 50, z: 66 }, distance: 30, yaw: 0.9, pitch: 0.55, seconds: 10 },
	lanterns: { at: { x: 56, z: 101 }, distance: 22, yaw: -0.6, pitch: 0.48, seconds: 12, hour: 20.4 }
}
const ORDER = ['hearth', 'quay', 'dyke', 'fields', 'lanterns']

/** The shot each chapter of the campaign menu cuts to as it is hovered */
export const CHAPTER_SHOT: Record<string, string> = { b1: 'hearth', b2: 'lanterns' }

/** What the menus asked the scene to look at next (`cueShot`): the scene takes it up at its next moment */
let asked: string | undefined

/** Asks the living scene to cut to a shot (a chapter hovered) */
export function cueShot(shot: string): void {
	if (SHOTS[shot]) asked = shot
}

/** A shot's pose on the framed map, drifted a share of the way along */
const pose = (shot: Shot, drift: number) => ({
	at: { x: shot.at.x + corner.x + drift * 4, z: shot.at.z + corner.z - drift * 2 },
	distance: shot.distance * (1 - drift * 0.12),
	yaw: shot.yaw + drift * 0.18,
	pitch: shot.pitch
})

/** What a step of the scene's left to go on by itself is: let go quietly when the menu goes and the cut with it */
const quietly = (promise: Promise<unknown>) => void promise.catch(() => {})

/** The scene's camera, shot after shot, round and round; a cue taken at the next half second. It ends as the menu does */
async function drift(cut: Cut): Promise<void> {
	quietly(cut.speed.run(1, 24 * 3600))
	try {
		for (let i = 0; ; i++) {
			const name = asked ?? ORDER[i % ORDER.length]
			asked = undefined
			const shot = SHOTS[name]
			await cut.shot(pose(shot, 0), { seconds: 0, transition: i ? { id: 'dissolve', seconds: 1.4 } : undefined } as never)
			if (shot.hour !== undefined) quietly(cut.env.hour(shot.hour, shot.seconds))
			const steps = Math.round(shot.seconds * 2)
			for (let step = 1; step <= steps && !asked; step++) await cut.camera(pose(shot, step / steps), 0.5, 'linear')
		}
	} catch {
		// the menu left: the cut was stopped under the loop
	}
}

/** The scene, as the menus play it behind them: the game fetched as it first plays */
export const livingScene: GameScene = asGameScene({
	id: 'warden-living',
	name: 'Hollin’s Reach at dusk',
	replays: false,
	async load(context) {
		// the game with its look fetched (`loadGame`): the client is on its way here already
		const [{ game: made }, { loadGame }] = await Promise.all([import('../game'), import('@v12-engine/client')])
		const game = await loadGame(made)
		const scene = cinematicScene({
			id: 'warden-living',
			game,
			map: () => structuredClone(map),
			view: (view) => ({ ...view, world: { ...view.world, quality: { ...view.world?.quality, pick: () => 'low' } } }),
			cinematic: drift,
			skippable: false,
			play: { letterbox: false },
			// it never ends by itself; leaving the menu takes it away
			then: () => {}
		})
		return scene.load(context)
	}
})
