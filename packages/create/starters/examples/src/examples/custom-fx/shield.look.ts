/**
 * The energy shield, a renderer of the game's own (`GameView.lite.renderers`, a `LiteRendererFactory`) given the
 * renderer's kit: a sphere on every warden drawn by a shader of its own (a material kind of WGSL, `./kindLite.ts`),
 * placed where the warden is drawn every frame (`kit.drawn`), told of every blow the screen hears (`sync`, its
 * `events`): a blow on a warden starts a ripple on the bubble, from the side it came from. The bubble's colour, the time
 * and its four ripples are its copy's own floats. The shader's renderer is the client's, taken as the example opens
 * (`ready`): the kit draws shapes in colours alone. Blended over what is behind
 */
import type { GameClientApi, UnitLook } from '@v12-engine/client'
import { FRAME, type LiteRendererFactory, type Renderer } from '@v12-engine/client/lite'
import { type ExampleLook, select } from '../../shell/look'
import { character, hold, person } from '../common/looks'
import { withRenderer } from '../common/drawn'
import { aim } from '../fx/stage'
import { type KindCopies, type KindCopy, kindCopies, kindInput, ownKind, sphereShape } from './kindLite'
import { WARDEN, WARDEN_AT } from './shield'

/** The warden: the knight, shield and sword */
export const wardenLook: UnitLook = {
	height: 2,
	model: character('knight', 0.8, { hold: [hold('sword_1handed'), hold('shield_badge_color', 'l')] }),
	shapes: person(2, [0.4, 0.6, 1])
}

/** How many ripples at once: the oldest gives way */
const RIPPLES = 4

/**
 * The bubble's shader: `./shield.look.ts`'s, the same sums. Bright where it is seen edge on (a fresnel), a grid of
 * lines crawling up it, and up to four ripples: each a ring spreading from where a blow struck (a direction from the
 * middle, `xyz`), as old as `w` (0 to 1, none below 0). Its copy's floats: the colour and the time, then the ripples
 */
const SHIELD = ownKind(
	'examples shield',
	20,
	/* wgsl */ `
${FRAME}
${kindInput(5)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) local: vec3f,
	@location(3) @interpolate(flat) look: vec4f,
	@location(4) @interpolate(flat) hit0: vec4f,
	@location(5) @interpolate(flat) hit1: vec4f,
	@location(6) @interpolate(flat) hit2: vec4f,
	@location(7) @interpolate(flat) hit3: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.local = normalize(in.position);
	out.look = in.own0;
	out.hit0 = in.own1;
	out.hit1 = in.own2;
	out.hit2 = in.own3;
	out.hit3 = in.own4;
	return out;
}
fn ripple(hit: vec4f, at: vec3f) -> f32 {
	if (hit.w < 0.0) { return 0.0; }
	let away = acos(clamp(dot(at, hit.xyz), -1.0, 1.0));
	let ring = away - hit.w * 2.6;
	return exp(-ring * ring * 60.0) * (1.0 - hit.w) * 1.6 + exp(-away * away * 12.0) * (1.0 - hit.w) * 0.8 * step(hit.w, 0.25);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let toEye = normalize(frame.eye.xyz - in.world);
	let rim = pow(1.0 - abs(dot(normalize(in.normal), toEye)), 2.4);
	let local = in.local;
	let around = atan2(local.z, local.x);
	let grid = max(step(0.93, abs(sin(around * 9.0))), step(0.9, abs(sin(local.y * 12.0 - in.look.w * 1.5))));
	let waves = ripple(in.hit0, local) + ripple(in.hit1, local) + ripple(in.hit2, local) + ripple(in.hit3, local);
	let shine = 0.05 + rim * 0.85 + grid * (0.08 + rim * 0.25) + waves;
	let lit = in.look.rgb * shine + vec3f(1.0) * waves * 0.5;
	// (blended over what is behind, as bright as it shines)
	let alpha = clamp(shine, 0.0, 1.0);
	return vec4f(worldSpace(min(lit / max(alpha, 0.05), vec3f(4.0))), alpha);
}
`
)

