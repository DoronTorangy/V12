/**
 * The lite twin of `abilityScreen.test.ts`: a look per effect (`AbilityLook.effects`, `lite/spells`' `effectLookOf`),
 * the effects drawn between two (`LINK_FX`, `lite/fx/links.ts`: their rods said to the effects' glow, `FxGlow`, every
 * frame, read here from its stream on the test renderer: each rod its two ends, its width, how opaque), the ground of
 * an area as told (`areaShape`, `areaEnds`), and what every ability gets without a style of its own
 * (`LiteAbilityScreen`, `lite/spells/screen.ts`): the ground a wind-up, a delayed blast and a zone cover, a zone's
 * effect for its life, a trail behind who is pulled, links between those a bouncing missile strikes, stacks over their
 * carrier, the mark of a fear. The pieces it draws are counted by the kit's shapes they are copies of (the client's
 * meshes by their names): `aim-` the ground's, `ability-pip`, `ability-control-ring`, `ability-control-bead`.
 */
import {
	type AbilityDef,
	type BuffDef,
	createRegistry,
	type Entity,
	LocalSession,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import type { TestStream } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { AbilityLook, AbilityLooks } from '#client/client/looks'
import { areaEnds, areaShape } from '#client/client/spells/areas'
import { LINK_FX, linkFx } from '#client/lite/fx/links'
import { createKitDraw, type KitDraw, type KitShapeSet } from '#client/lite/kit/index'
import type { LiteRenderKit } from '#client/lite/kit/kit'
import { effectLookOf, LiteAbilityScreen, LiteSpells } from '#client/lite/spells/index'
import { flatTerrain } from './helpers'
import { system } from './liteFxFixture'

const unit = (id: string): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities: []
})
const hit = (amount: number) => ({ type: 'damage' as const, amount, damageType: 'true' as const })

describe('a look per effect (abilityScreen.test.ts: `AbilityLook.effects`)', () => {
	const fission: AbilityDef = {
		id: 'fission',
		name: 'Split Bolt',
		target: 'point',
		effects: [
			{ type: 'missile', effects: [hit(1)], split: [{ type: 'missile', look: 'halves', effects: [hit(1)] }] },
			{ type: 'zone', duration: 1 }
		]
	}
	const registry = createRegistry({ id: 'screen', name: 'screen', units: [unit('hero')], abilities: [fission] } as Rules)
	const look: AbilityLook = {
		color: [1, 1, 1],
		style: 'missile',
		effects: { halves: { color: [1, 0, 1] }, 0: { style: 'tornado' }, zone: { style: 'mark' }, damage: { color: [0, 0, 0] } }
	}

	it('by the effect’s look name, else its place, else its type, over the ability’s look; the ability’s where none', () => {
		expect(effectLookOf(look, registry, 'fission', 0)).toMatchObject({ style: 'tornado', color: [1, 1, 1] })
		expect(effectLookOf(look, registry, 'fission', 2)).toMatchObject({ style: 'missile', color: [1, 0, 1] })
		expect(effectLookOf(look, registry, 'fission', 4)).toMatchObject({ style: 'mark', color: [1, 1, 1] })
		expect(effectLookOf(look, registry, 'fission', 1)).toMatchObject({ color: [0, 0, 0] })
		expect(effectLookOf(look, registry, 'fission', undefined)).toBe(look)
		expect(effectLookOf(look, registry, 'nothing', 0)).toBe(look)
		expect(effectLookOf(look, registry, 'fission', 2)).toBe(effectLookOf(look, registry, 'fission', 2))
		expect(effectLookOf(look, registry, 'fission', 2).effects).toBeUndefined()
	})
})

