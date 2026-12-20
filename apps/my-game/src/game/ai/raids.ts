import type { Vec2 } from '@v12-engine/engine'
import { type AiModule, type Brain, consider, curve, defineGoal, defineModule, type TargetPicker } from '@v12-engine/engine/ai'

/*
 * Brannoc's raids, as a computer plays them (`book-one.md` T41): the mission says when and where riders come and what
 * they ride for, the brain plays them. A mission tells it (`world.computers.tell(ENEMY, word, data)`):
 *
 * - `raid` `{ name, units, to, hunt? }`: these riders, as one squad, ride at `to` (fighting what they meet on the
 *   way); with `hunt`, at the entity of that name where the brain sees it. A squad that has done with what it rode for
 *   goes for the nearest building of theirs it knows of, the fields among them: between the rushes they trample.
 * - `retreat` `{ to, units? }`: every squad of it, and the units named, ride off to `to` and stand there.
 *
 * Who a squad hits is `raiderTargets`: never one the oath spares, a building first for a squad that carries fire.
 */

/** A raid as the mission told it */
export interface RaidOrder {
	name: string
	units: number[]
	to: Vec2
	hunt?: string
}

/** What the module remembers: the raids told, whether each has gone, the retreat once told */
interface RaidsMemory {
	raids: (RaidOrder & { sent: boolean })[]
	retreat?: Vec2
	/** Units told to retreat that are of no raid */
	also: number[]
}

/** The squad a raid is played as */
const squadName = (id: string, raid: string) => `${id} ${raid}`

/**
 * The raids of a mission, as a module of a `missionBrain`: a goal that takes every rider of the raids told it and plays
 * them, a squad each
 */
export function raids(id = 'warden.raids') {
	return defineModule({ id, make: (ai: Brain): AiModule => {
		const memory: RaidsMemory = { raids: [], also: [] }
		const riders = (brain: Brain) => {
			const ids = new Set([...memory.raids.flatMap((raid) => raid.units), ...memory.also])
			return brain.view.mine
				.units()
				.alive()
				.where((entity) => ids.has(entity.id)).items
		}
		ai.goals.add(
			defineGoal({
				id,
				considerations: [consider('it has riders out', (brain) => (riders(brain).length ? 1 : 0), curve.step(1))],
				claims: { units: (_brain, available) => available.where((entity) => riders(ai).some((each) => each.id === entity.id)).items },
				run: (brain, claimed) => {
					for (const raid of memory.raids) {
						const name = squadName(id, raid.name)
						const units = raid.units.filter((unit) => claimed.units.ids().has(unit))
						let squad = brain.squads.named(name)
						if (!squad && units.length) squad = claimed.squad(name, units)
						if (!squad) continue
						if (memory.retreat) {
							if (squad.idle || !raid.sent) squad.move(memory.retreat)
							raid.sent = true
							continue
						}
						const hunted = raid.hunt ? brain.view.named(raid.hunt) : undefined
						if (!raid.sent) {
							raid.sent = true
							squad.attack(hunted ?? raid.to)
							brain.decide(`${name} rides at ${hunted ? raid.hunt : `${Math.round(raid.to.x)},${Math.round(raid.to.z)}`}`, { kind: 'mission' })
							continue
						}
						if (!squad.idle) continue
						// done with what it rode for: the one it hunts where it is seen, else the nearest building of theirs it knows
						const centre = squad.centre()
						const next = hunted ?? (centre && brain.view.enemies.known().buildings().alive().nearest(centre))
						if (next) squad.attack(next)
					}
					// the units told to go with the retreat that are of no raid
					if (memory.retreat && memory.also.length) {
						const name = squadName(id, 'retreat')
						const units = memory.also.filter((unit) => claimed.units.ids().has(unit))
						if (!brain.squads.named(name) && units.length) claimed.squad(name, units).move(memory.retreat)
					}
				}
			})
		)
		return {
			id,
			version: 1,
			phase: 'decide',
			think: () => {
				for (const told of ai.takeTold('raid')) memory.raids.push({ ...(told.data as RaidOrder), sent: false })
				for (const told of ai.takeTold('retreat')) {
					const { to, units = [] } = told.data as { to: Vec2; units?: number[] }
					memory.retreat = to
					const raiding = new Set(memory.raids.flatMap((raid) => raid.units))
					memory.also = units.filter((unit) => !raiding.has(unit))
					for (const raid of memory.raids) {
						const squad = ai.squads.named(squadName(id, raid.name))
						if (squad) squad.move(to)
					}
				}
			},
			save: () => structuredClone(memory),
			restore: (data) => {
				const kept = (data ?? {}) as Partial<RaidsMemory>
				memory.raids = structuredClone(kept.raids ?? [])
				memory.retreat = kept.retreat
				memory.also = [...(kept.also ?? [])]
			},
			inspect: () => ({
				raids: memory.raids.map((raid) => ({ name: raid.name, units: raid.units.length, sent: raid.sent })),
				retreat: memory.retreat
			})
		}
	} })
}

/**
 * Who a raider squad hits: never a unit of the types the oath spares (`spare`), a building first for a squad with a
 * unit that carries fire (`fire`), else the kit's choice
 */
export function raiderTargets(options: { spare?: readonly string[]; fire?: readonly string[] }): TargetPicker {
	const spare = new Set(options.spare ?? [])
	const fire = new Set(options.fire ?? [])
	return (_ai, squad, foes) => {
		const centre = squad.centre()
		if (!centre) return undefined
		const fair = foes.where((entity) => !spare.has(entity.type))
		if (squad.units().items.some((unit) => fire.has(unit.type))) {
			const building = fair.buildings().alive().nearest(centre)
			if (building) return building
		}
		return fair.alive().nearest(centre)
	}
}
