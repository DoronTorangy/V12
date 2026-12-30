/**
 * What the map's wind moves of the scenery: a tree's leaves, a hanging net, a banner's cloth. A material of a model asks
 * for it in its file (`extras.sway` of a glTF material: `ModelSway`), and nothing else is touched: a material that does
 * not ask is drawn by the shader it always was.
 *
 * - The wind is the scene's (`SceneWind`: its strength, its way, its waves rolling over the field, its local gusts), read
 *   at the thing's foot with the noise the grass reads (`WIND_NOISE`), so a wave that lies the grass down bends the tree
 *   it reaches. No wind, and nothing moves.
 * - How far a point goes is in the vertex (`swayWeights`: metres, by its height in its model), so every level of detail
 *   bends alike, and so does what is merged into a chunk; there each vertex carries its thing's foot too. The foot of a
 *   thing gives it its own time (`seed`): no two sway together.
 * - A thing's shadow stands still: the sun's cascades keep what stands still from one frame to the next, and a swaying
 *   shadow would have them drawn every frame. Light and shadow are read where the point is at rest, so that no shadow
 *   creeps over leaves that move under it.
 */
import { GUST_SLOTS, type SceneWind, WAVE_SPACING } from '#client/client/wind'
import { WIND_NOISE } from '#client/client/foliageWind'

/** How a material sways, as its file says: `much` metres at `to`'s height in a strong wind, nothing at `from`'s */
export interface ModelSway {
	readonly much: number
	/** The height it holds still at, in its model's units: over `to` for what hangs */
	readonly from: number
	readonly to: number
}

/** Floats a vertex of a swaying piece carries: how far it goes, and its thing's foot (x, z) from where its copy stands */
export const SWAY_FLOATS = 3
/** How much farther than `much` a gust on top of a gale may push a point: what a copy is culled by */
export const SWAY_REACH = 2

/** Floats of the wind's block of uniforms: the waves; the time swayed, how many gusts blow; two vec4 a gust */
export const SWAY_WIND_FLOATS = 8 + GUST_SLOTS * 8

/** The sway a file's material asks for (its `extras`), where what it says is whole */
export function swayOf(extras: unknown): ModelSway | undefined {
	const said = (extras as { sway?: Partial<ModelSway> } | undefined)?.sway
	if (!said) return undefined
	const { much, from, to } = said
	if (!Number.isFinite(much) || !Number.isFinite(from) || !Number.isFinite(to) || !(much! > 0) || from === to) return undefined
	return { much: much!, from: from!, to: to! }
}

/** What each vertex of a piece carries to sway: more towards `to`, the stem of it hardly */
export function swayWeights(positions: Float32Array, sway: ModelSway): Float32Array {
	const out = new Float32Array((positions.length / 3) * SWAY_FLOATS)
	for (let i = 0; i < positions.length / 3; i++) {
		const up = Math.min(1, Math.max(0, (positions[i * 3 + 1] - sway.from) / (sway.to - sway.from)))
		out[i * SWAY_FLOATS] = sway.much * up * Math.sqrt(up)
	}
	return out
}

/** The time swayed is kept below this: a whole number of turns of every sine that reads it (tenths of its rate) */
const TIME_WRAP = Math.PI * 20

/** A frame of the wind written for the shader: its waves as they are, the sway on by `dt` seconds, faster in more wind */
export function writeSwayWind(out: Float32Array, wind: SceneWind, dt: number): void {
	const strength = wind.now.blowing ? wind.now.strength : 0
	out[0] = wind.waves[0]
	out[1] = wind.waves[1]
	out[2] = wind.waves[2]
	out[3] = strength
	out[4] = (out[4] + dt * (0.6 + 1.4 * strength)) % TIME_WRAP
	let blowing = 0
	for (let i = 0; i < GUST_SLOTS; i++) if (wind.gusts[i * 8 + 3] > 0) blowing = i + 1
	out[5] = blowing
	out.set(wind.gusts, 8)
}

/** Where the wind is bound, after what a scenery material binds already */
export const SWAY_WIND_AT = 5

/** The wind's block and `swayed`: where a point is now, of one at rest at `at` whose thing's foot is at `foot` */
export const SWAY_WGSL = /* wgsl */ `
struct SwayWind {
	// how far the waves have rolled, their way (x, z), the wind's strength
	waves: vec4f,
	// the time swayed, how many of the gusts to look at
	time: vec4f,
	gusts: array<vec4f, ${GUST_SLOTS * 2}>,
}
@group(1) @binding(${SWAY_WIND_AT}) var<uniform> swayWind: SwayWind;
${WIND_NOISE}
fn swayed(at: vec3f, foot: vec2f, reach: f32) -> vec3f {
	let strength = min(swayWind.waves.w, 1.5);
	if (reach <= 0.0 || (strength <= 0.0 && swayWind.time.y < 0.5)) { return at; }
	let way = swayWind.waves.yz;
	let across = vec2f(-way.y, way.x);
	let seed = fract(sin(dot(foot, vec2f(12.9898, 78.233))) * 43758.5453) * 6.2831853;
	// the wave over the field, where the grass has it
	let along = dot(foot, way) * ${1 / WAVE_SPACING} - swayWind.waves.x;
	let beside = dot(foot, across) * ${0.4 / WAVE_SPACING};
	let wave = foliageNoise(vec2f(along, beside)) * 0.65 + foliageNoise(vec2f(along * 2.0 - swayWind.waves.x * 0.5, beside * 2.0 + 7.0)) * 0.35;
	let band = smoothstep(0.6 - 0.22 * min(strength, 1.0), 0.92 - 0.12 * min(strength, 1.0), wave);
	// it leans downwind and swings about that, slower than the grass
	let time = swayWind.time.x;
	let swing = sin(time * 1.4 + seed) * 0.7 + sin(time * 3.1 + seed * 2.0) * 0.3;
	var push = way * strength * (0.3 + 0.3 * swing + 0.45 * band) + across * strength * 0.2 * sin(time * 1.1 + seed * 3.0);
	for (var i = 0u; i < u32(swayWind.time.y); i++) {
		let gust = swayWind.gusts[i * 2u];
		let to = swayWind.gusts[i * 2u + 1u];
		if (gust.w <= 0.0) { continue; }
		let d = foot - gust.xy;
		let r = length(d);
		if (to.w < 0.5) {
			let f = max(0.0, 1.0 - abs(r - gust.z) / max(to.z, 0.001));
			push += d / max(r, 0.001) * f * f * (3.0 - 2.0 * f) * gust.w;
		} else {
			push += to.xy * (1.0 - smoothstep(gust.z * 0.45, gust.z, r)) * gust.w;
		}
	}
	let far = length(push);
	push *= min(1.0, ${SWAY_REACH.toFixed(1)} / max(far, 0.001));
	// its leaves shiver, each by its place
	let shiver = sin(time * 9.0 + seed + dot(at, vec3f(3.1, 2.7, 2.3))) * 0.14 * smoothstep(0.15, 0.9, strength) * (0.5 + band);
	let moved = (push + across * shiver) * reach;
	return at + vec3f(moved.x, -0.3 * length(push) * reach, moved.y);
}
`
