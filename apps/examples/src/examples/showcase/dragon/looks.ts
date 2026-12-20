/**
 * The Black Dragon on the client's side: the three models of its fight, the dragon's fire, what each of its abilities
 * draws, the plate over the dragon, and the example's card: a switch for each part of the dragon's play and a dial for
 * each number its brain weighs with (`./tuning.ts`), each sent to the game as it is changed
 */
import type { AbilityLooks, GameClientApi, GameView, UnitHudDef, UnitLook } from '@v12-engine/client'
import { presetFx } from '@v12-engine/client/common'
import { button, type CategoryLooks, type ExampleControl, readout, slider, toggle } from '../../../shell/look'
import { ENEMY, PLAYER } from '../../common/units'
import { DRAGON_BUFF } from './abilities'
import { dragonCharge, dragonReset } from './index'
import { hopping, hunkering } from './poses'
import { posedBy } from '../../custom-animation/posed'
import { defaultTuning, DRAGON_DIALS, DRAGON_SWITCHES, type DragonDialId, type DragonSwitchId, tuneDragon } from './tuning'
import { DRAGON_ABILITY, DRAGON_UNIT } from './units'

/** The effects the fight is drawn with, taken into the game's look */
const EFFECTS = ['fireball', 'explosion', 'fire', 'burning-ground'] as const

/** The fight's colours: the dragon's fire, its embers, and the brood's sickly green */
const FIRE: [number, number, number] = [1, 0.45, 0.1]
const EMBER: [number, number, number] = [1, 0.2, 0.05]
const BROOD: [number, number, number] = [0.55, 0.85, 0.3]
const WIND: [number, number, number] = [0.85, 0.92, 1]
/** The dragon's hide darkened: its file is a grey one in this light, and it is the Black Dragon */
const DRAGON_HIDE: [number, number, number] = [0.42, 0.4, 0.46]

/** Over the dragon, always: its name, and a long bar of its health with a mark every 1000 and its points on it */
const dragonHud: UnitHudDef = {
	plates: [
		{
			show: 'always',
			gap: 2,
			items: [
				{ text: (entity) => entity.def.name, size: 15, color: 'owner' },
				{ bar: 'health', width: 190, height: 13, ticks: 1000, ghost: { seconds: 0.8 }, label: 'value' }
			]
		}
	]
}

/** The dragon's horns and belly, lighter than its hide */
const DRAGON_HORN: [number, number, number] = [0.78, 0.72, 0.6]

/**
 * The dragon of plain solids: a body, a neck and a head with horns, wings spread, a tail and four legs, head to +z (no
 * model of a dragon the repository may carry: every free one found is for no commercial use, and the starter is handed out freely)
 */
const DRAGON_SHAPES: UnitLook['shapes'] = [
	{ shape: 'sphere', size: [1.5, 1.1, 2.3], offset: [0, 1.25, 0], color: DRAGON_HIDE },
	{ shape: 'sphere', size: [1.1, 0.6, 1.7], offset: [0, 0.95, 0.05], color: DRAGON_HORN },
	{ shape: 'cylinder', size: [0.45, 1.2, 0.45], offset: [0, 1.85, 1.05], color: DRAGON_HIDE, tilt: 0.65 },
	{ shape: 'box', size: [0.6, 0.48, 0.95], offset: [0, 2.35, 1.55], color: DRAGON_HIDE },
	{ shape: 'cone', size: [0.14, 0.5, 0.14], offset: [0.2, 2.75, 1.35], color: DRAGON_HORN, tilt: -0.5 },
	{ shape: 'cone', size: [0.14, 0.5, 0.14], offset: [-0.2, 2.75, 1.35], color: DRAGON_HORN, tilt: -0.5 },
	{ shape: 'pyramid', size: [2.1, 0.08, 1.5], offset: [1.45, 2.0, -0.1], color: DRAGON_HIDE, turn: 0.25 },
	{ shape: 'pyramid', size: [2.1, 0.08, 1.5], offset: [-1.45, 2.0, -0.1], color: DRAGON_HIDE, turn: -0.25 },
	{ shape: 'cone', size: [0.5, 2, 0.5], offset: [0, 0.9, -1.85], color: DRAGON_HIDE, tilt: -1.25 },
	{ shape: 'cylinder', size: [0.32, 0.85, 0.32], offset: [0.5, 0.42, 0.6], color: DRAGON_HIDE },
	{ shape: 'cylinder', size: [0.32, 0.85, 0.32], offset: [-0.5, 0.42, 0.6], color: DRAGON_HIDE },
	{ shape: 'cylinder', size: [0.32, 0.85, 0.32], offset: [0.5, 0.42, -0.6], color: DRAGON_HIDE },
	{ shape: 'cylinder', size: [0.32, 0.85, 0.32], offset: [-0.5, 0.42, -0.6], color: DRAGON_HIDE }
]

/**
 * The fight's looks: the dragon of solids, the other two models (under `public/models/boss`, made small from the files
 * they came as, CC BY 4.0: `public/models/boss/CREDITS.md`). Each has one clip at most, so what they do beyond it is
 * posed in code (`./poses`): the dragon sinks into its wings, the botchling hops as it runs
 */
