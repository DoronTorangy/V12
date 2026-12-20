/**
 * The abilities cookbook (`docs/abilities/cookbook.md`, E2E-PLAN AB20), cast: every block of the page is written out as
 * it stands there, loaded, and its definitions put into one game with the packs, hooks and listeners it names; each
 * recipe is then cast and seen to do what the page says. The docs' own test type-checks the same blocks; this one
 * proves they work, so that a recipe that compiles and does nothing is caught
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
	type AbilityDef,
	type BuffDef,
	changePool,
	checkRules,
	type Entity,
	type GamePack,
	hasBuff,
	type HookDef,
	type ListenerDef,
	poolOf,
	releaseHold,
	type Rules,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { checkDeterminism, order, run, testWorld } from '@v12-engine/engine/testing'

const ROOT = join(__dirname, '..', '..', '..')
const PAGE = join(ROOT, 'docs', 'abilities', 'cookbook.md')
const WORK = join(__dirname, '..', '.cookbook')

const PLAYER = 1
const ENEMY = 2

interface Recipe {
	heading: string
	abilities: AbilityDef[]
	buffs: BuffDef[]
	units: UnitTypeDef[]
	packs: GamePack[]
	hooks: HookDef[]
	listeners: ListenerDef[]
}

/** The page's recipes: each `###` heading and the one `ts` block under it, as written */
function blocksOf(): { heading: string; code: string }[] {
	const found: { heading: string; code: string }[] = []
	let heading = ''
	const lines = readFileSync(PAGE, 'utf8').split('\n')
	for (let i = 0; i < lines.length; i++) {
		if (lines[i].startsWith('### ')) heading = lines[i].slice(4).trim()
		if (lines[i].trim() !== '```ts') continue
		let end = i + 1
		while (!lines[end].startsWith('```')) end++
		found.push({ heading, code: lines.slice(i + 1, end).join('\n') })
		i = end
	}
	return found
}

/** What a block exports, sorted by what it is: an ability has a target, a unit type a kind, the rest with an id a buff */
function recipeOf(heading: string, exports: Record<string, unknown>): Recipe {
	const recipe: Recipe = { heading, abilities: [], buffs: [], units: [], packs: [], hooks: [], listeners: [] }
	for (const [name, value] of Object.entries(exports)) {
		if (name === 'packs') recipe.packs.push(...(value as GamePack[]))
		else if (name === 'hooks') recipe.hooks.push(...(value as HookDef[]))
		else if (name === 'listeners') recipe.listeners.push(...(value as ListenerDef[]))
		else if (typeof value !== 'object' || value === null || !('id' in value)) continue
		else if ('target' in value && 'effects' in value) recipe.abilities.push(value as AbilityDef)
		else if ('kind' in value && 'stats' in value) recipe.units.push(value as UnitTypeDef)
		else recipe.buffs.push(value as BuffDef)
	}
	return recipe
}

const recipes: Recipe[] = []
let game: Rules

/** A unit of the test's, with every ability of the page that no unit type of the page carries */
const unit = (id: string, abilities: string[], more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: id,
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 1000, attackDamage: 30, attackSpeed: 1, attackRange: 1, moveSpeed: 4, armor: 0, magicResist: 0 },
	sight: 20,
	attacks: [{ damagePoint: 0.2, acquisitionRange: 0 }],
	abilities,
	...more
})

beforeAll(async () => {
	rmSync(WORK, { recursive: true, force: true })
	mkdirSync(WORK, { recursive: true })
	for (const [place, { heading, code }] of blocksOf().entries()) {
		const file = join(WORK, `recipe${place}.ts`)
		writeFileSync(file, code)
		recipes.push(recipeOf(heading, await import(/* @vite-ignore */ file)))
	}
	const all = <T>(pick: (recipe: Recipe) => T[]) => recipes.flatMap(pick)
	const carried = new Set(all((recipe) => recipe.units).flatMap((def) => def.abilities ?? []))
	const loose = all((recipe) => recipe.abilities)
		.map((ability) => ability.id)
		.filter((id) => !carried.has(id))
	const packs = new Map(all((recipe) => recipe.packs).map((pack) => [pack.id, pack]))
	game = {
		id: 'cookbook',
		name: 'Cookbook',
		units: [
			unit('hero', loose),
			unit('dummy', [], { stats: { health: 5000, armor: 0, magicResist: 0, moveSpeed: 0 }, attacks: [] }),
			unit('footman', [], { attacks: [] }),
			// one whose only ability is Spellsnatch, as the test's hero has every ultimate there is to take
			unit('thief', ['spellsnatch']),
			...all((recipe) => recipe.units)
		],
		abilities: all((recipe) => recipe.abilities),
		buffs: all((recipe) => recipe.buffs),
		packs: [...packs.values()],
		hooks: all((recipe) => recipe.hooks),
		listeners: all((recipe) => recipe.listeners)
	}
}, 60_000)

