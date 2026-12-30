/** The core mechanics' examples on the client's side: their looks and controls, by id (`CategoryLooks`) */
import type { GameClientApi, UnitLook } from '@v12-engine/client'
import { presetPings } from '@v12-engine/client/common'
import { button, readout, select, type CategoryLooks } from '../../shell/look'
import { character, hold, person } from '../common/looks'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { charge, resetBattle } from './battle'
import { fire, plated, resetDamage, sorceress, TARGETS, warded } from './damage'
import { cross, crossbowman, flyIn, gryphon, resetFlying } from './flying'
import { FORMATIONS, march, scatter } from './formations'
import { climb, resetHighGround, underCliff } from './highGround'
import { crate, newMaze, run } from './maze'
import { raid, resetOrders, resume, stopAll } from './orders'
import { fellTrees, resetWood, walkPath } from './woodPath'

const STEEL: [number, number, number] = [0.62, 0.65, 0.7]
const WOOD: [number, number, number] = [0.45, 0.31, 0.18]

/**
 * A post to shoot at: the shared art's training dummy in a tint, plated grey or warded violet. The parts (a pole and a
 * body in a colour, a band of `band` round it) show until it has loaded
 */
const post = (body: [number, number, number], band: [number, number, number], tint: [number, number, number]): UnitLook => ({
	height: 1.9,
	blood: false,
	model: { src: 'props/dummy.glb', scale: 1, tint },
	shapes: [
		{ shape: 'cylinder', size: [0.16, 1.1, 0.16], offset: [0, 0.55, 0], color: WOOD },
		{ shape: 'cylinder', size: [0.75, 1, 0.6], offset: [0, 1.25, 0], color: body },
		{ shape: 'cylinder', size: [0.8, 0.14, 0.65], offset: [0, 1.4, 0], color: band },
		{ shape: 'sphere', size: [0.5, 0.5, 0.5], offset: [0, 1.95, 0], color: body }
	]
})

/** The looks of the units the examples here add */
const looks: Record<string, UnitLook> = {
	[crate.id]: {
		height: 1,
		blood: false,
		model: { src: 'dungeon-kit/crate.glb', scale: 0.95 },
		shapes: [{ shape: 'box', size: [0.95, 0.95, 0.95], offset: [0, 0.48, 0], color: WOOD }]
	},
	[plated.id]: post(STEEL, [0.35, 0.37, 0.42], [0.7, 0.75, 0.85]),
	[warded.id]: post([0.42, 0.3, 0.62], [0.55, 0.85, 1], [0.75, 0.55, 1]),
	[sorceress.id]: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('staff')] }),
		shot: { color: [0.75, 0.4, 1], size: 0.35 },
		shapes: person(1.8)
	},
	[crossbowman.id]: {
		height: 1.7,
		model: character('ranger', 0.68, { hold: [hold('crossbow_2handed')], animations: { attack: 'Ranged_2H_Shoot' } }),
		shot: { color: [0.5, 0.45, 0.4], size: 0.2 },
		shapes: person(1.7)
	},
	// a gryphon and its rider, drawn as parts: its body, head and beak, wings, tail and the rider in the side's colour. The
	// shared art has no beast that flies, so the parts are its look
	[gryphon.id]: {
		height: 1.9,
		altitude: 3.2,
		shot: { color: [0.55, 0.8, 1], size: 0.3 },
		shapes: [
			{ shape: 'sphere', size: [0.8, 0.7, 1.5], offset: [0, 0.7, 0], color: [0.72, 0.58, 0.36] },
			{ shape: 'sphere', size: [0.5, 0.5, 0.6], offset: [0, 1.05, 0.85], color: [0.93, 0.91, 0.84] },
			{ shape: 'cone', size: [0.2, 0.4, 0.2], offset: [0, 0.98, 1.25], color: [1, 0.8, 0.2], tilt: Math.PI / 2 },
			{ shape: 'box', size: [1.7, 0.08, 0.8], offset: [1.1, 0.95, 0], color: [0.6, 0.47, 0.28], turn: 0.25 },
			{ shape: 'box', size: [1.7, 0.08, 0.8], offset: [-1.1, 0.95, 0], color: [0.6, 0.47, 0.28], turn: -0.25 },
			{ shape: 'cone', size: [0.5, 0.9, 0.5], offset: [0, 0.65, -1], color: [0.6, 0.47, 0.28], tilt: -Math.PI / 2 },
			{ shape: 'box', size: [0.45, 0.7, 0.35], offset: [0, 1.35, -0.1], color: 'team' },
			{ shape: 'sphere', size: [0.34, 0.34, 0.34], offset: [0, 1.85, -0.1], color: STEEL }
		]
	}
}

