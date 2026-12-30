/**
 * How grass and bushes move in the wind (`FoliageWind`), as the shaders draw it: what a frame hands them of the wind
 * (`windFrame`), what each style says of it in the style table's wind row (`writeWindRow`), the uniforms (`bindWind`)
 * and the code of the two pieces of the vertex shader it is (`wind`, `gust`), in both shading languages.
 *
 * - Waves: bands of bend rolling downwind over a field, a value noise of two octaves in world space scrolled along the
 *   wind (`SceneWind.waves`, one for the scene, so that every layer's waves line up), wider and faster as the wind gets
 *   up; the blades in a band lie over and their tips are lighter (`sheen`), which is what shows the wind from above. A
 *   copy's wave is read at its foot, so a tuft bends as one
 * - The sway of before stays on top, as it was; in still air it is all there is, as it always was
 * - Each style its own way (`FoliageWind`): how much it sways, how stiff it is, how much it joins the waves, how its
 *   tips shiver in a strong wind (`flutter`), how far it leans downwind, how fast it sways
 * - Local gusts (`SceneWind.gust`, `client.gust`, the rules' `gust`): a ring blowing outwards as it spreads, or a push
 *   one way, a few at once, in uniforms
 */
import type { FoliageWind } from './foliageLook'

/** A table of the styles' rows, as the wind's row is written into it (the renderer's foliage's) */
export interface FoliageStyleTable {
	set(style: number, row: number, column: number, value: number): void
}
import { GUST_SLOTS, type SceneWind, WAVE_SPACING, type WindNow } from './wind'

/** What a style says of the wind when it says nothing: `FoliageWind`'s defaults */
const STIFFNESS = 0.4

const WAVES = 1

const FLUTTER = 0.3

const LEAN = 1

const SPEED = 1

const SHEEN = 0.3

/** How long the way the grass sways takes to turn to the wind's, in seconds */
const TURN = 0.5

/** A float as a shader writes it: always with its point */
const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : `${value}`)

const range = (count: number) => Array.from({ length: count }, (_, i) => i)

const nibble = (value: number, step: number) => Math.max(0, Math.min(15, Math.round(value / step)))

/**
 * A style's row of the wind in the style table (row 0), four bytes: red how much it sways (`SWAY_STEP` a step, as it
 * was), and two halves of a byte each for the rest: green its stiffness (fifteenths) and how much it joins the waves
 * (tenths, to 1.5), blue its flutter and lean (tenths, to 1.5), alpha how fast it sways (fifths, to 3) and its sheen
 * (tenths, to 1)
 *
 * @internal
 */
export function writeWindRow(table: FoliageStyleTable, style: number, wind: FoliageWind | undefined, swayStep: number): void {
	table.set(style, 0, 0, (wind?.sway ?? 1) * swayStep)
	const stiffness = Math.min(Math.max(wind?.stiffness ?? STIFFNESS, 0), 1)
	table.set(style, 0, 1, nibble(stiffness, 1 / 15) * 16 + nibble(wind?.waves ?? WAVES, 0.1))
	table.set(style, 0, 2, nibble(wind?.flutter ?? FLUTTER, 0.1) * 16 + nibble(wind?.lean ?? LEAN, 0.1))
	table.set(style, 0, 3, nibble(wind?.speed ?? SPEED, 0.2) * 16 + Math.min(10, nibble(wind?.sheen ?? SHEEN, 0.1)))
}

/**
 * What the wind piece of the shaders is handed a frame, a layer's (`FoliageFrame`'s parts of it)
 *
 * @internal
 */
export interface WindFrameState {
	/** How far the sway has gone, how much the wind moves it now, the way it sways (x, z) */
	readonly wind: Float32Array
	/** How far the blades lean downwind besides swaying */
	lean: number
	/** How much a model sways, of the wind's */
	sway: number
	/** The waves: how far they have rolled, their way (x, z), the wind's strength (0 in still air) */
	readonly waves: Float32Array
	/** A model's stiffness, waves, flutter and lean: the grass reads its style's from the style table */
	readonly modelWind: Float32Array
	/** The local gusts blowing (`SceneWind.gusts`) */
	gusts: Float32Array
	/** Whether the way it sways was set yet: turned to the wind's from then on */
	steadied: boolean
}

