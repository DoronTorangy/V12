/**
 * The land that dies: a field over the map's cells (the renderer's `witherField`) of how dead each is, which every kind
 * of the view reads through the frame's library. What is dead is drained of its colour (`witherDrain`), a low mist creeps
 * over it and over it alone (in `worldMist`), and the kinds that draw what grows let it die: the ground turns to dead
 * ground in veins ahead of the rest, leaves turn and fall away, grass and bushes shrivel (each in its own shader, by
 * `witherAt`). A world without `wither` pays one comparison a pixel.
 *
 * The field is a byte a cell and read between cells; what looks uneven of its front (the veins, the ragged edge, the
 * wisps) is noise of the shader's over it, so a field a cell apart does not show its cells.
 */
import type { Vec3 } from './math'

/** The floats the withering takes in the world's block of uniforms */
export const WITHER_FLOATS = 8 * 4

/** How many places along a line of sight the mist over dead land is read at */
const MIST_STEPS = 5

/** The longest part of a line of sight its mist is read over, in cells: farther than that it is thick enough */
const MIST_REACH = 26

/**
 * The land that dies: how what the renderer's `witherField` calls dead is drawn. Colours are in the picture's space,
 * `drain` and `leaf` in that of the light (gamma)
 *
 * @beta
 */
export interface WitherState {
	/** The seconds it has gone on, for what moves of it: kept by who owns it, each frame */
	time: number
	/** The heights the field's third byte lies between: the lowest ground and the highest */
	heights: readonly [number, number]
	/** The light left on what is dead (each colour's share), and how much of its own colour is gone, 0 to 1 */
	drain: { light: Vec3; much: number }
	/** The colour leaves and grass turn before they fall */
	leaf: Vec3
	/** How much of that the whole picture has, living things too, 0 to 1: as the eye comes over dead land */
	mood?: number
	/** What glows in the veins of its front while it is fed: its colour, and how strongly (0: nothing) */
	edge: { colour: Vec3; much: number }
	/** The mist that lies on dead land alone: how high over the ground, how much of what is behind a cell of it is hidden,
	 * the cells a wisp of it is long, how far its wisps drifted */
	mist?: { height: number; density: number; colour: Vec3; wisp: number; drift: readonly [number, number] }
	/** The layers of the ground's pictures dead ground and the ash of a scar are drawn from: the ground keeps its own where left out */
	ground?: { dead: number; scar: number }
}

/** Writes the withering into the world's floats from `at` on, in the order of the shaders' `Wither` */
export function writeWither(wither: WitherState | undefined, data: Float32Array, at: number): void {
	if (!wither) {
		data[at] = 0
		return
	}
	const { mist, heights, drain, leaf, edge, ground } = wither
	data.set([1, wither.time, heights[0], Math.max(heights[1] - heights[0], 0.01)], at)
	if (mist) {
		data.set(
			[Math.max(mist.height, 0.01), -Math.log(1 - Math.min(Math.max(mist.density, 0), 0.99)), Math.max(mist.wisp, 0.1), wither.mood ?? 0],
			at + 4
		)
		data.set([mist.colour[0], mist.colour[1], mist.colour[2], 1], at + 8)
		data.set([mist.drift[0], mist.drift[1], 0, 0], at + 12)
	} else data.set([0, 0, 1, wither.mood ?? 0], at + 4)
	data.set([drain.light[0], drain.light[1], drain.light[2], drain.much], at + 16)
	data.set([leaf[0], leaf[1], leaf[2], 1], at + 20)
	data.set([edge.colour[0], edge.colour[1], edge.colour[2], edge.much], at + 24)
	data.set([ground?.dead ?? -1, ground?.scar ?? -1, 0, 0], at + 28)
}

/** The frame's part of it: what every kind of the view may call, after the mist's noise in the library */
export const WITHER_WGSL = /* wgsl */ `
// The land that dies over a place of the map: how dead (r), how much of it is fed still (g), its ground's height (b)
fn witherAt(place: vec2f) -> vec4f {
	if (world.wither.on.x < 0.5) { return vec4f(0.0); }
	return textureSampleLevel(witherField, mapSampler, place / world.fog.xy, 0.0);
}
// A colour with the life gone out of it: as grey as the land there is dead, in the light left on it
fn witherDrain(colour: vec3f, dead: f32) -> vec3f {
	let share = smoothstep(0.1, 0.95, dead);
	let grey = vec3f(dot(colour, vec3f(0.3, 0.59, 0.11)));
	return mix(colour, mix(colour, grey, world.wither.drain.a) * world.wither.drain.rgb, share);
}
// The whole picture where the eye is over dead land: some of its light and colour gone, what stands on it too
fn witherMood(colour: vec3f) -> vec3f {
	let mood = world.wither.on.x * world.wither.mist.w;
	if (mood <= 0.0) { return colour; }
	let grey = vec3f(dot(colour, vec3f(0.3, 0.59, 0.11)));
	return mix(colour, mix(colour, grey, world.wither.drain.a) * mix(vec3f(1.0), world.wither.drain.rgb, 0.7), mood);
}
// How much of the mist over dead land the line from the eye to a point passes through: read back from the point for as
// long as the line is under the mist's top, thick at the ground, in wisps that slide over each other
fn witherMistDepth(at: vec3f, dir: vec3f, len: f32) -> f32 {
	let high = world.wither.mist.x;
	if (high <= 0.0) { return 0.0; }
	let under = world.wither.on.z + textureSampleLevel(witherField, mapSampler, at.xz / world.fog.xy, 0.0).b * world.wither.on.w;
	var reach = min(len, ${MIST_REACH.toFixed(1)});
	if (dir.y < -0.001) { reach = min(reach, max(under + high - at.y, 0.0) / -dir.y); }
	if (reach <= 0.0) { return 0.0; }
	let step = reach / ${MIST_STEPS.toFixed(1)};
	var sum = 0.0;
	for (var i = 0; i < ${MIST_STEPS}; i++) {
		let p = at - dir * (step * (f32(i) + 0.5));
		let field = textureSampleLevel(witherField, mapSampler, p.xz / world.fog.xy, 0.0);
		if (field.r <= 0.02) { continue; }
		let up = (p.y - world.wither.on.z - field.b * world.wither.on.w) / high;
		let thin = clamp(1.0 - up, 0.0, 1.0);
		if (thin <= 0.0) { continue; }
		let wisp = p.xz / world.wither.mist.z;
		let curl = mistNoise(wisp - world.wither.drift.xy / world.wither.mist.z) * 0.6 + mistNoise(wisp * 2.1 + world.wither.drift.yx / world.wither.mist.z + 11.0) * 0.4;
		sum += field.r * field.r * (0.35 + 0.65 * field.g) * thin * thin * smoothstep(0.22, 0.85, curl);
	}
	return sum * step * world.wither.mist.y * 2.0;
}
`
