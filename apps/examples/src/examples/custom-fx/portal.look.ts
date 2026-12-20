/**
 * The two portals (`./portal.shared.ts`), the gate made in code (`liteMake`: given the renderer and where the effect
 * is): a disc drawn by a shader of its own (a material kind of WGSL, `./kindLite.ts`: a swirl turning inward), and its
 * frame a ring of the effects' glowing rods in the stone's colour lit by the outer one, blended over what is behind
 */
import type { FxDef, FxInstance } from '@v12-engine/client'
import { FRAME, type LiteFxContext, liteMake } from '@v12-engine/client/lite'
import { type KindCopies, kindCopies, kindInput, ownKind, discShape } from './kindLite'
import { portalEffects } from './portal.shared'

export { portalLook } from './portal.shared'

/**
 * The swirl: `./portal.look.ts`'s sums. In polar terms about the disc's middle, arms that wind tighter toward it and
 * turn with time, between two colours, bright in the middle, fading out at the rim. Its copy's floats: the inner
 * colour and the time, the outer colour
 */
const SWIRL = ownKind(
	'examples swirl',
	8,
	/* wgsl */ `
${FRAME}
${kindInput(2)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) @interpolate(flat) inner: vec4f,
	@location(2) @interpolate(flat) outer: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	var out: Out;
	out.clip = frame.viewProjection * world * vec4f(in.position, 1.0);
	out.uv = in.uv;
	out.inner = in.own0;
	out.outer = in.own1;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let time = in.inner.w;
	let p = in.uv * 2.0 - 1.0;
	let r = length(p);
	let a = atan2(p.y, p.x);
	let arms = sin(a * 5.0 + 6.0 / (r + 0.15) - time * 4.0) * 0.5 + 0.5;
	let fine = sin(a * 11.0 - 9.0 / (r + 0.2) + time * 2.5) * 0.5 + 0.5;
	let colour = mix(in.outer.rgb, in.inner.rgb, arms * (1.0 - r) + 0.25) + vec3f(1.0) * pow(max(1.0 - r * 1.6, 0.0), 3.0);
	let alpha = clamp((0.35 + arms * 0.5 + fine * 0.25) * smoothstep(1.0, 0.82, r), 0.0, 1.0);
	return vec4f(worldSpace(colour), alpha);
}
`
)

/** A colour of the knobs, 0 to 1 each */
const rgb = (hex: unknown): [number, number, number] => {
	const value = Number.parseInt(String(hex).replace('#', ''), 16)
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

/** The disc of each renderer the gates are drawn on, shared by every gate */
const discs = new WeakMap<object, { copies: KindCopies; users: number }>()

/** The gate made in code: a frame standing up, the swirl inside it, turning */
function gate(context: LiteFxContext): FxInstance {
	const { renderer, anchor } = context
	let made = discs.get(renderer)
	if (!made) discs.set(renderer, (made = { copies: kindCopies(renderer, SWIRL, discShape(1.5, 64), 8), users: 0 }))
	made.users++
	const disc = made.copies.add({ x: anchor.x, y: anchor.y + 1.7, z: anchor.z, yaw: context.rotation })
	let time = 0
	let inner = rgb(context.params.inner)
	let outer = rgb(context.params.outer)
	return {
		update: (dt) => {
			time += dt
			const middle = { x: anchor.x, y: anchor.y + 1.7, z: anchor.z }
			disc.set({ ...middle, yaw: context.rotation })
			disc.floats([...inner, time, ...outer, 0])
			if (!context.visible) return
			// the frame: a ring of rods round the disc, upright, the stone lit by the outer colour (`emissiveColor`)
			const [c, s] = [Math.cos(context.rotation), Math.sin(context.rotation)]
			const point = (i: number) => {
				const angle = (i / 32) * Math.PI * 2
				const [x, y] = [Math.cos(angle) * 1.6, Math.sin(angle) * 1.6]
				return [middle.x + x * c, middle.y + y, middle.z - x * s] as const
			}
			const stone = [0.08 + outer[0] * 0.55, 0.07 + outer[1] * 0.55, 0.09 + outer[2] * 0.55].map((each) => Math.min(each, 1))
			for (let i = 0; i < 32; i++) {
				const [a, b] = [point(i), point(i + 1)]
				context.glow.rod(a[0], a[1], a[2], b[0], b[1], b[2], 0.28, stone[0]!, stone[1]!, stone[2]!, 1)
			}
		},
		set: (next) => {
			inner = rgb(next.inner)
			outer = rgb(next.outer)
		},
		dispose: () => {
			disc.remove()
			if (made && --made.users <= 0) {
				made.copies.dispose()
				discs.delete(renderer)
			}
		}
	}
}

/** The effects of this example, taken into the game's view */
export const portalFx: Record<string, FxDef> = portalEffects(liteMake(gate) as never)
