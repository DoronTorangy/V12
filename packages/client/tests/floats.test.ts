// @vitest-environment happy-dom
/**
 * The floating text's floats (indicators-plan F2): a float of a def put up over an entity, merged with the next of its
 * key into one number that counts up to the sum, moved by its motions, limited, pooled, put up in code and told more,
 * and drawn on the overlay, as an element of the page, or by the game
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { type FloatDef, type FloatInput } from '@v12-engine/client'
import { FloatingText } from '#client/client/game/floatingText'
import { GameState } from '#client/client/GameState'
import { PLAYER, testWorld } from './helpers'

/** Where something is on the screen: x is the map's x, y the height (so a rise shows), for these */
const projectTo = (x: number, y: number, _z: number, out: { x: number; y: number }) => {
	out.x = x * 10
	out.y = -y * 10
	return true
}

async function setup() {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const other = world.spawn('soldier', PLAYER, { x: 24, z: 20 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const at = (id: number) => state.get(id)!
	const hit = (id: number, amount: number): FloatInput => ({ kind: 'damage', entity: at(id), amount })
	return { world, session, state, soldier: at(soldier.id), other: at(other.id), hit }
}

const DAMAGE: FloatDef = {
	merge: { window: 0.8, countUp: 0.25 },
	motion: { rise: 1 },
	seconds: 1
}

describe('a float of a def', () => {
	it('stands over its entity’s head, and rises from there', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain, { heightOf: () => 2 })
		floating.show({ motion: { rise: 1 }, seconds: 1, fade: 'none' }, hit(soldier.id, 12))
		const ground = session.terrain.heightAt(soldier.pos.x, soldier.pos.z)
		const first = floating.update(0, projectTo).items[0]
		expect(first.text).toBe('12')
		expect(first.y).toBeCloseTo(-(ground + 2.3) * 10)
		expect(floating.update(0.5, projectTo).items[0].y).toBeCloseTo(-(ground + 2.8) * 10)
	})

	it('of a hit after a hit within the window is one number, counted up through every whole one', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		floating.show(DAMAGE, hit(soldier.id, 50))
		floating.update(0.1, projectTo)
		floating.show(DAMAGE, hit(soldier.id, 5))
		expect(floating.shown).toHaveLength(1)
		const seen = [floating.shown[0].text]
		for (let frame = 0; frame < 30; frame++) {
			floating.update(1 / 60, projectTo)
			const text = floating.shown[0].text
			if (text !== seen[seen.length - 1]) seen.push(text)
		}
		expect(seen).toEqual(['50', '51', '52', '53', '54', '55'])
	})

	it('of another entity, or past the window, is a number of its own', async () => {
		const { session, state, soldier, other, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		floating.show(DAMAGE, hit(soldier.id, 10))
		floating.show(DAMAGE, hit(other.id, 10))
		expect(floating.shown).toHaveLength(2)
		// the window is from the last merge: the first float is still up (a merge restarted it) but too old to join
		floating.update(0.9, projectTo)
		floating.show(DAMAGE, hit(soldier.id, 10))
		expect(floating.shown.map((float) => float.value)).toEqual([10, 10, 10])
	})

	it('counts the hits, or keeps the largest, as its merge says', async () => {
		const { session, state, soldier, other, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		const hits: FloatDef = { text: ({ amount }) => `×${amount}`, merge: { mode: 'count', countUp: false } }
		const largest: FloatDef = { merge: { mode: 'max', countUp: false } }
		for (const amount of [3, 9, 4]) {
			floating.show(hits, hit(soldier.id, amount))
			floating.show(largest, hit(other.id, amount))
		}
		expect(floating.shown.map((float) => float.text)).toEqual(['×3', '9'])
	})

	it('pops again on a merge, and starts its life over unless told not to', async () => {
		const { session, state, soldier, other, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		const pulsing: FloatDef = { motion: [], fade: 'none', seconds: 1, merge: { countUp: false, pulse: { pop: { from: 2, seconds: 0.2 } } } }
		const kept: FloatDef = { seconds: 1, merge: { countUp: false, restart: false } }
		floating.show(pulsing, hit(soldier.id, 1))
		floating.show(kept, hit(other.id, 1))
		floating.update(0.7, projectTo)
		floating.show(pulsing, hit(soldier.id, 1))
		floating.show(kept, hit(other.id, 1))
		floating.update(0.05, projectTo)
		expect(floating.shown[0].pose.scale).toBeGreaterThan(1.5)
		// the kept one ends at its first second; the pulsing one lives a second from its merge
		floating.update(0.3, projectTo)
		expect(floating.shown.map((float) => float.kind)).toEqual(['damage'])
		expect(floating.shown).toHaveLength(1)
	})

	it('is let go past the most of its def, the oldest first, and past `within` of the camera is not put up', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain, { focus: () => ({ x: 0, z: 0 }) })
		const few: FloatDef = { most: 2 }
		for (const amount of [1, 2, 3]) floating.show(few, hit(soldier.id, amount))
		expect(floating.shown.map((float) => float.value)).toEqual([2, 3])
		expect(floating.show({ within: 10 }, hit(soldier.id, 4))).toBeUndefined()
		expect(floating.show({ within: 40 }, hit(soldier.id, 4))).toBeDefined()
	})

	it('is put up in code and told new numbers, and its handle is done with it once it is gone', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		const handle = floating.show({ seconds: 1, merge: { countUp: false } }, hit(soldier.id, 5))!
		handle.update(8)
		expect(floating.shown[0].text).toBe('8')
		floating.update(2, projectTo)
		expect(handle.alive).toBe(false)
		// its float is reused for the next, which the old handle does not touch
		floating.show({ seconds: 1 }, hit(soldier.id, 1))
		handle.update(99)
		handle.end()
		expect(floating.shown.map((float) => float.text)).toEqual(['1'])
	})

	it('reuses what it made: thousands of floats leave a pool, not garbage', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		for (let round = 0; round < 20; round++) {
			for (let i = 0; i < 100; i++) floating.show({ seconds: 0.5 }, hit(soldier.id, i))
			floating.update(1, projectTo)
		}
		expect(floating.counts).toMatchObject({ up: 0, pooled: 100 })
	})

	it('is put up in code as words alone, or a def, over an entity by its id or at a point', async () => {
		const { session, state, soldier } = await setup()
		const floating = new FloatingText(state, session.terrain)
		floating.show('Rally!', { on: soldier.id })
		floating.show({ text: 'Here', style: { color: '#0f0', size: 30 }, motion: { pop: { from: 2, seconds: 0.5 } } }, { x: 5, z: 5 })
		const drawn = floating.update(0, projectTo)
		expect(drawn.items.slice(0, drawn.count).map((text) => [text.text, text.color, text.size, text.scale])).toEqual([
			['Here', '#0f0', 30, 2],
			['Rally!', '#ffffff', 17, 1]
		])
		expect(floating.shown.map((float) => float.kind)).toEqual(['custom', 'custom'])
	})
})

