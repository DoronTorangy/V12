/** What the player aims: how far it goes as a thin ring, and the ground it will cover, in one pale blue whoever's ability it is */
import type { AimShown, GameClientApi } from '@v12-engine/client'
import type { AimShape, Vec2 } from '@v12-engine/engine'
import { GroundMark } from './ground'

const COLOR = '#a6e4ff'
interface Aimed {
	range?: { radius: number; mark: GroundMark }
	areas: { key: string; mark: GroundMark }[]
}
const shown = new WeakMap<GameClientApi, Aimed>()

/** Where what is aimed lies: no farther than it can go */
function aimedAt({ from, range, at, clamp, pointer }: AimShown): Vec2 | null {
	if (at === 'caster' || !pointer) return at === 'caster' ? from : null
	const [dx, dz] = [pointer.x - from.x, pointer.z - from.z]
	const far = Math.hypot(dx, dz)
	return clamp && range && far > range ? { x: from.x + (dx / far) * range, z: from.z + (dz / far) * range } : pointer
}

export function drawAim(aim: AimShown | undefined, client: GameClientApi): void {
	let now = shown.get(client)
	if (!aim && !now) return
	if (!now) shown.set(client, (now = { areas: [] }))
	const { terrain } = client.session
	// how far it goes: nothing round one that reaches everywhere
	const radius = aim?.range !== undefined && aim.range < 60 ? aim.range : undefined
	if (now.range && now.range.radius !== radius) {
		now.range.mark.stop()
		now.range = undefined
	}
	if (aim && radius) {
		now.range ??= { radius, mark: new GroundMark(client.fx, terrain, { shape: 'circle', radius }, { color: COLOR, line: 0.6, thin: true }) }
		now.range.mark.place(aim.from, 0)
	}
	// what it covers
	const to = aim && aimedAt(aim)
	const pieces: { area: AimShape; from: Vec2; to: Vec2 }[] = !aim
		? []
		: aim.pieces
			? (aim.pieces(aim.pointer) ?? []).map(({ at, heading = 0, ...area }) => ({
					area: area as AimShape,
					from: { x: at.x - Math.sin(heading), z: at.z - Math.cos(heading) },
					to: at
				}))
			: aim.area && to
				? [{ area: aim.area, from: aim.from, to }]
				: []
	pieces.forEach(({ area, from, to }, i) => {
		const key = JSON.stringify(area)
		const had = now.areas[i]
		if (had?.key !== key) {
			had?.mark.stop()
			now.areas[i] = { key, mark: new GroundMark(client.fx, terrain, area, { color: COLOR, fill: 0.5, arrows: area.shape === 'line' }) }
		}
		const { mark } = now.areas[i]
		// (a piece that goes off from its place is laid there: `from` and `to` are for what is aimed)
		if (aim?.pieces) mark.place(to, Math.atan2(to.x - from.x, to.z - from.z))
		else mark.aim(from, to)
	})
	for (const { mark } of now.areas.splice(pieces.length)) mark.stop()
	if (!aim) shown.delete(client)
}
