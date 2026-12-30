/** What the shaders of a downpour (`downpour.ts`, `wetGround.ts`) have in common on the card: its numbers, chance, the ground's height, the light on drops */
import { textureBinding, uniformBinding } from '@v12-engine/render'
import { AIR, FAR_BINDINGS } from './shading'

export const STORM_FLOATS = 24
export const STORM_BINDINGS = [
	...FAR_BINDINGS,
	uniformBinding('storm', 2),
	textureBinding('lands', 3, { sampleType: 'unfilterable-float' }),
	textureBinding('ripples', 4)
]

/** Four numbers from 0 to 1 of two, the same every time */
export const CHANCE = /* wgsl */ `
fn chance(n: vec2f) -> vec4f {
	let p = fract(vec4f(n.xyxy) * vec4f(0.1031, 0.1030, 0.0973, 0.1099));
	let q = p + dot(p, p.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
`

/** The small waves of a puddle, for the sheet and for what is mirrored in it: rings of drops, and a shiver of the wind */
export const RINGS = /* wgsl */ `
fn rings(at: vec2f, clock: f32, cell: f32) -> vec2f {
	let p = at / cell;
	let i = floor(p);
	let every = 0.55 + 0.5 * chance(i + 3.0).x;
	let count = clock / every + chance(i + 3.0).y;
	let luck = chance(i + 17.0 * (floor(count) - 512.0 * floor(count / 512.0)));
	let life = fract(count);
	let off = fract(p) - (0.3 + 0.4 * luck.xy);
	let away = max(length(off), 0.001);
	let reach = life * 0.3;
	let band = smoothstep(0.075, 0.0, abs(away - reach)) * (1.0 - life) * (1.0 - life);
	return off / away * sin((away - reach) * 95.0) * band;
}
`

/** What every shader of the storm reads */
export const STORM = /* wgsl */ `
${AIR}
struct Storm {
	// the world's second, how fast it goes, how hard it rains, how much of a stroke of lightning lights it
	now: vec4f,
	// the wind (x, z); the height water stands at, how far round the middle it does
	wind: vec4f,
	// the middle (x, z) of what is wet, how far round it is
	wet: vec4f,
	// a bolt: where it strikes (x, z), how high it comes from, how far it reaches to the sides
	bolt: vec4f,
	// how bright it is, which one, how high the ground is there
	strike: vec4f,
	// where the eye looks, over the ground
	looks: vec4f,
}
@group(1) @binding(2) var<uniform> storm: Storm;
@group(1) @binding(3) var lands: texture_2d<f32>;
@group(1) @binding(4) var ripples: texture_2d<f32>;

${CHANCE}// the ground's height
fn landAt(at: vec2f) -> f32 {
	let whole = vec2f(textureDimensions(lands)) - 1.001;
	let p = clamp(at, vec2f(0.0), whole);
	let i = vec2i(p);
	let f = p - vec2f(i);
	let near = mix(textureLoad(lands, i, 0).r, textureLoad(lands, i + vec2i(1, 0), 0).r, f.x);
	let far = mix(textureLoad(lands, i + vec2i(0, 1), 0).r, textureLoad(lands, i + vec2i(1, 1), 0).r, f.x);
	return mix(near, far, f.y);
}
// the light on what flies: soft from all round, and hard at its edges where one looks toward the light
fn lightOn(way: vec3f) -> vec3f {
	let through = pow(max(dot(way, -frame.sunWay.xyz), 0.0), 3.0);
	return frame.skyColour.rgb * 0.42 + frame.sunColour.rgb * (0.1 + 0.75 * through) + vec3f(0.62, 0.76, 0.95) * storm.now.w * (0.12 + 0.5 * through);
}
`