/** The rods drawn last frame: their ends, width and how opaque */
function rodsOf(streams: readonly TestStream[]) {
	const stream = streams.find((each) => each.options.name === 'fx rods')
	if (!stream) return []
	const floats = new Float32Array(stream.data)
	return Array.from({ length: stream.count }, (_, i) => {
		const at = i * 12
		return { a: [floats[at], floats[at + 1], floats[at + 2]], b: [floats[at + 4], floats[at + 5], floats[at + 6]], width: floats[at + 3], alpha: floats[at + 7] }
	})
}
const length = (rod: { a: number[]; b: number[] }) => Math.hypot(rod.b[0] - rod.a[0], rod.b[1] - rod.a[1], rod.b[2] - rod.a[2])

describe('effects drawn between two (abilityScreen.test.ts: `linkFx`)', () => {
	it('a beam is laid from where it is played to its other end, follows it, fades as it stops and leaves nothing', () => {
		const { fx, entities, renderer } = system()
		entities.set(1, { x: 0, y: 0, z: 0, visible: true })
		entities.set(2, { x: 6, y: 0, z: 8, visible: true })
		const beam = fx.play(LINK_FX.ray, { on: 1, toward: 2 })
		fx.update(1 / 30)
		const rods = rodsOf(renderer.recorded.streams)
		// a core and its glow
		expect(rods).toHaveLength(2)
		// its foot at the one, a unit up as its height says, as long as the way to the other (10)
		expect(rods[0].a).toEqual([0, 1, 0])
		expect(length(rods[0])).toBeCloseTo(10, 4)
		entities.set(2, { x: 0, y: 0, z: 4, visible: true })
		fx.update(1 / 30)
		expect(length(rodsOf(renderer.recorded.streams)[0])).toBeCloseTo(4, 4)
		beam.stop({ mode: 'fade', fade: 0.2 })
		fx.update(1 / 30)
		const fading = rodsOf(renderer.recorded.streams)
		expect(fading[0].alpha).toBeLessThan(rods[0].alpha)
		for (let i = 0; i < 10; i++) fx.update(1 / 30)
		expect(rodsOf(renderer.recorded.streams)).toHaveLength(0)
		expect(beam.alive).toBe(false)
	})

	it('a link of a chain crackles from one place to a unit and is gone after its time; a tether sags', () => {
		const { fx, entities, renderer } = system()
		entities.set(9, { x: 4, y: 0, z: 0, visible: true })
		fx.play(LINK_FX.chain, { at: { x: 0, z: 0 }, toward: 9 })
		fx.update(1 / 30)
		expect(rodsOf(renderer.recorded.streams)).toHaveLength(10)
		for (let i = 0; i < 20; i++) fx.update(1 / 30)
		expect(rodsOf(renderer.recorded.streams)).toHaveLength(0)
		const rope = fx.play(LINK_FX.tether, { at: { x: 0, z: 0 }, toward: { x: 2, z: 0 } })
		fx.update(1 / 30)
		const rods = rodsOf(renderer.recorded.streams)
		// slack between two two apart: its middle hangs below the ends (a unit up)
		const lowest = Math.min(...rods.map((rod) => Math.min(rod.a[1], rod.b[1])))
		expect(lowest).toBeLessThan(1)
		rope.stop({ mode: 'at-once' })
		expect(Object.keys(linkFx())).toEqual(['ray', 'tether', 'chain'])
		expect(linkFx(['ray'], { ray: { color: '#ff0000' } }).ray.params).toMatchObject({ color: '#ff0000', width: 0.35 })
	})

	it('draws its rods once in its first frame: made, then moved on in the same frame, one ray is two rods', () => {
		const { fx, entities, renderer } = system()
		entities.set(1, { x: 0, y: 0, z: 0, visible: true })
		entities.set(2, { x: 0, y: 0, z: 5, visible: true })
		fx.play(LINK_FX.ray, { on: 1, toward: 2 })
		fx.update(1 / 30)
		expect(rodsOf(renderer.recorded.streams)).toHaveLength(2)
		fx.play(LINK_FX.tether, { on: 1, toward: 2 })
		fx.update(1 / 30)
		// the ray's two, the tether's ten
		expect(rodsOf(renderer.recorded.streams)).toHaveLength(12)
	})
})