/**
 * A frame of the wind for a layer's shaders: the sway of before (in still air as it always was, with a wind as fast and
 * as far as it is strong, and never less than in still air, so that a wind that gets up from none, `over`, shows no
 * step), the way it sways turned to the wind's over half a second; the scene's waves and gusts; a model's look of the
 * wind
 *
 * @internal
 */
export function windFrame(
	state: WindFrameState,
	wind: WindNow,
	scene: SceneWind | undefined,
	look: { readonly wind?: FoliageWind; readonly sway?: number },
	dt: number,
	model: boolean
): void {
	const strength = wind.blowing ? wind.strength : 0
	const of = look.wind
	state.wind[0] += dt * Math.max(1, 0.6 + strength * 1.4) * (model ? (of?.speed ?? SPEED) : 1)
	state.wind[1] = Math.max(1, 0.25 + 1.9 * strength)
	if (!state.steadied) {
		state.wind[2] = wind.x
		state.wind[3] = wind.z
		state.steadied = true
	} else {
		const t = 1 - Math.exp(-dt / TURN)
		const x = state.wind[2] + (wind.x - state.wind[2]) * t
		const z = state.wind[3] + (wind.z - state.wind[3]) * t
		const length = Math.sqrt(x * x + z * z) || 1
		state.wind[2] = x / length
		state.wind[3] = z / length
	}
	state.lean = Math.min(strength, 1) * 0.9
	state.sway = of?.sway ?? look.sway ?? 1
	const { waves } = state
	if (scene) {
		waves[0] = scene.waves[0]
		waves[1] = scene.waves[1]
		waves[2] = scene.waves[2]
		waves[3] = strength
		state.gusts = scene.gusts
	} else waves[3] = 0
	const modelWind = state.modelWind
	modelWind[0] = Math.min(Math.max(of?.stiffness ?? STIFFNESS, 0), 1)
	modelWind[1] = of?.waves ?? WAVES
	modelWind[2] = of?.flutter ?? FLUTTER
	modelWind[3] = of?.lean ?? LEAN
}

const GUST_NAMES = range(GUST_SLOTS).map((i) => `foliageGust${i}`)

const GUST_WAY_NAMES = range(GUST_SLOTS).map((i) => `foliageGustWay${i}`)

/**
 * The uniforms of the wind besides the sway of before (`foliageWind`, `foliageLean`): the waves, a model's look of the
 * wind, the gusts' slots, two vec4 each (`foliageGust<i>`: x, z, reach, push; `foliageGustWay<i>`: way x, z, a ring's
 * width, 0 for a ring or 1 for a push one way)
 *
 * @internal
 */
export const WIND_UNIFORMS = ['foliageWaves', 'foliageModelWind', ...GUST_NAMES, ...GUST_WAY_NAMES]

/**
 * [GR19: slots in use] Each slot's code within the last's: the first gone through where `count` is over 0, the second
 * over 1, and so on, so that the shader stops at the last slot in use (`foliageCounts`)
 *
 * @internal
 */
export function slotsUpTo(count: string, slots: readonly string[]): string {
	let out = ''
	for (let i = slots.length - 1; i >= 0; i--) out = `if (${count} > ${i}.5) {\n${slots[i]}\n${out}}`
	return out
}

/** Waves along the wind a cell, and across it (the bands are longer across than apart) */
const ALONG = 1 / WAVE_SPACING

const ACROSS = 0.4 / WAVE_SPACING

/**
 * The wind's code of the grass and the bushes, GLSL: what goes before `main` (`definitions`: the noise, the sheen
 * handed to the end), the `wind` piece and the `gust` piece of the vertex shader (`GRASS_SEAMS`), and the end, where
 * the tips' colour is made lighter as they lie over (`end`). The pieces read `foot`, `tip`, `anchor`, `sway`,
 * `swayReach`, `seed`, the grass's `foliageStyle` and a model's `reach`; the wind piece makes `bend` and `gustReach`
 *
 * @internal
 */