describe('drawn', () => {
	it('as an element of the page, moved and faded, hidden as it goes and reused', async () => {
		const { session, state, soldier, hit } = await setup()
		const layer = document.createElement('div')
		const floating = new FloatingText(state, session.terrain, { layer: () => layer })
		floating.show({ render: 'dom', seconds: 1, style: { background: { color: '#000a' } } }, hit(soldier.id, 42))
		expect(floating.update(0.5, projectTo).count).toBe(0)
		const element = layer.querySelector<HTMLElement>('.vg-float')!
		expect(element.textContent).toBe('42')
		expect(element.style.transform).toContain('translate(')
		expect(Number(element.style.opacity)).toBeCloseTo(0.75)
		floating.update(1, projectTo)
		expect(element.style.display).toBe('none')
		floating.show({ render: 'dom', seconds: 1 }, hit(soldier.id, 7))
		floating.update(0, projectTo)
		expect(layer.querySelectorAll('.vg-float')).toHaveLength(1)
		expect(element.textContent).toBe('7')
	})

	it('by the game, with its words and pose as they are now', async () => {
		const { session, state, soldier, hit } = await setup()
		const floating = new FloatingText(state, session.terrain)
		const drawn: string[] = []
		floating.show({ render: (_ctx, float) => drawn.push(`${float.text}@${float.pose.scale}`), motion: { scaleBy: 2 } }, hit(soldier.id, 3))
		const text = floating.update(0, projectTo).items[0]
		text.draw!({} as CanvasRenderingContext2D)
		expect(drawn).toEqual(['3@2'])
	})
})