/** The live units of the player's, or of `owner`, as the screen knows them */
const unitsOf = (client: GameClientApi, owner = PLAYER) =>
	client.session.snapshot().entities.filter((each) => each.owner === owner && each.health > 0)
/** How many of `owner`'s are alive */
const count = (client: GameClientApi, owner: number) => unitsOf(client, owner).length
/** Selects the player's units of a type, as a click on each would */
const selectType = (client: GameClientApi, type: string) =>
	client.controller.select(
		unitsOf(client)
			.filter((each) => each.type === type)
			.map((each) => each.id)
	)

/** Looks down at a square of the field `size` cells across round a point: from far enough to see all of it */
const view = (client: GameClientApi, x: number, z: number, size: number) =>
	client.camera.frame({ minX: x - size / 2, minZ: z - size / 2, maxX: x + size / 2, maxZ: z + size / 2 })

/** The formation chosen on the card, which March sends */
let formation: (typeof FORMATIONS)[number] = 'rows'
/** The seed of the maze stacked last */
let seed = 1

export const category: CategoryLooks = {
	view: (view) => ({ ...view, units: { ...view.units, looks: { ...view.units?.looks, ...looks } } }),
	looks: {
		'mechanics-battle': {
			controls: [
				button(
					'Charge',
					(client) => client.session.send(charge.make({})),
					'Sends both armies at each other; each unit fights whatever it meets on the way'
				),
				button(
					'Lay it out again',
					(client) => client.session.send(resetBattle.make({})),
					'Takes every unit away and lines both armies up again, whole'
				),
				readout('Yours · theirs', (client) => `${count(client, PLAYER)} · ${count(client, ENEMY)}`, 'How many units each side has left alive')
			]
		},
		'mechanics-selection': {
			// the ready-made pings' looks: a kind with none is sent and drawn nowhere
			view: (view) => ({ ...view, pings: { ...view.pings, kinds: view.pings?.kinds ?? presetPings() } }),
			ready: (client) => view(client, 24, 23, 18),
			controls: [
				button('Footmen', (client) => selectType(client, UNIT.footman), 'Selects every footman of yours, as a double-click on one would'),
				button('Archers', (client) => selectType(client, UNIT.archer), 'Selects every archer of yours'),
				button('The whole army', (client) => client.controller.selectArmy(), 'Selects every unit of yours that fights, as F2 does in the HUD'),
				button('Keep as group 1', (client) => client.controller.assignGroup(1), 'Keeps what is selected as group 1, as Ctrl+1 does'),
				button('Take group 1', (client) => client.controller.recallGroup(1), 'Selects group 1 again, as pressing 1 does'),
				button(
					'Ping the enemy',
					(client) => {
						const [enemy] = unitsOf(client, ENEMY)
						if (enemy) client.controller.ping({ x: enemy.x, z: enemy.z }, 'danger')
					},
					'Pings the first enemy unit on the map and the minimap, for your allies and you'
				),
				readout(
					'Selected',
					(client) => {
						const ids = new Set(client.controller.selected)
						const types = new Map<string, number>()
						for (const each of client.session.snapshot().entities) if (ids.has(each.id)) types.set(each.type, (types.get(each.type) ?? 0) + 1)
						return [...types].map(([type, n]) => `${n} ${type}`).join(', ') || 'nothing'
					},
					'What is selected now, by type: the buttons above change it, and so do your clicks'
				)
			]
		},
		'mechanics-formations': {
			ready: (client) => {
				client.controller.setFormation(formation)
				view(client, 24, 24, 19)
				// the player's own orders back to the game's formation as the example is left
				return () => client.controller.setFormation(undefined)
			},
			controls: [
				select(
					'Formation',
					FORMATIONS,
					formation,
					(client, value) => {
						formation = value as typeof formation
						client.controller.setFormation(formation)
					},
					'The shape the group takes where it is sent: by March, and by your own right-clicks'
				),
				button(
					'March',
					(client) => client.session.send(march.make({ formation })),
					'Sends all thirty to the other end of the field in the formation chosen above'
				),
				button('Scatter them', (client) => client.session.send(scatter.make({})), 'Puts the thirty back in a loose crowd at the near end')
			]
		},
		'mechanics-maze': {
			ready: (client) => view(client, 16, 13, 25),
			controls: [
				button(
					'Run',
					(client) => {
						// the runners selected, so that their paths are drawn
						client.controller.select(unitsOf(client).map((each) => each.id))
						client.session.send(run.make({}))
					},
					'Selects the three runners, so that their paths are drawn, and sends them to the far corner of the maze (or back)'
				),
				button(
					'New maze',
					(client) => client.session.send(newMaze.make({ seed: ++seed })),
					'Stacks a different maze of crates and puts the runners back in its first corner'
				)
			]
		},
		'mechanics-orders': {
			ready: (client) => view(client, 24, 24, 24),
			controls: [
				button(
					'Send raiders',
					(client) => client.session.send(raid.make({})),
					'Three enemy raiders come down the field: watch who fights them, who only shoots, and who walks past'
				),
				button('Stop everyone', (client) => client.session.send(stopAll.make({})), 'Drops every order: they fight what comes near where they stand'),
				button(
					'Back to their orders',
					(client) => client.session.send(resume.make({})),
					'Gives each group its order again: the footmen patrol, the archers hold, the knight walks up and down'
				),
				button(
					'Lay it out again',
					(client) => client.session.send(resetOrders.make({})),
					'Puts your three groups back where they started, on their orders, and takes the raiders away'
				),
				readout(
					'Footmen · archers · knight',
					(client) => {
						const mine = unitsOf(client)
						const order = (type: string) => mine.find((each) => each.type === type)?.own?.order ?? 'idle'
						return `${order(UNIT.footman)} · ${order(UNIT.archer)} · ${order(UNIT.knight)}`
					},
					'The order each group is on now, as the game tells the screen'
				)
			]
		},
		'mechanics-high-ground': {
			ready: (client) => view(client, 21, 19, 20),
			controls: [
				button(
					'Walk under the cliff',
					(client) => client.session.send(underCliff.make({})),
					'Your party walks to the foot of the cliff and holds there: arrows come down from archers it cannot see'
				),
				button(
					'Climb the ramp',
					(client) => client.session.send(climb.make({})),
					'Your party walks up the ramp: at the top the archers on the plateau come out of the dark, and are fought'
				),
				button(
					'Lay it out again',
					(client) => client.session.send(resetHighGround.make({})),
					'Your party back below the cliff and the archers back on the plateau, all whole'
				),
				// what the screen is told of the enemy's: only what the player's side sees
				readout(
					'Enemy archers seen',
					(client) => `${client.session.snapshot().entities.filter((each) => each.owner === ENEMY && each.visible).length} of 4`,
					'How many of the enemy archers in reach of the ramp your side can see now'
				),
				readout('Yours left', (client) => `${count(client, PLAYER)}`, 'Your party members still alive')
			]
		},
		'mechanics-wood-path': {
			ready: (client) => view(client, 18, 17, 24),
			controls: [
				button(
					'Walk the path',
					(client) => client.session.send(walkPath.make({})),
					'Your party walks to the far end: the path opens before it, bend by bend, and closes behind it'
				),
				button(
					'Fell the trees between',
					(client) => client.session.send(fellTrees.make({})),
					'The trees between the path and the clearing fall: from the path the camp behind them is seen now'
				),
				button(
					'Lay it out again',
					(client) => client.session.send(resetWood.make({})),
					'Your party back at the start of the path, and every tree standing'
				),
				readout(
					'Enemies seen',
					(client) => `${client.session.snapshot().entities.filter((each) => each.owner === ENEMY && each.visible).length} of 3`,
					'How many of the camp in the clearing your side can see now'
				)
			]
		},
		'mechanics-damage': {
			ready: (client) => view(client, 24, 22, 17),
			controls: [
				button('Fire', (client) => client.session.send(fire.make({})), 'Each pair of shooters attacks the post in front of it'),
				button(
					'Whole again',
					(client) => client.session.send(resetDamage.make({})),
					'The posts whole again and the shooters back in place, holding fire'
				),
				...TARGETS.map((target) =>
					readout(
						target.name,
						(client) => {
							const post = client.session.snapshot().entities.find((each) => each.name === target.name)
							return post ? `${Math.round((post.maxHealth ?? 4000) - post.health)} lost` : '—'
						},
						'Health this post has lost: armor lessens arrows, magic resist lessens bolts'
					)
				)
			]
		},
		'mechanics-flying': {
			ready: (client) => view(client, 20, 20, 28),
			controls: [
				button(
					'Cross the ridge',
					(client) => client.session.send(cross.make({})),
					'Sends your three to the other side: the gryphon flies straight over, the two on foot go round by the gap'
				),
				button(
					'Enemy flyers',
					(client) => client.session.send(flyIn.make({})),
					'Two enemy gryphons fly at your units: the footman cannot reach them, the crossbowman and your gryphon can'
				),
				button(
					'Lay it out again',
					(client) => client.session.send(resetFlying.make({})),
					'Your three back on the west side, the enemy flyers taken away'
				),
				readout('Enemy flyers', (client) => `${count(client, ENEMY)}`, 'Enemy gryphons still in the air')
			]
		}
	}
}
