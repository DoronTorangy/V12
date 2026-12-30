/**
 * Plates (item 81): what is drawn over units, laid out from widgets a game declares, shown when it says, with any
 * part decided in code, widgets of its own placed and cleaned up, one unit's changed while the game runs, and the
 * client's default as the same widgets
 */
import { fake } from '#client/api/testing'
import { describe, expect, it } from 'vitest'
import { LocalSession, heroOf } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { type DrawOp, UnitHudLayer, type UnitHudLook, type UnitHudPlate, type UnitHudSource } from '#client/client/game/unitHud'
import { ENEMY, PLAYER, testWorld } from './helpers'

/** Where something is on the screen is where it is on the map, for these */
const projectTo = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
	out.x = x * 20
	out.y = z * 20
	return true
}

async function setup(game?: UnitHudSource) {
	const world = await testWorld()
	const champion = world.spawn('hero', PLAYER, { x: 10, z: 10 })
	const soldier = world.spawn('soldier', ENEMY, { x: 20, z: 10 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, 1)
	state.apply(session.snapshot())
	const layer = new UnitHudLayer(state, world.terrain, () => 2, { game })
	const draw = (selected: number[] = [], hovered?: number) => {
		const ops = layer.collect(1, new Set(selected), hovered, false, projectTo)
		return ops.items.slice(0, ops.count)
	}
	return { world, session, state, layer, champion, soldier, draw }
}

const ofKind = <K extends DrawOp['kind']>(ops: DrawOp[], kind: K) => ops.filter((op): op is Extract<DrawOp, { kind: K }> => op.kind === kind)

describe('a MOBA champion’s plate', () => {
	// the name over it; under that, the level in a circle beside the health, with a mark every 100, and thin mana under it
	const champion: UnitHudSource = (entity) =>
		entity.def.hero
			? {
					show: 'always',
					items: [
						{ text: entity.def.name, size: 12 },
						{
							row: [
								{ badge: entity.level ?? 1, size: 18, border: 'owner' },
								{
									column: [{ bar: 'health', width: 90, height: 8, ticks: 100 }, entity.maxMana > 0 && { bar: 'mana', width: 90, height: 3 }],
									gap: 1
								}
							]
						}
					]
				}
			: null

	it('is laid out as declared: the name on top, the level beside the bars, the mana under the health', async () => {
		const { draw, champion: hero } = await setup(champion)
		const ops = draw()
		const [name, level] = ofKind(ops, 'text')
		const circle = ofKind(ops, 'circle')[0]
		const bars = ofKind(ops, 'rect').filter((op) => op.tag)
		expect(name.text).toBe('Hero')
		expect(level.text).toBe(String(heroOf(hero)!.level))
		const health = bars.find((op) => op.tag === 'health')!
		const mana = bars.find((op) => op.tag === 'mana')!
		// under the name, the circle to the left of the bars, the mana under the health and thinner
		expect(name.y).toBeLessThan(health.y)
		expect(circle.x + circle.radius).toBeLessThan(health.x)
		expect(mana.y).toBeGreaterThan(health.y)
		expect(mana.height).toBeLessThan(health.height)
		// a mark every hundred points of health
		const ticks = ofKind(ops, 'rect').filter((op) => op.width === 1 && op.y === health.y)
		expect(ticks).toHaveLength(Math.ceil(hero.maxHealth / 100) - 1)
		// the whole of it over the champion's head, and nothing over the soldier
		// (on whole pixels: within one of the exact middle)
		expect(Math.abs(name.x - hero.pos.x * 20)).toBeLessThanOrEqual(1)
		expect(bars.every((op) => op.entity === hero.id)).toBe(true)
	})
})

describe('a plate', () => {
	it('shows as it says: under the pointer, selected, never', async () => {
		const { draw, soldier } = await setup({ show: 'hover', items: [{ text: 'enemy' }] })
		expect(ofKind(draw(), 'text')).toHaveLength(0)
		expect(ofKind(draw([], soldier.id), 'text').map((op) => op.text)).toEqual(['enemy'])
		expect(ofKind(draw([soldier.id]), 'text')).toHaveLength(1)
	})

	it('has any part decided by the unit, every frame', async () => {
		const { draw, state, soldier } = await setup({
			items: [{ bar: (entity) => (entity.id === soldier.id ? 0.25 : 1), color: (entity) => (state.isEnemy(entity) ? '#f00' : '#0f0') }]
		})
		const bars = ofKind(draw(), 'rect').filter((op) => op.tag)
		expect(bars.map((op) => [op.entity, op.color])).toEqual(
			expect.arrayContaining([
				[soldier.id, '#f00'],
				[expect.any(Number), '#0f0']
			])
		)
	})

	it('is drawn over a resource where its HUD says, and the client’s gives it none (RV62)', async () => {
		const { draw, world, session, state } = await setup((entity) => (entity.def.id === 'mine' ? { items: [{ text: 'gold left' }] } : null))
		const mine = world.spawn('mine', 0, { x: 14, z: 14 })
		world.step()
		state.apply(session.snapshot())
		expect(mine.def.kind).toBe('resource')
		expect(ofKind(draw(), 'text').map((op) => op.text)).toEqual(['gold left'])
		const plain = new UnitHudLayer(state, world.terrain, () => 2)
		expect(plain.plateNow(state.get(mine.id)!, true, false, true)).toBeNull()
	})

	it('takes its typeface and its bars’ colours from the look (RV63)', async () => {
		const { state, world, soldier } = await setup()
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {
			game: { items: [{ bar: 'health' }, { text: 'x' }] },
			look: {
				font: "'Cinzel', serif",
				barColors: {
					health: [
						{ above: 0.9, color: '#0000ff' },
						{ above: -1, color: '#ff00ff' }
					]
				}
			}
		})
		const hurt = state.get(soldier.id)!
		const ops = layer.collect(1, new Set(), undefined, true, projectTo)
		const drawn = ops.items.slice(0, ops.count)
		expect(ofKind(drawn, 'text').every((op) => op.font.endsWith("'Cinzel', serif"))).toBe(true)
		expect(ofKind(drawn, 'rect').some((op) => op.color === (hurt.health / hurt.maxHealth > 0.9 ? '#0000ff' : '#ff00ff'))).toBe(true)
	})

	it('tells an enemy’s health from the player’s own by its colour, where the look says so', async () => {
		const { state, world } = await setup()
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {
			game: { items: [{ bar: 'health' }] },
			look: { barColors: { health: [{ above: -1, color: '#00ff00' }], enemyHealth: [{ above: -1, color: '#ff0000' }] } }
		})
		const ops = layer.collect(1, new Set(), undefined, true, projectTo)
		const bars = ofKind(ops.items.slice(0, ops.count), 'rect').filter((op) => op.tag === 'health' || op.color === '#ff0000' || op.color === '#00ff00')
		// the hero's at x 10, the enemy soldier's at x 20
		const colourNear = (x: number) => bars.filter((op) => Math.abs(op.x + op.width / 2 - x * 20) < 60).map((op) => op.color)
		expect(colourNear(10)).toContain('#00ff00')
		expect(colourNear(10)).not.toContain('#ff0000')
		expect(colourNear(20)).toContain('#ff0000')
		expect(colourNear(20)).not.toContain('#00ff00')
	})

	it('is kept, laid out once, while what the game’s bars say of the unit stays the same (CL3)', async () => {
		const { state, world, champion } = await setup()
		let charge = 0.5
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {
			// a new look every time it is asked, as a game's function gives one
			bars: () => ({ colors: { health: '#f0c' }, extra: [{ value: charge, color: '#0cf' }] })
		})
		const hero = state.get(champion.id)!
		const first = layer.plateNow(hero, true, false, false)
		expect(first).not.toBeNull()
		expect(layer.plateNow(hero, true, false, false)).toBe(first)
		charge = 0.75
		const charged = layer.plateNow(hero, true, false, false)
		expect(charged).not.toBe(first)
		expect(layer.plateNow(hero, true, false, false)).toBe(charged)
	})

	it('starts from the client’s where the game wants, and is changed for one unit while the game runs', async () => {
		const added: UnitHudPlate['items'][number] = { badge: '!', size: 14 }
		const { draw, layer, soldier, champion } = await setup((_entity, context) => {
			const usual = context.default()
			return usual && { ...usual, items: [added, ...usual.items] }
		})
		// the champion has the client's (a hero always does), with the game's badge over it
		expect(ofKind(draw(), 'circle')).toHaveLength(1)
		layer.overrides.set(champion.id, null)
		expect(ofKind(draw(), 'circle')).toHaveLength(0)
		layer.overrides.set(soldier.id, { show: 'always', items: [{ text: 'marked' }] })
		expect(ofKind(draw(), 'text').map((op) => op.text)).toEqual(['marked'])
	})

	it('draws a widget of the game’s own in the box the layout gives it', async () => {
		const boxes: number[] = []
		const { draw } = await setup({ show: 'always', items: [{ draw: (_context, _entity, box) => void boxes.push(box.width), width: 40, height: 10 }] })
		const custom = ofKind(draw(), 'custom')
		expect(custom).toHaveLength(2)
		expect(custom[0].box).toMatchObject({ width: 40, height: 10 })
	})

	it('keeps an element of the page of the game’s own while the unit is there, hides it when the plate does, takes it out after', async () => {
		const elements: { style: Record<string, string>; removed: boolean }[] = []
		const page = {
			createElement: () => {
				const element = { style: {} as Record<string, string>, removed: false, remove: () => (element.removed = true) }
				elements.push(element)
				return element
			}
		}
		{
			const world = await testWorld()
			const unit = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
			world.step()
			const session = new LocalSession(world, PLAYER)
			const state = new GameState(world.registry, PLAYER, 1)
			state.apply(session.snapshot())
			let updates = 0
			const layer = new UnitHudLayer(state, world.terrain, () => 2, {
				game: { show: 'selected', items: [{ dom: () => () => void updates++, width: 30, height: 12 }] },
				layer: fake<HTMLElement>({ append: () => {}, ownerDocument: page })
			})
			layer.collect(1, new Set([unit.id]), undefined, false, projectTo)
			layer.collect(1, new Set([unit.id]), undefined, false, projectTo)
			expect(elements).toHaveLength(1)
			expect(updates).toBe(2)
			expect(elements[0].style.width).toBe('30px')
			// not selected: hidden, kept
			layer.collect(1, new Set(), undefined, false, projectTo)
			expect(elements[0].style.display).toBe('none')
			// gone: taken out
			world.kill(unit)
			world.step()
			state.apply(session.snapshot())
			layer.collect(1, new Set(), undefined, false, projectTo)
			expect(elements[0].removed).toBe(true)
		}
	})
})

