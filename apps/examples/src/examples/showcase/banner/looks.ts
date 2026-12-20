/**
 * The docs' banner on the client's side. The V12 shield (`docs/public/logo.svg`) made a 3D shape: its three paths, the
 * gold shield, the dark one inside it and the V, each pushed out to a slab of its own (thicker in front, so they stand
 * out of each other), drawn by a renderer of the game's own (`LiteRendererFactory`) with the kit's shapes, floating
 * and swaying over the fight. A ring of fire goes round it, leaning (an effect of its own, two flames orbiting),
 * explosions go off round about, the two cast their spells in turn (a falling star, a slam, a ring of frost, an orb),
 * and every blow bursts blood, splatters the ground and leaves a pool
 */
import type { AbilityLooks, BloodLook, FxDef, FxPart, GameClientApi, UnitLook } from '@v12-engine/client'
import { presetFx } from '@v12-engine/client/common'
import type { KitRgb, KitShape, LiteRendererFactory } from '@v12-engine/client/lite'
import type { CategoryLooks, ExampleLook } from '../../../shell/look'
import { character, hold, ONE_HANDED, person } from '../../common/looks'
import { everyFrame, withRenderer } from '../../common/drawn'
import { BANNER, BANNER_AT, BANNER_SPELL, bannerAgain, bannerCast } from './index'

// ---- the shield, from the logo's paths (a box 64 a side, y down)

type Point = readonly [number, number]

/** A cubic Bézier from `a` to `d`, `steps` points after `a` */
function curve(a: Point, b: Point, c: Point, d: Point, steps = 12): Point[] {
	const out: Point[] = []
	for (let i = 1; i <= steps; i++) {
		const t = i / steps
		const u = 1 - t
		out.push([
			u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
			u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]
		])
	}
	return out
}

/** The outer shield: `M32 4 8 12v18c0 15 10 25 24 30 14-5 24-15 24-30V12L32 4Z` */
const OUTER: Point[] = [[32, 4], [8, 12], [8, 30], ...curve([8, 30], [8, 45], [18, 55], [32, 60]), ...curve([32, 60], [46, 55], [56, 45], [56, 30]), [56, 12]]
/** The dark one inside it: `M32 10 14 16v14c0 11 7 19 18 23 11-4 18-12 18-23V16L32 10Z` */
const INNER: Point[] = [[32, 10], [14, 16], [14, 30], ...curve([14, 30], [14, 41], [21, 49], [32, 53]), ...curve([32, 53], [43, 49], [50, 41], [50, 30]), [50, 16]]
/** The V, two arms that meet at the bottom: `m22 22 10 22 10-22h-6l-4 10-4-10z`, each arm convex */
const V_LEFT: Point[] = [[22, 22], [32, 44], [32, 32], [28, 22]]
const V_RIGHT: Point[] = [[32, 44], [42, 22], [36, 22], [32, 32]]

/** The logo's box to metres: 64 to `SIZE`, its middle at the origin, y up */
const SIZE = 2.2
const toMetres = ([x, y]: Point): Point => [((x - 32) / 64) * SIZE, ((32 - y) / 64) * SIZE]

/**
 * Convex outlines pushed out into one slab from `z = -depth/2` to `depth/2` (metres): a front and a back fanned from
 * each outline's middle, and its sides, each face its own corners so that its edges stay sharp
 */
function slab(outlines: readonly Point[][], depth: number): KitShape {
	const positions: number[] = []
	const normals: number[] = []
	const indices: number[] = []
	const vertex = (x: number, y: number, z: number, n: readonly [number, number, number]) => {
		positions.push(x, y, z)
		normals.push(...n)
		return positions.length / 3 - 1
	}
	const front = depth / 2
	for (const outline of outlines) {
		const points = outline.map(toMetres)
		// (drawn from both sides: the order each face is wound in does not matter)
		const middle = points.reduce<[number, number]>((sum, [x, y]) => [sum[0] + x / points.length, sum[1] + y / points.length], [0, 0])
		for (const [z, n] of [
			[front, [0, 0, 1]],
			[-front, [0, 0, -1]]
		] as const) {
			const centre = vertex(middle[0], middle[1], z, n)
			const ring = points.map(([x, y]) => vertex(x, y, z, n))
			for (let i = 0; i < ring.length; i++) {
				const a = ring[i]!
				const b = ring[(i + 1) % ring.length]!
				indices.push(centre, a, b)
			}
		}
		for (let i = 0; i < points.length; i++) {
			const [ax, ay] = points[i]!
			const [bx, by] = points[(i + 1) % points.length]!
			const length = Math.hypot(bx - ax, by - ay) || 1
			// out of the outline: its edge turned a quarter (the outlines go anticlockwise once y is up)
			const out = [(by - ay) / length, -(bx - ax) / length, 0] as const
			const q = [vertex(ax, ay, front, out), vertex(bx, by, front, out), vertex(bx, by, -front, out), vertex(ax, ay, -front, out)]
			indices.push(q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!)
		}
	}
	return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) }
}

