/**
 * The model stage of the editor's panels (`editor/ModelStage.ts`): a side view of the
 * editor's renderer drawn onto the panel's canvas (`renderer.view({ canvas })`), with an orbit camera of its own, the
 * stage's sun and sky, the checked ground, a model read by the units' `UnitModels` (its pieces, what it holds, its rig)
 * on a skeleton of its own, its clips played by their players and by the units' `Animator` (`actor`), its bones,
 * points and the guides drawn as lines (`LineStream` in the side view), a bone posed by rings and arrows of its own,
 * and the effects drawn in the view (`FxView` with `view`).
 *
 * It is the panels' `ModelStage`: what some read of a model's file (`shown.node`, `shown.character`) are stand-ins with
 * the members those panels use. What is not on this path yet does nothing and is said once (`notYet`): a part's look
 * (its UVs, a colour a material, wireframe, normals), a part picked by a click, the model's own lights, a lamp at the
 * camera, a copy of a model for a look's preview, what breaks into pieces.
 */
import { clientLog } from '@v12-engine/client/common'
import type { AnimationFileDef, Assets, ModelDef, ModelLightDef } from '@v12-engine/client'
import type { ClipEase, ClipPose, KeyedClip, KeyedTrack } from '#editor/clipEdit'
import type { BonePose, BoneInfo, DrawnCost, PickHeld, StageLook } from '#editor/editor/ModelStage'
import { PLAIN_LOOK, STAGE_FIGURE } from '#editor/editor/stageValues'
import {
	type Batch,
	CameraMaths,
	type Clip,
	CLIP_FPS,
	clipsOnto,
	composeInto,
	CUBIC,
	FxView,
	type Geometry,
	LINEAR,
	LiteAnimator,
	maskOf,
	type Material,
	MODEL_BINDINGS,
	modelBounds,
	PART_BINDINGS,
	PART_SHADOWS,
	type PickRay,
	POSE_FLOATS,
	posedWorlds,
	pointInto,
	PoseRows,
	type Renderer,
	ROTATION,
	type SideView,
	Skeleton,
	solid,
	STEP,
	type Track,
	TRANSLATION,
	UNIT_MODEL,
	UNIT_PARTS,
	type UnitModel,
	UnitModels
} from './client'
import { type Axis, axisOf, dragValue, handleAt as handleOfRay, type HandleId, RING, sizeAt, turnBetween } from './gizmoMaths'
import { boxEdges, LineStream } from './lineStream'

/** What the stage is made with: the editor's renderer, its loop, and where what is missing is said */
export interface ModelStageHost {
	readonly renderer: Renderer
	/** The editor's loop (`engineFace.ts`): a function run each frame of the renderer while it is in, and the time between */
	readonly loop: { run(frame: () => void): void; stop(frame: () => void): void; delta(): number }
	notYet(what: string): void
}

/** What a panel asks of its stage as it is made: `ModelStage`'s, and whether its effects are wanted at once */
export interface LiteStageOptions {
	onDemand?: boolean
	wheel?: 'zooms' | 'scrolls too'
	physicsUrl?: string
	/** The effects made with the stage (their pictures read now), so that `effects()` has them from the first */
	effects?: boolean
}

type Vec3 = [number, number, number]

/** A vector a panel writes: three numbers, and `set` */
export class StageVector {
	constructor(
		public x = 0,
		public y = 0,
		public z = 0
	) {}
	set(x: number, y: number, z: number): this {
		this.x = x
		this.y = y
		this.z = z
		return this
	}
	copyFrom(other: { x: number; y: number; z: number }): this {
		return this.set(other.x, other.y, other.z)
	}
	clone(): StageVector {
		return new StageVector(this.x, this.y, this.z)
	}
}

/** The colour of the player a model is shown in (the stage's own) */
const TEAM: Vec3 = [0.15, 0.35, 0.95]
const STAGE_FRONT = Math.PI / 2
const CHECKS = 2
const BONE: Vec3 = [0.55, 0.85, 1]
const PICKED: Vec3 = [1, 0.6, 0.15]
const POINT: Vec3 = [0.45, 1, 0.45]
const BONE_REACH = 22
const DRAWN_FOR = 6
/** The most joints of a model's rig on the stage, and how many models stand on it at once */
const JOINTS = 128
const ROWS = 16
const DAY_CLEAR = [0.1, 0.1, 0.11, 1]
const NIGHT_CLEAR = [0.03, 0.035, 0.06, 1]
const AXES: Axis[] = ['x', 'y', 'z']
const AXIS_COLOURS: Record<Axis, Vec3> = { x: [0.95, 0.25, 0.25], y: [0.35, 0.85, 0.3], z: [0.3, 0.5, 1] }
const tidy = (value: number) => Math.round(value * 1e6) / 1e6
const KEY_SAME = 1e-4

/** A model standing on the stage: its rig played, its pieces a batch each in the view */
interface Stood {
	def: ModelDef
	model: UnitModel
	skeleton: Skeleton
	row: number
	unit: Float32Array
	batches: { batch: Batch; extra: Float32Array }[]
	/** The players of its clips, by name, made as they are first asked for: the stage's and its animator's alike */
	players: Map<string, ReturnType<Skeleton['player']>>
	/** Its clips: the model's, and those set on it here (`setClip`, `setClips`) */
	clips: Map<string, Clip>
	clipNames: string[]
	node: { position: StageVector; rotation: StageVector; scaling: StageVector; dispose(): void }
	wrote: number
	/** The last place it was composed at */
	placed: string
}

/** The figure as the panels read `ModelStage.shown` */
/** The model on the stage, as a panel reads it: its node, its clips' and meshes' names, its def */
export interface FigureFace {
	node: Stood['node']
	character: { animations: { name: string }[]; meshes: { name: string }[]; points: Map<string, unknown> }
	model: ModelDef
}

/** A file's meshes by their names, as Babylon's loader names them: a node with a mesh, and its primitives past the first */
async function meshNamesOf(url: string): Promise<string[]> {
	try {
		const bytes = await (await fetch(url)).arrayBuffer()
		const view = new DataView(bytes)
		if (view.getUint32(0, true) !== 0x46546c67) return []
		const length = view.getUint32(12, true)
		const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length))) as {
			nodes?: { name?: string; mesh?: number }[]
			meshes?: { name?: string; primitives?: unknown[] }[]
		}
		const names: string[] = []
		;(json.nodes ?? []).forEach((node, index) => {
			if (node.mesh === undefined) return
			const name = node.name ?? `node${index}`
			const primitives = json.meshes?.[node.mesh]?.primitives?.length ?? 1
			if (primitives <= 1) names.push(name)
			else for (let p = 0; p < primitives; p++) names.push(`${name}_primitive${p}`)
		})
		return names
	} catch {
		return []
	}
}

