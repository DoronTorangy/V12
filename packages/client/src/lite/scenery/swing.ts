/**
 * How a gate of the scenery opens (`MapDoodad.gate`, the rules' `setGate`): the clip `open` of its model's file, which
 * turns and moves parts of it (nodes: a leaf, a bar, a portcullis). Forwards as it opens, held at its end while it
 * stands open, and as it shuts the clip `shut` (or `close`) where the file has one, else `open` backwards.
 *
 * A gate's parts are rigid, so it needs no skeleton: the model is read a second time with the triangles of each moved
 * part kept apart (`parseGlb`'s `partOf`, `OPENED`), and each part is a batch of the same geometry's kind with a matrix
 * of its own. Only a gate that is not shut is drawn so: a shut one is the model as it was made, as cheap as a rock.
 *
 * A clip that moves the bones of a skin moves no part here: such a gate, as one with no clip at all, goes down into
 * the ground (`SINKS`).
 */
import { clipsOf, inverseOf, MIRROR, poseOf, type SkinGltf } from '../units/gltfSkin'
import { type Clip, clipSeconds, POSE_FLOATS, sampleInto } from '../units/skeleton'
import { nodeMatrix, type OpenedGlb, times } from './gltf'
import type { DrawnModel } from './models'

/** After a model's path: the model with its moving parts apart, for a gate that is not shut */
export const OPENED = '#open'
/** The same while it moves: its shadow is drawn with what moves, and the shadows that are kept are not drawn again each frame */
export const OPENING = '#opening'

/** The seconds a gate with no clip takes to go down into the ground */
export const SINKS = 1.5

/** The clip a gate goes by: as it opens (or backwards, as it shuts), or one of its own for shutting */
export type SwingWay = 'open' | 'shut'

/** How a model's file opens it */
export interface ModelSwing {
	/** How many parts of it move: numbered from 1, 0 is what stands still */
	readonly parts: number
	/** The part a node of the file belongs to */
	partOf(node: number): number
	/** Whether the file has a clip for shutting */
	readonly shuts: boolean
	/** How long a clip takes, in seconds */
	seconds(way: SwingWay): number
	/** Each part's matrix (16 floats a part, over the vertices as the model was made) when the gate is open so far, 0 shut to 1 */
	pose(way: SwingWay, open: number, out: Float32Array): void
}

const named = (clips: readonly Clip[], ...names: string[]): Clip | undefined =>
	clips.find((clip) => names.includes(clip.name.toLowerCase()) && clip.to > clip.from)

/** How a file's clip `open` moves the parts of its model: nothing where it has none, or one that moves no part of it */
export function swingOf({ gltf, read }: OpenedGlb): ModelSwing | undefined {
	const file = gltf as SkinGltf
	if (!file.animations?.some((animation) => animation.name?.toLowerCase() === 'open')) return undefined
	const clips = clipsOf(file, read, (node) => node)
	const open = named(clips, 'open')
	if (!open) return undefined
	const shut = named(clips, 'shut', 'close')
	const nodes = file.nodes ?? []
	const parents = new Int32Array(nodes.length).fill(-1)
	nodes.forEach((node, index) => {
		for (const child of node.children ?? []) parents[child] = index
	})
	const moved = new Set<number>()
	for (const clip of [open, ...(shut ? [shut] : [])]) for (const track of clip.tracks) if (!track.constant) moved.add(track.node)
	/** The node whose moves a node goes with: itself or the nearest above it that a clip moves */
	const mover = (node: number): number => {
		for (let at = node; at >= 0; at = parents[at]) if (moved.has(at)) return at
		return -1
	}
	// (the parts that hold triangles alone, in the file's order; a skin's are its bones')
	const movers: number[] = []
	const partOfNode = nodes.map((node, index) => {
		const by = node.mesh === undefined || node.skin !== undefined ? -1 : mover(index)
		if (by < 0) return 0
		if (!movers.includes(by)) movers.push(by)
		return movers.indexOf(by) + 1
	})
	if (!movers.length) return undefined

	const rest = Float32Array.from(nodes.flatMap(poseOf))
	const pose = rest.slice()
	/** Where a node stands in the file, as posed now, or as made */
	const worldOf = (node: number, posed: boolean): number[] => {
		const at = node * POSE_FLOATS
		const own =
			posed && moved.has(node)
				? nodeMatrix({
						translation: [pose[at], pose[at + 1], pose[at + 2]],
						rotation: [pose[at + 3], pose[at + 4], pose[at + 5], pose[at + 6]],
						scale: [pose[at + 7], pose[at + 8], pose[at + 9]]
					})
				: nodeMatrix(nodes[node])
		return parents[node] < 0 ? own : times(worldOf(parents[node], posed), own)
	}
	// (the vertices stand mirrored where their node stood as made: back into the node, then out where it stands now)
	const back = movers.map((node) => times(inverseOf(worldOf(node, false)), MIRROR))
	return {
		parts: movers.length,
		partOf: (node) => partOfNode[node] ?? 0,
		shuts: !!shut,
		seconds: (way) => clipSeconds(way === 'shut' && shut ? shut : open),
		pose(way, share, out) {
			const backwards = way === 'shut' && !!shut
			const clip = backwards ? shut : open
			const done = Math.min(Math.max(backwards ? 1 - share : share, 0), 1)
			pose.set(rest)
			sampleInto(clip, clip.from + (clip.to - clip.from) * done, pose, null)
			movers.forEach((node, part) => out.set(times(times(MIRROR, worldOf(node, true)), back[part]), part * 16))
		}
	}
}

/** A matrix times another, each 16 floats by columns at a place of its array, written into a third */
export function timesAt(a: Float32Array, aAt: number, b: Float32Array, bAt: number, out: Float32Array, outAt: number): void {
	for (let column = 0; column < 4; column++)
		for (let row = 0; row < 4; row++) {
			let sum = 0
			for (let k = 0; k < 4; k++) sum += a[aAt + k * 4 + row] * b[bAt + column * 4 + k]
			out[outAt + column * 4 + row] = sum
		}
}

/** A model whose parts are apart (`OPENED`) as numbers with the gate wide open: its box, and its triangles where they stand then (what a ray is tried against) */
export function openShape(model: DrawnModel): {
	min: [number, number, number]
	max: [number, number, number]
	pieces: { positions: Float32Array; indices: Uint32Array }[]
} {
	const matrices = new Float32Array((model.swing?.parts ?? 0) * 16)
	model.swing?.pose('open', 1, matrices)
	const min: [number, number, number] = [Infinity, Infinity, Infinity]
	const max: [number, number, number] = [-Infinity, -Infinity, -Infinity]
	const pieces = model.pieces.map(({ positions: made, indices, part }) => {
		const positions = part ? new Float32Array(made.length) : made
		if (part) {
			const m = matrices.subarray((part - 1) * 16, part * 16)
			for (let i = 0; i < made.length; i += 3)
				for (let k = 0; k < 3; k++) positions[i + k] = m[k] * made[i] + m[4 + k] * made[i + 1] + m[8 + k] * made[i + 2] + m[12 + k]
		}
		for (let i = 0; i < positions.length; i++) {
			min[i % 3] = Math.min(min[i % 3], positions[i])
			max[i % 3] = Math.max(max[i % 3], positions[i])
		}
		return { positions, indices }
	})
	return { min, max, pieces }
}
