import {
	defineComponent,
	defineHook,
	defineListener,
	defineObjective,
	entityDied,
	type Entity,
	type GamePack,
	type PlayerId,
	type World
} from '@v12-engine/engine'
import { MSG, OBJ, UNIT } from '../../ids'
import { aldarenBuildings, aldarenUnits } from '../units/aldaren'
import { heroes } from '../units/heroes'
import { ledger } from './ledger'

/*
 * The Hearth (`book-one.md` §6, `campaign.md` 1.6): every Aldaren settlement's heart. Buildings must stand in its light
 * (the `canPlace` hook), Aldaren units in it heal, and its light reaches farther with the settlement's living (Kin) and
 * the Ledger's named. Each Hearth keeps its numbers in a component everyone is sent, so the view draws its circle
 * (`look/hearth.ts`); a player whose Hearth goes dark has lost the mission, where the mission says so (`keepHearth`)
 */

/** A Hearth's light as it stands: how far it reaches, and the counts it is worked out from */
export interface HearthLight {
	radius: number
	kin: number
	named: number
}

/** The light of a Hearth, sent to everyone: the view draws it on the ground */
export const hearthLight = defineComponent<HearthLight>({ id: 'warden.hearth', replicate: 'everyone', index: 'owner' })

/** The light's reach from Kin and the named: 10 + 0.02 a Kin + 0.05 a name, never under 12 nor over 40 */
export const hearthRadius = (kin: number, named: number) => Math.min(40, Math.max(12, 10 + 0.02 * kin + 0.05 * named))

/** How many people a unit of the Aldaren is, for Kin: a counted crowd is twenty, anyone else one */
export const CROWD = 20
const ALDAREN = new Set<string>([...aldarenUnits, ...heroes].map((def) => def.id).filter((id) => id !== UNIT.rowboat && id !== UNIT.dog))
const peopleIn = (entity: Entity) => (entity.def.id === UNIT.civilian ? CROWD : 1)

/** The Aldaren's buildings that must stand in the light: not the Hearth, nor the works out on the Reclaimed (the dyke, its sluices and pumps, a door, a pole bridge) */
const OUT_ON_THE_MUD = new Set<string>([UNIT.hearth, UNIT.dyke, UNIT.sluice, UNIT.pump, UNIT.door, UNIT.poleBridge])
const IN_THE_LIGHT = new Set<string>(aldarenBuildings.map((def) => def.id).filter((id) => !OUT_ON_THE_MUD.has(id)))

/** How much a second the light heals an Aldaren unit in it */
export const HEARTH_HEAL = 1

/** The Hearths of a player, standing */
export const hearthsOf = (world: World, player: PlayerId): Entity[] => [...world.index.with(hearthLight, player)].filter((each) => each.alive)

/** The Kin of a player: their living Aldaren, a crowd counted as the people in it */
export function kinOf(world: World, player: PlayerId): number {
	let kin = 0
	for (const entity of world.index.ownedBy(player)) if (entity.alive && ALDAREN.has(entity.def.id)) kin += peopleIn(entity)
	return kin
}

/** Whether a point is in the light of one of a player's Hearths */
export function inHearthLight(world: World, player: PlayerId, at: { x: number; z: number }): boolean {
	return hearthsOf(world, player).some((hearth) => Math.hypot(hearth.pos.x - at.x, hearth.pos.z - at.z) <= hearth.get(hearthLight)!.radius)
}

/** How much more the light reaches for the names written on the walk among the dead (II.8, `systems/naming.ts`) */
export const hearthGrown = defineComponent<number>({ id: 'warden.hearthGrown', default: () => 0 })

/** Works out a player's Hearths' light from their Kin and the Ledger's named, and the names written on the walk */
export function updateHearths(world: World, player: PlayerId): void {
	const hearths = hearthsOf(world, player)
	if (!hearths.length) return
	const kin = kinOf(world, player)
	const { named } = world.state(ledger)
	const radius = Math.min(40, hearthRadius(kin, named) + world.state(hearthGrown))
	for (const hearth of hearths) {
		const light = { kin, named, radius }
		const was = hearth.get(hearthLight)
		if (!was || was.kin !== kin || was.named !== named || was.radius !== radius) hearth.set(hearthLight, light)
	}
}

/**
 * The Hearth lit: the coal from the Hearth-pot set on its stone, a Hearth of the player's where it says. The rules'
 * own way of making one (it is not built)
 */
export function lightHearth(world: World, player: PlayerId, at: { x: number; z: number }): Entity {
	const hearth = world.spawn(UNIT.hearth, player, at)
	updateHearths(world, player)
	return hearth
}

/** The objective every mission with a Hearth gives: it must stay lit, or the mission is lost */
export const hearthStaysLit = defineObjective({ id: OBJ['warden.hearth'], text: MSG['warden.obj.hearth'] })

/** Gives a player the Hearth's objective: its going dark loses the mission */
export function keepHearth(world: World, player: PlayerId): void {
	if (!world.objectives.has(player, hearthStaysLit.id)) world.objectives.add(player, hearthStaysLit)
}

/** Every second: each player's light worked out again, and the Aldaren in it healed */
const hearthSystem = {
	name: 'warden.hearth',
	phase: 'cleanup' as const,
	every: 30,
	update(world: World) {
		const players = new Set<PlayerId>()
		for (const hearth of world.index.with(hearthLight)) if (hearth.alive) players.add(hearth.owner)
		for (const player of players) {
			updateHearths(world, player)
			for (const hearth of hearthsOf(world, player)) {
				const { radius } = hearth.get(hearthLight)!
				for (const unit of world.spatial.query(hearth.pos.x, hearth.pos.z, radius, [])) {
					if (unit.alive && unit.owner === player && unit.health < unit.maxHealth && ALDAREN.has(unit.def.id)) world.heal(unit, HEARTH_HEAL)
				}
			}
		}
	}
}

/** A Hearth is made with its light: the hook every made thing goes through */
const hearthMade = defineHook({
	hook: 'made',
	id: 'warden.hearthMade',
	run(_world, entity) {
		if (entity.def.id === UNIT.hearth && !entity.has(hearthLight)) entity.set(hearthLight, { radius: hearthRadius(0, 0), kin: 0, named: 0 })
	}
})

/** What we build, we build round the fire: an Aldaren building of a player's must stand in the light of one of their Hearths */
const roundTheFire = defineHook({
	hook: 'canPlace',
	id: 'warden.roundTheFire',
	run(world, event) {
		if (event.cancelled || event.player === undefined || !IN_THE_LIGHT.has(event.def.id)) return
		const centre = { x: event.site.x, z: event.site.z }
		if (inHearthLight(world, event.player, centre)) return
		event.cancelled = true
		event.reason = MSG['warden.tooFar']
	}
})

/** A Hearth gone dark: its player's objective failed, where the mission gave it */
const hearthFell = defineListener({
	id: 'warden.hearthFell',
	event: entityDied,
	run(world, { entity }) {
		if (entity.def.id !== UNIT.hearth) return
		const player = entity.owner
		if (hearthsOf(world, player).length) return
		if (world.objectives.has(player, hearthStaysLit.id) && world.objectives.get(player, hearthStaysLit.id).status === 'open')
			world.objectives.fail(player, hearthStaysLit.id, MSG['warden.hearthFell'])
	}
})

/** The Hearth, as a pack of the rules */
export function withHearth(): GamePack {
	return {
		id: 'warden.hearth',
		components: [hearthLight, hearthGrown],
		systems: [hearthSystem],
		hooks: [hearthMade, roundTheFire],
		listeners: [hearthFell]
	}
}
