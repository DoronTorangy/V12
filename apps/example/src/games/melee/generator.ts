/**
 * Melee's maps made by a generator (world plan G4): the engine's passes for the ground, its paint and the starts
 * (each race puts its own hall and workers there, `defineRace`'s `start`), and the game's own for what it is played
 * with: a gold mine by each start and more about the map, each guarded by a camp, more camps scattered away from the
 * starts, and woods of trees to cut (the `tree` unit, not scenery). Everything mirrored as the map is
 */
import {
	exactMath,
	type GeneratorContext,
	MAP_NEUTRAL,
	type MapGenerator,
	presetGenerator,
	resourcesPass,
	scatterPass,
	startsPass,
	terrainPass,
	tilesPass,
	type Vec2
} from '@v12-engine/engine'

/** The engine's preset's parameters for the ground (cliff levels, water, roughness, hills): the game's own come after */
const GROUND = presetGenerator().params.filter((param) => ['levels', 'water', 'roughness', 'hills'].includes(param.id))

/** Who guards a camp, the weaker more often */
const CAMPS = [['gnoll', 'gnoll'], ['gnoll', 'gnoll', 'gnoll'], ['ogre'], ['ogre', 'gnoll']]

/** A camp of creeps at a place, of a kind drawn from the seed once for the place and its mirrors: the map is fair */
const camp = (ctx: GeneratorContext, at: Vec2) =>
	ctx.addCamp(
		at.x,
		at.z,
		ctx.once(at.x, at.z, () => CAMPS[ctx.rng.int(0, CAMPS.length - 1)])
	)

export const meleeGenerator: MapGenerator = {
	params: [
		...GROUND,
		{
			id: 'mines',
			name: 'Gold mines',
			description: 'How many more gold mines there are besides one at each start, each guarded: each mirrored as the map is',
			default: 2,
			min: 0,
			max: 8,
			step: 1
		},
		{
			id: 'camps',
			name: 'Creep camps',
			description: 'How often a camp of creeps stands about the map, away from the starts',
			default: 0.002,
			min: 0,
			max: 0.01,
			step: 0.001
		},
		{ id: 'trees', name: 'Woods', description: 'How much of the map is woods, to cut for lumber', default: 0.18, min: 0, max: 0.5, step: 0.02 }
	],
	passes: [
		terrainPass(),
		tilesPass(),
		// room for a hall and its workers: the race puts them there as the game starts
		startsPass({ clearing: 8 }),
		{
			id: 'mines',
			name: 'The gold mines',
			run(ctx) {
				resourcesPass({
					main: 9,
					extra: ctx.param('mines', 2),
					from: (ctx, at, start) => {
						// a mine stands on whole cells (4 by 4), its middle on a corner of them
						ctx.addObject('goldmine', MAP_NEUTRAL, Math.round(at.x), Math.round(at.z))
						if (start) return
						// one not at a start is guarded, by a camp between it and the map's middle: the same side of every mirrored one
						const dx = ctx.map.width / 2 - at.x
						const dz = ctx.map.depth / 2 - at.z
						const far = exactMath.hypot(dx, dz) || 1
						const guard = { x: at.x + (dx / far) * 5, z: at.z + (dz / far) * 5 }
						ctx.mark('camps', guard.x, guard.z, 3)
						camp(ctx, guard)
					}
				}).run(ctx)
			}
		},
		// a tavern in the middle, for anyone who goes there (its heroes hired once each), where the middle is land
		{
			id: 'tavern',
			name: 'The tavern',
			run(ctx) {
				const at = { x: Math.round(ctx.map.width / 2) + 0.5, z: Math.round(ctx.map.depth / 2) + 0.5 }
				const { map } = ctx
				if (!ctx.free(at.x, at.z, 3) || map.water[Math.floor(at.z) * map.width + Math.floor(at.x)] !== 0) return
				ctx.mark('camps', at.x, at.z, 4)
				ctx.addObject('tavern', MAP_NEUTRAL, at.x, at.z, { name: 'the tavern' })
			}
		},
		// camps about the map: far from the starts, off the mines and each other
		scatterPass({
			kind: 'camps',
			spacing: 24,
			avoid: 24,
			patches: 0,
			avoidKinds: { resource: 8, camps: 20 },
			where: (cell) => !cell.shore,
			what: camp
		}),
		// woods: trees to cut, on whole cells, off the mines and the camps
		scatterPass({
			kind: 'trees',
			spacing: 1.5,
			avoid: 12,
			avoidKinds: { resource: 5, camps: 4 },
			what: (ctx, at) => void ctx.addObject('tree', MAP_NEUTRAL, Math.floor(at.x) + 0.5, Math.floor(at.z) + 0.5)
		})
	]
}
