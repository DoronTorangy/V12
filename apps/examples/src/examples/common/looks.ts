/**
 * How the shared units look (`./units.ts`): the shared art's adventurers with their clips and their gear in hand,
 * drawn as their parts while the model loads. A category's own units' looks go in its `looks.ts`
 */
import type { AttackLook, ModelDef, UnitLook } from '@v12-engine/client'

/** A character of the shared art, `scale` times its size, with what it holds in its hands */
export const character = (name: string, scale: number, own: Partial<ModelDef> = {}): ModelDef => ({ src: `characters/${name}.glb`, scale, ...own })
/** A piece of the adventurers' gear in a hand: the right one when not said */
export const hold = (name: string, hand: 'l' | 'r' = 'r') => ({ src: `gear/${name}.glb`, at: `handslot.${hand}` })

const SKIN: [number, number, number] = [0.87, 0.68, 0.53]

/** A person, as parts: a body in a colour and a head */
export const person = (height: number, body: [number, number, number] | 'team' = 'team'): UnitLook['shapes'] => [
	{ shape: 'cylinder', size: [0.5, height * 0.6, 0.5], offset: [0, height * 0.3, 0], color: body },
	{ shape: 'sphere', size: [0.4, 0.4, 0.4], offset: [0, height * 0.75, 0], color: SKIN }
]

/** A one-handed weapon's swings, in turn at random, a big slice on a critical strike */
export const ONE_HANDED: AttackLook = {
	clip: ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Slice_Diagonal', 'Melee_1H_Attack_Stab'],
	order: 'random',
	crit: 'Melee_2H_Attack_Slice'
}
/** A two-handed weapon's: a chop and a slice */
export const TWO_HANDED: AttackLook = { clip: ['Melee_2H_Attack_Chop', 'Melee_2H_Attack_Slice'], crit: 'Melee_2H_Attack_Chop' }

/** The shared units' looks, by id */
export const sharedLooks: Record<string, UnitLook> = {
	footman: {
		height: 1.8,
		model: character('knight', 0.7, { hold: [hold('sword_1handed'), hold('shield_round', 'l')] }),
		attacks: [ONE_HANDED],
		shapes: person(1.8)
	},
	archer: {
		height: 1.7,
		model: character('ranger', 0.68, { hold: [hold('bow')], animations: { attack: 'Ranged_2H_Shoot' } }),
		shot: { color: [0.85, 0.75, 0.55], size: 0.2 },
		shapes: person(1.7)
	},
	mage: {
		height: 1.8,
		model: character('mage', 0.72, { hold: [hold('staff')] }),
		shot: { color: [0.4, 0.6, 1], size: 0.3 },
		shapes: person(1.8)
	},
	knight: {
		height: 2.2,
		model: character('knight', 0.9, { hold: [hold('sword_2handed')], animations: { attack: 'Melee_2H_Attack_Chop' } }),
		attacks: [TWO_HANDED],
		shapes: person(2.2)
	},
	dummy: {
		height: 1.9,
		// the shared art's training dummy, 1.86 high as it is; the parts below show until it has loaded
		model: { src: 'props/dummy.glb', scale: 1 },
		shapes: [
			{ shape: 'cylinder', size: [0.15, 1.9, 0.15], offset: [0, 0.95, 0], color: [0.45, 0.31, 0.18] },
			{ shape: 'cylinder', size: [0.7, 0.9, 0.7], offset: [0, 1.2, 0], color: [0.78, 0.68, 0.45] },
			{ shape: 'sphere', size: [0.45, 0.45, 0.45], offset: [0, 1.85, 0], color: [0.78, 0.68, 0.45] }
		]
	}
}
