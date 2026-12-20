import type { ClipMask } from './looks'

/*
 * The bones a clip plays on (`ClipMask`): the part of a body a clip is layered on, the rest left to what the unit keeps
 * doing (an attack over a walk, the legs still walking). As plain data: a rig as its bones' names and what each hangs
 * from, and the names a mask keeps. Babylon's `AnimationGroupMask` keeps targets by name; this works out which names
 * (`maskedBones`), and `Animator` hands them to it. It knows nothing of Babylon
 */

/**
 * A bone of a rig as the mask reads it: its name, and its parent's, or null for a root
 *
 * @beta
 */
export interface MaskBone {
	/** The bone's name, as its rig has it */
	name: string
	/** Its parent's name: null for a bone at the top of the rig */
	parent: string | null
}

/** Names the spine goes by: the lowest of these on the way up from the hips is where the upper body starts */
const SPINE = /spine|chest|torso|upperbody/i
/** Names a bone of the upper body goes by, where a rig has no spine to go by */
const UPPER = /spine|chest|torso|neck|head|shoulder|clavicle|collar|arm|hand|finger|thumb|index|middle|ring|pinky|weapon|sword|shield|cape|wing/i

/** A name as two tools may spell it: `UpperArm_L`, `mixamorig:UpperArm.L`, `upperarm.l` all one (as `retargetRig` has it) */
export const plainBoneName = (name: string): string =>
	name
		.replace(/^.*[|/]/, '')
		.replace(/^mixamorig\d*[:_]?/i, '')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '')

/** The names of a bone and of everything that hangs from it */
function below(bones: readonly MaskBone[], root: string): Set<string> {
	const children = new Map<string, string[]>()
	for (const bone of bones) if (bone.parent !== null) (children.get(bone.parent) ?? children.set(bone.parent, []).get(bone.parent)!).push(bone.name)
	const kept = new Set<string>()
	const stack = [root]
	while (stack.length) {
		const name = stack.pop()!
		if (kept.has(name)) continue
		kept.add(name)
		for (const child of children.get(name) ?? []) stack.push(child)
	}
	return kept
}

/** How deep a bone is: how many hang above it */
function depth(bones: ReadonlyMap<string, MaskBone>, name: string): number {
	let count = 0
	let bone = bones.get(name)
	while (bone?.parent !== null && bone?.parent !== undefined && count < 64) {
		count++
		bone = bones.get(bone.parent)
	}
	return count
}

/**
 * Where the upper body starts: the spine nearest the root among the bones (`SPINE`), the one with the most hanging from
 * it where two are as near; nothing where the rig names none
 *
 * @beta
 */
export function spineOf(bones: readonly MaskBone[]): string | undefined {
	const byName = new Map(bones.map((bone) => [bone.name, bone]))
	let best: { name: string; depth: number; size: number } | undefined
	for (const bone of bones) {
		if (!SPINE.test(bone.name)) continue
		const at = depth(byName, bone.name)
		const size = below(bones, bone.name).size
		if (!best || at < best.depth || (at === best.depth && size > best.size)) best = { name: bone.name, depth: at, size }
	}
	return best?.name
}

/**
 * The bones a mask keeps, by name, of a rig: `upper` the spine (`spineOf`) and everything that hangs from it, or the
 * bones whose names say so where the rig has no spine; `lower` every bone `upper` leaves (the hips, the legs, the root);
 * bones by name, each with what hangs from it, as spelled, or as spelled by another tool (`plainBoneName`). A name the
 * rig has not got is passed over: a mask of none keeps nothing, and the clip moves nothing
 *
 * @beta
 */
export function maskedBones(bones: readonly MaskBone[], mask: ClipMask): Set<string> {
	if (mask === 'upper' || mask === 'lower') {
		const spine = spineOf(bones)
		const upper = spine ? below(bones, spine) : new Set(bones.filter((bone) => UPPER.test(bone.name)).map((bone) => bone.name))
		if (mask === 'upper') return upper
		return new Set(bones.filter((bone) => !upper.has(bone.name)).map((bone) => bone.name))
	}
	const kept = new Set<string>()
	for (const wanted of mask) {
		const found = bones.find((bone) => bone.name === wanted) ?? bones.find((bone) => plainBoneName(bone.name) === plainBoneName(wanted))
		if (found) for (const name of below(bones, found.name)) kept.add(name)
	}
	return kept
}

/** A mask as one word, the same for the same mask: what masks are kept by (`Animator`) */
export const maskKey = (mask: ClipMask): string => (typeof mask === 'string' ? mask : `bones:${mask.join(',')}`)