/** The logo's three parts: how thick each is, and its colour (the SVG's) */
const PARTS: readonly { key: string; outlines: Point[][]; depth: number; colour: KitRgb; glow?: KitRgb }[] = [
	{ key: 'banner.shield', outlines: [OUTER], depth: 0.5, colour: [0.72, 0.54, 0.17], glow: [0.16, 0.1, 0.02] },
	{ key: 'banner.inner', outlines: [INNER], depth: 0.62, colour: [0.07, 0.06, 0.05] },
	{ key: 'banner.v', outlines: [V_LEFT, V_RIGHT], depth: 0.78, colour: [0.89, 0.75, 0.44], glow: [0.5, 0.33, 0.08] }
]

/** Where the shield floats: over the fight, its middle this high over the ground */
const FLOAT = 6.4
/** The ground's height under the fight, as the screen has it once it is drawn */
const stage: { ground: number; time: number; client?: GameClientApi } = { ground: 0, time: 0 }

/** The shield's centre now: bobbing, a little behind the fight */
const shieldAt = () => ({ x: BANNER_AT.x, y: stage.ground + FLOAT + Math.sin(stage.time * 1.3) * 0.25, z: BANNER_AT.z + 1.5 })

/** The shield drawn, swaying side to side (its face always to the camera) and rocking a little */
const shield: LiteRendererFactory = (kit) => {
	const copies = PARTS.map((part) =>
		kit.draw.shape(part.key, () => slab(part.outlines, part.depth), { bothSides: true }).add(
			{ x: 0, y: -1000, z: 0 },
			{ colour: part.colour, ...(part.glow && { glow: part.glow }) }
		)
	)
	return {
		sync(changes) {
			// every blow splatters the ground under the struck, besides the burst and the pool of its blood
			for (const event of changes.events) {
				if (event.type !== 'damage') continue
				const struck = kit.drawn(event.id)
				if (struck) stage.client?.fx.play('blood-splatter', { at: { x: struck.x, z: struck.z }, params: { size: 0.8, count: 6, seconds: 20 } })
			}
		},
		frame(_alpha, dt) {
			stage.time += dt
			const at = shieldAt()
			const yaw = Math.sin(stage.time * 0.8) * 0.8
			for (const copy of copies) copy.set({ ...at, yaw, roll: Math.sin(stage.time * 0.8) * 0.06 })
		},
		dispose() {
			for (const copy of copies) copy.remove()
		}
	}
}

// ---- the fighters, and their blood

/** The paladin: the knight of the shared art (CC0, `@v12-engine/assets`), sword and shield, in gold */
const paladinLook: UnitLook = {
	height: 2.7,
	model: character('knight', 1.05, { hold: [hold('sword_1handed'), hold('shield_round', 'l')] }),
	attacks: [ONE_HANDED],
	shapes: person(2.7, [0.85, 0.72, 0.35])
}

const skeletonLook: UnitLook = {
	height: 2.7,
	model: character('skeleton_warrior', 1.05, { hold: [hold('axe_1handed')] }),
	attacks: [ONE_HANDED],
	shapes: person(2.7, [0.85, 0.82, 0.72])
}

/** Every blow: a burst of blood and a pool where it falls, staying 20 seconds */
const BLOOD: BloodLook = { color: [0.5, 0.02, 0.03], amount: 70, pool: 1.3, seconds: 20, spray: 'blood-burst' }

const GOLD: [number, number, number] = [1, 0.82, 0.35]

/** How the four spells are drawn: the engine's own styles */
const spellLooks: AbilityLooks = {
	// a star falling from high up onto its ring, sparks rising as it waits
	[BANNER_SPELL.bannerSmite]: { color: GOLD, style: 'mark', options: { falls: 14, sparks: 30, fill: true, lasts: 1 } },
	[BANNER_SPELL.bannerConsecrate]: { color: GOLD, style: 'slam' },
	[BANNER_SPELL.bannerFrost]: { color: [0.55, 0.85, 1], style: 'ring' },
	[BANNER_SPELL.bannerOrb]: { color: [0.7, 0.45, 1], style: 'missile', options: { shape: 'ball', size: 1.5, trail: 80 } }
}

/** The spells in the order they are cast, one every `SPELL_EVERY` seconds: the paladin's and the skeleton's in turn */
const SPELL_ORDER = [BANNER_SPELL.bannerSmite, BANNER_SPELL.bannerOrb, BANNER_SPELL.bannerConsecrate, BANNER_SPELL.bannerFrost]
const SPELL_EVERY = 2.6

// ---- what plays round it

/** Where the ring of fire goes round: the shield's middle, as far out as `radius`, its circle leaning */
const RING = { radius: 1.7, lean: 0.35, turns: 0.4 }

