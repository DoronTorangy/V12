/**
 * What stands behind a puddle, seen in it: legs, blades, a banner, broken by the rings of the rain. A pass over the picture that looks, from each bit of
 * standing water, along the way the light came from, for what the picture itself shows there. The sky in the water is `wetGround.ts`'s
 */
import type { PostPass, Renderer } from '@v12-engine/render'
import { CHANCE, RINGS } from './stormShader'
import { tempest } from './tempest'

/** How many looks along that way, and how far they go in metres */
const [LOOKS, REACH] = [36, 13]

const MIRROR = /* wgsl */ `
${CHANCE}
${RINGS}
fn shade(uv: vec2f, colour: vec4f) -> vec4f {
	// the clock, the height the water stands at, the middle of it all; how far round it there is any, how hard it rains
	let clock = game.values[0].x;
	let at = placeAt(uv);
	let over = game.values[0].y - at.y;
	let eye = game.eye.xyz;
	let ray = at - eye;
	let away = length(ray);
	let wet = smoothstep(0.0, 0.03, over) * smoothstep(0.14, 0.09, over)
		* smoothstep(game.values[1].x, game.values[1].x - 3.0, distance(at.xz, game.values[0].zw)) * smoothstep(30.0, 18.0, away);
	if (wet < 0.02) { return colour; }
	let struck = rings(at.xz, clock, 0.42) + rings(at.xz + 5.3, clock + 0.31, 0.27) * 0.8;
	let up = normalize(vec3f(struck.x * 0.1, 1.0, struck.y * 0.1) * vec3f(game.values[1].y, 1.0, game.values[1].y));
	let way = reflect(ray / away, up);
	// the picture's own axes: what is at a place of the world, is where in it
	let ahead = placeOf(vec2f(0.5), 0.5) - eye;
	let aside = placeOf(vec2f(1.0, 0.5), 0.5) - eye - ahead;
	let above = placeOf(vec2f(0.5, 0.0), 0.5) - eye - ahead;
	let deep = dot(ahead, ahead);
	let grain = fract(52.9829189 * fract(dot(uv * game.size.xy, vec2f(0.06711056, 0.00583715))));
	var last = 0.0;
	for (var i = 0; i < ${LOOKS}; i++) {
		let share = (f32(i) + 0.8 + grain * 0.2) / ${LOOKS}.0;
		let far = share * share * ${REACH}.0 + 0.05;
		let to = at + way * far - eye;
		let k = dot(to, ahead) / deep;
		if (k <= 0.0) { break; }
		let seen = vec2f(0.5) + vec2f(dot(to, aside) / dot(aside, aside), -dot(to, above) / dot(above, above)) * 0.5 / k;
		if (any(seen < vec2f(0.002)) || any(seen > vec2f(0.998))) { break; }
		let there = placeAt(seen) - eye;
		let behind = (k - dot(there, ahead) / deep) * sqrt(deep);
		// (as thick as the look is long: a leg is met, what stands far before it is not)
		if (behind > 0.0 && behind < (far - last) + 0.25) {
			let edge = smoothstep(0.0, 0.08, min(min(seen.x, 1.0 - seen.x), min(seen.y, 1.0 - seen.y)));
			let grazing = pow(1.0 - clamp(-ray.y / away, 0.0, 1.0), 3.0);
			let shown = textureSampleLevel(source, linear, seen, 0.0).rgb;
			return vec4f(mix(colour.rgb, shown * 0.85, wet * edge * mix(0.35, 0.85, grazing)), colour.a);
		}
		last = far;
	}
	return colour;
}
`

export class PuddleMirror {
	private readonly pass: PostPass

	constructor(private readonly renderer: Renderer) {
		this.pass = renderer.post.addPass('beforeTone', MIRROR, { name: 'puddles', enabled: false })
	}

	/** Every frame there is a storm in: it costs nothing where there is no water to look into */
	frame(): void {
		const { pass, renderer } = this
		const { wet, clock, rain } = tempest
		const [x, , z] = renderer.camera.position
		pass.enabled = !!wet && Math.hypot(x - wet.middle.x, z - wet.middle.z) < wet.pools + 25
		if (wet) pass.values.set([clock, wet.level, wet.middle.x, wet.middle.z, wet.pools, rain])
	}

	dispose(): void {
		this.pass.remove()
	}
}
