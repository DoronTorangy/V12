/** What the drawn sea is told of the game: the rules' tide (`game/lib/tide.ts`) is seen as it creeps in, and rocks in the sea are struck by it */
import type { GameFramePhase } from '@v12-engine/client'
import { LocalSession, type World } from '@v12-engine/engine'
import { tideNow } from '../game/lib/tide'
import { flood, type FloodLook } from './horizon/flood'

/** The models that stand in deep water, and how far their feet reach at their own size, in cells */
const ROCKS: [name: RegExp, radius: number][] = [
	[/sea_stack/, 2.1],
	[/wreck_(bow|stern)/, 1.6],
	[/rock_medium/, 0.9]
]
/** How long the tide has to stand still before the ground's own water is drawn again, in seconds */
const STILL = 2

let known: World | undefined
/** The look of the tide there is, and which that is of */
let tideLook: { look: FloodLook; path: string } | undefined
let still = 0

function rocksOf({ doodads }: LocalSession): typeof flood.rocks {
	return doodads.flatMap(({ model, x, z, scale }) => {
		const rock = ROCKS.find(([name]) => name.test(model))
		return rock ? [{ x, z, radius: rock[1] * (typeof scale === 'number' ? scale : (scale?.[0] ?? 1)) }] : []
	})
}

export const seaPhase: GameFramePhase = {
	name: 'oathbone.sea',
	run({ dt }, client) {
		const { session } = client
		if (!(session instanceof LocalSession)) return
		const { world } = session
		if (world !== known) {
			known = world
			if (tideLook) flood.lay()
			tideLook = undefined
			flood.rising = false
			flood.rocks = rocksOf(session)
		}
		const tide = tideNow(world)
		// (a film's own flood is the film's)
		if (!tide || (flood.look && flood.look !== tideLook?.look)) return
		if (tideLook?.path !== tide.path) {
			tideLook = { path: tide.path, look: { path: world.map.path(tide.path).points, width: tide.width, surface: tide.surface, front: 0 } }
			flood.lay(tideLook.look, tide.at)
		}
		// the rules move it once a second: it is seen to go evenly, a little behind
		const step = Math.max(tide.speed, (tide.at - flood.at) * 0.6) * dt
		const at = Math.min(tide.at, flood.at + step)
		still = at === flood.at ? still + dt : 0
		flood.rising = still < STILL
		flood.lay(tideLook.look, at, 0, tide.speed)
	}
}
