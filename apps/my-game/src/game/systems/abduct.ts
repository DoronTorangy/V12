import { defineComponent, defineEvent, defineListener, entityDied, type Entity, type GamePack, type World } from '@v12-engine/engine'
import { MSG, PLAYER, UNIT } from '../../ids'
import { CROWD, hearthLight, inHearthLight } from './hearth'

/*
 * Abduction (`book-two.md` §5 "Abduct", game-side, `campaign.md` II.7): riders of a mission's naming (`setAbductors`)
 * take the Reach's people outside the Hearth's light. A rider beside one of them for two seconds carries them off (the
 * person gone from the field, the rider `carrying` them, `taken` grows by as many as they were: a crowd is twenty); a
 * rider killed while carrying drops them where he fell, theirs again (`recovered`). Inside a Hearth's light nobody is
 * taken: the riders do not ride in (the brain's no-go, `outsideTheLight`). The people in the light are counted as they
 * stand (`peopleInLight`)
 */

export interface AbductState {
	/** The unit types that take people */
	abductors: string[]
	/** Since when each rider has been beside each person, by `rider:person` */
	contact: Record<string, number>
	taken: number
	recovered: number
}

export const abductState = defineComponent<AbductState>({ id: 'warden.abduct', default: () => ({ abductors: [], contact: {}, taken: 0, recovered: 0 }) })

/** Whom a rider carries off: their type and how many they are */
export const carrying = defineComponent<{ type: string; people: number }>({ id: 'warden.carrying', replicate: 'everyone', index: true })

export const abducted = defineEvent<{ rider: number; people: number; x: number; z: number }>({ id: 'warden.abducted', replicate: 'everyone' })
export const recovered = defineEvent<{ rider: number; people: number }>({ id: 'warden.recovered', replicate: 'everyone' })

/** How near a rider comes to take someone, and how long it takes */
export const ABDUCT = { reach: 1.5, seconds: 2 }

/** Who can be taken: the Reach's people who are not fighters */
const TAKEN = new Set<string>([UNIT.civilian, UNIT.kinsman, UNIT.kinswoman, UNIT.child])

const stateOf = (world: World) => world.state(abductState)

/** The riders of these types take people outside the light */
export function setAbductors(world: World, types: string[]): void {
	world.setState(abductState, { ...stateOf(world), abductors: types })
}

/** The people taken and recovered so far */
export const takenOf = (world: World) => ({ taken: stateOf(world).taken, recovered: stateOf(world).recovered })

/** Whether a point is outside every Hearth's light of the player's: where a raider may go */
export const outsideTheLight = (world: World, at: { x: number; z: number }) => !inHearthLight(world, PLAYER, at)

const peopleIn = (entity: Entity) => (entity.def.id === UNIT.civilian ? CROWD : 1)

/** The Reach's people standing in its Hearths' light now, as Kin: a crowd twenty */
export function peopleInLight(world: World): number {
	if (![...world.index.with(hearthLight)].length) return 0
	let count = 0
	for (const each of world.index.ownedBy(PLAYER))
		if (each.alive && TAKEN.has(each.def.id) && inHearthLight(world, PLAYER, each.pos)) count += peopleIn(each)
	return count
}

const distance = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)

/** Four times a second: the riders beside the people outside the light, and those beside long enough carried off */
const abductSystem = {
	name: 'warden.abduct',
	phase: 'cleanup' as const,
	every: 8,
	update(world: World) {
		const state = stateOf(world)
		if (!state.abductors.length) return
		const kinds = new Set(state.abductors)
		const contact: Record<string, number> = {}
		let { taken } = state
		for (const rider of world.units.values()) {
			if (!rider.alive || !kinds.has(rider.def.id) || rider.get(carrying) || !world.areEnemies(rider.owner, PLAYER)) continue
			const near = world.spatial
				.query(rider.pos.x, rider.pos.z, ABDUCT.reach + 1, [])
				.filter(
					(each) => each.alive && each.owner === PLAYER && TAKEN.has(each.def.id) && distance(each, rider) <= ABDUCT.reach + (each.def.radius ?? 0)
				)
				.filter((each) => outsideTheLight(world, each.pos))
				.sort((a, b) => distance(a, rider) - distance(b, rider) || a.id - b.id)
			const person = near[0]
			if (!person) continue
			const key = `${rider.id}:${person.id}`
			contact[key] = state.contact[key] ?? world.time
			if (world.time - contact[key] < ABDUCT.seconds) continue
			const people = peopleIn(person)
			rider.set(carrying, { type: person.def.id, people })
			world.kill(person, undefined, false, 'removed')
			taken += people
			delete contact[key]
			world.events.emit(abducted, { rider: rider.id, people, x: rider.pos.x, z: rider.pos.z })
			world.hint(PLAYER, MSG['b2.abducted'], { seconds: 4 })
		}
		world.setState(abductState, { ...stateOf(world), contact, taken })
	}
}

/** A rider down with someone across his saddle: they are dropped where he fell, the Reach's again */
const riderDown = defineListener({
	id: 'warden.riderDown',
	event: entityDied,
	run(world, { entity }) {
		const held = entity.get(carrying)
		if (!held) return
		world.spawn(held.type, PLAYER, { x: entity.pos.x, z: entity.pos.z })
		const state = stateOf(world)
		world.setState(abductState, { ...state, taken: state.taken - held.people, recovered: state.recovered + held.people })
		world.events.emit(recovered, { rider: entity.id, people: held.people })
		world.hint(PLAYER, MSG['b2.recovered'], { seconds: 4 })
	}
})

/** Abduction, as a pack of the rules */
export function withAbduct(): GamePack {
	return { id: 'warden.abduct', components: [abductState, carrying], events: [abducted, recovered], systems: [abductSystem], listeners: [riderDown] }
}
