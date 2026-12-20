/**
 * The showcases on the client's side: the looks of their own units (the boss and its dead, the towers, the raiders and
 * the keep), the effects their rules play, and cards that read how each scene stands from what the rules tell every
 * screen (a component replicated on an entity: `EntityState.components`)
 */
import type { EntityView, GameClientApi, GameView, UnitLook } from '@v12-engine/client'
import { presetFx } from '@v12-engine/client/common'
import { button, type CategoryLooks, readout, select, toggle } from '../../shell/look'
import { character, hold, person, TWO_HANDED } from '../common/looks'
import { dragonLooks } from './dragon/looks'
import { paladinLooks } from './paladin/looks'
import { bannerLooks } from './banner/looks'
import { ENEMY, PLAYER } from '../common/units'
import {
	bossCharge,
	bossReset,
	buildTower,
	callWave,
	defenseReset,
	generalsReset,
	halt,
	marchAs,
	rewind,
	rewindFight,
	rewindReset,
	SHOW,
	TOWER_COST
} from './index'

/** The effects the showcases' rules play (`world.fx`), taken into the game's look */
const EFFECTS = ['dust', 'shockwave', 'explosion', 'ground-crack', 'impact-ring'] as const

const looks: Record<string, UnitLook> = {
	[SHOW.showcaseBoss]: {
		height: 4.4,
		model: character('skeleton_warrior', 1.9, { hold: [hold('sword_2handed_color')] }),
		attacks: [TWO_HANDED],
		// red with rage in its last phase: the buff it carries
		tintFor: (entity: EntityView) => (entity.state.buffs?.includes('showcase.enraged') ? [1, 0.45, 0.4] : undefined),
		death: { clip: 'Skeletons_Death', fx: 'explosion', corpse: { lie: 6, sink: 3 } },
		shapes: person(4.4)
	},
	[SHOW.showcaseRisen]: {
		height: 1.6,
		model: character('skeleton_minion', 0.65, { animations: { idle: 'Skeletons_Idle', walk: 'Skeletons_Walking' } }),
		death: { shatter: 10 },
		shapes: person(1.6)
	},
	[SHOW.showcaseTower]: {
		height: 3.2,
		model: { src: 'rts/small_watch_tower.glb', scale: 1.15 },
		shot: { color: [0.9, 0.8, 0.55], size: 0.2 },
		shapes: [{ shape: 'cylinder', size: [1.2, 3, 1.2], offset: [0, 1.5, 0], color: [0.6, 0.5, 0.4] }]
	},
	[SHOW.showcaseRaider]: {
		height: 1.6,
		model: character('skeleton_rogue', 0.62, { hold: [hold('dagger')], animations: { walk: 'Skeletons_Walking' } }),
		death: { shatter: 8 },
		shapes: person(1.6)
	},
	[SHOW.showcaseBrute]: {
		height: 2.2,
		model: character('skeleton_warrior', 0.95, { hold: [hold('axe_1handed'), hold('shield_spikes', 'l')] }),
		death: { shatter: 14, fx: 'dust' },
		shapes: person(2.2)
	},
	[SHOW.showcaseKeep]: {
		height: 4,
		model: { src: 'rts/castle.glb', scale: 0.75 },
		shapes: [{ shape: 'box', size: [4, 3, 4], offset: [0, 1.5, 0], color: [0.6, 0.6, 0.65] }]
	}
}

/** The first unit of a type the client knows, alive */
const first = (client: GameClientApi, type: string) => [...client.state.entities.values()].find((each) => each.def.id === type && each.health > 0)
/** How many of a side are alive */
const count = (client: GameClientApi, owner: number) =>
	[...client.state.entities.values()].filter((each) => each.owner === owner && each.health > 0).length
/** A component the rules tell every screen, on a unit of a type: what the snapshot carries of it */
function told<T>(client: GameClientApi, type: string, component: string): T | undefined {
	const entity = client.session.snapshot().entities.find((each) => each.type === type && each.health > 0)
	return entity?.components?.[component] as T | undefined
}

/** Puts the camera at a point, `distance` back and as steep as `pitch`, letting it go that far and a half again */
const stage = (client: GameClientApi, x: number, z: number, distance: number, pitch: number, yaw = 0) => {
	client.camera.setLimits({ max: Math.max(distance * 1.5, 60) })
	client.camera.setPose({ x, z, distance, yaw, pitch })
}

