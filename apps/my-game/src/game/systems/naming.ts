import {
	type AbilityDef,
	defineComponent,
	defineEffect,
	defineEvent,
	type EffectType,
	type Entity,
	type GamePack,
	type World
} from '@v12-engine/engine'
import { MSG, PLAYER, UNIT, type WardenMessage } from '../../ids'
import { hearthGrown, updateHearths } from './hearth'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.nameTheDead': object
	}
}

/*
 * The naming walk (`book-two.md` §5 "Name the dead", `campaign.md` II.8): the dead where they fell (`layBody`: a
 * `body`, nobody's to fight), each with a name of the list a mission gives. One of the Reach's beside a body says who it
 * was (`bodyFound`: the name as a line); Edrin writes it (`nameTheDead`): `namesWalk` grows, the body is taken up, and
 * the Hearth's light reaches a little farther for every name (`NAME_GROWS`), so the player sees it
 */

/** Whose body it is, by the list's words, and whether they have been known */
export const bodyName = defineComponent<{ name: WardenMessage; found: boolean }>({ id: 'warden.bodyName', index: true })

export const namingState = defineComponent<{ written: number }>({ id: 'warden.naming', default: () => ({ written: 0 }) })

export const bodyFound = defineEvent<{ body: number; name: string; by: number }>({ id: 'warden.bodyFound', replicate: 'everyone' })
export const nameWrittenDown = defineEvent<{ body: number; name: string; written: number }>({ id: 'warden.nameWrittenDown', replicate: 'everyone' })

/** How near one of the Reach's comes to know a body; how much farther the light reaches for a name */
export const KNOWS = 2
export const NAME_GROWS = 0.3

/** Who knows the dead: the Reach's people and its Wardens */
const KNOWERS = new Set<string>([UNIT.kinsman, UNIT.kinswoman, UNIT.warden, UNIT.watchman, UNIT.dredger, UNIT.edrin, UNIT.anneth, UNIT.caddoc])

/** A body where it fell, with its name */
export function layBody(world: World, at: { x: number; z: number }, name: WardenMessage): Entity {
	const body = world.spawn(UNIT.body, PLAYER, at)
	body.set(bodyName, { name, found: false })
	return body
}

/** The names written on the walk */
export const namesWalk = (world: World) => world.state(namingState).written

/** Twice a second: a body with one of the Reach's beside it is known */
const namingSystem = {
	name: 'warden.naming',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		for (const body of world.index.with(bodyName)) {
			const named = body.get(bodyName)
			if (!body.alive || !named || named.found) continue
			const by = world.spatial
				.query(body.pos.x, body.pos.z, KNOWS + 0.5, [])
				.find(
					(each) =>
						each.alive && each.owner === PLAYER && KNOWERS.has(each.def.id) && Math.hypot(each.pos.x - body.pos.x, each.pos.z - body.pos.z) <= KNOWS
				)
			if (!by) continue
			body.set(bodyName, { ...named, found: true })
			world.events.emit(bodyFound, { body: body.id, name: named.name, by: by.id })
			world.hint(PLAYER, named.name, { seconds: 5 })
		}
	}
}

/** Edrin writes a name: the walk's count, the body taken up, the light farther */
export function writeTheName(world: World, body: Entity): boolean {
	const named = body.get(bodyName)
	if (!body.alive || !named) return false
	const written = namesWalk(world) + 1
	world.setState(namingState, { written })
	world.setState(hearthGrown, world.state(hearthGrown) + NAME_GROWS)
	updateHearths(world, PLAYER)
	world.events.emit(nameWrittenDown, { body: body.id, name: named.name, written })
	world.kill(body, undefined, false, 'removed')
	return true
}

export const namingAbilities: AbilityDef[] = [
	{
		id: 'nameTheDead',
		name: 'Write the Name',
		description: 'Writes the name of one of the dead in the Ledger: the Hearth’s light reaches a little farther',
		hotkey: 'N',
		target: 'unit',
		targets: { allies: true, kinds: ['unit'] },
		range: 2,
		castTime: 2,
		cooldown: 0.5,
		effects: [{ type: 'warden.nameTheDead' }]
	}
]

export const namingEffects: EffectType[] = [
	defineEffect({ type: 'warden.nameTheDead', run: ({ world, target }) => {
		if (target && writeTheName(world, target)) world.hint(PLAYER, MSG['b2.after.written'], { seconds: 2 })
	} })
]

/** The naming walk, as a pack of the rules */
export function withNaming(): GamePack {
	return { id: 'warden.naming', components: [bodyName, namingState], events: [bodyFound, nameWrittenDown], systems: [namingSystem] }
}