describe('the ground of an area as told (abilityScreen.test.ts: `areaShape`, `areaEnds`)', () => {
	it('a cone goes off from where it is laid, a rect lies around it, turned the way it faces', () => {
		const cone = { kind: 'zone' as const, ability: 'a', level: 1, shape: 'cone' as const, x: 2, z: 3, heading: Math.PI / 2, radius: 0, length: 5, angle: 1, left: 1 }
		expect(areaShape(cone)).toEqual({ shape: 'cone', length: 5, angle: 1 })
		const coneEnds = areaEnds(cone)
		expect(coneEnds.from).toEqual({ x: 2, z: 3 })
		expect(coneEnds.to.x).toBeCloseTo(3)
		const rect = { ...cone, shape: 'rect' as const, width: 0.5 }
		expect(areaShape(rect)).toEqual({ shape: 'rect', length: 5, width: 0.5 })
		expect(areaEnds(rect).to).toEqual({ x: 2, z: 3 })
		expect(areaShape({ ...cone, shape: 'ring', radius: 4, width: 1 })).toEqual({ shape: 'ring', radius: 4, width: 1 })
	})
})

const PLAYER = 1
const ENEMY = 2

const caster = (id: string, abilities: string[] = [], moveSpeed = 4): UnitTypeDef => ({ ...unit(id), abilities, stats: { ...unit(id).stats, moveSpeed } })

const abilities: AbilityDef[] = [
	// Flame Strike: wound up, it falls after a moment, then the ground burns
	{
		id: 'flamestrike',
		name: 'Flame Strike',
		target: 'point',
		range: 10,
		castTime: 0.5,
		effects: [
			{
				type: 'after',
				delay: 0.6,
				effects: [
					{ ...hit(10), radius: 2.5 },
					{ type: 'zone', duration: 1, radius: 2.5, effects: [{ ...hit(1), radius: 2.5 }] }
				]
			}
		]
	},
	// Jailer's hook: who it catches is pulled in
	{
		id: 'hook',
		name: 'Ironhook',
		target: 'point',
		range: 10,
		effects: [{ type: 'missile', speed: 20, distance: 10, radius: 0.5, effects: [{ type: 'pull', seconds: 0.6 }] }]
	},
	// Chain Lightning: springs on to the next
	{
		id: 'chain',
		name: 'Chain Lightning',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		effects: [{ type: 'missile', speed: 40, homing: true, radius: 0.3, bounce: { count: 2, range: 5 }, effects: [hit(10)] }]
	},
	// Axeman's bleed, put on three times; Scarecrow' Terrify
	{
		id: 'bleed',
		name: 'Hemorrhage',
		target: 'unit',
		targets: { enemies: true },
		range: 10,
		effects: [{ type: 'buff', buff: 'bleed', stack: true, duration: 5 }]
	},
	{ id: 'terrify', name: 'Terrify', target: 'unit', targets: { enemies: true }, range: 10, effects: [{ type: 'buff', buff: 'terrify', duration: 2 }] }
]

const buffs: BuffDef[] = [
	{ id: 'bleed', name: 'Hemorrhage', harmful: true, duration: 5, maxStacks: 5 },
	{ id: 'terrify', name: 'Terrify', harmful: true, duration: 2, control: 'fear' },
	{ id: 'stunned', name: 'Stunned', harmful: true, duration: 1, stun: true }
]

const game: Rules = {
	id: 'screen',
	name: 'The screen for abilities',
	units: [
		caster(
			'hero',
			abilities.map((ability) => ability.id)
		),
		caster('dummy', [], 0)
	],
	abilities,
	buffs
}

