/**
 * The construction examples on the client's side: how each building looks as it goes up (`UnitLook.construction`:
 * `motion`, `stages`, `working`, `done`, `cancelled`, `upgrade`), smoke and fire on a hurt one, the workers, and the
 * buttons
 */
import type { ConstructionLook, GameClientApi, ModelDef, UnitLook } from '@v12-engine/client'
import { presetFx } from '@v12-engine/client/common'
import { builtSoFar } from '@v12-engine/engine'
import { button, type CategoryLooks, type ExampleLook, readout, slider } from '../../shell/look'
import { character, hold, ONE_HANDED, person } from '../common/looks'
import { buildTown, C, callOff, hurtAll, progressAll, relay, repairAll, sendWorkers, setSpeed, stopWork, upgrade } from './index'

/** A model of the shared art made `width` across: its size at scale 1 (across, up, deep) is in the assets' `manifest.json` */
const sized = (src: string, size: [number, number, number], width: number, own: Partial<ModelDef> = {}): ModelDef => ({
	src,
	scale: width / Math.max(size[0], size[2]),
	...own
})

const WOOD: [number, number, number] = [0.5, 0.36, 0.22]

/** At each blow of a worker's axe: sparks off it, and a puff of sawdust */
const WORKING: ConstructionLook['working'] = { fx: 'spark-burst', at: 'handslot.r', params: { count: 8, size: 0.5 } }
/** Finished: a cloud of dust, sparkles over it */
const DONE: ConstructionLook['done'] = { fx: 'dust' }
/** Called off: dust, and it folds back into the ground */
const CANCELLED: ConstructionLook['cancelled'] = { fx: 'dust', look: 'fold' }

/** Scaffolding of the shared art (`dungeon-kit`), 4 across at scale 1, made `width` across */
const scaffold = (name: string, width: number): ModelDef => ({ src: `dungeon-kit/${name}.glb`, scale: width / 4 })

/** Going up in scaffolding: dug earth, low then high scaffolding, then the building itself rising inside the last of it */
const staged = (width: number): ConstructionLook => ({
	stages: [
		{ at: 0, model: sized('rts/farm_dirt.glb', [5.4, 0.2, 4.3], width), fx: 'dust' },
		{ at: 0.15, model: scaffold('scaffold_low_railing', width), fx: 'dust' },
		{ at: 0.35, model: scaffold('scaffold_medium_railing', width), fx: 'dust' },
		{ at: 0.6, model: scaffold('scaffold_high_railing', width), fx: 'dust' },
		// a stage with no model is the building itself: from 80% on, the scaffolding gone
		{ at: 0.8, fx: 'rubble-fall' }
	],
	motion: 'grow',
	working: WORKING,
	done: DONE,
	cancelled: CANCELLED
})

/** A building of the shared art: its model, a box while it loads, smoke and fire as it is hurt, and how it goes up */
const building = (height: number, model: ModelDef, box: [number, number, number], construction: ConstructionLook): UnitLook => ({
	height,
	model,
	shapes: [{ shape: 'box', size: box, offset: [0, box[1] / 2, 0], color: WOOD }],
	construction: { working: WORKING, done: DONE, cancelled: CANCELLED, ...construction },
	damaged: [
		{ below: 0.5, fx: 'smoke', params: { size: 1.2 } },
		{ below: 0.25, fx: 'fire', params: { size: 1.3 } }
	],
	death: { collapse: { look: 'crumble', pieces: 24, dust: true } }
})

