/**
 * The lite twin of `spellShapes.test.ts`: what the spell styles and the effects' trails make as they are cast and
 * played (AU2), on the test renderer. The styles are lite's (`LITE_SPELL_STYLES` on `liteSpellContext`, as `LiteSpells`
 * makes them), told the same casts, strikes and missiles as the old file told `SpellFx`; what Babylon's scene made
 * (geometries, meshes and instances, materials) is the renderer's geometries, batches and materials here, a copy a
 * slot of a batch. The trails are `FxTrails` (`lite/fx/trails.ts`): every trail of every look one stream, a piece's
 * record carrying its trail's colour and how opaque it is (what the client's mesh's `visibility` and its material's
 * colour were).
 */
import { describe, expect, it } from 'vitest'
import type { FxDef } from '#client/client/fx/types'
import type { AbilityLook, AbilityLooks } from '#client/client/looks'
import type { SpellStyle } from '#client/client/spells/types'
import { createKitDraw } from '#client/lite/kit/index'
import type { LiteRenderKit } from '#client/lite/kit/kit'
import { LITE_SPELL_STYLES, liteSpellContext } from '#client/lite/spells/index'
import { flatTerrain } from './helpers'
import { system } from './liteFxFixture'

const LOOKS: AbilityLooks = {
	sonar: { color: [0.4, 0.8, 1], style: 'sonar' },
	smash: { color: [0.8, 0.5, 0.2], style: 'smash' },
	mark: { color: [1, 0.9, 0.3], style: 'mark', options: { fill: true, falls: 8, column: true, lasts: 0.3 } },
	barrage: { color: [1, 0.4, 0.1], style: 'barrage', options: { hits: [0.3, 0.6], flight: 0.25 } },
	missile: { color: [0.6, 0.9, 0.6], style: 'missile', options: { shape: 'hawk', linger: 0.4 } }
}

/** Every style cast `times` over, one after the other, each played out (as the old file's `cast`) */
function cast(times: number) {
	const { fx, renderer } = system()
	const draw = createKitDraw(renderer)
	let time = 0
	const kit = { state: { get: () => undefined }, terrain: flatTerrain(64), draw, fx, drawn: () => undefined, ring() {}, log: { warn() {}, info() {} } }
	const context = liteSpellContext(kit as unknown as LiteRenderKit, { position: () => undefined, hasBuff: () => false }, () => time)
	const styles = new Map<string, SpellStyle>(Object.entries(LITE_SPELL_STYLES).map(([name, make]) => [name, make(context)]))
	const styleOf = (ability: string) => styles.get(LOOKS[ability]!.style!)!
	const look = (ability: string): AbilityLook => LOOKS[ability]!
	const before = { geometries: renderer.recorded.geometries.length, batches: renderer.recorded.batches.length, materials: renderer.recorded.materials.length }
	let copies = 0
	const step = (seconds: number, missile?: { id: number }) => {
		for (let t = 0; t < seconds; t += 1 / 30) {
			if (missile) styleOf('missile').missiles!([{ ...missile, ability: 'missile', x: t * 4, z: 0, radius: 0, heading: 0, visual: look('missile') }])
			time += 1 / 30
			for (const style of styles.values()) style.update?.(1 / 30)
			fx.update(1 / 30)
			draw.flush()
			copies = Math.max(copies, draw.stats.copies)
		}
	}
	for (let i = 0; i < times; i++) {
		const at = { caster: 1, x: 2, z: 2, radius: 3 }
		for (const ability of ['sonar', 'smash', 'mark', 'barrage']) styleOf(ability).cast?.({ ...at, ability }, look(ability))
		step(0.3)
		styleOf('mark').strike?.({ ...at, ability: 'mark' }, look('mark'))
		styleOf('barrage').strike?.({ ...at, ability: 'barrage' }, look('barrage'))
		step(0.3, { id: i })
		styleOf('missile').missiles!([])
		styleOf('barrage').strike?.({ ...at, ability: 'barrage' }, look('barrage'))
		styleOf('missile').strike?.({ ...at, ability: 'missile' }, look('missile'))
		step(3)
	}
	const made = {
		geometries: renderer.recorded.geometries.length - before.geometries,
		batches: renderer.recorded.batches.length - before.batches,
		materials: renderer.recorded.materials.length - before.materials
	}
	// what is still drawn once all is played out: copies left in the kit's batches
	const alive = draw.stats.copies
	for (const style of styles.values()) style.dispose?.()
	draw.dispose()
	fx.dispose()
	const left = {
		geometries: renderer.recorded.geometries.filter((geometry) => !geometry.disposed).length,
		batches: renderer.recorded.batches.filter((batch) => !batch.disposed).length
	}
	return { ...made, copies, alive, left }
}