describe('the widgets of a unit’s HUD (indicators-plan U1)', () => {
	/** A layer with the game's pictures, its clock moved by hand */
	async function stage(items: UnitHudPlate['items']) {
		const world = await testWorld()
		const hero = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		world.step()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, 1)
		let time = 0
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {
			game: { show: 'always', items },
			icons: { abilities: { holyLight: 'holy.png' }, buffs: { devotionAura: 'aura.png' }, units: { hero: 'hero.png' } },
			now: () => time
		})
		const apply = () => state.apply(session.snapshot())
		apply()
		const draw = () => {
			const ops = layer.collect(1, new Set(), undefined, false, projectTo)
			return ops.items.slice(0, ops.count)
		}
		return { world, state, hero, draw, apply, tick: (seconds: number) => (time += seconds) }
	}

	it('abilities: their pictures, a dot for one with none, a sweep of the cooldown left', async () => {
		const { draw } = await stage([
			{
				abilities: [
					{ id: 'holyLight', cooldown: 0 },
					{ id: 'divineShield', cooldown: 0 }
				],
				size: 20
			}
		])
		const ops = draw()
		expect(ofKind(ops, 'image').map((op) => op.src)).toEqual(['holy.png'])
		// the one with no picture: a dot with its first letter
		expect(ofKind(ops, 'text').map((op) => op.text)).toContain('D')
		expect(ofKind(ops, 'sweep')).toEqual([])
	})

	it('abilities: the sweep is the part of the cooldown left of the longest seen', async () => {
		let cooldown = 10
		const { draw } = await stage([{ abilities: () => [{ id: 'holyLight', cooldown }] }])
		expect(ofKind(draw(), 'sweep')[0].fraction).toBeCloseTo(1)
		cooldown = 5
		expect(ofKind(draw(), 'sweep')[0].fraction).toBeCloseTo(0.5)
		cooldown = 0
		expect(ofKind(draw(), 'sweep')).toEqual([])
	})

	it('buffs: those with a picture, with a sweep of the time gone where the game says how much is left', async () => {
		const { draw } = await stage([{ buffs: () => ['devotionAura', 'slow'], left: (_entity, buff) => (buff === 'devotionAura' ? 0.25 : undefined) }])
		const ops = draw()
		expect(ofKind(ops, 'image').map((op) => op.src)).toEqual(['aura.png'])
		expect(ofKind(ops, 'sweep')[0].fraction).toBeCloseTo(0.75)
	})

	it('a portrait: the type’s, round, with an edge in the owner’s colour', async () => {
		const ops = (await stage([{ portrait: true, size: 30, border: 'owner' }])).draw()
		expect(ofKind(ops, 'image')).toMatchObject([{ src: 'hero.png', size: 30, round: true }])
		expect(ofKind(ops, 'circle')[0].radius).toBeCloseTo(16.5)
	})

	it('a ring: a circle behind and the part full of health over it', async () => {
		const { hero, draw, apply } = await stage([{ ring: 'health', size: 24 }])
		hero.health = hero.maxHealth / 4
		apply()
		const arcs = ofKind(draw(), 'arc')
		expect(arcs.map((arc) => arc.fraction)).toEqual([1, 0.25])
	})

	it('a stack: each in the middle of the biggest', async () => {
		const ops = (
			await stage([
				{
					stack: [
						{ ring: 'health', size: 30 },
						{ portrait: true, size: 20 }
					]
				}
			])
		).draw()
		const [ring] = ofKind(ops, 'arc')
		const [picture] = ofKind(ops, 'image')
		expect(picture.x + picture.size / 2).toBeCloseTo(ring.x)
		expect(picture.y + picture.size / 2).toBeCloseTo(ring.y)
	})

	it('a bar’s ghost: what was lost stays a moment, then drains to the bar', async () => {
		const { hero, draw, apply, tick } = await stage([{ bar: 'health', width: 102, ghost: { seconds: 0.5 } }])
		draw()
		hero.health = hero.maxHealth / 2
		apply()
		const ghost = () => ofKind(draw(), 'rect').find((op) => op.tag === 'ghost')?.width ?? 0
		expect(ghost()).toBe(100)
		tick(0.2)
		expect(ghost()).toBe(100)
		// past the moment (a quarter of a second): draining, a fifth of the bar a tenth of a second
		tick(0.1)
		expect(ghost()).toBe(80)
		tick(0.1)
		expect(ghost()).toBe(60)
		for (let i = 0; i < 10; i++) {
			tick(0.1)
			ghost()
		}
		expect(ghost()).toBe(0)
	})

	it('a smooth bar follows its value, segments cut it, words say its points, it fills from the right', async () => {
		const { hero, draw, apply, tick } = await stage([{ bar: 'health', width: 102, smooth: 0.4, segments: 4, label: 'value', direction: 'rtl' }])
		draw()
		hero.health = 0
		apply()
		tick(0.2)
		const ops = draw()
		const fill = ofKind(ops, 'rect').find((op) => op.tag === 'health')!
		expect(fill.width).toBe(50)
		// from the right
		expect(fill.x + fill.width).toBe(ofKind(ops, 'rect')[0].x + 101)
		// three cuts
		expect(ofKind(ops, 'rect').filter((op) => op.width === 1)).toHaveLength(3)
		expect(ofKind(ops, 'text').map((op) => op.text)).toEqual([`0/${hero.maxHealth}`])
	})

	it('says a unit’s level and its type’s name where a text or a badge has {level} or {name} (ED3)', async () => {
		const { hero, draw } = await stage([{ text: 'Lv {level} {name}' }, { badge: '{level}' }, { text: 'plain words' }])
		const words = ofKind(draw(), 'text').map((op) => op.text)
		// a hero at its first level
		expect(words).toEqual([`Lv 1 ${hero.def.name}`, '1', 'plain words'])
		expect(words[0]).not.toContain('{')
	})

	it('words in a font of their own', async () => {
		const ops = (await stage([{ text: 'Lord', font: "'Cinzel', serif", size: 14 }])).draw()
		expect(ofKind(ops, 'text')[0].font).toBe("700 14px 'Cinzel', serif")
	})
})

