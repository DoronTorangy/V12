/** Shafts of light: where the camera looks towards a low sun or the moon, its light streams past what stands before it */
import type { Renderer } from '@v12-engine/render'
import type { Rgb } from './settings'

const STEPS = 28

const SHAFTS = /* wgsl */ `
fn shade(uv: vec2f, colour: vec4f) -> vec4f {
	// where the sun is on the screen, how strong its shafts are; their colour
	let sun = game.values[0];
	let stride = (sun.xy - uv) * 0.85 / ${STEPS}.0;
	let grain = fract(52.9829189 * fract(dot(uv * post.size.xy, vec2f(0.06711056, 0.00583715))));
	let size = vec2f(textureDimensions(depth));
	var open = 0.0;
	var left = 1.0;
	var whole = 0.0;
	for (var i = 0; i < ${STEPS}; i++) {
		let at = uv + stride * (f32(i) + grain);
		// open sky lets the light through: nothing was drawn there
		if (all(at > vec2f(0.0)) && all(at < vec2f(1.0))) { open += left * step(0.99999, textureLoad(depth, vec2i(at * size), 0)); }
		whole += left;
		left *= 0.965;
	}
	let aside = (uv - sun.xy) * vec2f(size.x / size.y, 1.0);
	let near = exp(-dot(aside, aside) * 1.6);
	return vec4f(colour.rgb + game.values[1].rgb * (open / whole) * near * sun.z, colour.a);
}
`

/** Adds the shafts to the picture. `aim` them each frame at where the light comes from: they cost nothing while it is behind the camera */
export function lightShafts(renderer: Renderer): { aim(colour: Rgb, strength: number): void; dispose(): void } {
	const pass = renderer.post.addPass('beforeTone', SHAFTS, { name: 'light shafts', enabled: false })
	return {
		aim(colour, strength) {
			const { viewProjection: m, camera, sun } = renderer
			const at = [0, 1, 2].map((i) => camera.position[i] - sun.direction[i] * 1000)
			const [x, y, , w] = [0, 1, 2, 3].map((row) => m[row] * at[0] + m[4 + row] * at[1] + m[8 + row] * at[2] + m[12 + row])
			const [u, v] = [(x / w) * 0.5 + 0.5, 0.5 - (y / w) * 0.5]
			// they fade as the sun leaves the picture
			const outside = Math.max(-u, u - 1, -v, v - 1, 0)
			const shown = w > 0 ? strength * Math.max(1 - outside / 0.6, 0) : 0
			pass.enabled = shown > 0.01
			pass.values.set([u, v, shown, 0, ...colour, 0])
		},
		dispose: () => pass.remove()
	}
}