const LOOKS: AbilityLooks = {
	flamestrike: { color: [1, 0.5, 0.1], effects: { zone: { color: [1, 0.2, 0], fx: 'burning' } } },
	hook: { color: [0.3, 1, 0.6] },
	chain: { color: [0.6, 0.8, 1] },
	bleed: { color: [0.9, 0.1, 0.1], counter: true },
	terrify: { color: [0.6, 0.3, 1] }
}

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

/** The kit's shapes on the test renderer, each set kept by its name: the copies of those whose name starts so */
function namedDraw(draw: KitDraw) {
	const sets = new Map<string, KitShapeSet>()
	const named: KitDraw = {
		...draw,
		shape(key, make, look) {
			const set = draw.shape(key, make, look)
			sets.set(key, set)
			return set
		},
		flush: () => draw.flush(),
		dispose: () => draw.dispose(),
		get stats() {
			return draw.stats
		}
	}
	const shown = (prefix: string) => [...sets].reduce((sum, [key, set]) => sum + (key.startsWith(prefix) ? set.count : 0), 0)
	return { draw: named, shown }
}

/** A world, a player's session and state, and the screen for abilities drawing with the kit on the test renderer */
async function screened(looks: AbilityLooks = LOOKS) {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	const at = (id: number) => {
		const entity = state.get(id)
		return entity && { x: entity.pos.x, y: 0, z: entity.pos.z, visible: true }
	}
	const { fx, renderer } = system({ entity: at })
	fx.defs = { burning: { parts: [{ light: { color: '#ff6600', intensity: 1, range: 3 } }] } }
	const { draw, shown } = namedDraw(createKitDraw(renderer))
	const screen = new LiteAbilityScreen({
		kit: { state, terrain: flatTerrain(64), draw, fx, drawn: at, visualOf: () => ({ height: 1.6 }) },
		lookOf: (ability, _caster, _level, effect) => effectLookOf(looks[ability] ?? { color: [1, 1, 1] }, state.registry, ability, effect),
		buffLook: (buff) => looks[buff]
	})
	/** A tick of the world, its snapshot taken in, and a frame drawn */
	const step = (seconds = 1 / 20) => {
		run(world, seconds)
		const changes = state.apply(session.snapshot())
		screen.sync(changes.events, [...changes.added, ...changes.changed])
		screen.frame(seconds)
		fx.update(seconds)
		draw.flush()
		return changes
	}
	return { world, session, state, fx, screen, step, shown, renderer }
}

const cast = (world: World, by: Entity, ability: string, point?: Vec2, target?: Entity) =>
	world.issue({ type: 'cast', player: by.owner, entities: [by.id], ability, ...(target ? { target: target.id } : { point: point ?? by.pos }) })

