/** What the abilities look like: every effect a look names is there, with its pictures and models, and what flies leaves the hand */
import { existsSync } from 'node:fs'
import type { MissileSight, SpellContext } from '@v12-engine/client'
import { expect, it } from 'vitest'
import { folkRules } from '../src/index'
import { effects, spells, wildsSpell } from '../src/view'

const NAMES = ['winds', 'stirs', 'omen', 'hands', 'cast', 'strike', 'flies', 'line', 'tie', 'leaps', 'worn', 'gone']

it('names only effects there are', () => {
	for (const [id, look] of Object.entries(spells)) {
		const options = (look.options ?? {}) as Record<string, unknown>
		for (const name of NAMES) if (options[name]) expect(effects, `${id} ${name}`).toHaveProperty([options[name] as string])
		if (look.fx) expect(effects, id).toHaveProperty([look.fx])
	}
})

it('has a look only for abilities and states there are', () => {
	const known = new Set<string>([...folkRules.abilities, ...folkRules.buffs].map((one) => one.id))
	expect(Object.keys(spells).filter((id) => !known.has(id))).toEqual([])
})

it('has the pictures and models its effects are of', () => {
	const asked = new Set(JSON.stringify(effects).match(/folk\/[a-z_]+\.(png|glb)/g))
	expect(asked.size).toBeGreaterThan(30)
	const missing = [...asked].filter(
		(file) => !existsSync(new URL(`../public/${file.endsWith('.glb') ? 'models' : 'textures'}/${file}`, import.meta.url))
	)
	expect(missing).toEqual([])
})

/** Where an ability's missile is drawn as it goes along x from a caster whose hand is 3 high and one to its side */
function flown(ability: string, steps: number[]) {
	const drawn: { x: number; y: number; z: number; pitch: number }[] = []
	const keep = (to: { at?: object; pitch?: number }) => void drawn.push({ ...(to.at as { x: number; y: number; z: number }), pitch: to.pitch ?? 0 })
	const context = {
		terrain: { heightAt: () => 0 },
		kit: { optional: () => ({ point: () => ({ x: 0, y: 3, z: 1 }) }) },
		fx: {
			play: (_name: string, options: { at: object; pitch?: number; toward?: unknown }) => {
				if (!options.toward) keep(options)
				return { move: keep, stop: () => undefined }
			}
		}
	} as unknown as SpellContext
	const style = wildsSpell(context)
	for (const x of steps) {
		const one: MissileSight = { id: 1, ability, caster: 7, x, z: 0, radius: 0.3, heading: Math.PI / 2, visual: spells[ability] }
		style.missiles?.([one])
	}
	return drawn
}

it('lets what flies flat leave the hand and come down to its height, its nose first', () => {
	const [first, second, third, last] = flown('fanquill', [0, 1, 2, 6])
	expect(first).toMatchObject({ x: 0, y: 3, z: 1 })
	expect(second.y).toBeLessThan(3)
	expect(second.pitch).toBeGreaterThan(0)
	// (and does not dive)
	expect(Math.max(second.pitch, third.pitch)).toBeLessThan(0.7)
	expect(last).toMatchObject({ x: 6, y: 1.2, z: 0 })
})

it('lets a wave set off from where its caster stands', () => {
	expect(flown('highwater', [0])[0]).toMatchObject({ x: 0, y: 0, z: 0 })
})

it('keeps the thread of who is enthralled for as long as they are on the side of who holds it', () => {
	const sides = new Map([
		[7, { owner: 1 }],
		[8, { owner: 2 }]
	])
	let playing = 0
	const context = {
		terrain: { heightAt: () => 0 },
		kit: { state: { get: (id: number) => sides.get(id) } },
		fx: {
			play: (name: string) => {
				if (name === 'charm-holds') playing++
				return { stop: () => void playing-- }
			}
		}
	} as unknown as SpellContext
	const style = wildsSpell(context)
	style.cast?.({ caster: 7, ability: 'enthrall', x: 4, z: 0, target: 8 }, spells.enthrall)
	style.update?.(0.1)
	expect(playing).toBe(1)
	sides.get(8)!.owner = 1
	style.update?.(12)
	expect(playing).toBe(1)
	sides.get(8)!.owner = 2
	style.update?.(0.1)
	expect(playing).toBe(0)
})
