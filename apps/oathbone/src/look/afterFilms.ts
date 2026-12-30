/**
 * Where the player looks once a film is over. A film that ends, or is skipped, leaves the camera over its last picture, which may be the
 * other end of the map, in the dark: if nobody of the player's is near there, the view goes to where the most of them are
 */
import type { GameClientApi, GameFramePhase } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'

/** Nearer than this to what is looked at, in cells, somebody is on the picture, or as good as */
const NEAR = 20
/** Who stands this near one another is one crowd */
const CROWD = 12
/** Seconds after a film for who it brings to stand on the map */
const SETTLES = 0.2

/** Where to look instead, if none of `own` is near what is looked at: at whoever has the most of them around */
export function besideThem(focus: Vec2, own: readonly Vec2[]): Vec2 | undefined {
	const near = (one: Vec2, other: Vec2, reach: number) => Math.hypot(one.x - other.x, one.z - other.z) < reach
	if (own.some((one) => near(one, focus, NEAR))) return undefined
	let best: Vec2 | undefined
	let most = 0
	for (const one of own) {
		const around = own.filter((other) => near(one, other, CROWD)).length
		if (around > most) [best, most] = [one, around]
	}
	return best && { x: best.x, z: best.z }
}

/** Seconds since each game's film was over, until it has been seen to */
const over = new WeakMap<GameClientApi, number>()

export const afterFilmPhase: GameFramePhase = {
	name: 'after-films',
	run: ({ dt }, client) => {
		if (client.ui.cinematic()) return void over.set(client, 0)
		const since = over.get(client)
		if (since === undefined) return
		over.set(client, since + dt)
		if (since < SETTLES) return
		over.delete(client)
		const { state, camera } = client
		const own = [...state.entities.values()].filter(({ owner, isUnit }) => isUnit && owner === state.playerId)
		const there = besideThem(
			camera.focus,
			own.map(({ pos }) => pos)
		)
		if (!there) return
		camera.resetView()
		camera.lookAt(there)
	}
}
