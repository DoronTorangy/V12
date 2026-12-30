/**
 * What stands in a portrait's box where the subject is a unit (`PortraitFigures`, the slot of `PortraitStage.ts`):
 * the client's `StageBox.stand`, `playTalk`, `nod` and `partsCharacter` (`client/portraitStage.ts`) on the lite
 * units' rig and poses.
 *
 * - **A model** (`unitFigures`' `stand` with a `subject.model`): its file read by the units' `UnitModels` (its
 *   pictures, its pieces a geometry a material, its rig, its clips, what it holds in its hands, the cells of its
 *   picture that take the owner's colour), a skeleton of its own (`Skeleton`) played by the client's `Animator`
 *   carried over (`units/Animator.ts`): its idle (`portraitClips`: the look's, a `portrait` clip, else the model's
 *   idle), its talk's clip while it speaks, else its head nodding (the head's joint turned a little over what its
 *   clip left it). Its pose is a row of a texture of poses of the stage's own (`PoseRows`, eight rows), its pieces a
 *   batch each in the box's side view, of the units' own kind (`UNIT_MODEL`): the same shader as on the map.
 * - **A type with no model** (`subject.shapes`): its parts as the map draws them (`UNIT_PARTS`, the solids of
 *   `units/solids.ts`), each a batch of one copy in the view; its head the biggest sphere in its top half with what
 *   sits on it, nodding about the head's middle as it speaks.
 *
 * The stage has models and poses of its own, as the client's had a library of its own on a scene of its own: a
 * portrait's model is read once for the stage, whatever the map draws. Nothing is made a frame: a figure's matrices
 * and its row are written in place.
 */
import type { Batch, Geometry, Material, Renderer, SideView } from '@v12-engine/render'
import { portraitClips, type PortraitSubject } from '#client/client/cinematics/portrait'
import type { ShapeDef } from '#client/client/looks'
import { Animator } from '../units/Animator'
import { Hanging } from '../units/hanging'
import { type UnitAssets, type UnitModel, UnitModels } from '../units/models'
import { PART_SHADOWS } from '../units/parts'
import { composeInto, partInto, underInto } from '../units/place'
import { PoseRows } from '../units/pose'
import { MODEL_BINDINGS, PART_BINDINGS, UNIT_MODEL, UNIT_PARTS } from '../units/shaders'
import { maskOf, POSE_FLOATS, posedWorlds, Skeleton } from '../units/skeleton'
import { solid, type SolidKind } from '../units/solids'
import type { Point } from './framing'
import type { PortraitFigure, PortraitFigures } from './PortraitStage'

/** How fast and how far a head nods as it speaks, where the model has no talk (the client's) */
export const NOD_SPEED = 9
export const NOD = 0.07
/** The colour of a team part where the portrait has no team (a type, not a unit) */
export const NO_TEAM: readonly [number, number, number] = [0.62, 0.62, 0.62]
/** How many models may stand on the stage with skeletons at once: a box each (the selection's, a speaker's, a game's own) */
const ROWS = 8

/** The nod at a moment of the talk: the head's yaw and pitch over what its clip left it (`StageBox.nod`) */
export function nodAt(time: number): { yaw: number; pitch: number } {
	const t = time * NOD_SPEED
	return { yaw: Math.sin(t * 0.37) * NOD * 0.5, pitch: Math.sin(t) * NOD }
}

/** A quaternion times the nod's (Babylon's `RotationYawPitchRoll(yaw, pitch, 0)`, on the right), in place */
export function nodInto(pose: Float32Array, at: number, rest: Float32Array, yaw: number, pitch: number): void {
	const [sy, cy, sp, cp] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2)]
	// (yaw about y, then pitch about x: x = cy sp, y = sy cp, z = -sy sp, w = cy cp)
	const [bx, by, bz, bw] = [cy * sp, sy * cp, -sy * sp, cy * cp]
	const [ax, ay, az, aw] = [rest[0], rest[1], rest[2], rest[3]]
	pose[at] = aw * bx + ax * bw + ay * bz - az * by
	pose[at + 1] = aw * by - ax * bz + ay * bw + az * bx
	pose[at + 2] = aw * bz + ax * by - ay * bx + az * bw
	pose[at + 3] = aw * bw - ax * bx - ay * by - az * bz
}

