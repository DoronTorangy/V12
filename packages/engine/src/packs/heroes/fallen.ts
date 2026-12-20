/**
 * Heroes that fell a moment ago (E2E-PLAN LB4): what each was where it fell, remembered a while by the heroes pack, for
 * a game's own that takes a fallen hero over (a king's possession of souls, a necromancer's echo of the dead)
 */
import { defineComponent } from '#engine/components'
import type { Entity, EntityId, PlayerId } from '#engine/entity'
import { form } from '#engine/formState'
import { heroOf } from '#engine/hero'
import type { Vec2 } from '#engine/math'
import type { World } from '#engine/world'

/**
 * A hero that fell a moment ago (`fallenHeroes`): what it was, at what levels, where and when
 *
 * @beta
 */
export interface FallenRecord {
	/** Its id: a fallen hero waits out of the world to be brought back, as the same entity */
	id: EntityId
	/** Its unit type, as itself: one that fell in a form, the type it is as itself */
	type: string
	/** Its player */
	owner: PlayerId
	/** Its hero level */
	level: number
	/** The levels of what it learns (its type's `hero.learns`), by ability id: what it had not learned is not there */
	levels: Record<string, number>
	/** The game's time it fell, in seconds */
	at: number
	/** Where it fell */
	pos: Vec2
	/** Who killed it, if anyone */
	killer?: EntityId
}

/**
 * The heroes that fell, as the heroes pack remembers them (`fallenHeroes`): saved with the world. Those older than
 * `HeroSettings.fallenFor` go as the next falls
 *
 * @beta
 */
export const fallen = defineComponent<FallenRecord[]>({ id: 'heroes.fallen', default: () => [] })

/**
 * The heroes that fell within the last `HeroSettings.fallenFor` seconds (8 when the game says nothing), the oldest first.
 * Read it from a `death` listener (`entityDied`) to know what the hero that just fell was. None in a game without the
 * heroes pack
 *
 * @beta
 */
export function fallenHeroes(world: World): readonly FallenRecord[] {
	if (!world.states.has(fallen)) return []
	const since = world.time - world.settings.heroes.fallenFor
	return world.state(fallen).filter((each) => each.at >= since)
}

/** A hero falls: remembered, as itself, and those remembered past their time forgotten. Called by the pack's `death` hook */
export function rememberFallen(world: World, entity: Entity, killer: Entity | undefined): void {
	const hero = heroOf(entity)
	if (!hero) return
	const inForm = entity.get(form)
	const type = inForm?.from ?? entity.def.id
	const had = [...entity.abilities, ...(inForm?.kept ?? [])]
	const levels: Record<string, number> = {}
	for (const id of world.registry.unit(type).hero?.learns ?? []) {
		const level = had.find((state) => state.id === id)?.level ?? 0
		if (level > 0) levels[id] = level
	}
	const since = world.time - world.settings.heroes.fallenFor
	world.setState(fallen, [
		...(world.states.has(fallen) ? world.state(fallen).filter((each) => each.at >= since) : []),
		{
			id: entity.id,
			type,
			owner: entity.owner,
			level: hero.level,
			levels,
			at: world.time,
			pos: { x: entity.pos.x, z: entity.pos.z },
			...(killer && { killer: killer.id })
		}
	])
}