describe('what every ability gets (abilityScreen.test.ts: `AbilityScreen`)', () => {
	it('Flame Strike: its shape while it winds up, the fall until it goes off, then the burning ground and its effect for its life', async () => {
		const { world, state, fx, step, shown, screen } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		step()
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		// winding up: its circle on the ground
		step(0.1)
		expect(state.areas).toHaveLength(0)
		expect(shown('aim-')).toBeGreaterThan(0)
		expect(screen.stats.ground).toBe(shown('aim-'))
		// the fall waits: told and drawn
		for (let i = 0; i < 10 && !state.areas.length; i++) step(0.1)
		expect(state.areas).toEqual([expect.objectContaining({ kind: 'delayed' })])
		expect(shown('aim-')).toBeGreaterThan(0)
		// the ground burns: its effect plays while it does (a lamp of the renderer's on lite)
		for (let i = 0; i < 12 && state.areas[0]?.kind !== 'zone'; i++) step(0.1)
		expect(state.areas).toEqual([expect.objectContaining({ kind: 'zone' })])
		expect(fx.stats().effects).toBeGreaterThan(0)
		expect(screen.stats.zones).toBe(1)
		// over: nothing drawn, its effect stopped
		for (let i = 0; i < 20 && state.areas.length; i++) step(0.1)
		step(0.5)
		expect(state.areas).toHaveLength(0)
		expect(shown('aim-')).toBe(0)
		expect(fx.stats().effects).toBe(0)
	})

	it('the ground in the look’s colour, coming in stronger as the wind-up nears', async () => {
		const { world, step, renderer } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		step()
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		/** The copies of the ground's circle edge: their colour and how opaque */
		const edges = () =>
			renderer
				.live((batch) => !!batch.extra)
				.flatMap((batch) => Array.from({ length: batch.count }, (_, i) => Array.from(batch.extra!.subarray(i * 8, i * 8 + 4))))
				.filter(([r, g, b, a]) => Math.abs(r - 1) < 1e-6 && Math.abs(g - 0.5) < 1e-6 && Math.abs(b - 0.1) < 1e-6 && a > 0.3)
		step(0.05)
		const early = Math.max(...edges().map((each) => each[3]))
		step(0.2)
		const late = Math.max(...edges().map((each) => each[3]))
		expect(early).toBeGreaterThan(0)
		expect(late).toBeGreaterThan(early)
		expect(late).toBeLessThanOrEqual(0.9 + 1e-6)
	})

	it('a wind-up called off (a fear) takes its shape off at once; one a stun holds up keeps it, waiting with it (B46)', async () => {
		const { world, state, step, shown } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const enemy = world.spawn('dummy', ENEMY, { x: 30, z: 30 })
		step()
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		step(0.1)
		expect(shown('aim-')).toBeGreaterThan(0)
		hero.addBuff({ id: 'terrify', level: 1, remaining: 2, elapsed: 0, source: enemy.id })
		const changes = step(0.05)
		expect(changes.events).toContainEqual({ type: 'castCancelled', id: hero.id, ability: 'flamestrike' })
		expect(shown('aim-')).toBe(0)
		world.kill(hero)
		step()

		const other = world.spawn('hero', PLAYER, { x: 10, z: 40 })
		step()
		cast(world, other, 'flamestrike', { x: 16, z: 40 })
		step(0.1)
		other.addBuff({ id: 'stunned', level: 1, remaining: 1, elapsed: 0, source: 0 })
		for (let i = 0; i < 8; i++) {
			step(0.1)
			expect(shown('aim-')).toBeGreaterThan(0)
			expect(state.areas).toHaveLength(0)
		}
		for (let i = 0; i < 10 && !state.areas.length; i++) step(0.1)
		expect(state.areas).toEqual([expect.objectContaining({ kind: 'delayed' })])
	})

	it('a look that draws no ground draws none (`ground: false`)', async () => {
		const { world, step, shown } = await screened({ ...LOOKS, flamestrike: { color: [1, 0.5, 0.1], ground: false } })
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		step()
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		for (let i = 0; i < 15; i++) {
			step(0.1)
			expect(shown('aim-')).toBe(0)
		}
	})

	it("Jailer's hook: a trail behind who is pulled while it is, gone after", async () => {
		const { world, state, fx, step, screen } = await screened()
		const jailer = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const caught = world.spawn('hero', ENEMY, { x: 16, z: 30 })
		step()
		cast(world, jailer, 'hook', { x: 20, z: 30 })
		for (let i = 0; i < 20 && !state.get(caught.id)?.state.components?.['core.dashing']; i++) step(0.05)
		expect(state.get(caught.id)!.state.components?.['core.dashing']).toMatchObject({ ability: 'hook', pulled: true })
		step(0.05)
		expect(fx.stats().effects).toBe(1)
		expect(screen.stats.rushes).toBe(1)
		for (let i = 0; i < 30 && state.get(caught.id)?.state.components?.['core.dashing']; i++) step(0.05)
		for (let i = 0; i < 10; i++) step(0.05)
		expect(fx.stats().effects).toBe(0)
		expect(screen.stats.rushes).toBe(0)
	})

	it('Chain Lightning: a link from each it strikes to the next', async () => {
		const { world, step, renderer } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const first = world.spawn('dummy', ENEMY, { x: 14, z: 30 })
		world.spawn('dummy', ENEMY, { x: 17, z: 30 })
		world.spawn('dummy', ENEMY, { x: 17, z: 33 })
		step()
		cast(world, hero, 'chain', undefined, first)
		let most = 0
		for (let i = 0; i < 30; i++) {
			step(1 / 30)
			most = Math.max(most, rodsOf(renderer.recorded.streams).length)
		}
		// two springs, a link of ten pieces each: seen at once while the first fades
		expect(most).toBeGreaterThanOrEqual(10)
	})

	it('stacks over their carrier, a pip each; the mark of a fear while it holds', async () => {
		const { world, step, shown } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const target = world.spawn('hero', ENEMY, { x: 14, z: 30 })
		step()
		for (let i = 0; i < 3; i++) {
			cast(world, hero, 'bleed', undefined, target)
			step(0.3)
		}
		expect(shown('ability-pip')).toBe(3)
		cast(world, hero, 'terrify', undefined, target)
		for (let i = 0; i < 10 && !shown('ability-control-ring'); i++) step(0.1)
		expect(shown('ability-control-ring')).toBe(1)
		expect(shown('ability-control-bead')).toBe(3)
		for (let i = 0; i < 30 && shown('ability-control-ring'); i++) step(0.1)
		expect(shown('ability-control-ring')).toBe(0)
	})

	it('takes away all it drew as it goes', async () => {
		const { world, step, shown, screen, fx } = await screened()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		const target = world.spawn('hero', ENEMY, { x: 14, z: 30 })
		step()
		cast(world, hero, 'bleed', undefined, target)
		step(0.3)
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		step(0.1)
		expect(shown('aim-') + shown('ability-pip')).toBeGreaterThan(1)
		screen.dispose()
		expect(shown('aim-') + shown('ability-pip')).toBe(0)
		fx.update(1)
	})

	it('is made by the abilities’ looks (`LiteSpells`) as the first ability is seen, its looks theirs, each effect’s own', async () => {
		const { world, state, session, fx, renderer } = await screened()
		const at = (id: number) => {
			const entity = state.get(id)
			return entity && { x: entity.pos.x, y: 0, z: entity.pos.z, visible: true }
		}
		const { draw, shown } = namedDraw(createKitDraw(renderer))
		const kit = { state, terrain: flatTerrain(64), draw, fx, drawn: at, visualOf: () => ({ height: 1.6 }), ring() {}, log: { warn() {}, info() {} } }
		const spells = new LiteSpells(kit as unknown as LiteRenderKit, { looks: LOOKS })
		const step = (seconds: number) => {
			run(world, seconds)
			spells.sync(state.apply(session.snapshot()))
			spells.frame(1, seconds)
			fx.update(seconds)
			draw.flush()
		}
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 30 })
		step(0.05)
		// nothing of abilities seen yet: none made
		expect(spells.abilityScreen).toBeUndefined()
		cast(world, hero, 'flamestrike', { x: 16, z: 30 })
		step(0.1)
		expect(spells.abilityScreen).toBeDefined()
		expect(shown('aim-')).toBeGreaterThan(0)
		// the zone in its own look's colour, playing its own look's effect
		for (let i = 0; i < 25 && state.areas[0]?.kind !== 'zone'; i++) step(0.1)
		step(0.1)
		expect(spells.abilityScreen!.stats.zones).toBe(1)
		const zone = renderer
			.live((batch) => !!batch.extra)
			.some((batch) => Array.from({ length: batch.count }, (_, i) => batch.extra!.subarray(i * 8, i * 8 + 3)).some(([r, g, b]) => r === 1 && Math.abs(g - 0.2) < 1e-6 && b === 0))
		expect(zone).toBe(true)
		spells.dispose()
		expect(shown('aim-')).toBe(0)
	})
})
