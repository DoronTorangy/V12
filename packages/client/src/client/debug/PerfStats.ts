import type { BudgetSample } from '../frameBudget'
import type { SceneryStats } from '#client/client/DoodadView'
import type { DetailStats } from '#client/client/WorldDetail'
import { type FirstSeenSample } from './FirstSeen'
import { type Hitch, type PhaseSample } from './PhaseTimes'

/**
 * What the stats window shows. Times are in milliseconds, averaged over the last second
 *
 * @beta
 */
export interface PerfSample {
	/** Which renderer is in use, `webgpu` or `webgl` */
	renderer: string
	/** The graphics card's name as the browser reports it, or empty where it does not */
	gpu: string
	/** Frames drawn per second over the last second */
	fps: number
	/** From the start of one frame to the start of the next: what 240 fps has 4.17 ms for */
	frameTime: number
	/** Of that, what the CPU spends: the game's own work and the renderer's */
	cpuTime: number
	/**
	 * A tick of a simulation run in a worker of this page (S54), evened out, and the longest of late: not part of the
	 * frame's time, as it is not on its thread. Undefined for a game played in the page's thread, or elsewhere
	 */
	workerTick?: number
	/** The longest tick of the worker's simulation of late, in milliseconds; undefined when `workerTick` is */
	workerTickMax?: number
	/** Running the simulation, and the client following it */
	simulationTime: number
	/** The client following the simulation, in milliseconds a frame */
	clientTime: number
	/** The renderer's part of the frame after the game's phases, all of it (`drawing` by its parts) */
	sceneTime: number
	/**
	 * What the GPU takes for a frame: the time it had a pass of the frame in hand, from the first pass's start to the
	 * last pass's end less any gap between them (WebGPU, from the card's own stamps on every pass). Undefined where the
	 * browser does not tell
	 */
	gpuTime?: number
	/**
	 * How the GPU's time in a frame is spent, the longest part first: each run of passes the card had in hand at
	 * once, named for the longest pass in it (the view, a shadow map, a pass of the picture, a target of the scene's),
	 * and how long the run took. A card that works on several passes at once (Apple's) takes the view and the
	 * picture's passes together: one run, `main`. These add up to `gpuTime`. Where the browser stamps passes
	 * (WebGPU), else none
	 */
	gpuPasses?: { name: string; ms: number }[]
	/** The frames of the last second slower than 20 ms, and the slowest: what hitches, which an average hides */
	slowFrames: number
	/** The longest frame of the last second, in milliseconds */
	slowestFrame: number
	/** Draw calls made in a frame */
	drawCalls: number
	/** Copies in view the renderer draws */
	activeMeshes: number
	/** Meshes in the scene */
	meshes: number
	/** Vertices in the scene */
	vertices: number
	/** Triangles drawn in a frame */
	activeTriangles: number
	/** Textures the engine holds */
	textures: number
	/** Materials in the scene */
	materials: number
	/** Particles alive */
	particles: number
	/** Clips playing (animation groups), and what they move: one animation for every bone or node a clip moves */
	clips: number
	/** Animations the clips move: one for every bone or node a clip moves */
	animations: number
	/** JavaScript memory, in megabytes. Undefined outside Chromium */
	heapUsed?: number
	/** The most JavaScript memory the browser allows, in megabytes; undefined outside Chromium */
	heapLimit?: number
	/** Entities the client holds, drawn or not */
	entities: number
	/**
	 * Each phase of the frame by name, a frame, over the last second (`CLIENT_PHASES`; the editor's own), a phase followed
	 * by its parts (the world's fog, the overlay's plates and minimap, the scenery, the detail): the CPU's side of
	 * `clientTime`, named. Measured while `enabled`
	 */
	phases: PhaseSample[]
	/**
	 * What the renderer's frame takes on the processor after the game's phases, by part, a frame over the last second
	 * (`FrameStats.cpu`: the side views, culling the main view, the picture's passes, the cascades, the uniforms, the
	 * uploads, encoding and submitting the frame). They add up to `sceneTime`; none where the renderer does not time them
	 */
	drawing?: PhaseSample[]
	/** The latest frames over 33 ms (at most 20), each with the phase that took most of it: what an average hides */
	hitches: Hitch[]
	/** How the scenery is drawn: merged by chunks, as copies, on its own (`DoodadView.stats`). None where there is none */
	scenery?: SceneryStats
	/** How many things are drawn at which level of detail (`WorldDetail.stats`). None where nothing is drawn by levels */
	detail?: DetailStats
	/** What the work done in pieces took of the frame's budget, each work and all together (`FrameBudget.sample`) */
	budget?: BudgetSample
	/**
	 * The first-seen report (`FirstSeen`): the latest frames over its budget, each with the shaders compiled and the
	 * models built in it, and how many were made so far, by a warm-up or as they were first drawn
	 */
	firstSeen?: FirstSeenSample
}
