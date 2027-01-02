/**
 * What a side goes for together from early on: the Oathbones, the Gaol and the Last Door. Each computer has one hero, so each says for itself whether it
 * goes, by its seat
 */
import { type Entity, hasBuff, type Vec2, type World } from '@v12-engine/engine'
import { boneTold } from '../bones'
import { doorTold } from '../door'
import { GAOL_TYPE, gaolTold } from '../gaol'
import { altarAt, MIDDLE as CENTRE } from '../maps/tithefield'
import { BONES } from '../numbers'
import { towards, within } from './lanes'
import { LANES_HOLD, type Mind } from './mind'
import { shareOf } from './sight'

/** By place: who goes while the lanes hold, and after. The one at the bottom has a tower to take meanwhile */
const EARLY = new Set([1, 2, 4])
const LATE = new Set([1, 2, 3, 4])
/** Who takes up the lamp, and who walks into the Last Door */
const [LIGHTS, PAYS] = [2, 4]
/** So many seconds after its dawn they let a guardian be: there are lanes to hold */
const PATIENCE = 110
const MIDDLE: Vec2 = { x: CENTRE, z: CENTRE }

export interface Errand {
	what: string
	to: Vec2
	/** What to hit there before anything else */
	hit?: number
	/** Past everything on the way */
	walks?: boolean
}

/** Where the next Oathbone is or will be, once it is told */
export function bonesSoon(world: World): Vec2 | undefined {
	const bone = boneTold(world)
	return bone && (bone.phase === 'soon' ? (bone.in ?? 60) < 25 : bone.phase !== 'carried') ? { x: bone.x, z: bone.z } : undefined
}

export function errandOf(mind: Mind): Errand | undefined {
	const { world, hero, sight, place } = mind
	const was = mind.doing.startsWith('for the')
	// (a hero far behind is no help there)
	const fit = mind.level > 3 && (was || shareOf(hero) > 0.5)
	const goes = (world.time < LANES_HOLD ? EARLY : LATE).has(place)
	// the Last Door comes before all else, and the Gaol when it walks by
	const door = doorTold(world)
	if (door && fit && goes) {
		const what = 'for the Door'
		if (door.phase !== 'open') return { what, to: { x: MIDDLE.x + 2, z: MIDDLE.z + 3 } }
		if (door.side === sight.side && place === PAYS) return { what, to: MIDDLE, walks: true }
	}
	if (gaolTold(world)) {
		const inside = hasBuff(hero, 'rc.inside')
		const gaol = sight.beasts.find(({ def, pos }) => def.id === GAOL_TYPE && within(pos, hero.pos, inside ? 99 : 14))
		if (gaol && (inside || (fit && (!mind.lanesHold || place === 1 || sight.oursNear(gaol.pos, 14).length > 1))))
			return { what: 'for the Gaol', to: gaol.pos, hit: gaol.id }
	}
	const bone = boneTold(world)
	if (!bone) return undefined
	const what = 'for the Oathbone'
	const at = { x: bone.x, z: bone.z }
	const near = within(hero.pos, at, 22)
	if (bone.phase === 'carried') {
		if (bone.side === sight.side && within(hero.pos, at, 1.5) && mine(mind, at)) return { what, to: altarAt(sight.side), walks: true }
		return goes && fit && near ? { what, to: at } : undefined
	}
	if (bone.phase === 'loose') return near && mine(mind, at) ? { what, to: at, walks: within(hero.pos, at, 7) } : undefined
	const since = Math.min(...BONES.dawns.map((dawn) => world.time - dawn).filter((past) => past >= 0), Infinity)
	if (!goes || !fit || (bone.phase === 'guarded' ? since >= PATIENCE && !within(hero.pos, at, 12) : (bone.in ?? 60) >= 14)) return undefined
	// not alone into more of theirs than there are of its own on the way
	if (sight.foesNear(at, 12, 6).length > sight.ours.filter(({ pos }) => within(pos, at, 30)).length) return undefined
	if (bone.phase !== 'guarded' || !within(hero.pos, at, 16)) return { what, to: at }
	return { what, ...trick(mind, at) }
}

/** Nobody of its own is nearer to it: one takes it up, not three */
const mine = ({ hero, sight }: Mind, at: Vec2): boolean =>
	!sight.ours.some(
		(ally) => ally !== hero && (ally.pos.x - at.x) ** 2 + (ally.pos.z - at.z) ** 2 < (hero.pos.x - at.x) ** 2 + (hero.pos.z - at.z) ** 2 - 0.5
	)

/** What to do in the pit, by what stands in it: the lantern put out, a mast when marked, the lamp for one of them, and then the guardian itself */
function trick(mind: Mind, pit: Vec2): Omit<Errand, 'what'> {
	const { world, hero, sight, place } = mind
	const there = world.spatial.query(pit.x, pit.z, 10, []).filter((one) => one.alive && world.isVisibleTo(one, sight.team))
	const nearest = (type: string): Entity | undefined =>
		there
			.filter(({ def }) => def.id === type)
			.sort((a, b) => Math.hypot(a.pos.x - hero.pos.x, a.pos.z - hero.pos.z) - Math.hypot(b.pos.x - hero.pos.x, b.pos.z - hero.pos.z))[0]
	if (hasBuff(hero, 'rc.marked')) {
		const mast = nearest('rc.mast')
		if (mast) return { to: mast.pos, walks: true }
	}
	const guardian = sight.beasts.find(({ def, pos }) => def.tags?.includes('guardian') && within(pos, pit, 16))
	// (with the lamp in hand it stands by, and lets the others strike)
	if (hasBuff(hero, 'rc.lamped')) return { to: guardian ? towards(guardian.pos, hero.pos, 2) : pit, walks: true }
	const lantern = nearest('rc.lantern')
	if (lantern) return { to: lantern.pos, hit: lantern.id }
	const lamp = nearest('rc.lamp')
	if (lamp && place === LIGHTS) return { to: lamp.pos, walks: true }
	return { to: pit, ...(guardian && { hit: guardian.id }) }
}