/**
 * The head of a type's parts and what sits on it (`partsCharacter`): the biggest sphere in the top half (not the
 * knob of a staff), the higher of two alike, with every part above its middle no wider off it than three quarters
 * of it. Nothing where no part is a head
 */
export function headOfParts(shapes: readonly ShapeDef[]): { head: ShapeDef; on: boolean[] } | undefined {
	let top = 0
	for (const part of shapes) top = Math.max(top, part.offset[1] + part.size[1] / 2)
	const volume = (part: ShapeDef) => part.size[0] * part.size[1] * part.size[2]
	let head: ShapeDef | undefined
	for (const part of shapes) {
		if (part.shape !== 'sphere' || part.offset[1] <= top * 0.5) continue
		if (!head || volume(part) > volume(head) * 1.05 || (volume(part) >= volume(head) * 0.95 && part.offset[1] > head.offset[1])) head = part
	}
	if (!head) return undefined
	const found = head
	const on = shapes.map(
		(part) =>
			part === found ||
			(part.offset[1] >= found.offset[1] &&
				Math.hypot(part.offset[0] - found.offset[0], part.offset[2] - found.offset[2]) <= Math.max(found.size[0], found.size[2]) * 0.75)
	)
	return { head: found, on }
}

/** The box around a type's parts as they stand, scaled: each solid a unit across under its part's matrix */
export function partsBounds(shapes: readonly ShapeDef[], scale: number): { min: Point; max: Point } {
	const min: Point = [Infinity, Infinity, Infinity]
	const max: Point = [-Infinity, -Infinity, -Infinity]
	const local = new Float32Array(16)
	for (const part of shapes) {
		partInto(local, 0, part)
		for (let corner = 0; corner < 8; corner++) {
			const x = corner & 1 ? 0.5 : -0.5
			const y = corner & 2 ? 0.5 : -0.5
			const z = corner & 4 ? 0.5 : -0.5
			for (let axis = 0; axis < 3; axis++) {
				const value = (x * local[axis] + y * local[4 + axis] + z * local[8 + axis] + local[12 + axis]) * scale
				if (value < min[axis]) min[axis] = value
				if (value > max[axis]) max[axis] = value
			}
		}
	}
	if (!shapes.length) return { min: [0, 0, 0], max: [0, 0, 0] }
	return { min, max }
}

/**
 * The box of a model's rest under its unit's matrix (16 floats): its file's box, each corner placed
 *
 * @beta
 */
export function modelBounds(min: Readonly<Point>, max: Readonly<Point>, unit: Float32Array): { min: Point; max: Point } {
	const out = { min: [Infinity, Infinity, Infinity] as Point, max: [-Infinity, -Infinity, -Infinity] as Point }
	for (let corner = 0; corner < 8; corner++) {
		const x = corner & 1 ? max[0] : min[0]
		const y = corner & 2 ? max[1] : min[1]
		const z = corner & 4 ? max[2] : min[2]
		for (let axis = 0; axis < 3; axis++) {
			const value = x * unit[axis] + y * unit[4 + axis] + z * unit[8 + axis] + unit[12 + axis]
			if (value < out.min[axis]) out.min[axis] = value
			if (value > out.max[axis]) out.max[axis] = value
		}
	}
	return out
}

export interface UnitFigures extends PortraitFigures {
	/** The models read so far, their pictures and the poses' texture let go of */
	dispose(): void
}

/**
 * Figures of units for a portrait stage: a model with its skeleton and clips, or a type's parts
 *
 * @beta
 */