export function windGlsl(): { definitions: string; wind: string; gust: string; end: string } {
	// [GR19: slots in use] up to the last gust blowing (`foliageCounts.z`, `slotsUpTo`)
	const gusts = slotsUpTo(
		'foliageCounts.z',
		range(GUST_SLOTS).map(
			(i) => `if (foliageGust${i}.w > 0.0) {
						vec2 d = foot.xz - foliageGust${i}.xy;
						float r = length(d);
						if (foliageGustWay${i}.w < 0.5) {
							float f = max(0.0, 1.0 - abs(r - foliageGust${i}.z) / foliageGustWay${i}.z);
							gusted += (r > 0.001 ? d / r : vec2(0.0)) * f * f * (3.0 - 2.0 * f) * foliageGust${i}.w;
						} else {
							float f = 1.0 - smoothstep(foliageGust${i}.z * 0.45, foliageGust${i}.z, r);
							gusted += foliageGustWay${i}.xy * f * foliageGust${i}.w * (0.8 + 0.2 * sin(dot(d, foliageGustWay${i}.xy) * 1.3 - foliageWind.x * 6.0));
						}
					}`
		)
	)
	return {
		definitions: `#ifdef FOLIAGE
				float foliageHash(float x, float y) {
					uint h = uint(x) * 374761393u + uint(y + 4096.0) * 668265263u;
					h = (h ^ (h >> 13u)) * 1274126177u;
					h = h ^ (h >> 16u);
					return float(h) * (1.0 / 4294967296.0);
				}
				float foliageNoise(vec2 p) {
					vec2 i = floor(p);
					vec2 f = p - i;
					f = f * f * (3.0 - 2.0 * f);
					float x0 = mod(i.x, 256.0);
					float x1 = mod(i.x + 1.0, 256.0);
					return mix(mix(foliageHash(x0, i.y), foliageHash(x1, i.y), f.x), mix(foliageHash(x0, i.y + 1.0), foliageHash(x1, i.y + 1.0), f.x), f.y);
				}
				#ifndef FOLIAGE_MODEL
					float foliageSheenNow;
				#endif
				#endif`,
		wind: `#ifdef FOLIAGE_MODEL
						float stiff = foliageModelWind.x;
						float wavesOf = foliageModelWind.y;
						float flutterOf = foliageModelWind.z;
						float leanOf = foliageModelWind.w;
						float speedOf = 1.0;
						float waveReach = reach * 0.12;
						float gustReach = reach * 0.3;
					#else
						vec3 windBytes = floor(foliageStyle.yzw * 255.0 + 0.5);
						vec3 windHigh = floor(windBytes / 16.0);
						vec3 windLow = windBytes - windHigh * 16.0;
						float stiff = windHigh.x / 15.0;
						float wavesOf = windLow.x * 0.1;
						float flutterOf = windHigh.y * 0.1;
						float leanOf = windLow.y * 0.1;
						float speedOf = windHigh.z * 0.2;
						float sheenOf = windLow.z * 0.1;
						float waveReach = 0.42;
						float gustReach = 0.55;
					#endif
					float bend = clamp((1.0 - stiff) / 0.6, 0.0, 1.67);
					float strength = foliageWaves.w;
					float moves = min(sway, 1.0);
					// the sway of before, on top: a stiff style moves less with the wind's strength, as much as any in still air
					float amount = max(foliageWind.y + 1.9 * strength * (bend - 1.0), 1.0);
					float phase = foliageWind.x * 1.7 * speedOf + anchor.x * 0.37 + anchor.y * 0.29;
					float gust = sin(phase) * 0.7 + sin(phase * 2.3 + 1.3) * 0.3 + foliageLean.x * leanOf * bend;
					worldPos.xz += foliageWind.zw * gust * amount * sway * swayReach * tip;
					// the waves rolling downwind over the field, read at the foot: two octaves, the second rolling faster
					vec2 way = foliageWaves.yz;
					vec2 across = vec2(-way.y, way.x);
					float waveU = dot(foot.xz, way) * ${float(ALONG)} - foliageWaves.x;
					float waveV = dot(foot.xz, across) * ${float(ACROSS)};
					float wave = foliageNoise(vec2(waveU, waveV)) * 0.65 + foliageNoise(vec2(waveU * 2.0 - foliageWaves.x * 0.5, waveV * 2.0 + 7.0)) * 0.35;
					float band = smoothstep(0.6 - 0.22 * min(strength, 1.0), 0.92 - 0.12 * min(strength, 1.0), wave);
					float rolling = wavesOf * bend * moves * min(strength * 1.3, 1.3);
					float rolled = band * rolling;
					worldPos.xz += way * rolled * waveReach * tip;
					worldPos.y -= rolled * waveReach * tip * 0.4;
					// the tips shivering in a strong wind, more in a wave
					float shiver = flutterOf * moves * smoothstep(0.3, 1.0, strength) * (0.5 + band);
					worldPos.xz += across * sin(foliageWind.x * 12.0 * speedOf + seed * 3.0 + worldPos.x * 3.1 + worldPos.z * 2.3) * shiver * swayReach * 0.8 * tip * tip;
					#ifndef FOLIAGE_MODEL
						foliageSheenNow = sheenOf * tip * (rolled * 1.4 - 0.4 * (rolling - rolled));
					#endif`,
		gust: `vec2 gusted = vec2(0.0);
					${gusts}
					float gustBend = min(length(gusted), 1.6);
					if (gustBend > 0.0) {
						gusted *= gustBend / length(gusted);
						worldPos.xz += gusted * tip * gustReach * bend;
						worldPos.y -= gustBend * tip * gustReach * bend * 0.35;
					}
					#ifndef FOLIAGE_MODEL
						foliageSheenNow += sheenOf * tip * min(gustBend * bend, 1.0) * 1.2;
					#endif`,
		end: `#ifdef FOLIAGE
			#ifndef FOLIAGE_MODEL
			#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
				if (foliageSheenNow > 0.0) vColor.rgb = mix(vColor.rgb, vec3(0.96, 0.98, 0.84), min(foliageSheenNow, 1.0) * 0.5) * (1.0 + 0.35 * min(foliageSheenNow, 1.0));
				else vColor.rgb *= 1.0 + max(foliageSheenNow, -0.4);
			#endif
			#endif
			#endif`
	}
}

