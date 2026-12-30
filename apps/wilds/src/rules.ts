/**
 * The rules of the preview: a walker to try the maps with, the folk (`packages/folk`), a layer of grass, and three maps,
 * `folk` (the five races, a camp each), `glade` (the nature models in a place of their own, a season a quarter) and
 * `models` (every one of them once, in rows). They are files the map editor saves over; `npm run maps -w wilds` makes them again from `scripts/maps.ts`
 */
import {
	createGame,
	defineCellLayer,
	defineIds,
	foliagePack,
	hotGame,
	type IdOf,
	mapsFrom,
	presetFoliageStyles,
	presetGenerator,
	presetTiles
} from '@v12-engine/engine'
import { folkRules, heroesComeWhole } from 'folk'
import { commands, dummy } from './controls'
import folk from './maps/folk.vgmap.json'
import glade from './maps/glade.vgmap.json'
import models from './maps/models.vgmap.json'

/** The ids of the unit types */
export const UNIT = defineIds('walker')
export type Unit = IdOf<typeof UNIT>

/** The layer of grass (drawn by the client, not models), by style */
export const GRASS = 'wildsGrass'
export const STYLE = { meadow: 1, dryGrass: 2, snowGrass: 3 } as const

export const game = createGame({
	id: 'wilds',
	name: 'Wilds',
	checkView: 'throw',
	tiles: [...presetTiles],
	// the map editor's File › New map from a generator
	generator: presetGenerator({
		trees: ['wilds/oak_1.glb', 'wilds/oak_2.glb', 'wilds/oak_4.glb', 'wilds/pine_1.glb', 'wilds/pine_3.glb'],
		rocks: ['forest/rock_medium_1.glb', 'forest/rock_medium_2.glb', 'forest/rock_medium_3.glb'],
		treeScale: { scale: 0.85, vary: 0.2 }
	}),
	cellLayers: [
		defineCellLayer({
			id: GRASS,
			name: 'Grass',
			description: 'Grass of the ground, swaying in the wind',
			color: [0.4, 0.75, 0.3],
			values: [
				{ value: STYLE.meadow, name: 'Meadow', color: [0.45, 0.72, 0.28], foliage: presetFoliageStyles.meadow },
				{ value: STYLE.dryGrass, name: 'Dry grass', color: [0.8, 0.7, 0.4], foliage: presetFoliageStyles.dryGrass },
				{ value: STYLE.snowGrass, name: 'Snow grass', color: [0.8, 0.85, 0.85], foliage: presetFoliageStyles.snowGrass }
			]
		})
	],
	packs: [foliagePack({ layer: GRASS }), ...folkRules.packs()],
	// (a place to look at them, not a game: nobody is given a hall and workers at a start)
	races: folkRules.races.map(({ startingBase: _, ...race }) => race),
	resources: folkRules.resources,
	effects: folkRules.effects,
	abilities: folkRules.abilities,
	upgrades: folkRules.upgrades,
	components: folkRules.components,
	buffs: folkRules.buffs,
	hooks: [...folkRules.hooks, heroesComeWhole],
	withoutHooks: folkRules.withoutHooks,
	commands,
	systems: folkRules.systems,
	// (nobody here raises the dead: the fallen are soon out of the way of who still fights)
	settings: { combat: { corpseTime: 4 } },
	victory: null
})

game.unit({ id: UNIT.walker, name: 'Walker', kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 5 }, sight: 40 })

for (const unit of [...folkRules.units, dummy]) game.unit(unit)

game.maps(mapsFrom({ './maps/folk.vgmap.json': folk, './maps/glade.vgmap.json': glade, './maps/models.vgmap.json': models }))

// a walker for each player with a start and nothing of its own on the map, at it, and the whole map seen
game.onStart((world, { map }) => {
	for (const player of map?.players ?? []) {
		world.fog.setRevealed(world.player(player.id).team, true)
		if (player.start && !map?.objects.some((object) => object.owner === player.id)) world.spawn(UNIT.walker, { at: player.start, owner: player.id })
	}
})

if (import.meta.hot) import.meta.hot.accept((module) => hotGame(import.meta.hot, game, module?.game))
