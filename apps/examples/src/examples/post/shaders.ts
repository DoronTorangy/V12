/**
 * Passes of our own over the finished picture, as shaders of WGSL, made into the renderer's passes by `./passes.ts`. A
 * pass reads the picture with `picture(uv)` at its `vUV`, the size in pixels (`screen`), the time and a strength of 0
 * to 1 (`amount`). No renderer's code here
 */

/** A pass: its WGSL body after the head, its colour `fragmentOutputs.color` */
export interface Shader {
	wgsl: string
}

/** The passes, by name */
export const SHADERS = {
	// big square pixels and few colours: an old console's
	Pixels: {
		wgsl: `
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
	let size = mix(2.0, 9.0, uniforms.amount);
	let cell = floor(input.vUV * uniforms.screen / size) * size + size * 0.5;
	let levels = mix(24.0, 5.0, uniforms.amount);
	fragmentOutputs.color = vec4f(floor(picture(cell / uniforms.screen) * levels + 0.5) / levels, 1.0);
}`
	},
	// a curved tube's screen: lines across, the picture bent at its edges, red, green and blue in stripes
	CRT: {
		wgsl: `
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
	let centred = input.vUV * 2.0 - 1.0;
	let uv = centred * (1.0 + dot(centred.yx, centred.yx) * 0.08 * uniforms.amount) * 0.5 + 0.5;
	let inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
	var color = picture(clamp(uv, vec2f(0.0), vec2f(1.0)));
	let line = 0.75 + 0.25 * sin(uv.y * uniforms.screen.y * 3.14159);
	let column = floor(uv.x * uniforms.screen.x) % 3.0;
	var mask = vec3f(0.75, 0.75, 1.0);
	if (column < 1.0) { mask = vec3f(1.0, 0.75, 0.75); } else if (column < 2.0) { mask = vec3f(0.75, 1.0, 0.75); }
	color = color * mix(vec3f(1.0), mask * line * 1.25, uniforms.amount);
	color = color * (1.0 - dot(centred, centred) * 0.25 * uniforms.amount);
	fragmentOutputs.color = vec4f(color * inside, 1.0);
}`
	},
	// under water: the picture wavers, green-blue, light dancing over it
	'Under water': {
		wgsl: `
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
	let t = uniforms.time;
	let uv = input.vUV + vec2f(sin(input.vUV.y * 24.0 + t * 1.7), cos(input.vUV.x * 20.0 + t * 1.3)) * 0.004 * uniforms.amount;
	let color = picture(uv);
	let caustic = pow(abs(sin(uv.x * 40.0 + t) * sin(uv.y * 34.0 - t * 1.2)), 6.0);
	let water = color * vec3f(0.45, 0.8, 0.95) + vec3f(0.0, 0.05, 0.1) + caustic * 0.25;
	fragmentOutputs.color = vec4f(mix(color, water, uniforms.amount), 1.0);
}`
	},
	// a pencil drawing: the edges of what is drawn in grey lines on paper, the darks hatched
	Sketch: {
		wgsl: `
fn lum(uv: vec2f) -> f32 { return dot(picture(uv), vec3f(0.299, 0.587, 0.114)); }
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
	let uv = input.vUV;
	let p = 1.0 / uniforms.screen;
	let gx = lum(uv + vec2f(p.x, 0.0)) - lum(uv - vec2f(p.x, 0.0));
	let gy = lum(uv + vec2f(0.0, p.y)) - lum(uv - vec2f(0.0, p.y));
	let edge = clamp(length(vec2f(gx, gy)) * 6.0, 0.0, 1.0);
	let hatch = step(0.5, fract((uv.x + uv.y) * uniforms.screen.y * 0.18)) * step(lum(uv), 0.35) * 0.25;
	let paper = vec3f(0.96, 0.94, 0.88) * (1.0 - edge * 0.85 - hatch);
	fragmentOutputs.color = vec4f(mix(picture(uv), paper, uniforms.amount), 1.0);
}`
	},
	// a heat camera's: how bright as a colour, cold blue to white hot
	'Heat vision': {
		wgsl: `
fn heat(t: f32) -> vec3f {
	return clamp(vec3f(1.5 * t - 0.25, 1.8 * t * t - 0.4, 0.8 - 1.6 * abs(t - 0.3)) + vec3f(0.0, 0.0, 0.2) * (1.0 - t), vec3f(0.0), vec3f(1.0));
}
@fragment
fn main(input: FragmentInputs) -> FragmentOutputs {
	let color = picture(input.vUV);
	fragmentOutputs.color = vec4f(mix(color, heat(dot(color, vec3f(0.299, 0.587, 0.114))), uniforms.amount), 1.0);
}`
	}
} satisfies Record<string, Shader>