/** A quaternion (x, y, z, w) from a turn's matrix by columns (3 by 3, the first nine of 16 or of 9) */
export function quaternionOf(m: ArrayLike<number>, stride = 3): [number, number, number, number] {
	const [m00, m10, m20] = [m[0], m[1], m[2]]
	const [m01, m11, m21] = [m[stride], m[stride + 1], m[stride + 2]]
	const [m02, m12, m22] = [m[stride * 2], m[stride * 2 + 1], m[stride * 2 + 2]]
	const trace = m00 + m11 + m22
	if (trace > 0) {
		const s = 0.5 / Math.sqrt(trace + 1)
		return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
	}
	if (m00 > m11 && m00 > m22) {
		const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
		return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
	}
	if (m11 > m22) {
		const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
		return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
	}
	const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
	return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

/** a × b of quaternions (x, y, z, w) */
export function timesQuaternion(a: readonly number[], b: readonly number[]): [number, number, number, number] {
	return [
		a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
		a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
		a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
		a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
	]
}

/**
 * The turn by `angle` about a world axis, as `gizmoMaths.angleAbout` counts it (about y: +z towards +x; about x: +y
 * towards +z; about z: +x towards +y), as a matrix by columns
 */
export function turnMatrix(axis: Axis, angle: number): number[] {
	const [c, s] = [Math.cos(angle), Math.sin(angle)]
	if (axis === 'y') return [c, 0, -s, 0, 1, 0, s, 0, c]
	if (axis === 'x') return [1, 0, 0, 0, c, s, 0, -s, c]
	return [c, s, 0, -s, c, 0, 0, 0, 1]
}

/** a × b of 3 by 3 matrices by columns */
export function times3(a: readonly number[], b: readonly number[]): number[] {
	const out = new Array<number>(9)
	for (let col = 0; col < 3; col++)
		for (let row = 0; row < 3; row++) out[col * 3 + row] = a[row] * b[col * 3] + a[3 + row] * b[col * 3 + 1] + a[6 + row] * b[col * 3 + 2]
	return out
}

/**
 * The model stage (see the file's head). Made by `createLiteModelStage`; a panel's `ModelStage`
 */
export class LiteModelStage {
	private readonly renderer: Renderer
	private readonly maths = new CameraMaths()
	private readonly poses: PoseRows
	private readonly models: UnitModels
	private readonly lines: LineStream
	private readonly over: LineStream
	private readonly parts: Material
	private readonly floorGeometry: Geometry
	private readonly floorMatrix = new Float32Array(16)
	private readonly floor: Batch
	private readonly materials = new Map<string, Material>()
	private figure?: Stood
	private reference?: Stood
	private row: Stood[] = []
	private rowAsked = 0
	private shownAs?: FigureFace
	/** The orbit: about the target, `alpha` round and `beta` down from the top, `radius` away */
	private readonly orbit = { alpha: STAGE_FRONT - 0.6, beta: 1.1, radius: 6, target: new StageVector(0, 0.8, 0), lower: 0.5, upper: 60, near: 0.01 }
	private lastEye = ''
	private readonly viewListeners = new Set<() => void>()
	private readonly afterListeners = new Set<() => void>()
	private readonly frameListeners = new Set<(dt: number) => void>()
	private readonly pickListeners = new Set<(name: string | undefined, held: PickHeld) => void>()
	private readonly bonePickListeners = new Set<(name: string) => void>()
	private readonly posedListeners = new Set<(bone: string, pose: BonePose) => void>()
	private dirty = DRAWN_FOR
	private holds = 0
	private looping = false
	private suspended = false
	private disposed = false
	private night = false
	private guides = true
	private floorShown = true
	private barHeight = 1.4
	private groundOffset = 0
	private playing?: { player: ReturnType<Skeleton['player']>; groundSpeed: number }
	private showBones = false
	private picked?: string
	private hovered?: string
	private pickingBones = false
	private pickedPoint?: string
	private pickedLight?: number
	private modelLights: readonly ModelLightDef[] = []
	private look: StageLook = PLAIN_LOOK
	private speed = 1
	private forced?: number
	private fx?: FxView
	private fxMaking?: Promise<FxView | undefined>
	private readonly actors = new WeakMap<Stood, InstanceType<typeof LiteAnimator>>()
	/** The clips laid on a model's file (`setClips`), by the model's file and the clips' file: their bytes, or none of it */
	private readonly laid = new Map<string, Map<string, Uint8Array | null>>()
	private gizmo?: { bone: string; how: 'turn' | 'move'; hover?: HandleId; drag?: { handle: HandleId; from: number; pose: Float32Array } }
	private readonly pointer = { x: 0, y: 0, down: undefined as { x: number; y: number; at: number; button: number; moved: boolean } | undefined }
	private readonly ray: PickRay = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } }
	private resizing?: ResizeObserver
	private readonly unlisten: (() => void)[] = []
	/** How many of what an effect says there are, 0 to 1 */
	fxAmount = 1
	/** What drawing a frame takes on the CPU, in milliseconds: a moving average */
	frameMs = 0
	/** Heard as an effect's sound plays */
	sound?: (name: string, volume?: number) => void

	/** The camera as the panels read it: its orbit, what it looks at, where it is, and when it moves */
	readonly camera: {
		alpha: number
		beta: number
		radius: number
		target: StageVector
		minZ: number
		lowerRadiusLimit: number
		upperRadiusLimit: number
		readonly globalPosition: StageVector
		setTarget(at: { x: number; y: number; z: number }): void
		onViewMatrixChangedObservable: { add(listener: () => void): unknown; removeCallback(listener: () => void): void }
	}
	/** What of a scene the panels read: what runs after each frame is drawn, and the size it is drawn at */
	readonly scene: {
		onAfterRenderObservable: { add(listener: () => void): unknown; removeCallback(listener: () => void): void }
		getEngine(): { getRenderWidth(): number; getRenderHeight(): number }
	}

	constructor(
		private readonly host: ModelStageHost,
		readonly view: SideView,
		private readonly canvas: HTMLCanvasElement,
		private readonly assets: Assets,
		private readonly options: LiteStageOptions,
		poses: PoseRows
	) {
		this.renderer = host.renderer
		const renderer = this.renderer
		this.poses = poses
		this.models = new UnitModels(renderer, { modelUrl: (src) => assets.modelUrl(src), levelsOf: (src) => assets.levelsOf?.(src) }, poses, {
			skeletons: ROWS,
			copies: 1,
			shadows: PART_SHADOWS
		})
		this.lines = new LineStream(renderer, { name: 'model stage lines', capacity: 4096, views: [view] })
		this.over = new LineStream(renderer, { name: 'model stage over', capacity: 4096, onTop: true, order: 95, views: [view] })
		this.parts = renderer.kindMaterial(UNIT_PARTS, { flags: '', bindings: PART_BINDINGS, resources: {} })
		const box = solid('box')
		this.floorGeometry = renderer.geometry({ positions: box.positions, normals: box.normals, indices: box.indices })
		composeInto(this.floorMatrix, 0, 0, -0.01, 0, 0, 0, 0, 40, 0.02, 40)
		this.floor = renderer.batch(this.floorGeometry, this.parts, this.floorMatrix, 1, { view, extra: new Float32Array([0.13, 0.16, 0.11, 1, 0, 0, 0, 0]), castsShadows: false })
		this.setDaylight()

		const orbit = this.orbit
		const stage = this
		const eye = new StageVector()
		this.camera = {
			get alpha() {
				return orbit.alpha
			},
			set alpha(value) {
				orbit.alpha = value
				stage.wake()
			},
			get beta() {
				return orbit.beta
			},
			set beta(value) {
				orbit.beta = Math.min(Math.PI - 0.01, Math.max(0.01, value))
				stage.wake()
			},
			get radius() {
				return orbit.radius
			},
			set radius(value) {
				orbit.radius = Math.min(orbit.upper, Math.max(orbit.lower, value))
				stage.wake()
			},
			get target() {
				return orbit.target
			},
			set target(value) {
				orbit.target.copyFrom(value)
				stage.wake()
			},
			get minZ() {
				return orbit.near
			},
			set minZ(value) {
				orbit.near = value
			},
			get lowerRadiusLimit() {
				return orbit.lower
			},
			set lowerRadiusLimit(value) {
				orbit.lower = value
			},
			get upperRadiusLimit() {
				return orbit.upper
			},
			set upperRadiusLimit(value) {
				orbit.upper = value
			},
			get globalPosition() {
				const [x, y, z] = stage.eye()
				return eye.set(x, y, z)
			},
			setTarget(at) {
				orbit.target.copyFrom(at)
				stage.wake()
			},
			onViewMatrixChangedObservable: {
				add: (listener) => this.viewListeners.add(listener),
				removeCallback: (listener) => void this.viewListeners.delete(listener)
			}
		}
		this.scene = {
			onAfterRenderObservable: {
				add: (listener) => this.afterListeners.add(listener),
				removeCallback: (listener) => void this.afterListeners.delete(listener)
			},
			getEngine: () => ({ getRenderWidth: () => this.view.width, getRenderHeight: () => this.view.height })
		}
		this.listen()
		this.resizing = new ResizeObserver(() => this.fit())
		this.resizing.observe(canvas)
		if (options.effects) void this.makeEffects()
		this.wake()
	}

	// ---- drawing

	/** Where the camera stands: on its orbit about the target */
	private eye(): Vec3 {
		const { alpha, beta, radius, target } = this.orbit
		return [target.x + radius * Math.cos(alpha) * Math.sin(beta), target.y + radius * Math.cos(beta), target.z + radius * Math.sin(alpha) * Math.sin(beta)]
	}

	/** The view's camera from the orbit, and the maths of it for the canvas's size in CSS pixels */
	private placeCamera(): void {
		const eye = this.eye()
		const { target } = this.orbit
		const camera = this.view.camera
		camera.position = eye
		camera.target = [target.x, target.y, target.z]
		camera.near = Math.max(0.005, this.orbit.near)
		camera.far = Math.max(100, this.orbit.radius * 40)
		camera.fov = 0.8
		this.maths.update(
			{ position: eye, target: camera.target as Vec3, fov: camera.fov, near: camera.near, far: camera.far, roll: 0 },
			this.canvas.clientWidth || this.view.width,
			this.canvas.clientHeight || this.view.height,
			this.view.width / Math.max(1, this.view.height)
		)
		const key = `${eye.join(',')}|${camera.target.join(',')}`
		if (key !== this.lastEye) {
			this.lastEye = key
			this.dirty = DRAWN_FOR
			for (const listener of [...this.viewListeners]) listener()
		}
	}

	/** The view as big as its canvas on the page, in the screen's pixels */
	private fit(): void {
		const ratio = Math.min(window.devicePixelRatio || 1, 2)
		const width = Math.max(1, Math.round((this.canvas.clientWidth || 1) * ratio))
		const height = Math.max(1, Math.round((this.canvas.clientHeight || 1) * ratio))
		if (width === this.view.width && height === this.view.height) return
		void this.view.resize(width, height).then(() => this.wake())
	}

	private setDaylight(): void {
		const { sun, sky } = this.view
		const bright = this.night ? 0.1 : 1.2
		const ambient = this.night ? 0.18 : 0.75
		sky.direction = [0.2, 1, 0.1]
		sky.colour = [ambient, ambient, ambient]
		sky.ground = [0.35 * ambient, 0.33 * ambient, 0.3 * ambient]
		const length = Math.hypot(-0.55, -1, 0.4)
		sun.direction = [-0.55 / length, -1 / length, 0.4 / length]
		sun.colour = [bright, bright, bright]
		sun.shadows = false
		const clear = this.night ? NIGHT_CLEAR : DAY_CLEAR
		// (the view's own clearing colour: its draw task's, which Lite reads as it draws)
		const task = (this.view.core as unknown as { viewTask?: { clearColor?: { r: number; g: number; b: number; a: number } } }).viewTask
		if (task) task.clearColor = { r: clear[0], g: clear[1], b: clear[2], a: clear[3] }
	}

	/** A frame of the stage, run in the editor's loop: what plays moved on, the lines said, the view drawn */
	private readonly tick = (): void => {
		if (this.disposed) return
		const start = performance.now()
		const dt = Math.min(this.host.loop.delta() / 1000, 0.05)
		const step = this.forced ?? dt * this.speed
		this.advance(step)
		this.draw()
		this.frameMs += (performance.now() - start - this.frameMs) * 0.1
		if (!this.options.onDemand) return
		this.dirty = Math.max(0, this.dirty - 1)
		if (this.dirty || this.playing || this.reference || this.holds || this.frameListeners.size || this.fx?.list().length || this.gizmo?.drag) return
		this.host.loop.stop(this.tick)
		this.looping = false
	}

	/** What moves, on by `step` seconds: the clips, the animator, the effects, the ground under a walk */
	private advance(step: number): void {
		if (this.playing?.groundSpeed) this.groundOffset = (this.groundOffset + this.playing.groundSpeed * step) % CHECKS
		for (const stood of this.all()) {
			this.actors.get(stood)?.update(step)
			stood.skeleton.update(step)
		}
		for (const listener of [...this.frameListeners]) listener(step)
		this.fx?.update(step)
	}

	private all(): Stood[] {
		return [...(this.figure ? [this.figure] : []), ...(this.reference ? [this.reference] : []), ...this.row]
	}

	private draw(): void {
		this.placeCamera()
		for (const stood of this.all()) this.write(stood)
		this.poses.flush()
		this.drawLines()
		this.view.render()
		for (const listener of [...this.afterListeners]) listener()
	}

	/** A model's place and pose written where they changed */
	private write(stood: Stood): void {
		const { position, rotation, scaling } = stood.node
		const placed = `${position.x},${position.y},${position.z},${rotation.y},${scaling.x}`
		if (placed !== stood.placed) {
			stood.placed = placed
			const scale = scaling.x
			composeInto(stood.unit, 0, position.x, position.y, position.z, rotation.y, stood.def.up === 'z' ? -Math.PI / 2 : 0, 0, scale, scale, scale)
			for (const { batch } of stood.batches) batch.touch(1)
		}
		// (the rows of its rig's size: `PoseRows.for`)
		const poses = stood.model.poses
		if (!stood.skeleton.changed && stood.wrote === poses.rowOf(stood.row)) return
		stood.skeleton.palette(poses.data, poses.offsetOf(stood.row))
		poses.wrote(stood.row)
		const at = poses.rowOf(stood.row)
		if (at !== stood.wrote) {
			stood.wrote = at
			for (const { batch, extra } of stood.batches) {
				extra[0] = at
				batch.touchExtra(0, 1)
			}
		}
		for (const { batch } of stood.batches) batch.animated()
	}

	/** Every line of the frame: the ground's checks, the guides, the bones, the points, the lights' marks, the handles */
	private drawLines(): void {
		const { lines, over } = this
		lines.clear()
		over.clear()
		const width = this.view.width
		const height = this.view.height
		const ratio = width / Math.max(1, this.canvas.clientWidth || width)
		if (this.floorShown) {
			// the checks' edges, gone back under what walks as fast as it walks
			const shade = this.night ? [0.08, 0.1, 0.07] : [0.2, 0.25, 0.17]
			for (let at = -20; at <= 20; at += CHECKS) {
				const z = at - this.groundOffset
				if (z >= -20 && z <= 20) lines.line(-20, 0.002, z, 20, 0.002, z, ratio, shade)
				lines.line(at, 0.002, -20, at, 0.002, 20, ratio, shade)
			}
		}
		if (this.guides) {
			const amber = [0.95, 0.8, 0.35]
			lines.path([0, 0.01, 0.3, 0, 0.01, 1.4], 2 * ratio, amber)
			lines.path([-0.2, 0.01, 1.15, 0, 0.01, 1.4, 0.2, 0.01, 1.15], 2 * ratio, amber)
			const x = this.figure?.node.position.x ?? 0
			lines.line(x - 0.6, this.barHeight, 0, x + 0.6, this.barHeight, 0, 2 * ratio, [0.3, 0.9, 0.3])
		}
		const figure = this.figure
		if (figure) {
			if (this.look.bounds) {
				const box = this.boxOf([figure])
				if (box) lines.segments(boxEdges(box.min, box.max), ratio, [1, 1, 1], 0.8)
			}
			this.drawBones(figure, ratio)
			this.drawPoints(figure, ratio)
			this.drawLightMarks(figure, ratio)
			this.drawGizmo(figure, ratio)
		}
		lines.flush(width, height)
		over.flush(width, height)
	}

	/** A point of the world as the stage draws it, of a node of a model posed */
	private nodeAt(stood: Stood, node: number, posed: Float32Array): Vec3 {
		const m = node * 16
		const [x, y, z] = [posed[m + 12], posed[m + 13], posed[m + 14]]
		const u = stood.unit
		return [0, 1, 2].map((a) => x * u[a] + y * u[4 + a] + z * u[8 + a] + u[12 + a]) as Vec3
	}

	/** A small mark of three lines about a point, as wide as a share of the eye's distance */
	private cross(at: Vec3, size: number, width: number, colour: readonly number[]): void {
		const [x, y, z] = at
		const reach = size * Math.hypot(at[0] - this.maths.eye.x, at[1] - this.maths.eye.y, at[2] - this.maths.eye.z) * 0.012
		this.over.line(x - reach, y, z, x + reach, y, z, width, colour)
		this.over.line(x, y - reach, z, x, y + reach, z, width, colour)
		this.over.line(x, y, z - reach, x, y, z + reach, width, colour)
	}

	/** The rig's joints and the joint each hangs from (the nearest above it that is one) */
	private bonesOf(stood: Stood): { name: string; node: number; parent: number }[] {
		const { rig } = stood.model
		const joints = new Set(Array.from(rig.joints))
		return Array.from(rig.joints).map((node) => {
			let parent = rig.parents[node]
			while (parent >= 0 && !joints.has(parent)) parent = rig.parents[parent]
			return { name: rig.names[node], node, parent }
		})
	}

	private drawBones(figure: Stood, ratio: number): void {
		const bones = this.bonesOf(figure)
		if (!bones.length) return
		const posed = posedWorlds(figure.model.rig, figure.skeleton.pose)
		const at = new Map(bones.map((bone) => [bone.node, this.nodeAt(figure, bone.node, posed)]))
		const pickedBone = bones.find((bone) => bone.name === this.picked)
		if (this.showBones)
			for (const bone of bones) {
				if (bone.parent < 0) continue
				const from = at.get(bone.parent) ?? this.nodeAt(figure, bone.parent, posed)
				const to = at.get(bone.node)!
				const colour = bone.name === this.picked || bone.parent === pickedBone?.node ? PICKED : BONE
				this.over.line(from[0], from[1], from[2], to[0], to[1], to[2], 2 * ratio, colour)
			}
		if (pickedBone) this.cross(at.get(pickedBone.node)!, 1.2, 3 * ratio, PICKED)
		const hovered = this.pickingBones && this.hovered !== this.picked ? bones.find((bone) => bone.name === this.hovered) : undefined
		if (hovered) this.cross(at.get(hovered.node)!, 1.8, 3 * ratio, BONE)
	}

	/** Where a point of the model is in the world this frame (`ModelDef.points`, else a node of its file) */
	private pointAt(stood: Stood, name: string): Vec3 | undefined {
		const point = stood.model.point(name)
		if (!point) return undefined
		const out = { x: 0, y: 0, z: 0 }
		pointInto(point, stood.model.poses.data, stood.model.poses.offsetOf(stood.row), stood.unit, out)
		return [out.x, out.y, out.z]
	}

	private drawPoints(figure: Stood, ratio: number): void {
		for (const name of Object.keys(figure.def.points ?? {})) {
			const at = this.pointAt(figure, name)
			if (at) this.cross(at, name === this.pickedPoint ? 1.4 : 1, 2 * ratio, name === this.pickedPoint ? PICKED : POINT)
		}
	}

	private drawLightMarks(figure: Stood, ratio: number): void {
		this.modelLights.forEach((def, i) => {
			const on = (def.at && this.pointAt(figure, def.at)) || ([figure.node.position.x, figure.node.position.y, figure.node.position.z] as Vec3)
			const [ox, oy, oz] = def.offset ?? [0, 0, 0]
			const at: Vec3 = [on[0] + ox, on[1] + oy, on[2] + oz]
			this.cross(at, i === this.pickedLight ? 1.6 : 1, 2 * ratio, i === this.pickedLight ? PICKED : (def.color ?? [1, 0.78, 0.5]))
		})
	}

	// ---- the loop

	/** Draws again, for a few frames */
	private readonly wake = (): void => {
		this.dirty = DRAWN_FOR
		if (this.looping || this.disposed || this.suspended) return
		this.looping = true
		this.host.loop.run(this.tick)
	}

	suspend(hidden: boolean): void {
		if (hidden === this.suspended) return
		this.suspended = hidden
		if (hidden) {
			if (this.looping) this.host.loop.stop(this.tick)
			this.looping = false
		} else this.wake()
	}

	invalidate(): void {
		this.fit()
		this.wake()
	}

	get gone(): boolean {
		return this.disposed
	}

	get timeScale(): number {
		return this.speed
	}

	set timeScale(speed: number) {
		this.speed = Math.max(0, speed)
		this.wake()
	}

	fastForward(seconds: number): void {
		for (let left = seconds; left > 1e-4; left -= 0.1) this.advance(Math.min(0.1, left))
		this.wake()
	}

	onFrame(listener: (dt: number) => void, options: { hold?: boolean } = {}): () => void {
		this.frameListeners.add(listener)
		const release = options.hold === false ? () => {} : this.hold()
		this.wake()
		return () => {
			if (this.frameListeners.delete(listener)) release()
		}
	}

	hold(): () => void {
		this.holds++
		this.wake()
		let held = true
		return () => {
			if (!held) return
			held = false
			this.holds--
		}
	}

	// ---- the input

	private listen(): void {
		const canvas = this.canvas
		canvas.dataset.ownKeys = ''
		if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0
		const on = <K extends keyof HTMLElementEventMap>(type: K, listener: (event: HTMLElementEventMap[K]) => void, options?: AddEventListenerOptions) => {
			canvas.addEventListener(type, listener as EventListener, options)
			this.unlisten.push(() => canvas.removeEventListener(type, listener as EventListener, options))
		}
		const local = (event: PointerEvent | WheelEvent) => {
			const box = canvas.getBoundingClientRect()
			return { x: event.clientX - box.left, y: event.clientY - box.top }
		}
		on('contextmenu', (event) => event.preventDefault())
		on('pointerdown', (event) => {
			const at = local(event)
			this.pointer.x = at.x
			this.pointer.y = at.y
			this.pointer.down = { ...at, at: performance.now(), button: event.button, moved: false }
			canvas.setPointerCapture?.(event.pointerId)
			canvas.focus({ preventScroll: true })
			// a handle of the gizmo under the hand: the drag is its
			if (event.button === 0 && this.gizmo) {
				this.placeCamera()
				const handle = this.handleUnder(at.x, at.y)
				if (handle) {
					const value = this.dragOf(handle, at.x, at.y)
					const figure = this.figure
					if (value !== undefined && figure) this.gizmo.drag = { handle, from: value, pose: figure.skeleton.pose.slice() }
				}
			}
			this.wake()
		})
		on('pointermove', (event) => {
			const at = local(event)
			const dx = at.x - this.pointer.x
			const dy = at.y - this.pointer.y
			this.pointer.x = at.x
			this.pointer.y = at.y
			const down = this.pointer.down
			if (down && Math.hypot(at.x - down.x, at.y - down.y) > 4) down.moved = true
			if (this.gizmo?.drag) {
				this.dragGizmo(at.x, at.y)
				return this.wake()
			}
			if (down?.moved) {
				if (down.button === 2 || down.button === 1 || event.shiftKey) {
					// a pan: the target along the view's right and up
					const scale = (this.orbit.radius * 1.6) / Math.max(1, canvas.clientHeight)
					const { alpha } = this.orbit
					const right = [-Math.sin(alpha), 0, Math.cos(alpha)]
					const t = this.orbit.target
					t.set(t.x - right[0] * dx * scale, t.y + dy * scale, t.z - right[2] * dx * scale)
				} else {
					this.orbit.alpha -= dx * 0.01
					this.orbit.beta = Math.min(Math.PI - 0.01, Math.max(0.01, this.orbit.beta - dy * 0.01))
				}
				return this.wake()
			}
			this.hoverAt(at.x, at.y)
		})
		const up = (event: PointerEvent) => {
			const down = this.pointer.down
			this.pointer.down = undefined
			canvas.releasePointerCapture?.(event.pointerId)
			if (this.gizmo?.drag) {
				this.gizmo.drag = undefined
				const bone = this.gizmo.bone
				const pose = this.boneOf(bone)
				if (pose) for (const listener of [...this.posedListeners]) listener(bone, pose)
				return this.wake()
			}
			if (down && !down.moved && down.button === 0 && event.type === 'pointerup') this.tap(event)
			this.wake()
		}
		on('pointerup', up)
		on('pointercancel', up)
		on(
			'wheel',
			(event) => {
				if (this.options.wheel === 'zooms') event.preventDefault()
				this.orbit.radius = Math.min(this.orbit.upper, Math.max(this.orbit.lower, this.orbit.radius * Math.exp(event.deltaY * 0.001)))
				this.wake()
			},
			{ passive: this.options.wheel !== 'zooms' }
		)
		on('keydown', (event) => {
			const turn = { ArrowLeft: [0.05, 0], ArrowRight: [-0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[event.key]
			if (!turn) return
			event.preventDefault()
			this.orbit.alpha += turn[0]
			this.orbit.beta = Math.min(Math.PI - 0.01, Math.max(0.01, this.orbit.beta - turn[1]))
			this.wake()
		})
	}

	/** The pointer over the view: the bone under it while bones are picked by hand, a gizmo's handle lit */
	private hoverAt(x: number, y: number): void {
		if (this.gizmo) {
			this.placeCamera()
			const handle = this.handleUnder(x, y)
			if (handle !== this.gizmo.hover) {
				this.gizmo.hover = handle
				this.wake()
			}
			if (handle) return
		}
		if (!this.pickingBones) return
		const name = this.boneAt(x, y)
		if (name !== this.hovered) {
			this.hovered = name
			this.canvas.style.cursor = name ? 'pointer' : ''
			this.wake()
		}
	}

	private tap(event: PointerEvent): void {
		const { x, y } = this.pointer
		if (this.pickingBones) {
			const name = this.boneAt(x, y)
			if (name) {
				for (const listener of [...this.bonePickListeners]) listener(name)
				return
			}
		}
		if (!this.pickListeners.size) return
		const held: PickHeld = { ctrl: event.ctrlKey || event.metaKey, shift: event.shiftKey }
		// (the model's parts are its materials' triangles here, not its file's meshes: a click names none)
		const box = this.figure && this.boxOf([this.figure])
		if (box) {
			this.placeCamera()
			this.maths.rayTo(x, y, this.ray)
			if (hitsBox(this.ray, box.min, box.max)) this.host.notYet('a part of the model picked by a click on its stage')
		}
		for (const listener of [...this.pickListeners]) listener(undefined, held)
	}

	// ---- the model

	private async stand(def: ModelDef, at: number): Promise<Stood> {
		const model = await this.models.load(def)
		const texture = await model.poses.ready
		if (this.disposed) throw new Error('The stage is gone')
		const row = model.poses.add()
		if (row < 0) throw new Error('The model stage has no row left for another skeleton')
		const clips = new Map(model.clips)
		const laid = this.laid.get(def.src)
		if (laid) {
			for (const [file, bytes] of laid) {
				if (!bytes) continue
				for (const clip of clipsOnto(bytes.slice().buffer as ArrayBuffer, model.rig)) clips.set(clip.name, clip)
				void file
			}
		}
		const unit = new Float32Array(16)
		const batches = model.pieces.map((piece, index) => {
			const flags = `${piece.cutout ? 'cutout ' : ''}${model.team ? 'team' : ''}`.trim()
			const key = `${model.key}|${index}|${flags}`
			let material = this.materials.get(key)
			if (!material) {
				material = this.renderer.kindMaterial(UNIT_MODEL, {
					flags,
					bindings: MODEL_BINDINGS,
					resources: { look: piece.uniforms.resource, poses: texture.resource, picture: piece.picture.resource, pictureSampler: this.renderer.samplers.picture },
					backFaceCulling: !piece.twoSided
				})
				this.materials.set(key, material)
			}
			const extra = new Float32Array(UNIT_MODEL.copyFloats(flags))
			const tint = def.tint ?? [1, 1, 1]
			extra.set([0, 0, 0, 0, tint[0], tint[1], tint[2], 1, 0, 0, 0, 0])
			if (model.team) extra.set([TEAM[0], TEAM[1], TEAM[2], 1], 12)
			return { batch: this.renderer.batch(piece.geometry, material, unit, 1, { view: this.view, extra, castsShadows: false, margin: 2 }), extra }
		})
		const disposeNode = () => {}
		const stood: Stood = {
			def,
			model,
			skeleton: new Skeleton(model.rig),
			row,
			unit,
			batches,
			players: new Map(),
			clips,
			clipNames: [...new Set([...model.clipNames, ...clips.keys()])],
			node: { position: new StageVector(at, 0, 0), rotation: new StageVector(0, def.turn ?? 0, 0), scaling: new StageVector(def.scale ?? 1, def.scale ?? 1, def.scale ?? 1), dispose: disposeNode },
			wrote: -1,
			placed: ''
		}
		this.write(stood)
		return stood
	}

	private unstand(stood: Stood | undefined): void {
		if (!stood) return
		for (const { batch } of stood.batches) batch.dispose()
		stood.model.poses.remove(stood.row)
		if (stood === this.figure) for (const retire of this.retiring.splice(0)) retire()
	}

	/** A clip's player on a model, made the first time it is asked for */
	private player(stood: Stood, name: string): ReturnType<Skeleton['player']> | undefined {
		let player = stood.players.get(name)
		if (!player) {
			const clip = stood.clips.get(name)
			if (!clip) return undefined
			player = stood.skeleton.player(clip)
			stood.players.set(name, player)
		}
		return player
	}

	private stopAll(stood: Stood | undefined): void {
		for (const player of stood?.players.values() ?? []) player.stop()
	}

	get shown(): FigureFace | undefined {
		return this.shownAs
	}

	async setModel(model: ModelDef): Promise<{ animations: string[]; meshes: string[] }> {
		const stood = await this.stand(model, 0)
		this.unstand(this.figure)
		this.figure = stood
		this.playing = undefined
		this.hovered = undefined
		this.shownAs = {
			node: stood.node,
			character: { animations: stood.clipNames.map((name) => ({ name })), meshes: [], points: new Map(Object.keys(model.points ?? {}).map((name) => [name, name])) },
			model
		}
		this.setLights(model.lights)
		this.applyLook()
		this.wake()
		const meshes = await meshNamesOf(this.assets.modelUrl(model.src))
		this.shownAs.character.meshes = meshes.filter((name) => !model.hide?.includes(name)).map((name) => ({ name }))
		return { animations: stood.clipNames, meshes }
	}

	async setClips(src: string, file: string, data?: Uint8Array | null): Promise<void> {
		// a file of clips as it is now on disk is read with the model: nothing to lay
		if (data === undefined) return
		let laid = this.laid.get(src)
		if (!laid) this.laid.set(src, (laid = new Map()))
		laid.set(file, data)
		if (data === null) this.host.notYet('a file of clips taken off a model on its stage')
	}

	/** An animation file laid on the model `src` for what it shows next (the units' models', `UnitModels.setAnimation`): with `null`, none of it */
	async setAnimation(src: string, file: string, how: AnimationFileDef | null = {}): Promise<void> {
		const read = await this.models.setAnimation(src, file, how)
		// (the models it shows now let go of once it shows another: `unstand`)
		if (read) this.retiring.push(() => read.retire())
	}
	/** What lets go of the models read again under the one shown now, as it stands no more */
	private readonly retiring: (() => void)[] = []

	clearModel(): void {
		this.unstand(this.figure)
		this.figure = undefined
		this.shownAs = undefined
		this.playing = undefined
		this.setLights(undefined)
		this.wake()
	}

	bones(): BoneInfo[] {
		const figure = this.figure
		if (!figure) return []
		const depth = new Map<number, number>()
		return this.bonesOf(figure).map((bone) => {
			const d = bone.parent >= 0 ? (depth.get(bone.parent) ?? 0) + 1 : 0
			depth.set(bone.node, d)
			return { name: bone.name, depth: d }
		})
	}

	setShowBones(shown: boolean, options: { seeThrough?: boolean } = {}): void {
		this.showBones = shown
		if (shown && (options.seeThrough ?? true)) this.host.notYet('the model drawn see-through under its bones')
		this.wake()
	}

	pickBone(name: string | undefined): void {
		this.picked = name
		this.wake()
	}

	setBonePicking(on: boolean): void {
		this.pickingBones = on
		if (!on) {
			this.hovered = undefined
			this.canvas.style.cursor = ''
		}
		this.wake()
	}

	onBonePicked(listener: (name: string) => void): () => void {
		this.bonePickListeners.add(listener)
		return () => void this.bonePickListeners.delete(listener)
	}

	hoveredBone(): string | undefined {
		return this.hovered
	}

	/** Where a point of the world is on the canvas, in CSS pixels from its top left */
	private project(at: Vec3): { x: number; y: number } | undefined {
		return this.maths.project(at[0], at[1], at[2]) ?? undefined
	}

	/** Where a point of the world is on the canvas, in CSS pixels (the HUD's and the words' previews draw over it so) */
	projectTo(x: number, y: number, z: number, to: { x: number; y: number }): boolean {
		this.placeCamera()
		return this.maths.projectTo(x, y, z, to)
	}

	private boneNode(name: string): number {
		return this.figure ? this.figure.model.rig.names.indexOf(name) : -1
	}

	bonePoint(name: string): { x: number; y: number } | undefined {
		const figure = this.figure
		const node = this.boneNode(name)
		if (!figure || node < 0) return undefined
		this.placeCamera()
		return this.project(this.nodeAt(figure, node, posedWorlds(figure.model.rig, figure.skeleton.pose)))
	}

	boneAt(x: number, y: number): string | undefined {
		const figure = this.figure
		if (!figure) return undefined
		this.placeCamera()
		const posed = posedWorlds(figure.model.rig, figure.skeleton.pose)
		let best: { name: string; d: number } | undefined
		for (const bone of this.bonesOf(figure)) {
			const at = this.project(this.nodeAt(figure, bone.node, posed))
			if (!at) continue
			const d = Math.hypot(at.x - x, at.y - y)
			if (d <= BONE_REACH && (!best || d < best.d)) best = { name: bone.name, d }
		}
		return best?.name
	}

	pickPoint(name: string | undefined): void {
		this.pickedPoint = name
		this.wake()
	}

	// ---- the clips as keys

	clipOf(name: string): KeyedClip | undefined {
		const figure = this.figure
		const clip = figure?.clips.get(name)
		if (!figure || !clip) return undefined
		const tracks: KeyedTrack[] = []
		for (const track of clip.tracks) {
			if (track.path === 2) continue
			const size = track.path === ROTATION ? 4 : 3
			const times = clip.timelines[track.timeline]
			const ease: ClipEase = track.mode === STEP ? 'hold' : track.mode === CUBIC ? 'smooth' : 'linear'
			const stride = track.mode === CUBIC ? size * 3 : size
			const keys = Array.from(times).map((frame, k) => {
				const at = k * stride + (track.mode === CUBIC ? size : 0)
				const value = Array.from(track.values.subarray(at, at + size)).map(tidy)
				if (track.mode !== CUBIC) return { at: tidy(frame / CLIP_FPS), value }
				return {
					at: tidy(frame / CLIP_FPS),
					value,
					inTangent: Array.from(track.values.subarray(at - size, at)).map(tidy),
					outTangent: Array.from(track.values.subarray(at + size, at + size * 2)).map(tidy)
				}
			})
			// (a track keyed once all along is one key: as Babylon's loader reads it)
			tracks.push({ bone: figure.model.rig.names[track.node], path: track.path === ROTATION ? 'rotation' : 'translation', ease, keys: track.constant ? keys.slice(0, 1) : keys })
		}
		return { name, tracks }
	}

	setClip(keyed: KeyedClip): void {
		const figure = this.figure
		if (!figure) return
		const timelines: Float32Array[] = []
		const tracks: Track[] = []
		let end = 0
		for (const track of keyed.tracks) {
			const node = figure.model.rig.names.indexOf(track.bone)
			if (node < 0 || !track.keys.length) continue
			const size = track.path === 'rotation' ? 4 : 3
			const cubic = track.ease === 'smooth'
			const values = new Float32Array(track.keys.length * size * (cubic ? 3 : 1))
			track.keys.forEach((key, k) => {
				if (cubic) {
					values.set((key.inTangent ?? new Array(size).fill(0)).slice(0, size), k * size * 3)
					values.set(key.value.slice(0, size), k * size * 3 + size)
					values.set((key.outTangent ?? new Array(size).fill(0)).slice(0, size), k * size * 3 + size * 2)
				} else values.set(key.value.slice(0, size), k * size)
				end = Math.max(end, key.at)
			})
			timelines.push(new Float32Array(track.keys.map((key) => key.at * CLIP_FPS)))
			const constant = track.keys.length === 1 || track.keys.every((key) => key.value.every((v, i) => Math.abs(v - track.keys[0].value[i]) < KEY_SAME))
			tracks.push({ node, path: track.path === 'rotation' ? ROTATION : TRANSLATION, timeline: timelines.length - 1, values, mode: track.ease === 'hold' ? STEP : cubic ? CUBIC : LINEAR, constant: constant && !cubic })
		}
		const clip: Clip = { name: keyed.name, from: 0, to: Math.max(end * CLIP_FPS, 1), timelines, tracks }
		figure.clips.set(keyed.name, clip)
		if (!figure.clipNames.includes(keyed.name)) {
			figure.clipNames.push(keyed.name)
			this.shownAs?.character.animations.push({ name: keyed.name })
		}
		// its player made again on the new keys, where one was playing it, where it was
		const old = figure.players.get(keyed.name)
		figure.players.delete(keyed.name)
		if (old) {
			const wasPlaying = old.isPlaying
			const wasStarted = old.isStarted
			const frame = old.masterFrame
			old.stop()
			const made = this.player(figure, keyed.name)!
			if (wasStarted) {
				made.start(old.loopAnimation, old.speedRatio)
				made.goToFrame(Math.min(frame, clip.to))
				if (!wasPlaying) made.pause()
			}
			if (this.playing?.player === old) this.playing.player = made
		}
		// (its animator made again with it: the players it holds are the old ones)
		this.actors.delete(figure)
		this.wake()
	}

	poseOf(): ClipPose {
		const pose: ClipPose = {}
		const figure = this.figure
		if (!figure) return pose
		for (const bone of this.bonesOf(figure)) pose[bone.name] = this.poseAt(figure.skeleton.pose, bone.node)
		return pose
	}

	private poseAt(pose: Float32Array, node: number): BonePose {
		const at = node * POSE_FLOATS
		return { rotation: Array.from(pose.subarray(at + 3, at + 7)).map(tidy), translation: Array.from(pose.subarray(at, at + 3)).map(tidy) }
	}

	boneOf(name: string): BonePose | undefined {
		const node = this.boneNode(name)
		return node < 0 ? undefined : this.poseAt(this.figure!.skeleton.pose, node)
	}

	restOf(name: string): BonePose | undefined {
		const node = this.boneNode(name)
		return node < 0 ? undefined : this.poseAt(this.figure!.model.rig.rest, node)
	}

	timeOf(clip: string): number | undefined {
		const player = this.figure?.players.get(clip)
		return player?.isStarted ? player.masterFrame / CLIP_FPS : undefined
	}

	// ---- a bone posed by hand

	poseBone(name: string | undefined, how: 'turn' | 'move' = 'turn'): void {
		this.gizmo = name && this.boneNode(name) >= 0 ? { bone: name, how } : undefined
		this.wake()
	}

	onPosed(listener: (bone: string, pose: BonePose) => void): () => void {
		this.posedListeners.add(listener)
		return () => void this.posedListeners.delete(listener)
	}

	/** Where the gizmo stands: at its bone's joint, as big as a share of the eye's distance */
	private gizmoPlace(): { at: Vec3; size: number } | undefined {
		const figure = this.figure
		const node = this.gizmo ? this.boneNode(this.gizmo.bone) : -1
		if (!figure || node < 0) return undefined
		const at = this.nodeAt(figure, node, posedWorlds(figure.model.rig, figure.skeleton.pose))
		return { at, size: sizeAt({ x: at[0], y: at[1], z: at[2], yaw: 0 }, this.maths.eye) * 0.6 }
	}

	private handleUnder(x: number, y: number): HandleId | undefined {
		const place = this.gizmoPlace()
		if (!place || !this.gizmo) return undefined
		this.maths.rayTo(x, y, this.ray)
		return handleOfRay(this.ray, { x: place.at[0], y: place.at[1], z: place.at[2], yaw: 0 }, this.gizmo.how, true, place.size)
	}

	private dragOf(handle: HandleId, x: number, y: number): number | undefined {
		const place = this.gizmoPlace()
		if (!place) return undefined
		this.maths.rayTo(x, y, this.ray)
		return dragValue(handle, this.ray, { x: place.at[0], y: place.at[1], z: place.at[2], yaw: 0 })
	}

	/** The pose the drag began with, the bone turned about the handle's axis (or moved along it) by how far it has gone */
	private dragGizmo(x: number, y: number): void {
		const figure = this.figure
		const drag = this.gizmo?.drag
		if (!figure || !drag || !this.gizmo) return
		const node = this.boneNode(this.gizmo.bone)
		const value = this.dragOf(drag.handle, x, y)
		if (node < 0 || value === undefined) return
		const axis = drag.handle.slice(-1) as Axis
		const pose = figure.skeleton.pose
		pose.set(drag.pose)
		// the bone's parent's turn in the world (the stage's matrix, the rig's mirror, the joints above): the world's turn
		// into the bone's own frame through it
		const { rig } = figure.model
		const parent = rig.parents[node]
		const posed = posedWorlds(rig, drag.pose)
		const u = figure.unit
		const linear: number[] = []
		for (let col = 0; col < 3; col++) {
			const c = parent >= 0 ? [posed[parent * 16 + col * 4], posed[parent * 16 + col * 4 + 1], posed[parent * 16 + col * 4 + 2]] : [rig.base[col * 4], rig.base[col * 4 + 1], rig.base[col * 4 + 2]]
			for (let row = 0; row < 3; row++) linear.push(u[row] * c[0] + u[4 + row] * c[1] + u[8 + row] * c[2])
		}
		const at = node * POSE_FLOATS
		if (this.gizmo.how === 'turn') {
			const angle = turnBetween(drag.from, value)
			// the parent's turn alone (its columns made of length 1), and the world's turn seen from it
			const p = [0, 1, 2].flatMap((col) => {
				const c = linear.slice(col * 3, col * 3 + 3)
				const length = Math.hypot(c[0], c[1], c[2]) || 1
				return c.map((v) => v / length)
			})
			const pt = [p[0], p[3], p[6], p[1], p[4], p[7], p[2], p[5], p[8]]
			const local = times3(pt, times3(turnMatrix(axis, angle), p))
			const q = quaternionOf(local)
			const turned = timesQuaternion(q, Array.from(drag.pose.subarray(at + 3, at + 7)))
			const length = Math.hypot(...turned) || 1
			for (let k = 0; k < 4; k++) pose[at + 3 + k] = turned[k] / length
		} else {
			const along = value - drag.from
			const way = axisOf(axis)
			const v = [way[0] * along, way[1] * along, way[2] * along]
			// through the parent's linear part undone: its transpose over its scale squared (a turn, a mirror, an even size)
			const s2 = linear[0] * linear[0] + linear[1] * linear[1] + linear[2] * linear[2] || 1
			for (let col = 0; col < 3; col++) pose[at + col] += (linear[col * 3] * v[0] + linear[col * 3 + 1] * v[1] + linear[col * 3 + 2] * v[2]) / s2
		}
		figure.skeleton.changed = true
	}

	private drawGizmo(figure: Stood, ratio: number): void {
		const gizmo = this.gizmo
		const place = gizmo && this.gizmoPlace()
		if (!gizmo || !place) return
		void figure
		const { at, size } = place
		for (const axis of AXES) {
			const lit = gizmo.hover === `${gizmo.how}:${axis}` || gizmo.drag?.handle === `${gizmo.how}:${axis}`
			const colour = lit ? [1, 0.85, 0.2] : AXIS_COLOURS[axis]
			const d = axisOf(axis)
			if (gizmo.how === 'move') {
				this.over.line(at[0] + d[0] * size * 0.2, at[1] + d[1] * size * 0.2, at[2] + d[2] * size * 0.2, at[0] + d[0] * size, at[1] + d[1] * size, at[2] + d[2] * size, 3 * ratio, colour)
				continue
			}
			// a ring across the axis, at its radius
			const [u, v]: [Vec3, Vec3] = axis === 'y' ? [[0, 0, 1], [1, 0, 0]] : axis === 'x' ? [[0, 1, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]
			const r = size * RING
			const points: number[] = []
			for (let k = 0; k < 48; k++) {
				const a = (k / 48) * Math.PI * 2
				const [c, s] = [Math.cos(a) * r, Math.sin(a) * r]
				points.push(at[0] + u[0] * c + v[0] * s, at[1] + u[1] * c + v[1] * s, at[2] + u[2] * c + v[2] * s)
			}
			this.over.path(points, 3 * ratio, colour, 1, true)
		}
	}

	handleAt(): { x: number; y: number; about: { x: number; y: number } } | undefined {
		const gizmo = this.gizmo
		this.placeCamera()
		const place = gizmo && this.gizmoPlace()
		if (!gizmo || !place) return undefined
		const about = this.project(place.at)
		if (!about) return undefined
		const eye = this.eye()
		const look = [place.at[0] - eye[0], place.at[1] - eye[1], place.at[2] - eye[2]]
		const length = Math.hypot(look[0], look[1], look[2]) || 1
		// the ring that faces the camera most, at a point of it across from the camera's up; an arrow's tip
		let best: { axis: Axis; facing: number } | undefined
		for (const axis of AXES) {
			const d = axisOf(axis)
			const facing = Math.abs((d[0] * look[0] + d[1] * look[1] + d[2] * look[2]) / length)
			const score = gizmo.how === 'turn' ? facing : 1 - facing
			if (!best || score > best.facing) best = { axis, facing: score }
		}
		const axis = best!.axis
		const { at, size } = place
		let point: Vec3
		if (gizmo.how === 'move') {
			const d = axisOf(axis)
			point = [at[0] + d[0] * size * 0.8, at[1] + d[1] * size * 0.8, at[2] + d[2] * size * 0.8]
		} else {
			const [u]: Vec3[] = axis === 'y' ? [[1, 0, 0]] : axis === 'x' ? [[0, 1, 0]] : [[1, 0, 0]]
			point = [at[0] + u[0] * size * RING, at[1] + u[1] * size * RING, at[2] + u[2] * size * RING]
		}
		const on = this.project(point)
		return on && { x: on.x, y: on.y, about }
	}

	// ---- clips played

	actor(): InstanceType<typeof LiteAnimator> | undefined {
		const figure = this.figure
		if (!figure) return undefined
		let actor = this.actors.get(figure)
		if (!actor) {
			actor = new LiteAnimator(figure.def, {
				names: figure.clipNames,
				make: (name) => this.player(figure, name),
				bones: figure.model.bones,
				mask: (kept) => maskOf(figure.model.rig, kept)
			})
			this.actors.set(figure, actor)
		}
		this.wake()
		return actor
	}

	play(clip: string | undefined, speed = 1, groundSpeed = 0, range?: { from: number; to: number }): void {
		const figure = this.figure
		this.stopAll(figure)
		const player = figure && clip ? this.player(figure, clip) : undefined
		this.playing = player && { player, groundSpeed }
		if (player && range) player.start(true, speed, range.from * CLIP_FPS, range.to * CLIP_FPS)
		else player?.start(true, speed)
		this.wake()
	}

	playOnce(clip: string | undefined): number {
		const figure = this.figure
		this.stopAll(figure)
		this.playing = undefined
		const player = figure && clip ? this.player(figure, clip) : undefined
		if (!player) return 0
		player.start(false, 1)
		this.holdFor(this.length(clip!))
		return this.length(clip!)
	}

	/** Drawn every frame for a while: what plays once is seen to its end */
	private holdFor(seconds: number): void {
		const release = this.hold()
		setTimeout(release, Math.max(0, seconds) * 1000 + 200)
	}

	scrub(clip: string, at: number): void {
		const figure = this.figure
		this.stopAll(figure)
		const player = figure ? this.player(figure, clip) : undefined
		if (!player) return
		this.playing = undefined
		player.start(false, 1)
		player.goToFrame(player.from + (player.to - player.from) * at)
		player.pause()
		this.wake()
	}

	length(clip: string): number {
		const found = this.figure?.clips.get(clip)
		return found ? (found.to - found.from) / CLIP_FPS : 0
	}

	// ---- what stands with it, and how it is seen

	async setReference(model: ModelDef | undefined, at = -2.2): Promise<void> {
		this.unstand(this.reference)
		this.reference = undefined
		if (!model) return this.wake()
		const stood = await this.stand(model, at)
		this.unstand(this.reference)
		this.reference = stood
		const idle = stood.clipNames.find((name) => /idle/i.test(name)) ?? stood.clipNames[0]
		if (idle) this.player(stood, idle)?.start(true)
		this.wake()
	}

	async setRow(models: readonly ModelDef[] | undefined): Promise<void> {
		for (const stood of this.row) this.unstand(stood)
		this.row = []
		const asked = ++this.rowAsked
		if (models?.length) {
			const shown = await Promise.all(models.map((model) => this.stand(model, 0)))
			if (asked !== this.rowAsked || this.disposed) {
				for (const stood of shown) this.unstand(stood)
				return
			}
			this.row = shown
			const widthOf = (stood: Stood) => {
				const box = this.boxOf([stood])
				return box ? box.max[0] - box.min[0] : 0
			}
			const step = Math.max(this.width, ...shown.map(widthOf)) * 1.25
			shown.forEach((stood, i) => (stood.node.position.x = step * (i + 1)))
		}
		this.frame()
		if (this.row.length) {
			this.orbit.alpha = STAGE_FRONT
			this.orbit.beta = 1.3
		}
	}

	/** The box of models as they stand: their files' boxes at rest, each under its matrix */
	private boxOf(stood: Stood[]): { min: Vec3; max: Vec3 } | undefined {
		if (!stood.length) return undefined
		const min: Vec3 = [Infinity, Infinity, Infinity]
		const max: Vec3 = [-Infinity, -Infinity, -Infinity]
		for (const each of stood) {
			this.write(each)
			const box = modelBounds(each.model.min, each.model.max, each.unit)
			for (let a = 0; a < 3; a++) {
				min[a] = Math.min(min[a], box.min[a])
				max[a] = Math.max(max[a], box.max[a])
			}
		}
		return { min, max }
	}

	get width(): number {
		const box = this.figure && this.boxOf([this.figure])
		return box ? box.max[0] - box.min[0] : 2
	}

	get height(): number {
		const box = this.figure && this.boxOf([this.figure])
		return box ? box.max[1] - box.min[1] : 2
	}

	/** Puts the camera where it sees all of the model, and the row beside it */
	frame(): void {
		const box = this.boxOf([...(this.figure ? [this.figure] : []), ...this.row])
		if (!box) return
		const { min, max } = box
		const radius = Math.max(0.2, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2)
		this.orbit.target.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2)
		this.orbit.lower = radius * 0.2
		this.orbit.upper = radius * 20
		this.orbit.radius = radius * 2.6
		this.orbit.near = radius * 0.01
		this.wake()
	}

	seeFrom(distance: number): void {
		this.orbit.upper = Math.max(this.orbit.upper, distance)
		this.orbit.radius = distance
		this.wake()
	}

	setBar(height: number): void {
		this.barHeight = height
		this.wake()
	}

	setFloor(shown: boolean): void {
		this.floorShown = shown
		this.floor.touch(shown ? 1 : 0)
		this.wake()
	}

	setGuides(shown: boolean): void {
		this.guides = shown
		this.wake()
	}

	setNight(night: boolean): void {
		this.night = night
		this.setDaylight()
		this.wake()
	}

	setLights(defs: readonly ModelLightDef[] = []): void {
		this.modelLights = defs
		if (defs.length) this.host.notYet('the model’s own lights lit on its stage (their marks are drawn)')
		this.wake()
	}

	setGlow(_glow: ModelDef['glow']): void {
		if (this.figure?.model.glowing.length) this.host.notYet('a model’s glow on its stage')
	}

	setLamp(intensity: number): void {
		if (intensity > 0) this.host.notYet('a lamp at the camera on the model stage')
	}

	pickLight(index: number | undefined): void {
		this.pickedLight = index
		this.wake()
	}

	onPick(listener: (name: string | undefined, held: PickHeld) => void): () => void {
		this.pickListeners.add(listener)
		return () => void this.pickListeners.delete(listener)
	}

	drawWithMaterialsOf(_src: string, _from: string): void {
		this.host.notYet('a level of a model drawn with its full model’s materials on its stage')
	}

	outline(names: string[], _isolate?: boolean): void {
		if (names.length) this.host.notYet('the parts of a model lit as picked on its stage')
	}

	setLook(look: Partial<StageLook>): { label: string; color: string; meshes: string[] }[] {
		this.look = { ...this.look, ...look }
		this.applyLook()
		return []
	}

	colours(): { label: string; color: string; meshes: string[] }[] {
		return []
	}

	private applyLook(): void {
		const { fill, colour, normals } = this.look
		if (fill !== 'solid' || colour !== 'as made' || normals) this.host.notYet('a model looked into on its stage (its edges, vertices, UVs, colours by material or part, normals)')
		this.wake()
	}

	async drawn(model: ModelDef): Promise<DrawnCost> {
		const loaded = await this.models.load(model)
		const scale = model.scale ?? 1
		const pieces = loaded.pieces.length
		return {
			unit: { meshes: pieces, draws: pieces, triangles: loaded.triangles },
			scenery: { draws: pieces, triangles: loaded.triangles },
			size: [0, 1, 2].map((a) => (loaded.max[a] - loaded.min[a]) * scale) as [number, number, number]
		}
	}

	texture(_src: string): { url: string; width: number; height: number } | undefined {
		this.host.notYet('the picture a model is painted with, read on its stage')
		return undefined
	}

	async copyOf(_model: ModelDef): Promise<never> {
		this.host.notYet('a copy of a model beside the one on its stage (a look’s preview)')
		throw new Error('A copy of a model on the model stage is not on the lite path yet')
	}

	solid(): undefined {
		this.host.notYet('a model drawn as one mesh on its stage (a building that comes down)')
		return undefined
	}

	pieces(): Promise<undefined> {
		this.host.notYet('what breaks into pieces on the model stage')
		return Promise.resolve(undefined)
	}

	piecesIfAny(): Promise<undefined> {
		return Promise.resolve(undefined)
	}

	// ---- the effects

	private makeEffects(): Promise<FxView | undefined> {
		this.fxMaking ??= FxView.create(this.renderer, {
			groundAt: () => 0,
			url: (path) => this.assets.textureUrl(path),
			light: () => (this.night ? 0 : 1),
			amount: () => this.fxAmount,
			decals: () => 1,
			entity: (id) => {
				const node = id === STAGE_FIGURE ? this.figure?.node : undefined
				return node && { x: node.position.x, y: node.position.y, z: node.position.z, visible: true }
			},
			marks: (id) => (id === STAGE_FIGURE && this.figure ? this.actors.get(this.figure)?.pendingMarks() : undefined),
			point: (id, name) => {
				const at = id === STAGE_FIGURE && this.figure ? this.pointAt(this.figure, name) : undefined
				return at && { x: at[0], y: at[1], z: at[2] }
			},
			sound: (name, _at, volume) => this.sound?.(name, volume),
			refused: (message) => this.host.notYet(`an effect’s part on the model stage: ${message}`)
		}, { view: this.view }).then(
			(fx) => {
				if (this.disposed) return undefined
				this.fx = fx
				// what is played is drawn: the loop wakes
				const play = fx.play.bind(fx)
				fx.play = ((effect: Parameters<FxView['play']>[0], options: Parameters<FxView['play']>[1]) => {
					this.wake()
					return play(effect, options)
				}) as FxView['play']
				this.wake()
				return fx
			},
			(error: unknown) => {
				clientLog.error('editor', 'the model stage’s effects could not be made', { error: String(error) })
				return undefined
			}
		)
		return this.fxMaking
	}

	effects(): FxView {
		if (this.fx) return this.fx
		void this.makeEffects()
		this.host.notYet('the effects of a model stage asked for before they were made')
		return quietEffects as never
	}

	/** The effects, once made: a panel that plays them waits for them */
	effectsReady(): Promise<FxView | undefined> {
		return this.makeEffects()
	}

	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		if (this.looping) this.host.loop.stop(this.tick)
		this.looping = false
		this.resizing?.disconnect()
		for (const off of this.unlisten) off()
		this.frameListeners.clear()
		this.fx?.dispose()
		for (const stood of this.all()) this.unstand(stood)
		this.lines.dispose()
		this.over.dispose()
		this.floor.dispose()
		this.floorGeometry.dispose()
		this.models.dispose()
		this.view.dispose()
	}
}

