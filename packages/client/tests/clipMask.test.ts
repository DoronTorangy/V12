/**
 * The bones a clip plays on (`ClipMask`), as plain data (`maskedBones`): the upper body is the spine and what hangs from
 * it, the lower body the rest, bones by name take what hangs from each, spelled as the model or another tool spells them
 */
import { describe, expect, it } from 'vitest'
import { type MaskBone, maskKey, maskedBones, plainBoneName, spineOf } from '#client/client/clipMask'

/** A small rig: the root, the hips, two legs, a spine with a chest, a head and an arm with a hand holding a sword */
const rig: MaskBone[] = [
	{ name: 'root', parent: null },
	{ name: 'Hips', parent: 'root' },
	{ name: 'UpperLeg_L', parent: 'Hips' },
	{ name: 'LowerLeg_L', parent: 'UpperLeg_L' },
	{ name: 'UpperLeg_R', parent: 'Hips' },
	{ name: 'Spine', parent: 'Hips' },
	{ name: 'Chest', parent: 'Spine' },
	{ name: 'Head', parent: 'Chest' },
	{ name: 'UpperArm_R', parent: 'Chest' },
	{ name: 'Hand_R', parent: 'UpperArm_R' },
	{ name: 'Sword', parent: 'Hand_R' }
]

describe('the bones of a clip mask', () => {
	it('finds the spine nearest the root, and the upper body hangs from it', () => {
		expect(spineOf(rig)).toBe('Spine')
		expect([...maskedBones(rig, 'upper')].sort()).toEqual(['Chest', 'Hand_R', 'Head', 'Spine', 'Sword', 'UpperArm_R'])
	})

	it('leaves the rest to the lower body: the hips, the legs and the root', () => {
		expect([...maskedBones(rig, 'lower')].sort()).toEqual(['Hips', 'LowerLeg_L', 'UpperLeg_L', 'UpperLeg_R', 'root'])
	})

	it('takes the bones named with what hangs from each, however they are spelled, and passes over what the rig has not got', () => {
		expect([...maskedBones(rig, ['UpperArm_R'])].sort()).toEqual(['Hand_R', 'Sword', 'UpperArm_R'])
		// a Mixamo name for a KayKit bone
		expect([...maskedBones(rig, ['mixamorig:Head', 'upperleg.l'])].sort()).toEqual(['Head', 'LowerLeg_L', 'UpperLeg_L'])
		expect(maskedBones(rig, ['Tail']).size).toBe(0)
	})

	it('goes by the names of the bones where a rig has no spine', () => {
		const noSpine: MaskBone[] = [
			{ name: 'Hips', parent: null },
			{ name: 'Leg', parent: 'Hips' },
			{ name: 'Arm', parent: 'Hips' },
			{ name: 'Head', parent: 'Hips' }
		]
		expect([...maskedBones(noSpine, 'upper')].sort()).toEqual(['Arm', 'Head'])
		expect([...maskedBones(noSpine, 'lower')].sort()).toEqual(['Hips', 'Leg'])
	})

	it('spells names plainly and keys masks the same for the same mask', () => {
		expect(plainBoneName('mixamorig:UpperArm.L')).toBe('upperarml')
		expect(plainBoneName('Armature|Spine_01')).toBe('spine01')
		expect(maskKey('upper')).toBe('upper')
		expect(maskKey(['Spine', 'Head'])).toBe(maskKey(['Spine', 'Head']))
		expect(maskKey(['Spine'])).not.toBe(maskKey(['Head']))
	})
})