/** The noise the waves over a field are, WGSL: read by whatever the same waves reach (the grass, the scenery that sways) */
export const WIND_NOISE = `				fn foliageHash(x: f32, y: f32) -> f32 {
					var h = u32(x) * 374761393u + u32(y + 4096.0) * 668265263u;
					h = (h ^ (h >> 13u)) * 1274126177u;
					h = h ^ (h >> 16u);
					return f32(h) * (1.0 / 4294967296.0);
				}
				fn foliageNoise(p: vec2f) -> f32 {
					let i = floor(p);
					var f = p - i;
					f = f * f * (3.0 - 2.0 * f);
					let x0 = i.x - floor(i.x / 256.0) * 256.0;
					let x1 = (x0 + 1.0) - floor((x0 + 1.0) / 256.0) * 256.0;
					return mix(mix(foliageHash(x0, i.y), foliageHash(x1, i.y), f.x), mix(foliageHash(x0, i.y + 1.0), foliageHash(x1, i.y + 1.0), f.x), f.y);
				}`

/** The same in WGSL */
export function windWgsl(): { definitions: string; wind: string; gust: string; end: string } {
	const gusts = slotsUpTo(
		'uniforms.foliageCounts.z',
		range(GUST_SLOTS).map(
			(i) => `if (uniforms.foliageGust${i}.w > 0.0) {
						let d = foot.xz - uniforms.foliageGust${i}.xy;
						let r = length(d);
						if (uniforms.foliageGustWay${i}.w < 0.5) {
							let f = max(0.0, 1.0 - abs(r - uniforms.foliageGust${i}.z) / uniforms.foliageGustWay${i}.z);
							var outward = vec2f(0.0, 0.0);
							if (r > 0.001) { outward = d / r; }
							gusted += outward * f * f * (3.0 - 2.0 * f) * uniforms.foliageGust${i}.w;
						} else {
							let f = 1.0 - smoothstep(uniforms.foliageGust${i}.z * 0.45, uniforms.foliageGust${i}.z, r);
							gusted += uniforms.foliageGustWay${i}.xy * f * uniforms.foliageGust${i}.w * (0.8 + 0.2 * sin(dot(d, uniforms.foliageGustWay${i}.xy) * 1.3 - uniforms.foliageWind.x * 6.0));
						}
					}`
		)
	)
	return {
		definitions: `#ifdef FOLIAGE
${WIND_NOISE}
				#ifndef FOLIAGE_MODEL
					var<private> foliageSheenNow: f32;
				#endif
				#endif`,
		wind: `#ifdef FOLIAGE_MODEL
						let stiff = uniforms.foliageModelWind.x;
						let wavesOf = uniforms.foliageModelWind.y;
						let flutterOf = uniforms.foliageModelWind.z;
						let leanOf = uniforms.foliageModelWind.w;
						let speedOf = 1.0;
						let waveReach = reach * 0.12;
						let gustReach = reach * 0.3;
					#else
						let windBytes = floor(foliageStyle.yzw * 255.0 + 0.5);
						let windHigh = floor(windBytes / 16.0);
						let windLow = windBytes - windHigh * 16.0;
						let stiff = windHigh.x / 15.0;
						let wavesOf = windLow.x * 0.1;
						let flutterOf = windHigh.y * 0.1;
						let leanOf = windLow.y * 0.1;
						let speedOf = windHigh.z * 0.2;
						let sheenOf = windLow.z * 0.1;
						let waveReach = 0.42;
						let gustReach = 0.55;
					#endif
					let wind = uniforms.foliageWind;
					let bend = clamp((1.0 - stiff) / 0.6, 0.0, 1.67);
					let strength = uniforms.foliageWaves.w;
					let moves = min(sway, 1.0);
					let amount = max(wind.y + 1.9 * strength * (bend - 1.0), 1.0);
					let phase = wind.x * 1.7 * speedOf + anchor.x * 0.37 + anchor.y * 0.29;
					let gust = sin(phase) * 0.7 + sin(phase * 2.3 + 1.3) * 0.3 + uniforms.foliageLean.x * leanOf * bend;
					worldPos.x += wind.z * gust * amount * sway * swayReach * tip;
					worldPos.z += wind.w * gust * amount * sway * swayReach * tip;
					let way = uniforms.foliageWaves.yz;
					let across = vec2f(-way.y, way.x);
					let waveU = dot(foot.xz, way) * ${float(ALONG)} - uniforms.foliageWaves.x;
					let waveV = dot(foot.xz, across) * ${float(ACROSS)};
					let wave = foliageNoise(vec2f(waveU, waveV)) * 0.65 + foliageNoise(vec2f(waveU * 2.0 - uniforms.foliageWaves.x * 0.5, waveV * 2.0 + 7.0)) * 0.35;
					let band = smoothstep(0.6 - 0.22 * min(strength, 1.0), 0.92 - 0.12 * min(strength, 1.0), wave);
					let rolling = wavesOf * bend * moves * min(strength * 1.3, 1.3);
					let rolled = band * rolling;
					worldPos.x += way.x * rolled * waveReach * tip;
					worldPos.z += way.y * rolled * waveReach * tip;
					worldPos.y -= rolled * waveReach * tip * 0.4;
					let shiver = flutterOf * moves * smoothstep(0.3, 1.0, strength) * (0.5 + band);
					let flutter = sin(wind.x * 12.0 * speedOf + seed * 3.0 + worldPos.x * 3.1 + worldPos.z * 2.3) * shiver * swayReach * 0.8 * tip * tip;
					worldPos.x += across.x * flutter;
					worldPos.z += across.y * flutter;
					#ifndef FOLIAGE_MODEL
						foliageSheenNow = sheenOf * tip * (rolled * 1.4 - 0.4 * (rolling - rolled));
					#endif`,
		gust: `var gusted = vec2f(0.0, 0.0);
					${gusts}
					let gustBend = min(length(gusted), 1.6);
					if (gustBend > 0.0) {
						gusted *= gustBend / length(gusted);
						worldPos.x += gusted.x * tip * gustReach * bend;
						worldPos.z += gusted.y * tip * gustReach * bend;
						worldPos.y -= gustBend * tip * gustReach * bend * 0.35;
					}
					#ifndef FOLIAGE_MODEL
						foliageSheenNow += sheenOf * tip * min(gustBend * bend, 1.0) * 1.2;
					#endif`,
		end: `#ifdef FOLIAGE
			#ifndef FOLIAGE_MODEL
			#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
				if (foliageSheenNow > 0.0) {
					vertexOutputs.vColor = vec4f(mix(vertexOutputs.vColor.rgb, vec3f(0.96, 0.98, 0.84), min(foliageSheenNow, 1.0) * 0.5) * (1.0 + 0.35 * min(foliageSheenNow, 1.0)), vertexOutputs.vColor.a);
				} else {
					vertexOutputs.vColor = vec4f(vertexOutputs.vColor.rgb * (1.0 + max(foliageSheenNow, -0.4)), vertexOutputs.vColor.a);
				}
			#endif
			#endif
			#endif`
	}
}