const looks: Record<string, UnitLook> = {
	[DRAGON_UNIT.showcaseDragon]: {
		height: 2.6,
		shapes: DRAGON_SHAPES,
		// its fire: a ball of flame with its streak, bursting where it lands
		shot: { color: FIRE, size: 0.9, fx: { fx: 'fireball', params: { size: 1.3 } }, impact: { fx: 'explosion', scale: 0.8 } },
		onHit: { flash: [1, 0.6, 0.3] },
		...posedBy(hunkering),
		// no clip to die with: it bursts apart
		death: { shatter: 30, fx: 'explosion' },
		unitHud: dragonHud
	},
	[DRAGON_UNIT.showcaseCaterpillar]: {
		height: 1.6,
		shapes: [],
		model: {
			src: 'boss/caterpillar.glb',
			scale: 0.3,
			animations: { idle: 'ArmatureAction', walk: 'ArmatureAction', attack: 'ArmatureAction' }
		},
		death: { shatter: 12 }
	},
	[DRAGON_UNIT.showcaseBotchling]: {
		height: 1.1,
		shapes: [],
		model: { src: 'boss/botchling.glb', scale: 0.32 },
		...posedBy(hopping),
		death: { shatter: 8 }
	}
}

/** What the dragon's abilities and their buffs draw */
const abilityLooks: AbilityLooks = {
	// where the fire spreads to: a burst of flame on each it reaches
	[DRAGON_ABILITY.dragonEmberBreath]: { color: FIRE, style: 'burst', fx: 'fire', options: { count: 26, rise: 1.2 } },
	[DRAGON_BUFF.scorched]: { color: EMBER, aura: 'glow', fx: 'fire', options: { shape: 'rise', streaks: true } },
	[DRAGON_ABILITY.dragonCallBrood]: { color: BROOD, style: 'sonar' },
	// the ground marked as it winds up, then burning for as long as the zone lasts
	[DRAGON_ABILITY.dragonHellOnEarth]: {
		color: EMBER,
		style: 'mark',
		options: { lasts: 8, radius: 5.5, sparks: 60 },
		effects: { zone: { color: EMBER, fx: 'burning-ground' } }
	},
	[DRAGON_ABILITY.dragonExecution]: { color: [0.75, 0.1, 0.1], style: 'tether', until: DRAGON_BUFF.seized },
	[DRAGON_BUFF.seized]: { color: [0.75, 0.1, 0.1], aura: 'glow', options: { shape: 'fall', streaks: true } },
	[DRAGON_ABILITY.dragonWingShield]: { color: WIND, style: 'slam' },
	[DRAGON_BUFF.wingShield]: { color: WIND, aura: 'glow', options: { count: 48, shape: 'shell' } }
}

/** The units of an owner the client knows, alive, of a type when one is given */
const living = (client: GameClientApi, owner: number, type?: string) =>
	[...client.state.entities.values()].filter(
		(each) => each.owner === owner && each.health > 0 && !each.def.footprint && (!type || each.def.id === type)
	)

/** A setting of the dragon's brain sent to the game, where its brain reads it */
const tune = (client: GameClientApi, setting: string, value: number) => client.session.send(tuneDragon.make({ setting, value }))

/** A switch of the card for each part of the dragon's play, and a dial for each number: as the dragon comes, until changed */
const tuning = defaultTuning()
const switches: ExampleControl[] = (Object.keys(DRAGON_SWITCHES) as DragonSwitchId[]).map((id) =>
	toggle(DRAGON_SWITCHES[id].name, tuning[id], (client, on) => tune(client, id, on ? 1 : 0), DRAGON_SWITCHES[id].hint)
)
const dials: ExampleControl[] = (Object.keys(DRAGON_DIALS) as DragonDialId[]).map((id) => {
	const { name, hint, unit, min, max, step } = DRAGON_DIALS[id]
	return slider(`${name} (${unit})`, { min, max, step, value: tuning[id] }, (client, value) => tune(client, id, value), hint)
})

/** The dragon's fight on the client's side: what it adds to the game's look, and its example's card */
export const dragonLooks: CategoryLooks = {
	view: (view: GameView<any>) => ({
		...view,
		units: { ...view.units, looks: { ...view.units.looks, ...looks } },
		fx: {
			...view.fx,
			defs: { ...presetFx([...EFFECTS]), ...view.fx?.defs },
			abilities: { ...view.fx?.abilities, looks: { ...view.fx?.abilities?.looks, ...abilityLooks } }
		}
	}),
	looks: {
		'showcase-dragon': {
			controls: [
				button(
					'Charge!',
					(client) => client.session.send(dragonCharge.make({})),
					"Sends the party at the dragon's lair, fighting whatever is in the way"
				),
				button(
					'Start the fight again',
					(client) => client.session.send(dragonReset.make({})),
					'The party, the dragon, the trees and the grass back as they started; the dragon keeps the tuning below'
				),
				readout(
					'The Black Dragon',
					(client) => {
						const [dragon] = living(client, ENEMY, DRAGON_UNIT.showcaseDragon)
						return dragon ? `${Math.round((dragon.health / dragon.maxHealth) * 100)}%` : 'fallen!'
					},
					'Its health left'
				),
				readout(
					'Party · its brood',
					(client) => `${living(client, PLAYER).length} · ${living(client, ENEMY).length - living(client, ENEMY, DRAGON_UNIT.showcaseDragon).length}`,
					'Your party left alive, and the caterpillars and botchlings fighting for the dragon'
				),
				...switches,
				...dials
			],
			// the whole arena in view, from the party's side
			ready: (client) => {
				client.camera.setLimits({ max: 70 })
				client.camera.setPose({ x: 32, z: 28, distance: 46, yaw: 0, pitch: 0.85 })
			}
		}
	}
}
