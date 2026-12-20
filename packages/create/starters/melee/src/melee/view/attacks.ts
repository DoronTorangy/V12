import type { AttackLook } from '@v12-engine/client'

// The swings of the shared characters' rig (`UnitLook.attacks`): several each, so a fight does not play the same blow
// over and over. At random, never the same twice running; a critical strike ends in a big two-handed slice

/** A one-handed weapon's swings: a chop, a slice, a stab */
export const ONE_HANDED: AttackLook = {
	clip: ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Stab'],
	order: 'random',
	crit: 'Melee_2H_Attack_Slice'
}
/** A two-handed weapon's: a chop and a slice, in turn */
export const TWO_HANDED: AttackLook = { clip: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice'], crit: 'Melee_2H_Attack_Chop' }
/** Two weapons': both together, and each alone */
export const DUAL_WIELD: AttackLook = {
	clip: ['Melee_Dualwield_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Stab'],
	order: 'random',
	crit: 'Melee_Dualwield_Attack_Chop'
}
