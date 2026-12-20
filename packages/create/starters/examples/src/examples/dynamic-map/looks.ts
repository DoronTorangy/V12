/**
 * The dynamic-map examples on the client's side: a click on the ground sends where it was to the rules (the brush,
 * the paint), the tree and the grass the examples grow, and the buttons. Nothing of the ground is drawn here: the
 * client draws it again by itself as the rules reshape it (a `ground` event, `world.reshapeGround`)
 */
import type { GameClientApi, UnitLook } from '@v12-engine/client'
import { presetFoliage, presetFx } from '@v12-engine/client/common'
import { foliage } from '../common/drawn'
import { button, type CategoryLooks, type ExampleLook, readout, select, slider, toggle } from '../../shell/look'
import {
	BRUSHES,
	clearRoad,
	cutRamp,
	GRASS,
	growGrass,
	lower,
	paint,
	PAINTS,
	plantWood,
	raiseLand,
	raiseWall,
	relay,
	road,
	sculpt,
	setFlood,
	sink,
	spreadSnow,
	TREE
} from './index'

/** The canvas the game is drawn on, whichever renderer draws it (`client.layers.scene`, not in `GameClientApi`) */
const sceneCanvas = (client: GameClientApi): HTMLCanvasElement | undefined =>
	(client as GameClientApi & { layers?: { scene: HTMLCanvasElement } }).layers?.scene

const TREES = ['common_tree_1', 'common_tree_2', 'common_tree_3', 'common_tree_5', 'pine_1', 'pine_2', 'pine_3', 'pine_5']