afterAll(() => rmSync(WORK, { recursive: true, force: true }))

const worlds: World[] = []
afterEach(() => {
	for (const world of worlds.splice(0)) world.dispose()
})

async function made(): Promise<World> {
	const world = await testWorld(game, { size: 64 })
	worlds.push(world)
	return world
}

function cast(world: World, caster: Entity, ability: string, at?: Entity | Vec2) {
	const aim = at && 'id' in at ? { target: at.id } : at ? { point: at } : {}
	world.issue({ type: 'cast', player: caster.owner, entities: [caster.id], ability, ...aim })
}

const lost = (entity: Entity) => entity.maxHealth - entity.health
const living = (world: World, type: string) => [...world.entities.values()].filter((entity) => entity.def.id === type && entity.alive)
const ready = (entity: Entity, ability: string) => (entity.abilities.find((each) => each.id === ability)?.cooldown ?? 1) <= 0

async function scene(caster = 'hero') {
	const world = await made()
	const hero = world.spawn(caster, PLAYER, { x: 20, z: 30 })
	world.step()
	return { world, hero }
}

/** What each recipe of the page is seen to do, by its heading */
const CASTS: Record<string, () => Promise<void>> = {
	'Hurled Hammer': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		cast(world, hero, 'hurledHammer', foe)
		run(world, 2, () => hasBuff(foe, 'hurledHammerStun'))
		expect(lost(foe)).toBe(100)
		expect(foe.buffs.find((each) => each.id === 'hurledHammerStun')?.remaining).toBeGreaterThan(4.5)
	},
	Hailstorm: async () => {
		const { world, hero } = await scene()
		const foes = [world.spawn('dummy', ENEMY, { x: 26, z: 30 }), world.spawn('dummy', ENEMY, { x: 26, z: 31.5 })]
		world.step()
		cast(world, hero, 'hailstorm', { x: 26, z: 30.5 })
		run(world, 4)
		for (const foe of foes) expect(lost(foe)).toBeGreaterThanOrEqual(90)
	},
	Bash: async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 21, z: 30 })
		world.step()
		order(world, [hero], { type: 'attack', target: foe.id })
		expect(run(world, 30, () => hasBuff(foe, 'bashed'))).toBeLessThan(30)
	},
	'Chain Lightning': async () => {
		const { world, hero } = await scene()
		const foes = [24, 27, 30].map((x) => world.spawn('dummy', ENEMY, { x, z: 30 }))
		world.step()
		cast(world, hero, 'chainLightning', foes[0])
		run(world, 3)
		const [first, second, third] = foes.map(lost)
		expect(first).toBe(85)
		expect(second).toBeLessThan(first)
		expect(second).toBeGreaterThan(70)
		expect(third).toBeLessThan(second)
		expect(third).toBeGreaterThan(55)
	},
	'Grave Bolt': async () => {
		const { world, hero } = await scene()
		const ghoul = world.spawn('ghoul', PLAYER, { x: 23, z: 30 })
		const living = world.spawn('footman', PLAYER, { x: 23, z: 32 })
		const foe = world.spawn('dummy', ENEMY, { x: 24, z: 28 })
		world.step()
		world.damage(ghoul, 300, undefined, { damageType: 'true' })
		world.damage(living, 300, undefined, { damageType: 'true' })
		cast(world, hero, 'graveBolt', ghoul)
		run(world, 1)
		expect(lost(ghoul)).toBe(100)
		run(world, 7, () => ready(hero, 'graveBolt'))
		cast(world, hero, 'graveBolt', foe)
		run(world, 1)
		expect(lost(foe)).toBe(100)
		// a living ally: neither
		run(world, 7, () => ready(hero, 'graveBolt'))
		cast(world, hero, 'graveBolt', living)
		run(world, 1)
		expect(lost(living)).toBe(300)
	},
	Moonrain: async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 26, z: 30 })
		world.step()
		cast(world, hero, 'moonrain')
		run(world, 3.2)
		expect(lost(foe)).toBe(100)
	},
	Metamorphosis: async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'metamorphosis')
		run(world, 0.5)
		expect(hero.def.id).toBe('demonForm')
		run(world, 61)
		expect(hero.def.id).toBe('hero')
	},
	Resurrection: async () => {
		const { world, hero } = await scene()
		const fallen = [world.spawn('footman', PLAYER, { x: 22, z: 30 }), world.spawn('footman', PLAYER, { x: 22, z: 32 })]
		world.step()
		for (const each of fallen) world.damage(each, 5000, undefined, { damageType: 'true' })
		run(world, 0.5)
		cast(world, hero, 'resurrection')
		run(world, 0.5)
		const back = living(world, 'footman')
		expect(back.length).toBe(2)
		expect(back.every((each) => each.owner === PLAYER && each.health === each.maxHealth)).toBe(true)
	},
	'Water Elemental': async () => {
		const { world, hero } = await scene()
		cast(world, hero, 'summonWaterElemental')
		run(world, 0.5)
		expect(living(world, 'waterElemental').map((each) => each.owner)).toEqual([PLAYER])
		run(world, 61)
		expect(living(world, 'waterElemental')).toEqual([])
	},
	'Bulwark Aura': async () => {
		const { world } = await scene()
		const ally = world.spawn('footman', PLAYER, { x: 24, z: 30 })
		const far = world.spawn('footman', PLAYER, { x: 40, z: 30 })
		run(world, 1)
		expect(hasBuff(ally, 'bulwark')).toBe(true)
		expect(hasBuff(far, 'bulwark')).toBe(false)
	},
	'Glimmer Orb': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 25, z: 30 })
		world.step()
		cast(world, hero, 'glimmerOrb', { x: 29, z: 30 })
		run(world, 3)
		expect(lost(foe)).toBe(80)
	},
	'Threefold Dash': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 28, z: 30 })
		world.step()
		cast(world, hero, 'threefoldDash', { x: 25, z: 30 })
		run(world, 1.5)
		expect(hero.pos.x).toBeGreaterThan(24)
		expect(lost(foe)).toBeGreaterThanOrEqual(60)
		expect(hero.abilities.find((each) => each.id === 'threefoldDash')?.recast?.used).toBe(0)
		cast(world, hero, 'threefoldDash', { x: 25, z: 34 })
		run(world, 1)
		expect(hero.pos.z).toBeGreaterThan(32)
	},
	'Gale Screen': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('hero', ENEMY, { x: 28, z: 30 })
		world.step()
		cast(world, hero, 'galeScreen', { x: 23, z: 30 })
		run(world, 0.5, () => living(world, 'galeScreenPiece').length > 0)
		expect(living(world, 'galeScreenPiece').length).toBe(5)
		cast(world, foe, 'glimmerOrb', { x: 19, z: 30 })
		run(world, 2)
		expect(lost(hero)).toBe(0)
	},
	'Tracking Wave': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 28, z: 30 })
		world.step()
		cast(world, hero, 'trackingWave', { x: 30, z: 30 })
		run(world, 0.5)
		expect(hasBuff(foe, 'trackingWaveMark')).toBe(true)
		const first = lost(foe)
		cast(world, hero, 'trackingWave')
		run(world, 1)
		expect(Math.hypot(hero.pos.x - foe.pos.x, hero.pos.z - foe.pos.z)).toBeLessThan(1.6)
		expect(lost(foe) - first).toBeGreaterThan(55)
	},
	'Ironhook': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 28, z: 30 })
		world.step()
		cast(world, hero, 'ironhook', { x: 30, z: 30 })
		run(world, 0.6)
		expect(hasBuff(foe, 'ironhookHeld')).toBe(true)
		cast(world, hero, 'ironhook')
		run(world, 1)
		expect(Math.hypot(hero.pos.x - foe.pos.x, hero.pos.z - foe.pos.z)).toBeLessThan(1.6)
	},
	"Shadow doubles": async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 26, z: 36 })
		world.step()
		cast(world, hero, 'castShadow', { x: 26, z: 30 })
		run(world, 0.5, () => living(world, 'shadowDouble').length > 0)
		const [shadow] = living(world, 'shadowDouble')
		expect(shadow.owner).toBe(PLAYER)
		// thrown at the foe from both: from the shadow it flies straight in, from the caster past it
		cast(world, hero, 'razorStar', { x: 26, z: 40 })
		run(world, 1, () => world.missiles.length > 0)
		expect(world.missiles.length).toBe(2)
		run(world, 1)
		expect(lost(foe)).toBe(80)
		cast(world, hero, 'castShadow')
		run(world, 0.3)
		expect(Math.round(hero.pos.x)).toBe(26)
	},
	"The clockwork orb": async () => {
		// the test's hero has its abilities: it comes into the world with its orb beside it
		const { world, hero: caster } = await scene()
		const [ball] = living(world, 'clockworkOrb')
		expect(ball.owner).toBe(PLAYER)
		expect(Math.hypot(ball.pos.x - 21, ball.pos.z - 30)).toBeLessThan(0.6)
		const foe = world.spawn('dummy', ENEMY, { x: 25, z: 30 })
		world.step()
		cast(world, caster, 'orbFling', { x: 25, z: 31 })
		run(world, 1.5)
		expect(Math.hypot(ball.pos.x - 25, ball.pos.z - 31)).toBeLessThan(0.5)
		const before = lost(foe)
		expect(before).toBe(60)
		cast(world, caster, 'orbPulse')
		run(world, 0.3)
		expect(lost(foe) - before).toBe(60)
	},
	'Blasting Cask': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 28, z: 32 })
		world.step()
		cast(world, hero, 'blastingCask', { x: 25, z: 30 })
		run(world, 0.5, () => living(world, 'blastingCaskBarrel').length > 0)
		run(world, 18.5, () => ready(hero, 'blastingCask'))
		cast(world, hero, 'blastingCask', { x: 28, z: 30 })
		run(world, 0.5, () => living(world, 'blastingCaskBarrel').length > 1)
		world.step()
		const [first] = living(world, 'blastingCaskBarrel').sort((a, b) => a.pos.x - b.pos.x)
		// the third hit brings the first down: the second goes with it, its blast reaching the foe the first's does not
		for (let hit = 0; hit < 3; hit++) world.damage(first, 10, hero)
		run(world, 0.5)
		expect(living(world, 'blastingCaskBarrel')).toEqual([])
		expect(lost(foe)).toBe(200)
	},
	"The fourth shot": async () => {
		const { world, hero: gunslinger } = await scene('gunslinger')
		const foe = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		order(world, [gunslinger], { type: 'attack', target: foe.id })
		run(world, 5, () => poolOf(gunslinger, 'ammo') === 0)
		run(world, 0.5)
		// four shots of 60, and the fourth's 40 and 15% of what the dummy lacks with it (240)
		expect(lost(foe)).toBe(240 + 40 + 36)
		const empty = lost(foe)
		run(world, 1.5)
		expect(lost(foe)).toBe(empty)
	},
	'Drowning Cross': async () => {
		const { world, hero } = await scene()
		const weak = world.spawn('dummy', ENEMY, { x: 26, z: 30 })
		const strong = world.spawn('dummy', ENEMY, { x: 24, z: 34 })
		world.step()
		world.damage(weak, 4800, undefined, { damageType: 'true' })
		cast(world, hero, 'drowningCross', { x: 26, z: 30 })
		run(world, 0.5)
		expect(weak.alive).toBe(false)
		expect(lost(strong)).toBe(0)
		expect(ready(hero, 'drowningCross')).toBe(true)
		cast(world, hero, 'drowningCross', { x: 24, z: 34 })
		run(world, 0.5)
		expect(lost(strong)).toBe(100)
		expect(ready(hero, 'drowningCross')).toBe(false)
	},
	"The heat gauge": async () => {
		const { world, hero: boilerwright } = await scene('boilerwright')
		const foe = world.spawn('dummy', ENEMY, { x: 22.5, z: 30 })
		world.step()
		boilerwright.facing = Math.PI / 2
		cast(world, boilerwright, 'scorchspray')
		run(world, 3.5)
		expect(poolOf(boilerwright, 'heat')).toBe(10)
		expect(lost(foe)).toBeGreaterThan(40)
		changePool(world, boilerwright, 'heat', 40)
		expect(hasBuff(boilerwright, 'redLine')).toBe(true)
		changePool(world, boilerwright, 'heat', 50)
		expect(hasBuff(boilerwright, 'overheated')).toBe(true)
		run(world, 3.5)
		expect(poolOf(boilerwright, 'heat')).toBe(0)
	},
	Spellsnatch: async () => {
		const { world, hero: thief } = await scene('thief')
		const foe = world.spawn('hero', ENEMY, { x: 25, z: 30 })
		world.step()
		cast(world, thief, 'spellsnatch', foe)
		run(world, 0.5)
		// the target's first ultimate takes Spellsnatch's place, for one cast
		expect(thief.abilities.map((each) => each.id)).toEqual(['moonrain'])
		const hurt = world.spawn('dummy', ENEMY, { x: 24, z: 30 })
		world.step()
		cast(world, thief, 'moonrain')
		run(world, 2)
		expect(lost(hurt)).toBeGreaterThan(0)
		expect(thief.abilities.map((each) => each.id)).toEqual(['spellsnatch'])
	},
	'Longdraw Arrow': async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('dummy', ENEMY, { x: 33, z: 30 })
		world.step()
		cast(world, hero, 'longdrawArrow', { x: 40, z: 30 })
		run(world, 0.3)
		expect(hasBuff(hero, 'drawing')).toBe(true)
		run(world, 1.2)
		releaseHold(world, hero)
		run(world, 1)
		expect(lost(foe)).toBe(90)
		expect(hasBuff(hero, 'drawing')).toBe(false)
	},
	Rebirth: async () => {
		const { world, hero } = await scene()
		const foe = world.spawn('hero', ENEMY, { x: 24, z: 30 })
		world.step()
		world.damage(hero, 5000, foe, { damageType: 'true' })
		expect(hero.alive).toBe(true)
		expect(hero.def.id).toBe('emberEgg')
		run(world, 6.2)
		expect(hero.def.id).toBe('hero')
	},
	'Quarry Mark': async () => {
		const { world, hero } = await scene()
		const marked = world.spawn('footman', ENEMY, { x: 26, z: 30 })
		const other = world.spawn('footman', ENEMY, { x: 26, z: 33 })
		world.step()
		cast(world, hero, 'quarryMark', marked)
		run(world, 0.5)
		expect(hasBuff(marked, 'quarryHunted')).toBe(true)
		// the unmarked one gives nothing
		world.damage(other, 5000, hero, { damageType: 'true' })
		world.step()
		expect(hasBuff(hero, 'quarryMarks')).toBe(false)
		world.damage(marked, 5000, hero, { damageType: 'true' })
		world.step()
		expect(hero.buffs.filter((each) => each.id === 'quarryMarks').length).toBe(1)
	}
}

