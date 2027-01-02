/** What the player aims: how far it goes as a thin ring, and the ground it will cover, in one pale blue whoever's ability it is */
import type { AimShown, GameClientApi } from '@v12-engine/client'
import type { AimShape, Vec2 } from '@v12-engine/engine'
import { LID } from '../../heroes/corm'
import { ANCHOR } from '../../heroes/orsen'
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

/** What is pressed again and then goes off from something of theirs, not from themselves: from which */
const FROM: Readonly<Record<string, string | undefined>> = { krakenrise: 'rc.greatarm' }
/** A reach that means anywhere: what is pressed again has it */
const ANYWHERE = 60

function fromTheirs(aim: AimShown, { state }: GameClientApi): AimShown {
	const type = aim.ability && (aim.range ?? 0) >= ANYWHERE ? FROM[aim.ability] : undefined
	if (type) for (const one of state.entities.values()) if (one.def.id === type && one.owner === state.playerId) return { ...aim, from: one.pos }
	return aim
}

/** What comes down so far ahead of who casts it, wherever it was pointed (each hero's `beforeCast`) */
const AHEAD: Readonly<Record<string, number | undefined>> = { breaker: ANCHOR.ahead, lid: LID }
/** Where an ability lands that was pointed somewhere */
export function landsAt(ability: string, from: Vec2, to: Vec2): Vec2 {
	const ahead = AHEAD[ability]
	const far = Math.hypot(to.x - from.x, to.z - from.z)
	return ahead && far > 0.05 ? { x: from.x + ((to.x - from.x) / far) * ahead, z: from.z + ((to.z - from.z) / far) * ahead } : to
}

export function drawAim(shape: AimShown | undefined, client: GameClientApi): void {
	const aim = shape && fromTheirs(shape, client)
	let now = shown.get(client)
	if (!aim && !now) return
	if (!now) shown.set(client, (now = { areas: [] }))
	const { terrain } = client.session
	// how far it goes: nothing round one that reaches everywhere
	const radius = aim?.range !== undefined && aim.range < ANYWHERE ? aim.range : undefined
	if (now.range && now.range.radius !== radius) {
		now.range.mark.stop()
		now.range = undefined
	}
	if (aim && radius) {
		now.range ??= { radius, mark: new GroundMark(client.fx, terrain, { shape: 'circle', radius }, { color: COLOR, line: 0.6, thin: true }) }
		now.range.mark.place(aim.from, 0)
	}
	// what it covers
	const pointed = aim && aimedAt(aim)
	const to = pointed && (aim.ability ? landsAt(aim.ability, aim.from, pointed) : pointed)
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