export const category: CategoryLooks = {
	// the showcases' own looks and effects, then the Black Dragon's over them (`./dragon/looks.ts`)
	view: (view: GameView<any>) =>
		paladinLooks.view!(dragonLooks.view!({
			...view,
			units: { ...view.units, looks: { ...view.units.looks, ...looks } },
			fx: { ...view.fx, defs: { ...presetFx([...EFFECTS]), ...view.fx?.defs } }
		})),
	looks: {
		...dragonLooks.looks,
		...paladinLooks.looks,
		...bannerLooks.looks,
		'showcase-boss': {
			controls: [
				button('Charge!', (client) => client.session.send(bossCharge.make({})), 'Sends the party at the Bone King, fighting whatever is in the way'),
				button(
					'Start the fight again',
					(client) => client.session.send(bossReset.make({})),
					'The party and the Bone King back where they started, whole, his dead gone'
				),
				readout(
					'The Bone King',
					(client) => {
						const boss = first(client, SHOW.showcaseBoss)
						if (!boss) return 'fallen!'
						const fight = told<{ phase: number }>(client, SHOW.showcaseBoss, 'showcase.bossFight')
						const phase = ['', 'phase 1', 'phase 2: the dead rise', 'phase 3: enraged'][fight?.phase ?? 1]
						return `${Math.round((boss.health / boss.maxHealth) * 100)}% · ${phase}`
					},
					'His health left, and his phase: at two thirds the dead rise, at a third he is enraged'
				),
				readout(
					'Party · his dead',
					(client) => {
						const dead = [...client.state.entities.values()].filter((each) => each.def.id === SHOW.showcaseRisen && each.health > 0).length
						return `${count(client, PLAYER)} · ${dead}`
					},
					'Your party left alive, and the risen dead fighting for him'
				)
			],
			ready: (client) => stage(client, 24, 23, 28, 0.8)
		},
		'showcase-defense': {
			controls: [
				button(
					`Build a tower (${TOWER_COST} gold)`,
					(client) => client.session.send(buildTower.make({})),
					'A tower on the next free spot by the road, if you have the gold: it shoots raiders as they pass'
				),
				button(
					'Call the next wave now',
					(client) => client.session.send(callWave.make({})),
					'The next wave comes at once rather than in a few seconds, and you get fifteen gold for not waiting'
				),
				button(
					'Start again',
					(client) => client.session.send(defenseReset.make({})),
					'Takes everything away and holds the road again from the first wave'
				),
				readout(
					'Wave · lives · gold',
					(client) => {
						const defense = told<{ wave: number; lives: number; gold: number }>(client, SHOW.showcaseKeep, 'showcase.defense')
						return defense ? `${defense.wave} · ${defense.lives} · ${defense.gold}` : '…'
					},
					'The wave it is, the lives the keep has left (a raider at the keep takes one, a brute three), and your gold'
				),
				readout(
					'Raiders on the road · towers',
					(client) => {
						const all = [...client.state.entities.values()].filter((each) => each.health > 0)
						const raiders = all.filter((each) => each.def.id === SHOW.showcaseRaider || each.def.id === SHOW.showcaseBrute).length
						return `${raiders} · ${all.filter((each) => each.def.id === SHOW.showcaseTower).length}`
					},
					'Raiders alive on the road now, and your towers'
				)
			],
			ready: (client) => stage(client, 24, 20, 46, 0.95)
		},
		'showcase-generals': {
			controls: [
				button(
					'Lay them out again',
					(client) => client.session.send(generalsReset.make({})),
					'Both armies whole and back in place: the two computer generals fight it out again'
				),
				readout('Blue · red', (client) => `${count(client, PLAYER)} · ${count(client, ENEMY)}`, 'Units each side has left alive')
			],
			ready: (client) => stage(client, 32, 28, 36, 0.8)
		},
		'showcase-rewind': {
			controls: [
				button(
					'Fight',
					(client) => client.session.send(rewindFight.make({})),
					'Sends both sides at each other: let them fight a while before turning back'
				),
				button(
					'Back 3 seconds',
					(client) => client.session.send(rewind.make({ seconds: 3 })),
					'Every unit back where it stood and as hurt as it was 3 seconds ago, the fallen up again: the fight goes on from there'
				),
				button('Back 10 seconds', (client) => client.session.send(rewind.make({ seconds: 10 })), 'The same, 10 seconds back'),
				button(
					'From the start',
					(client) => client.session.send(rewindReset.make({})),
					'The battle laid out as it began, the record of it started over'
				),
				readout(
					'Blue · red',
					(client) => `${count(client, PLAYER)} · ${count(client, ENEMY)}`,
					'Units each side has left alive: turn back and the fallen count again'
				)
			],
			ready: (client) => stage(client, 24, 21, 24, 0.75)
		},
		'showcase-march': {
			controls: [
				select(
					'Formation',
					['rows', 'square', 'circle'],
					'rows',
					(client, shape) => client.session.send(marchAs.make({ shape: shape as 'rows' })),
					'The shape each of the three companies takes behind the knight: they change it as they march'
				),
				toggle(
					'Halt',
					false,
					(client, halted) => client.session.send(halt.make({ halted })),
					'On, the knight and the companies stop where they are; off, they march on'
				),
				button(
					'Follow the knight',
					(client) => {
						const knight = [...client.state.entities.values()].find((each) => each.def.id === 'knight' && each.health > 0)
						if (knight) client.follow(knight.id)
					},
					'The camera follows the knight at the head of the march'
				),
				button(
					'Look over the field',
					(client) => {
						client.follow(null)
						stage(client, 32, 28, 60, 0.95)
					},
					'The camera stops following and looks down on the whole road'
				),
				readout('Marching', (client) => `${count(client, PLAYER)} in three companies`, 'Everyone on the march, the knight too')
			],
			ready: (client) => {
				client.camera.setLimits({ max: 90 })
				stage(client, 32, 28, 60, 0.95)
			}
		}
	}
}