describe('the spell styles (spellShapes.test.ts: AU2)', () => {
	it('copy shapes made once a look: as many built for ten casts as for one, nothing left once over', () => {
		const once = cast(1)
		const ten = cast(10)
		// the shapes built for one round are all there are for ten (the old file: 14 geometries either way)
		expect(once.geometries).toBeGreaterThan(0)
		expect(ten.geometries).toBe(once.geometries)
		expect(ten.batches).toBe(once.batches)
		expect(ten.materials).toBe(once.materials)
		// copies are drawn each cast, of the shapes there are
		expect(once.copies).toBeGreaterThan(0)
		// all of them gone when played out; nothing at all once disposed
		expect(ten.alive).toBe(once.alive)
		expect(once.alive).toBe(0)
		expect(ten.left).toEqual({ geometries: 0, batches: 0 })
	})
})

/** The pieces of trails drawn last frame: how opaque each is and its colour */
function piecesOf(renderer: ReturnType<typeof system>['renderer']) {
	const stream = renderer.recorded.streams.find((each) => each.options.name === 'fx trails' && !each.disposed)
	if (!stream) return []
	const floats = new Float32Array(stream.data)
	return Array.from({ length: stream.count }, (_, i) => ({ alpha: floats[i * 28 + 11], colour: [floats[i * 28 + 24], floats[i * 28 + 25], floats[i * 28 + 26]] }))
}

describe('a trail (spellShapes.test.ts: AU2)', () => {
	const trailed = (color = '#ffaa00'): FxDef => ({ parts: [{ orbit: { radius: 1, turns: 1 }, trail: { color, width: 0.2 } }] })
	const trailStreams = (renderer: ReturnType<typeof system>['renderer']) => renderer.recorded.streams.filter((stream) => stream.options.name === 'fx trails')

	it('takes its sections from those put away and shares one draw: ten one after the other make one stream, three at once too', () => {
		const { fx, renderer } = system()
		for (let i = 0; i < 10; i++) {
			const playing = fx.play(trailed(), { at: { x: 0, z: 0 } })
			for (let f = 0; f < 20; f++) fx.update(1 / 60)
			playing.stop({ mode: 'at-once' })
			fx.update(1 / 60)
		}
		// (the old file: one mesh and one material where there were ten of each)
		expect(trailStreams(renderer)).toHaveLength(1)
		const three = [0, 1, 2].map(() => fx.play(trailed(), { at: { x: 0, z: 0 } }))
		for (let f = 0; f < 5; f++) fx.update(1 / 60)
		expect(trailStreams(renderer)).toHaveLength(1)
		expect(piecesOf(renderer).length).toBeGreaterThan(0)
		for (const playing of three) playing.stop({ mode: 'at-once' })
		fx.update(1 / 60)
		expect(piecesOf(renderer)).toHaveLength(0)
		fx.dispose()
		expect(trailStreams(renderer).every((stream) => stream.disposed)).toBe(true)
	})

	it('is as opaque as its colour says, each trail apart in the one draw; one changing colour takes its own, the other kept', () => {
		const { fx, renderer } = system()
		const half = fx.play(trailed('#ff000080'), { at: { x: 0, z: 0 } })
		for (let f = 0; f < 5; f++) fx.update(1 / 60)
		const halves = piecesOf(renderer)
		half.stop({ mode: 'at-once' })
		fx.update(1 / 60)
		const full = fx.play(trailed('#ff0000'), { at: { x: 0, z: 0 } })
		for (let f = 0; f < 5; f++) fx.update(1 / 60)
		const fulls = piecesOf(renderer)
		expect(halves.length).toBeGreaterThan(0)
		expect(fulls.length).toBeGreaterThan(0)
		// both red; the half one as opaque as its colour's last two digits say against the full one's
		expect(halves[0].colour).toEqual([1, 0, 0])
		expect(fulls[0].colour).toEqual([1, 0, 0])
		expect(halves[0].alpha / fulls[0].alpha).toBeCloseTo(128 / 255, 2)
		// a knob of colour changed as it plays: its pieces that colour from then on, the other's left as it was
		const changing = fx.play({ parts: [{ trail: { color: (p) => (p.color as string | undefined) ?? '#ff0000' } }] }, { at: { x: 0, z: 0 } })
		for (let f = 0; f < 3; f++) fx.update(1 / 60)
		changing.set({ color: '#00ff00' })
		for (let f = 0; f < 3; f++) fx.update(1 / 60)
		const colours = new Set(piecesOf(renderer).map((piece) => piece.colour.join(',')))
		expect(colours).toEqual(new Set(['1,0,0', '0,1,0']))
		full.stop({ mode: 'at-once' })
		changing.stop({ mode: 'at-once' })
	})
})