/** The bubble's colour, as the card sets it */
const shieldColor: [number, number, number] = [0.35, 0.75, 1]

/** The client's renderer, while the example shows: what the bubbles are drawn on */
let shown: Renderer | undefined

/** The renderer: a bubble on each warden, its ripples, told of every blow */
const shieldRenderer: LiteRendererFactory = (kit) => {
	let copies: KindCopies | undefined
	const bubbles = new Map<number, { copy: KindCopy; hits: number[][]; next: number }>()
	let time = 0
	const bubbleOf = (id: number) => {
		let bubble = bubbles.get(id)
		if (bubble || !copies) return bubble
		bubble = { copy: copies.add({ x: 0, y: -1000, z: 0 }), hits: Array.from({ length: RIPPLES }, () => [0, 1, 0, -1]), next: 0 }
		bubbles.set(id, bubble)
		return bubble
	}
	return {
		sync(changes) {
			for (const event of changes.events) {
				if (event.type !== 'damage') continue
				const bubble = bubbles.get(event.id)
				const struck = kit.drawn(event.id)
				const from = event.source !== undefined ? kit.drawn(event.source) : undefined
				if (!bubble || !struck) continue
				// the side the blow came from, from the bubble's middle; straight at the front where the shooter is not seen
				const way = from ? [from.x - struck.x, from.y - struck.y + 0.6, from.z - struck.z] : [0, 0.3, 1]
				const length = Math.hypot(way[0]!, way[1]!, way[2]!) || 1
				bubble.hits[bubble.next] = [way[0]! / length, way[1]! / length, way[2]! / length, 0]
				bubble.next = (bubble.next + 1) % RIPPLES
			}
		},
		frame(_alpha, dt) {
			time += dt
			if (!copies && shown) copies = kindCopies(shown, SHIELD, sphereShape(2.6, 24))
			for (const entity of kit.state.entities.values()) if (entity.def.id === WARDEN && entity.health > 0) bubbleOf(entity.id)
			for (const [id, bubble] of bubbles) {
				const drawn = kit.drawn(id)
				if (!drawn || !kit.state.entities.has(id)) {
					bubble.copy.remove()
					bubbles.delete(id)
					continue
				}
				bubble.copy.set(drawn.visible ? { x: drawn.x, y: drawn.y + 1, z: drawn.z } : { x: 0, y: -1000, z: 0 })
				for (const hit of bubble.hits) if (hit[3]! >= 0) hit[3] = hit[3]! + dt / 0.9 > 1 ? -1 : hit[3]! + dt / 0.9
				bubble.copy.floats([...shieldColor, time, ...bubble.hits.flat()])
			}
		},
		dispose() {
			copies?.dispose()
			bubbles.clear()
		}
	}
}

const COLORS: Record<string, [number, number, number]> = {
	Azure: [0.35, 0.75, 1],
	Gold: [1, 0.75, 0.25],
	Venom: [0.4, 1, 0.35],
	Void: [0.75, 0.3, 1],
	Blood: [1, 0.2, 0.25]
}

export const shieldLook: ExampleLook = {
	// the renderer is this example's alone: laid over the game's renderers as it opens
	view: (view) => withRenderer(view, shieldRenderer),
	controls: [
		select(
			'Colour',
			Object.keys(COLORS),
			'Azure',
			(_client, name) => shieldColor.splice(0, 3, ...(COLORS[name] ?? COLORS.Azure!)),
			'The colour of the bubble round the warden: the shader is handed it every frame'
		)
	],
	ready: (client: GameClientApi) => {
		shieldColor.splice(0, 3, ...COLORS.Azure!)
		shown = (client as unknown as { lite: Renderer }).lite
		aim(client, WARDEN_AT, 19, 0.7)
		return () => (shown = undefined)
	}
}