describe('the rules around the plate (indicators-plan U2)', () => {
	/** One world seen from two seats: the player's (the champion's owner) and the enemy's (the soldier's) */
	async function seats(game: UnitHudSource, look?: UnitHudLook) {
		const world = await testWorld()
		const champion = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		const soldier = world.spawn('soldier', ENEMY, { x: 20, z: 10 })
		world.step()
		let time = 0
		let eye: { x: number; y: number; z: number } | undefined
		const seat = (player: number) => {
			const session = new LocalSession(world, player)
			const state = new GameState(world.registry, player, world.player(player).team)
			state.apply(session.snapshot())
			const layer = new UnitHudLayer(state, world.terrain, () => 2, { game, look, now: () => time, camera: () => eye })
			const draw = (selected: number[] = [], hovered?: number) => {
				const ops = layer.collect(1, new Set(selected), hovered, false, projectTo)
				return ops.items.slice(0, ops.count)
			}
			return { session, state, layer, draw }
		}
		return {
			world,
			champion,
			soldier,
			mine: seat(PLAYER),
			theirs: seat(ENEMY),
			tick: (seconds: number) => (time += seconds),
			camera: (at: typeof eye) => (eye = at)
		}
	}

	/** The words drawn over a unit (a text op's x is the unit's x times 20, within a pixel) */
	const wordsOver = (ops: DrawOp[], x: number) =>
		ofKind(ops, 'text')
			.filter((op) => Math.abs(op.x - x * 20) <= 60)
			.map((op) => op.text)

	it('an enemy’s screen leaves out what is for the owner and allies: no mana bar, no abilities', async () => {
		const { mine, theirs, champion } = await seats({
			plates: { show: 'always', items: [{ bar: 'health' }, { bar: 'mana', for: 'allies' }, { abilities: 'own', for: 'allies' }] },
			fade: 0
		})
		const own = mine.draw().filter((op) => !('entity' in op) || op.entity === champion.id)
		expect(ofKind(own, 'rect').some((op) => op.tag === 'mana' && op.entity === champion.id)).toBe(true)
		// the hero's abilities: a dot each (no pictures given)
		const near = (op: { x: number }) => Math.abs(op.x - champion.pos.x * 20) <= 60
		expect(ofKind(mine.draw(), 'circle').filter(near).length).toBeGreaterThan(0)
		const seen = theirs.draw()
		const bars = ofKind(seen, 'rect').filter((op) => op.entity === champion.id)
		expect(bars.map((op) => op.tag)).toEqual(['health'])
		expect(ofKind(seen, 'circle').filter(near)).toEqual([])
	})

	it('picks a plate by what the player is to the unit, from each seat', async () => {
		const { mine, theirs, champion, soldier } = await seats({
			plates: [
				{ when: { relation: ['enemy'] }, show: 'always', items: [{ text: 'foe' }] },
				{ show: 'always', items: [{ text: 'friend' }] }
			],
			fade: 0
		})
		const fromMine = mine.draw()
		expect(wordsOver(fromMine, champion.pos.x)).toEqual(['friend'])
		expect(wordsOver(fromMine, soldier.pos.x)).toEqual(['foe'])
		const fromTheirs = theirs.draw()
		expect(wordsOver(fromTheirs, champion.pos.x)).toEqual(['foe'])
		expect(wordsOver(fromTheirs, soldier.pos.x)).toEqual(['friend'])
	})

	it('the whole HUD for whom it says', async () => {
		const { mine, theirs } = await seats({ plates: { show: 'always', items: [{ text: 'ours' }] }, audience: 'allies', fade: 0 })
		// each seat sees its own unit's alone
		expect(ofKind(mine.draw(), 'text')).toHaveLength(1)
		expect(ofKind(theirs.draw(), 'text')).toHaveLength(1)
	})

	it('selected picks the selected plate, and back; the pick is kept while nothing it is made by changes', async () => {
		const selectedPlate: UnitHudPlate = { when: { selected: true }, show: 'always', items: [{ text: 'chosen' }] }
		const usual: UnitHudPlate = { show: 'always', items: [{ text: 'usual' }] }
		const { mine, champion } = await seats({ plates: [selectedPlate, usual], fade: 0 })
		expect(wordsOver(mine.draw(), champion.pos.x)).toEqual(['usual'])
		expect(wordsOver(mine.draw([champion.id]), champion.pos.x)).toEqual(['chosen'])
		expect(mine.layer.plateNow(mine.state.get(champion.id)!, true, false, false)).toBe(selectedPlate)
		expect(wordsOver(mine.draw(), champion.pos.x)).toEqual(['usual'])
		// hurt, asleep, building and the game's own test pick too
		const hurt: UnitHudPlate = { when: { hurt: true }, show: 'always', items: [{ text: 'hurt' }] }
		let marked = false
		const own: UnitHudPlate = { when: { of: (entity) => marked && entity.id === champion.id }, show: 'always', items: [{ text: 'marked' }] }
		const { mine: again, champion: hero, world } = await seats({ plates: [own, hurt, usual], fade: 0 })
		expect(wordsOver(again.draw(), hero.pos.x)).toEqual(['usual'])
		marked = true
		expect(wordsOver(again.draw(), hero.pos.x)).toEqual(['marked'])
		marked = false
		hero.health = hero.maxHealth / 2
		world.step()
		again.state.apply(again.session.snapshot())
		expect(wordsOver(again.draw(), hero.pos.x)).toEqual(['hurt'])
	})

	it('the far plate past `within`, and the look’s `within` for a plain plate', async () => {
		const near: UnitHudPlate = { show: 'always', items: [{ text: 'near' }] }
		const { mine, camera, champion, soldier, world } = await seats({
			plates: near,
			within: 8,
			far: { show: 'always', items: [{ text: 'far' }] },
			fade: 0
		})
		// no camera told: no limit
		expect(wordsOver(mine.draw(), champion.pos.x)).toEqual(['near'])
		// the camera 5 cells over the champion's head: the soldier is past 8 cells
		camera({ x: champion.pos.x, y: world.terrain.heightAt(champion.pos.x, champion.pos.z) + 7, z: champion.pos.z })
		const ops = mine.draw()
		expect(wordsOver(ops, champion.pos.x)).toEqual(['near'])
		expect(wordsOver(ops, soldier.pos.x)).toEqual(['far'])
		// a plain plate goes past the look's `within`
		const plain = await seats(near, { within: 8 })
		plain.camera({ x: champion.pos.x, y: world.terrain.heightAt(champion.pos.x, champion.pos.z) + 7, z: champion.pos.z })
		const plainOps = plain.mine.draw()
		expect(wordsOver(plainOps, champion.pos.x)).toEqual(['near'])
		expect(wordsOver(plainOps, soldier.pos.x)).toEqual([])
		// changed while the game runs
		plain.mine.layer.look.within = undefined
		expect(wordsOver(plain.mine.draw(), soldier.pos.x)).toEqual(['near'])
	})

	it('fades in and out over `fade`: half way at half the time', async () => {
		let show = true
		const { mine, tick } = await seats({ plates: { show: () => show, items: [{ text: 'x' }] }, audience: 'owner', fade: 0.2 })
		// the first frame: just starting, nothing to see yet
		expect(ofKind(mine.draw(), 'text')).toEqual([])
		tick(0.1)
		const half = mine.draw()
		const [start, end] = ofKind(half, 'plate')
		expect(start.alpha).toBeCloseTo(0.5)
		// everything of the plate between the two, the second back to as it was
		expect(half.indexOf(start)).toBeLessThan(half.indexOf(ofKind(half, 'text')[0]))
		expect(end).toMatchObject({ alpha: 1, scale: 1 })
		tick(0.1)
		const full = mine.draw()
		expect(ofKind(full, 'plate')).toEqual([])
		expect(ofKind(full, 'text')).toHaveLength(1)
		// stops showing: drawn on, fading out, then gone
		show = false
		tick(0.05)
		const out = mine.draw()
		expect(ofKind(out, 'text')).toHaveLength(1)
		expect(ofKind(out, 'plate')[0].alpha).toBeCloseTo(0.84375)
		tick(0.2)
		expect(ofKind(mine.draw(), 'text')).toEqual([])
	})

	it('a plate not `fixedSize` grows and shrinks with the camera’s distance, about its foot', async () => {
		const { mine, camera, champion, world } = await seats({
			plates: { show: 'always', items: [{ text: 'x' }] },
			fixedSize: false,
			sizeAt: 20,
			audience: 'owner',
			fade: 0
		})
		// 2 over the ground at the unit's head: the camera 40 cells straight over it
		camera({ x: champion.pos.x, y: world.terrain.heightAt(champion.pos.x, champion.pos.z) + 2 + 40, z: champion.pos.z })
		const [plate] = ofKind(mine.draw(), 'plate')
		expect(plate.scale).toBeCloseTo(0.5)
		expect(plate.x).toBeCloseTo(champion.pos.x * 20)
	})

	it('resolves as before: one set for the unit, one set for its type, its type’s, the game’s', async () => {
		const plate = (text: string): UnitHudPlate => ({ show: 'always', items: [{ text }] })
		const world = await testWorld()
		const champion = world.spawn('hero', PLAYER, { x: 10, z: 10 })
		world.step()
		const state = new GameState(world.registry, PLAYER, 1)
		state.apply(new LocalSession(world, PLAYER).snapshot())
		const layer = new UnitHudLayer(state, world.terrain, () => 2, {
			game: plate('game'),
			ofType: (entity) => (entity.def.id === 'hero' ? { plates: plate('type'), fade: 0 } : undefined)
		})
		const words = () => {
			const ops = layer.collect(1, new Set(), undefined, false, projectTo)
			return ofKind(ops.items.slice(0, ops.count), 'text').map((op) => op.text)
		}
		expect(words()).toContain('type')
		layer.typeDefs.set('hero', { plates: [{ items: [{ text: 'set for the type' }] }], fade: 0 })
		expect(words()).toContain('set for the type')
		layer.overrides.set(champion.id, { plates: plate('set for it'), fade: 0 })
		expect(words()).toContain('set for it')
		layer.overrides.set(champion.id, null)
		layer.typeDefs.delete('hero')
		expect(words()).not.toContain('type')
	})
})