export function unitFigures(renderer: Renderer, assets: UnitAssets): UnitFigures {
	const poses = new PoseRows(renderer, 32, ROWS)
	const models = new UnitModels(renderer, assets, poses, { skeletons: 1, copies: 1, shadows: PART_SHADOWS })
	const materials = new Map<string, Material>()
	const solids = new Map<SolidKind, Geometry>()
	let parts: Material | undefined
	let disposed = false

	const modelFigure = async (subject: PortraitSubject, view: SideView): Promise<PortraitFigure> => {
		const def = subject.model!
		// (the owner's colour in its picture's cells where the look names them: the model is painted by its copy)
		const model: UnitModel = await models.load(def)
		// (the rows of its rig's size: `PoseRows.for`)
		const rows = model.poses
		const texture = await rows.ready
		if (disposed) throw new Error('the stage was taken away')
		const row = rows.add()
		if (row < 0) throw new Error('The portraits’ stage has no row left for another skeleton')
		const skeleton = new Skeleton(model.rig)
		const animator = new Animator(def, {
			names: model.clipNames,
			make: (name) => {
				const clip = model.clips.get(name)
				return clip && skeleton.player(clip)
			},
			bones: model.bones,
			mask: (kept) => maskOf(model.rig, kept)
		})
		// turned as the unit's is, to face +Z, as big as its look and its portrait say
		const unit = new Float32Array(16)
		const place = (framing: PortraitSubject['framing'], of: PortraitSubject['model']) => {
			const scale = (of?.scale ?? 1) * (framing.scale ?? 1)
			composeInto(unit, 0, 0, 0, 0, of?.turn ?? 0, of?.up === 'z' ? -Math.PI / 2 : 0, 0, scale, scale, scale)
		}
		place(subject.framing, def)
		const team = subject.color ?? NO_TEAM
		const batches: { batch: Batch; extra: Float32Array }[] = model.pieces.map((piece) => {
			const flags = `${piece.cutout ? 'cutout ' : ''}${model.team ? 'team' : ''}`.trim()
			const key = `${model.key}|${model.pieces.indexOf(piece)}|${flags}`
			let material = materials.get(key)
			if (!material) {
				material = renderer.kindMaterial(UNIT_MODEL, {
					flags,
					bindings: MODEL_BINDINGS,
					resources: {
						look: piece.uniforms.resource,
						poses: texture.resource,
						picture: piece.picture.resource,
						pictureSampler: renderer.sampler(piece.sampling)
					},
					backFaceCulling: !piece.twoSided
				})
				materials.set(key, material)
			}
			const extra = new Float32Array(UNIT_MODEL.copyFloats(flags))
			// its tint and all of it there, nothing laid over it; its owner's colour after
			const tint = def.tint ?? [1, 1, 1]
			extra.set([0, 0, 0, 0, tint[0], tint[1], tint[2], 1, 0, 0, 0, 0])
			if (model.team) extra.set([team[0], team[1], team[2], 1], 12)
			return { batch: renderer.batch(piece.geometry, material, unit, 1, { view, extra, castsShadows: false }), extra }
		})
		const head = model.rig.names.findIndex((name) => /head/i.test(name))
		const rest = new Float32Array(4)
		let clips = portraitClips(animator.clips, subject.framing)
		let talking = false
		let nodding = false
		const hanging = def.hangs && new Hanging(model.rig, def.hangs)
		let time = 0
		let wrote = -1
		// (in its idle from the first frame, not blended in from its rest: the camera is placed at the head as it stands then, and who sits or stoops has it lower)
		animator.stand('idle', clips.idle)
		animator.keep('idle', 0, clips.idle)
		const write = () => {
			skeleton.palette(rows.data, rows.offsetOf(row))
			rows.wrote(row)
			rows.flush()
			// (the row may have moved as another figure left: its copies say which again)
			const at = rows.rowOf(row)
			if (at === wrote) return
			wrote = at
			for (const { batch, extra } of batches) {
				extra[0] = at
				batch.touchExtra(0, 1)
			}
		}
		const figure: PortraitFigure = {
			bounds: () => modelBounds(model.min, model.max, unit),
			head() {
				if (head < 0) return undefined
				const posed = posedWorlds(model.rig, skeleton.pose)
				const m = head * 16
				const [x, y, z] = [posed[m + 12], posed[m + 13], posed[m + 14]]
				return [0, 1, 2].map((axis) => x * unit[axis] + y * unit[4 + axis] + z * unit[8 + axis] + unit[12 + axis]) as Point
			},
			talk(on, emotion) {
				talking = on
				clips = portraitClips(animator.clips, subject.framing, emotion)
				animator.release()
				if (talking && clips.talk) animator.playClip(clips.talk, { loop: true })
			},
			update(seconds) {
				time += seconds
				const at = head * POSE_FLOATS + 3
				// the head as its clip left it, so the nod is not added up
				if (nodding) skeleton.pose.set(rest, at)
				animator.update(seconds)
				skeleton.update(seconds)
				// (the clips' own pose kept, to go on from: what hangs is swung over it)
				if (hanging) skeleton.turning(true)
				nodding = head >= 0 && talking && clips.nod
				if (nodding) {
					rest.set(skeleton.pose.subarray(at, at + 4))
					const nod = nodAt(time)
					nodInto(skeleton.pose, at, rest, nod.yaw, nod.pitch)
					skeleton.changed = true
				}
				hanging?.swing(skeleton, unit, seconds)
				if (skeleton.changed || wrote !== rows.rowOf(row)) write()
			},
			reframe(next) {
				const same = next.model?.src === def.src && next.model.scale === def.scale && `${next.color}` === `${subject.color}`
				if (!same) return false
				subject = next
				place(next.framing, next.model)
				for (const { batch } of batches) batch.touch(1)
				animator.keep('idle', 0, portraitClips(animator.clips, next.framing).idle)
				return true
			},
			dispose() {
				for (const { batch } of batches) batch.dispose()
				rows.remove(row)
			}
		}
		// (stood in its idle's first pose before it is first framed and drawn)
		figure.update!(0)
		write()
		return figure
	}

	const partsFigure = (subject: PortraitSubject, view: SideView): PortraitFigure => {
		const shapes = subject.shapes ?? []
		const scale = subject.framing.scale ?? 1
		const team = subject.color ?? NO_TEAM
		parts ??= renderer.kindMaterial(UNIT_PARTS, { flags: '', bindings: PART_BINDINGS, resources: {} })
		const found = headOfParts(shapes)
		const local = new Float32Array(16)
		const root = new Float32Array(16)
		composeInto(root, 0, 0, 0, 0, 0, 0, 0, scale, scale, scale)
		const stood = shapes.map((part) => {
			let geometry = solids.get(part.shape)
			if (!geometry) {
				const data = solid(part.shape)
				geometry = renderer.geometry({ positions: data.positions, normals: data.normals, indices: data.indices })
				solids.set(part.shape, geometry)
			}
			const matrix = new Float32Array(16)
			partInto(local, 0, part)
			underInto(local, 0, root, 0, matrix, 0)
			const colour = part.color === 'team' ? team : part.color
			const extra = new Float32Array([colour[0], colour[1], colour[2], 1, 0, 0, 0, 0])
			return { part, matrix, batch: renderer.batch(geometry, parts!, matrix, 1, { view, extra, castsShadows: false }) }
		})
		const bounds = partsBounds(shapes, scale)
		const headAt: Point | undefined = found && [found.head.offset[0] * scale, found.head.offset[1] * scale, found.head.offset[2] * scale]
		const turned = new Float32Array(16)
		const under = new Float32Array(16)
		let talking = false
		let time = 0
		let nodded = false
		/** What is on the head turned about the head's middle by the nod, the rest as it stands */
		const nod = (yaw: number, pitch: number) => {
			if (!found) return
			const [hx, hy, hz] = found.head.offset
			// the head's node: at the head's middle, turned; a part on it stands where it did, off that middle
			composeInto(turned, 0, hx, hy, hz, yaw, pitch, 0, 1, 1, 1)
			underInto(turned, 0, root, 0, under, 0)
			stood.forEach(({ part, matrix, batch }, index) => {
				if (!found.on[index]) return
				composeInto(
					local,
					0,
					part.offset[0] - hx,
					part.offset[1] - hy,
					part.offset[2] - hz,
					part.turn ?? 0,
					part.tilt ?? 0,
					0,
					part.size[0],
					part.size[1],
					part.size[2]
				)
				underInto(local, 0, under, 0, matrix, 0)
				batch.touch(1)
			})
		}
		return {
			bounds: () => bounds,
			head: () => headAt,
			talk(on) {
				talking = on
			},
			update(seconds) {
				time += seconds
				if (!found || (!talking && !nodded)) return
				const at = talking ? nodAt(time) : { yaw: 0, pitch: 0 }
				nodded = talking
				nod(at.yaw, at.pitch)
			},
			reframe: (next) =>
				!!next.shapes && next.shapes === subject.shapes && `${next.color}` === `${subject.color}` && (next.framing.scale ?? 1) === scale,
			dispose() {
				for (const { batch } of stood) batch.dispose()
			}
		}
	}

	return {
		stand(subject, view) {
			if (disposed) throw new Error('the stage was taken away')
			return subject.model ? modelFigure(subject, view) : partsFigure(subject, view)
		},
		dispose() {
			if (disposed) return
			disposed = true
			models.dispose()
			poses.dispose()
			for (const geometry of solids.values()) geometry.dispose()
			solids.clear()
		}
	}
}