const tree: UnitLook = {
	height: 3,
	looks: Object.fromEntries(TREES.map((name) => [name, { src: `forest/${name}.glb`, scale: 0.8 }])),
	mix: TREES,
	vary: { scale: 0.25, lean: 0.06 },
	shapes: [
		{ shape: 'cylinder', size: [0.3, 1, 0.3], offset: [0, 0.5, 0], color: [0.45, 0.31, 0.18] },
		{ shape: 'cone', size: [1.5, 1.8, 1.5], offset: [0, 1.7, 0], color: [0.22, 0.45, 0.18] }
	],
	// planted: it grows up out of the ground, leaves shaken off it as it is whole; felled, it falls
	construction: { motion: 'grow', done: { fx: 'leaves' } },
	death: { collapse: { look: 'topple', time: 2.5 }, fx: 'leaves' }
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

/** Where on the ground the pointer is, or nothing over the sky */
function groundUnder(client: GameClientApi, event: PointerEvent): { x: number; z: number } | null {
	const canvas = sceneCanvas(client)
	if (!canvas) return null
	const rect = canvas.getBoundingClientRect()
	// the client's own (`GameClient.groundAt`): what a click picks; not in `GameClientApi`, so asked for by name
	const picker = client as GameClientApi & { groundAt?: (x: number, y: number) => { x: number; z: number } | null }
	return picker.groundAt?.(event.clientX - rect.left, event.clientY - rect.top) ?? null
}

/**
 * Left clicks on the ground, and drags, while `on()` says so, are `stroke`'s, not the selection's: one stroke where it
 * went down and one every so often as it is dragged. What it gives back stops listening
 */
function brushClicks(client: GameClientApi, on: () => boolean, stroke: (at: { x: number; z: number }) => void, every = 0.12): () => void {
	const canvas = sceneCanvas(client)
	let down = false
	let last = 0
	const at = (event: PointerEvent) => {
		const ground = groundUnder(client, event)
		if (!ground) return
		const now = performance.now() / 1000
		if (now - last < every) return
		last = now
		stroke(ground)
	}
	const press = (event: PointerEvent) => {
		if (!on() || event.button !== 0) return
		event.stopImmediatePropagation()
		down = true
		last = 0
		at(event)
	}
	const move = (event: PointerEvent) => {
		if (!down || !on()) return
		event.stopImmediatePropagation()
		at(event)
	}
	const up = (event: PointerEvent) => {
		if (!down) return
		down = false
		event.stopImmediatePropagation()
	}
	canvas?.addEventListener('pointerdown', press, { capture: true })
	canvas?.addEventListener('pointermove', move, { capture: true })
	window.addEventListener('pointerup', up, { capture: true })
	return () => {
		canvas?.removeEventListener('pointerdown', press, { capture: true })
		canvas?.removeEventListener('pointermove', move, { capture: true })
		window.removeEventListener('pointerup', up, { capture: true })
	}
}

/** Where the camera looks: what the buttons act on when nothing is clicked */
const focus = (client: GameClientApi) => {
	const pose = client.camera.pose()
	return { x: pose.x, z: pose.z }
}

const again = (id: string) =>
	button(
		'Start again',
		(client) => client.session.send(relay.make({ example: id })),
		'Puts the ground, its water and what stands on it back as the example started.'
	)

/** The sculpting brush, as its controls set it: one for the example, as the page has one example open at a time */
const brush = { on: true, kind: 'Raise' as (typeof BRUSHES)[number], radius: 4 }
const painter = { on: true, tile: 'road' as (typeof PAINTS)[number], radius: 2 }
let seed = 1

const trees = (client: GameClientApi) => client.session.snapshot().entities.filter((each) => each.type === TREE && each.health > 0).length

const examples: Record<string, ExampleLook> = {
	'dynamic-map-sculpt': {
		controls: [
			toggle(
				'Sculpt with the mouse',
				true,
				(_client, on) => (brush.on = on),
				'While on, a click or a drag on the ground sculpts it with the brush below; off, the mouse selects and orders as in a game.'
			),
			select(
				'Brush',
				BRUSHES,
				'Raise',
				(_client, kind) => (brush.kind = kind as (typeof BRUSHES)[number]),
				'What the next stroke does: raise a hill or dig a hollow a little more each time, flatten, lift a plateau with cliffs, or sink a pool of water. Click the ground or the button below to use it.'
			),
			slider(
				'Size',
				{ min: 1, max: 10, step: 0.5, value: 4 },
				(_client, radius) => (brush.radius = radius),
				'How wide the brush is, in cells: takes effect on the next stroke.'
			),
			button(
				'Where the camera looks',
				(client) => client.session.send(sculpt.make({ ...focus(client), radius: brush.radius, brush: brush.kind })),
				'One stroke of the brush in the middle of the screen, without clicking the ground.'
			),
			again('dynamic-map-sculpt')
		],
		ready: (client) => {
			brush.on = true
			const camera = look(client, 24, 23, 44, 48)
			const stop = brushClicks(
				client,
				() => brush.on,
				(at) => client.session.send(sculpt.make({ ...at, radius: brush.radius, brush: brush.kind }))
			)
			return () => {
				stop()
				camera()
			}
		}
	},
	'dynamic-map-paint': {
		controls: [
			toggle(
				'Paint with the mouse',
				true,
				(_client, on) => (painter.on = on),
				'While on, a click or a drag on the ground paints it with the tile below; off, the mouse selects and orders as in a game.'
			),
			select(
				'Paint',
				PAINTS,
				'road',
				(_client, tile) => (painter.tile = tile as (typeof PAINTS)[number]),
				'Which tile the brush paints: drag on the ground to lay it, its edges blending into the tiles round it.'
			),
			slider(
				'Size',
				{ min: 0, max: 8, step: 1, value: 2 },
				(_client, radius) => (painter.radius = radius),
				'How wide the paint brush is, in cells (0 is a single cell): takes effect on the next stroke.'
			),
			button('A road across', (client) => client.session.send(road.make({})), 'Paints a winding road from the west edge of the field to the east.'),
			button(
				'Snow spreads',
				(client) => client.session.send(spreadSnow.make(focus(client))),
				'Snow spreads out from the middle of the screen, a ring of tiles at a time, until it covers the field.'
			),
			again('dynamic-map-paint')
		],
		ready: (client) => {
			painter.on = true
			const camera = look(client, 24, 23, 44, 50)
			const stop = brushClicks(
				client,
				() => painter.on,
				(at) => client.session.send(paint.make({ ...at, radius: painter.radius, tile: painter.tile })),
				0.05
			)
			return () => {
				stop()
				camera()
			}
		}
	},
	'dynamic-map-water': {
		controls: [
			button(
				'Flood',
				(client) => client.session.send(setFlood.make({ level: -0.3 })),
				'Fills the valley up to just under its banks: deep in the middle, a shallow ford in the east that units can wade.'
			),
			button(
				'Half full',
				(client) => client.session.send(setFlood.make({ level: -1.3 })),
				'Sets the water halfway up: the river runs only in the deepest middle, the ford dry.'
			),
			button('Drain', (client) => client.session.send(setFlood.make({ level: -3 })), 'Drains the valley: the water goes and its bare bed shows.'),
			again('dynamic-map-water')
		],
		ready: (client) => look(client, 24, 24, 46, 52)
	},
	'dynamic-map-cliffs': {
		controls: [
			button(
				'Raise a cliff wall',
				(client) => client.session.send(raiseWall.make({})),
				'Lifts a band of the field a level up, across it from west to east: cliffs on both sides, only its ends to go round.'
			),
			button(
				'Cut a ramp',
				(client) => client.session.send(cutRamp.make({})),
				'Cuts a ramp through the middle of the wall, up one side, over and down the other: the way across is open.'
			),
			button('Lower it all', (client) => client.session.send(lower.make({})), 'Takes the wall and the ramp away: the field flat again.'),
			again('dynamic-map-cliffs')
		],
		ready: (client) => look(client, 24, 24, 48, 50)
	},
	'dynamic-map-generate': {
		controls: [
			button(
				'Raise new land',
				(client) => client.session.send(raiseLand.make({ seed })),
				'Generates land with the seed below and lays it into the sea on the east side: hills, plateaus, ponds and trees.'
			),
			button(
				'Another seed',
				(client) => client.session.send(raiseLand.make({ seed: ++seed })),
				'The next seed: different land in its place, the trees of the old one gone with it.'
			),
			button('Back to the sea', (client) => client.session.send(sink.make({})), 'Sinks the land again: the sea back where it was.'),
			readout('Seed', () => String(seed), 'The seed the land was made from: the same seed always makes the same land.'),
			readout('Trees', (client) => String(trees(client)))
		],
		ready: (client) => look(client, 30, 24, 54, 55)
	},
	'dynamic-map-forest': {
		controls: [
			button(
				'Plant a wood',
				(client) => client.session.send(plantWood.make({})),
				'Plants a round wood in the middle of the field: each tree grows up out of the ground.'
			),
			button('Grow grass', (client) => client.session.send(growGrass.make({})), 'Grass grows over the meadow, eased in over five seconds.'),
			button(
				'Clear a road',
				(client) => client.session.send(clearRoad.make({})),
				'Clears a winding road through the wood: its trees fall, its grass goes, the ground is paved, and the footmen walk along it.'
			),
			again('dynamic-map-forest'),
			readout('Trees', (client) => String(trees(client)))
		],
		ready: (client) => look(client, 25, 24, 46, 52)
	}
}

export const category: CategoryLooks = {
	looks: examples,
	view: (view) => ({
		...view,
		units: {
			...view.units,
			looks: { ...view.units?.looks, [TREE]: tree },
			// no bars over a tree, growing or standing
			hud: { ...view.units?.hud, bars: (entity) => (entity.def.id === TREE ? { hide: true } : view.units?.hud?.bars?.(entity)) }
		},
		ground: { ...view.ground, cellLayers: { ...view.ground?.cellLayers, [GRASS]: foliage(presetFoliage.meadow) } },
		fx: { ...view.fx, defs: { ...presetFx(['leaves', 'dust']), ...view.fx?.defs } }
	})
}
