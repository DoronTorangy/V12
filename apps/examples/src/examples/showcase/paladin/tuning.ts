/**
 * What of the Paladin's play the example's card switches while he fights: each of his abilities, and whether he
 * gives ground when crowded. Kept on him, so that his brain reads it as it reads everything else, from its seat's
 * picture, and a save has it
 */
import { bool, defineCommand, defineComponent, string, type World } from '@v12-engine/engine'
import { PALADIN_UNIT } from './units'

/** A part of his play that can be switched off: its words on the card */
export const PALADIN_SWITCHES = {
	shieldCharge: { name: 'Shield Charge', hint: 'Rushes whoever stands back and shoots, and stuns them' },
	judgementLeap: { name: 'Judgement Leap', hint: 'Leaps onto where the party stands thickest' },
	shieldToss: { name: 'Shield Toss', hint: 'Throws his shield to bounce between three: no blocking until it is back' },
	bladeStorm: { name: 'Blade Storm', hint: 'Spins when two or more are on him' },
	consecration: { name: 'Consecration', hint: 'Holy fire round him that heals him and sets the grass alight' },
	battleCry: { name: 'Battle Cry', hint: 'Makes those round him fight him, when the backline is at his heels or he is hurt' },
	givesGround: { name: 'Gives ground', hint: 'Steps back, shield up and still facing them, when three or more crowd him' }
} as const

export type PaladinSwitch = keyof typeof PALADIN_SWITCHES
export type PaladinTuning = Record<PaladinSwitch, boolean>

const isSwitch = (setting: string): setting is PaladinSwitch => Object.hasOwn(PALADIN_SWITCHES, setting)

/** As he comes: everything on */
export const defaultTuning = (): PaladinTuning => Object.fromEntries(Object.keys(PALADIN_SWITCHES).map((id) => [id, true])) as PaladinTuning

/** His tuning: his own side's picture has it, where his brain reads it */
export const paladinTuning = defineComponent<PaladinTuning>({ id: 'showcase.paladinTuning', default: defaultTuning, replicate: 'owner' })

/** The Paladin of a world, alive */
export const paladinOf = (world: World) => [...world.units.values()].find((unit) => unit.alive && unit.def.id === PALADIN_UNIT.showcasePaladin)

/** Switches a part of his play on or off. Anyone at the fight may: it is there to be played with */
export const tunePaladin = defineCommand('showcase.tunePaladin', { setting: string, on: bool }, (world, _player, { setting, on }) => {
	const paladin = paladinOf(world)
	if (!paladin || !isSwitch(setting)) return
	paladin.set(paladinTuning, { ...(paladin.get(paladinTuning) ?? defaultTuning()), [setting]: on })
})