const looks: Record<string, UnitLook> = {
	[C.worker]: {
		height: 1.6,
		model: character('barbarian', 0.6, { hold: [hold('axe_1handed')] }),
		attacks: [ONE_HANDED],
		shapes: person(1.6)
	},
	// grows up out of the ground, from a fifth of its height
	[C.barracks]: building(2.6, sized('rts/barracks.glb', [3, 2.2, 3.2], 3), [2.6, 2, 2.6], { motion: 'grow' }),
	// rises out of the ground whole, as if pushed up
	[C.tower]: building(4.6, sized('rts/watch_tower.glb', [1.5, 4.4, 1.6], 1.9), [1.4, 4, 1.4], { motion: 'rise' }),
	// fades in, from nearly see-through
	[C.house]: building(2.6, sized('rts/house_3.glb', [2.7, 2.8, 2.4], 2.1), [1.8, 1.8, 1.8], { motion: 'fade' }),
	// revealed from the ground up by a cut with a glowing edge, a cold blue
	[C.temple]: building(5, sized('rts/temple_3.glb', [5.4, 5.4, 5.4], 3), [2.6, 3, 2.6], {
		motion: 'reveal',
		revealColor: [0.4, 0.75, 1],
		revealEdge: 0.4,
		done: { fx: 'sparkle' }
	}),
	// in scaffolding until near the end
	[C.fortress]: building(4, sized('rts/wooden_fortress.glb', [6.6, 4.1, 5.9], 4), [3.6, 3, 3.6], staged(4)),
	[C.farm]: building(2.6, sized('rts/farm.glb', [5.5, 3.9, 4.3], 3), [2.6, 1.6, 2.6], { motion: 'grow' }),
	[C.mill]: building(4.5, sized('rts/windmill.glb', [4, 4.8, 2.8], 3), [2.4, 3.5, 2.4], { motion: 'rise' }),
	[C.hall]: {
		...building(3.6, sized('rts/town_center_2.glb', [3.8, 3.8, 3.7], 4), [3.6, 2.8, 3.6], staged(4)),
		// upgraded: scaffolding round it by the upgrade's progress, the keep from 90%
		construction: {
			...staged(4),
			upgrade: {
				stages: [
					{ at: 0, model: scaffold('scaffold_high_railing', 4.4), fx: 'dust' },
					{ at: 0.9, fx: 'rubble-fall' }
				]
			}
		}
	},
	[C.keep]: {
		...building(3.4, sized('rts/castle.glb', [6.3, 2.8, 5.9], 4.2), [3.6, 2.8, 3.6], { motion: 'rise' }),
		construction: {
			upgrade: {
				stages: [
					{ at: 0, model: scaffold('scaffold_high_railing', 4.6), fx: 'dust' },
					{ at: 0.9, fx: 'rubble-fall' }
				]
			}
		}
	},
	[C.castle]: building(4.6, sized('rts/castle_fortress.glb', [6.4, 4.1, 5.9], 4.4), [3.8, 3.6, 3.8], { motion: 'rise' })
}

/**
 * The camera over a point: how far back and how steeply, turned as it is. Farther than the player may zoom out (48
 * cells), the limit is let out for this example: what it gives back puts it back
 */
function look(client: GameClientApi, x: number, z: number, distance: number, pitch = 50): () => void {
	if (distance > client.camera.farthest) client.camera.setLimits({ max: distance })
	client.camera.setPose({ x, z, distance, yaw: client.camera.pose().yaw, pitch: (pitch * Math.PI) / 180 })
	return () => client.camera.setLimits({ max: 48 })
}

/** The buildings of the player's in the snapshot: each with how far it is built (1 for one that stands) */
const buildings = (client: GameClientApi) =>
	client.session
		.snapshot()
		.entities.filter((each) => each.type !== C.worker && each.health > 0 && each.owner === 1)
		.map((each) => ({ ...each, built: builtSoFar(each) ?? 1 }))

const percent = (share: number) => `${Math.round(share * 100)}%`

const speedSlider = slider(
	'Build speed',
	{ min: 0.25, max: 6, step: 0.25, value: 1 },
	(client, factor) => client.session.send(setSpeed.make({ factor })),
	'How fast every site goes up, times its own build time: at 6 a building stands in seconds, at a quarter you can watch each stage of it.'
)
const again = (id: string) =>
	button(
		'Start again',
		(client) => client.session.send(relay.make({ example: id })),
		'Takes everything away and lays the scene out again as it started, the sites back at nothing.'
	)