/** Effects that play nothing, for a stage whose own are not made yet */
const quietEffects = {
	defs: {},
	play: () => ({ alive: false, end() {}, move() {}, done: Promise.resolve() }),
	list: () => [],
	stats: () => ({ effects: 0, particles: 0, systems: 0, lights: 0, decals: 0 }),
	update() {},
	define() {},
	dispose() {}
}

/** Whether a ray passes through a box */
function hitsBox(ray: PickRay, min: Vec3, max: Vec3): boolean {
	let near = -Infinity
	let far = Infinity
	const o = [ray.origin.x, ray.origin.y, ray.origin.z]
	const d = [ray.direction.x, ray.direction.y, ray.direction.z]
	for (let a = 0; a < 3; a++) {
		if (Math.abs(d[a]) < 1e-9) {
			if (o[a] < min[a] || o[a] > max[a]) return false
			continue
		}
		const t1 = (min[a] - o[a]) / d[a]
		const t2 = (max[a] - o[a]) / d[a]
		near = Math.max(near, Math.min(t1, t2))
		far = Math.min(far, Math.max(t1, t2))
	}
	return far >= Math.max(near, 0)
}

/**
 * A model stage on a panel's canvas: a side view of the editor's renderer drawn onto it, and the stage on it. The
 * poses' rows are the stage's own
 */
export async function createLiteModelStage(host: ModelStageHost, canvas: HTMLCanvasElement, assets: Assets, options: LiteStageOptions = {}): Promise<LiteModelStage> {
	const ratio = Math.min(window.devicePixelRatio || 1, 2)
	const width = Math.max(1, Math.round((canvas.clientWidth || 300) * ratio))
	const height = Math.max(1, Math.round((canvas.clientHeight || 200) * ratio))
	const view = await host.renderer.view({ name: 'model stage', canvas, width, height, clear: DAY_CLEAR })
	const poses = new PoseRows(host.renderer, JOINTS, ROWS)
	return new LiteModelStage(host, view, canvas, assets, options, poses)
}
