import { defineCommand, defineComponent, number, string, type World } from '@v12-engine/engine'
import { DRAGON_UNIT } from './units'

/**
 * What of the dragon's brain a player may change while the fight goes on (the example's card): what it does
 * at all (the switches), and how it weighs it (the dials). Kept on the dragon itself, so that the brain reads it as it
 * reads everything else, from its seat's picture, and a save has it
 */

/** A part of the dragon's play that can be switched off */
export interface DragonSwitch {
	name: string
	hint: string
}

/** A number of the dragon's play, within its bounds */
export interface DragonDial extends DragonSwitch {
	min: number
	max: number
	step: number
	initial: number
	/** What the number counts, after it: "8 cells" */
	unit: string
}

export const DRAGON_SWITCHES = {
	keepsAway: {
		name: 'Keeps its distance',
		hint: 'Backs away from whoever comes close and shoots from afar, farther still while its brood fights for it'
	},
	finishes: { name: 'Finishes the weak', hint: 'Turns on whoever a few shots would kill; off, it fights whoever struck it first' },
	callsBrood: { name: 'Call the Brood', hint: 'Calls up botchlings and sends them at who attacks it, or at who is nearly dead' },
	hellOnEarth: { name: 'Hell on Earth', hint: 'Burns the ground where the most enemies and buildings stand' },
	execution: { name: 'Execution', hint: 'Carries off and kills whoever has hurt it most' },
	wingShield: { name: 'Wing Shield', hint: 'Wraps itself in its wings when it is crowded, then throws everyone back' }
} as const satisfies Record<string, DragonSwitch>

export const DRAGON_DIALS = {
	distance: { name: 'Distance kept', hint: 'How far from the nearest enemy it tries to stay', min: 3, max: 12, step: 0.5, initial: 8, unit: 'cells' },
	finishShots: {
		name: 'Finishing shots',
		hint: 'How many of its shots may kill a target for it to turn on it',
		min: 1,
		max: 5,
		step: 1,
		initial: 2,
		unit: 'shots'
	}
} as const satisfies Record<string, DragonDial>

export type DragonSwitchId = keyof typeof DRAGON_SWITCHES
export type DragonDialId = keyof typeof DRAGON_DIALS
export type DragonTuning = Record<DragonSwitchId, boolean> & Record<DragonDialId, number>

const isSwitch = (setting: string): setting is DragonSwitchId => Object.hasOwn(DRAGON_SWITCHES, setting)
const isDial = (setting: string): setting is DragonDialId => Object.hasOwn(DRAGON_DIALS, setting)
const names = <T extends string>(of: Record<T, unknown>) => Object.keys(of) as T[]

/** The dragon as it comes: everything on, the dials at their start */
export const defaultTuning = (): DragonTuning => ({
	...(Object.fromEntries(names(DRAGON_SWITCHES).map((id) => [id, true])) as Record<DragonSwitchId, boolean>),
	...(Object.fromEntries(names(DRAGON_DIALS).map((id) => [id, DRAGON_DIALS[id].initial])) as Record<DragonDialId, number>)
})

/** The tuning a dragon carries: its own side's picture has it, which is where its brain reads it */
export const dragonTuning = defineComponent<DragonTuning>({ id: 'showcase.dragonTuning', default: defaultTuning, replicate: 'owner' })

/** One setting changed as the card asks: a switch by 0 or 1, a dial by its number, kept within its bounds */
export function tune(tuning: DragonTuning, setting: string, value: number): DragonTuning {
	if (isSwitch(setting)) return { ...tuning, [setting]: value !== 0 }
	if (!isDial(setting)) return tuning
	const { min, max } = DRAGON_DIALS[setting]
	return { ...tuning, [setting]: Math.min(max, Math.max(min, value)) }
}

/** Every dragon of a world (the fight has one) */
const dragonsOf = (world: World) => [...world.entities.values()].filter((entity) => entity.alive && entity.def.id === DRAGON_UNIT.showcaseDragon)

/** The tuning of the world's dragon: the dragon's as it comes where there is none */
export const tuningOf = (world: World): DragonTuning => dragonsOf(world)[0]?.get(dragonTuning) ?? defaultTuning()

/**
 * Changes a setting of the dragon's brain. Anyone at the fight may: it is there to be played with, not a rule of a
 * match
 */
export const tuneDragon = defineCommand('showcase.tuneDragon', { setting: string, value: number }, (world, _player, { setting, value }) => {
	for (const dragon of dragonsOf(world)) dragon.set(dragonTuning, tune(dragon.get(dragonTuning) ?? defaultTuning(), setting, value))
})