describe('the abilities cookbook (AB20)', () => {
	it('has a cast for every recipe of the page, and a recipe for every cast', () => {
		expect(recipes.map((recipe) => recipe.heading).sort()).toEqual(Object.keys(CASTS).sort())
	})

	it('is one game the rules find nothing wrong with', () => {
		expect(checkRules(game).filter((problem) => problem.level === 'error')).toEqual([])
	})

	for (const [heading, cast] of Object.entries(CASTS)) it(`${heading} does what the page says`, cast)

	it('comes out the same twice and from a save, with the shadows, the casks, the orb and a hold on the way', async () => {
		const make = async () => {
			const world = await made()
			const hero = world.spawn('hero', PLAYER, { x: 20, z: 30 })
			const foe = world.spawn('hero', ENEMY, { x: 28, z: 30 })
			world.spawn('dummy', ENEMY, { x: 26, z: 34 })
			world.step()
			cast(world, hero, 'castShadow', { x: 26, z: 32 })
			cast(world, foe, 'blastingCask', { x: 24, z: 30 })
			cast(world, hero, 'hailstorm', { x: 26, z: 33 })
			return world
		}
		expect(await checkDeterminism(make, { ticks: 60, from: 0, rules: game })).toEqual({ twice: null, fromSave: null })
		expect(await checkDeterminism(make, { ticks: 60, from: 20, rules: game })).toEqual({ twice: null, fromSave: null })
	})
})