const examples: Record<string, ExampleLook> = {
	'construction-motions': {
		controls: [
			speedSlider,
			again('construction-motions'),
			readout(
				'Built',
				(client) =>
					buildings(client)
						.sort((a, b) => a.x - b.x)
						.map((each) => percent(each.built))
						.join(' · '),
				'How far each site is built, left to right: grow, rise, fade, reveal, scaffolding.'
			)
		],
		ready: (client) => look(client, 24, 23, 40, 40)
	},
	'construction-workers': {
		controls: [
			button(
				'Send a worker',
				(client) => client.session.send(sendWorkers.make({ count: 1 })),
				'Sends one more idle worker to the fortress: the first worker counts whole, every other one half, so it goes up faster with each.'
			),
			button(
				'Send them all',
				(client) => client.session.send(sendWorkers.make({ count: 0 })),
				'Sends every idle worker to the fortress at once: watch the percentage climb faster.'
			),
			button(
				'Stop work',
				(client) => client.session.send(stopWork.make({})),
				'Every worker stops: the fortress stands where it got to, in its scaffolding, until someone works on it again.'
			),
			button(
				'Cancel it',
				(client) => client.session.send(callOff.make({})),
				'Calls the fortress off, as its Cancel button would: it folds back into the ground in a cloud of dust.'
			),
			speedSlider,
			again('construction-workers'),
			readout('Fortress', (client) => {
				const site = buildings(client)[0]
				return site ? (site.built < 1 ? `${percent(site.built)} built` : 'finished') : 'none'
			})
		],
		ready: (client) => look(client, 24, 22, 40, 42)
	},
	'construction-stages': {
		controls: [
			slider(
				'Progress',
				{ min: 0, max: 0.99, step: 0.01, value: 0.5 },
				(client, share) => client.session.send(progressAll.make({ share })),
				'Puts every site this far along: the scaffolding changes from low to medium to high, and past 80% the building itself shows.'
			),
			again('construction-stages'),
			readout(
				'Built',
				(client) =>
					buildings(client)
						.sort((a, b) => a.x - b.x)
						.map((each) => percent(each.built))
						.join(' · '),
				'How far each of the six is built, left to right.'
			)
		],
		ready: (client) => look(client, 24, 24, 44, 38)
	},
	'construction-repair': {
		controls: [
			button(
				'Repair it',
				(client) => client.session.send(repairAll.make({})),
				'Sends the three workers to mend the barracks: its health climbs, and the fire then the smoke go out as it passes a quarter and a half.'
			),
			button(
				'Set it alight again',
				(client) => client.session.send(hurtAll.make({ share: 0.12 })),
				'A blast takes the barracks down to an eighth of its health: it smokes and burns again.'
			),
			readout('Health', (client) => {
				const barracks = buildings(client)[0]
				return barracks ? `${Math.round(barracks.health)} of ${barracks.maxHealth ?? 1200}` : 'gone'
			})
		],
		ready: (client) => look(client, 24, 24, 34, 40)
	},
	'construction-upgrade': {
		controls: [
			button(
				'Upgrade',
				(client) => client.session.send(upgrade.make({})),
				'Upgrades the town hall into a keep, or the keep into a castle: scaffolding goes up round it as the upgrade runs, and the new model shows near the end.'
			),
			speedSlider,
			again('construction-upgrade'),
			readout('Now', (client) => {
				const standing = buildings(client)[0]
				const names: Record<string, string> = { [C.hall]: 'Town hall', [C.keep]: 'Keep', [C.castle]: 'Castle' }
				return standing ? (names[standing.type] ?? standing.type) : 'none'
			})
		],
		ready: (client) => look(client, 24, 24, 36, 38)
	},
	'construction-town': {
		controls: [
			button(
				'Build the town',
				(client) => client.session.send(buildTown.make({})),
				'Gives each worker its share of a town plan, a hall in the middle and houses, farms and towers round it: they walk to each site and build one after another.'
			),
			speedSlider,
			again('construction-town'),
			readout('Standing', (client) => {
				const all = buildings(client)
				return `${all.filter((each) => each.built >= 1).length} built · ${all.filter((each) => each.built < 1).length} going up`
			})
		],
		ready: (client) => look(client, 24, 26, 60, 52)
	}
}

export const category: CategoryLooks = {
	looks: examples,
	view: (view) => ({
		...view,
		units: { ...view.units, looks: { ...view.units?.looks, ...looks } },
		// the ready-made effects these examples play, under what the game's view says of them: a view plays none it did not take
		fx: { ...view.fx, defs: { ...presetFx(['dust', 'spark-burst', 'sparkle', 'rubble-fall', 'smoke', 'fire', 'explosion']), ...view.fx?.defs } }
	})
}
