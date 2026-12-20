import { defineComponent, presetBlight, defineHook, type Entity, type RaceHookDef, raceOf, type SystemDef, type World, deposit } from '@v12-engine/engine'

/*
 * How the Restless plays differently (features-plan C5), in hooks of its race and a system of the game's: its acolytes
 * gather gold only at a cursed mine of their own, standing round it (the engine's `builtOn`), and its buildings go
 * up on blight, which spreads from its halls and cursed mines and heals its units that stand on it
 */

/**
 * Ground the Restless has spoiled: the engine's blight layer (`presetBlight`), painted as the game goes (and on a map,
 * by its maker), drawn with the client's `blightLook`. What it does is melee's: the undead build on it, and heal on it
 */
export const blightLayer = presetBlight

/** What spreads blight round it, once it stands finished: the halls and the cursed mine */
const SOURCES = new Set(['gravehold', 'hallOfBones', 'duskCitadel', 'cursedMine'])
/** What goes up anywhere: what blight comes from */
const ANYWHERE = SOURCES
/** How far blight goes from what spreads it, in cells, and how much further it goes each time the system runs */
export const BLIGHT_RADIUS = 9
const SPREAD = 1
/** Health a second the undead get on blight */
const HEALING = 2
/** Ticks between two runs of the system */
const EVERY = 30

/** How far blight has spread from each of what spreads it, by id: kept by a save, it goes on spreading where it was */
export const blightSpread = defineComponent<Record<string, number>>({ id: 'melee.blight', default: () => ({}) })

/** Whether the ground at a point is blighted */
export const blighted = (world: World, x: number, z: number): boolean => world.terrain.cellAt('blight', x, z) > 0

/** Whether the whole ground of a building's site is blighted: its corners and its middle */
function siteBlighted(world: World, site: { x: number; z: number; hw: number; hd: number }): boolean {
	const inset = 0.5
	return [
		[site.x, site.z],
		[site.x - site.hw + inset, site.z - site.hd + inset],
		[site.x + site.hw - inset, site.z - site.hd + inset],
		[site.x - site.hw + inset, site.z + site.hd - inset],
		[site.x + site.hw - inset, site.z + site.hd - inset]
	].every(([x, z]) => blighted(world, x, z))
}

/** What the Restless does its own way: given to its race (`RaceDef.hooks`), run only for what is of its players */
export const undeadHooks: RaceHookDef[] = [
	// gold only at a cursed mine of their own, finished: there they gather round it, and hand in on the spot
	defineHook({
		hook: 'canHarvest',
		id: 'undead.hauntedGold',
		run(world, event) {
			if (event.cancelled || event.source.def.resource?.id !== 'gold') return
			const haunted = world.get(event.source.get(deposit)?.under)
			if (haunted?.alive && haunted.operational && haunted.owner === event.worker.owner) return
			event.cancelled = true
			event.reason = { key: 'needsHauntedMine' }
		}
	}),
	// its buildings on blight, but what blight comes from
	defineHook({
		hook: 'canPlace',
		id: 'undead.onBlight',
		run(world, event) {
			if (event.cancelled || event.def.kind !== 'building' || ANYWHERE.has(event.def.id)) return
			if (siteBlighted(world, event.site)) return
			event.cancelled = true
			event.reason = { key: 'needsBlight' }
		}
	})
]

/**
 * Blight spreading from what the undead have finished of what spreads it, a cell further each time up to
 * `BLIGHT_RADIUS`, and the undead on it healed. Blight stays where it spread: only the map's maker takes it away
 */
export const blightSystem: SystemDef = {
	name: 'melee.blight',
	every: EVERY,
	update(world, dt) {
		// asked for only where something spreads blight: a game with no undead keeps nothing of it
		let radii: Record<string, number> | undefined
		let grew = false
		for (const entity of world.units.values()) {
			if (!entity.alive || entity.hidden || raceOf(world, entity.owner) !== 'undead') continue
			if (entity.isUnit) heal(world, entity, dt)
			else if (SOURCES.has(entity.def.id) && entity.operational) {
				radii ??= world.state(blightSpread)
				const radius = Math.min((radii[entity.id] ?? 0) + SPREAD, BLIGHT_RADIUS)
				if (radius === radii[entity.id]) continue
				radii[entity.id] = radius
				grew = true
				world.setCells('blight', { kind: 'circle', x: entity.pos.x, z: entity.pos.z, radius: radius + entity.def.radius }, 1)
			}
		}
		if (grew && radii) world.setState(blightSpread, radii)
	}
}

function heal(world: World, unit: Entity, dt: number): void {
	if (unit.health >= unit.maxHealth || !blighted(world, unit.pos.x, unit.pos.z)) return
	world.heal(unit, HEALING * dt)
}