/** Two flames on the ring, half a turn apart, each leaving a ribbon of fire and sparks behind it */
const FIRE_RING: FxDef = {
	about: "The banner's ring of fire, round the shield",
	loop: true,
	length: 20,
	parts: [0, 0.5].flatMap((phase): FxPart[] => {
		const orbit = { radius: RING.radius, turns: RING.turns, phase, height: FLOAT, wobble: RING.lean }
		return [
			{ orbit, trail: { color: '#ff7a1c', width: 0.35, soft: true, blend: 'add', time: 1, strength: [1, 0] } },
			{ orbit, trail: { color: '#ffe08a', width: 0.16, soft: true, blend: 'add', time: 0.6 } },
			{ orbit, particles: { rate: 90, lifetime: [0.3, 0.7], speed: [0.2, 0.8], size: [0.3, 0], color: ['#ffd56a', '#ff3a0a'], texture: 'flare' } }
		]
	})
}

function playRound(client: GameClientApi): () => void {
	client.blood = true
	client.decalsAmount = 1
	stage.client = client
	stage.ground = client.session.terrain.heightAt(BANNER_AT.x, BANNER_AT.z)
	const centre = shieldAt()
	const ring = client.fx.play('banner-fire-ring', { at: { x: centre.x, z: centre.z } })
	// the explosions, one every second or two, round the fight and behind it
	let nextBlast = 1.2
	// the next spell, and when
	let spell = 0
	let nextSpell = 1.5
	// how long the fight has had one of them down
	let down = 0
	const stop = everyFrame(client, (dt) => {
		nextBlast -= dt
		if (nextBlast <= 0) {
			nextBlast = 1.1 + Math.random() * 1.4
			const angle = Math.PI * Math.random()
			const away = 4 + Math.random() * 3.5
			client.fx.play('explosion', {
				at: { x: BANNER_AT.x + Math.cos(angle) * away, z: BANNER_AT.z + Math.sin(angle) * away * 0.8 },
				params: { size: 0.8 + Math.random() * 0.7, shake: 0 }
			})
		}
		nextSpell -= dt
		if (nextSpell <= 0) {
			nextSpell = SPELL_EVERY
			client.session.send(bannerCast.make({ ability: SPELL_ORDER[spell++ % SPELL_ORDER.length]! }))
		}
		let alive = 0
		for (const entity of client.state.entities.values())
			if ((entity.def.id === BANNER.bannerPaladin || entity.def.id === BANNER.bannerSkeleton) && entity.health > 0) alive++
		down = alive < 2 ? down + dt : 0
		if (down > 3.5) {
			down = 0
			client.session.send(bannerAgain.make({}))
		}
	})
	return () => {
		stop()
		ring.stop({ mode: 'fade', fade: 0.3 })
		stage.client = undefined
	}
}

export const bannerLook: ExampleLook = {
	view: (view) =>
		withRenderer(
			{
				...view,
				units: {
					...view.units,
					// its two alone: the game's other looks left out, so that nothing of theirs is fetched behind the scene
					// (the client loads every look's models once a game has started: 40 MB of the examples')
					looks: {
						[BANNER.bannerPaladin]: {
							...paladinLook,
							casts: {
								[BANNER_SPELL.bannerSmite]: { clip: 'Ranged_Magic_Raise', fx: 'glow' },
								[BANNER_SPELL.bannerConsecrate]: { clip: 'Melee_1H_Attack_Jump_Chop' }
							}
						},
						[BANNER.bannerSkeleton]: {
							...skeletonLook,
							casts: {
								[BANNER_SPELL.bannerFrost]: { clip: 'Melee_2H_Attack_Chop' },
								[BANNER_SPELL.bannerOrb]: { clip: 'Melee_1H_Attack_Stab' }
							}
						}
					},
					blood: BLOOD,
					// both bleed, a burst and a pool at every blow
				},
				fx: {
					...view.fx,
					defs: { ...presetFx(['explosion', 'glow', 'blood-spray', 'blood-burst', 'blood-splatter', 'blood-pool']), ...view.fx?.defs, 'banner-fire-ring': FIRE_RING },
					abilities: { ...view.fx?.abilities, looks: { ...view.fx?.abilities?.looks, ...spellLooks } }
				}
			},
			shield
		),
	ready: (client) => {
		client.camera.setLimits({ max: 60 })
		// looking at a spot between the shield and the fight (the examples' camera picks its own pitch by distance): the
		// shield up top, the fight under it. (Turned 0, it looks from the low z side: what is behind the fight has a higher z)
		client.camera.setPose({
			x: BANNER_AT.x,
			z: BANNER_AT.z,
			distance: 14.5,
			pitch: 0.5,
			yaw: 0,
			fov: 42,
			lookAt: { x: BANNER_AT.x, y: FLOAT - 3.6, z: BANNER_AT.z + 0.8 }
		})
		return playRound(client)
	}
}

export const bannerLooks: CategoryLooks = { looks: { 'showcase-banner': bannerLook } }
