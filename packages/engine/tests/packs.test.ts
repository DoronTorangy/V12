/**
 * A pack of content as JSON (campaign plan RC6): a race, a building, a unit and its ability from a file, made a mod
 * (`packFromJson`) and composed into the game; the unit trains. Its lists go in by id, its data over the whole, its
 * hash with the game's, so a save made with it is not one of the game without it; a file that is no pack is said so
 */
import { checkPackSchema, composeGame, createRegistry, gameHash, loadWorld, PackError, packFromJson, packsOf, productionOf, saveWorld } from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const PLAYER = 1

/** A pack as its file has it: one race in the data form, a workshop, the unit it trains and the unit's ability */
const gnomes = JSON.stringify({
	id: 'gnomes',
	version: '1.0.0',
	requires: ['fixture'],
	races: [{ id: 'gnome', name: 'Gnome', startingBase: { hall: 'hall', workers: { type: 'worker', count: 3 } } }],
	units: [
		{
			id: 'workshop',
			name: 'Workshop',
			kind: 'building',
			radius: 1.5,
			footprint: { w: 3, d: 3 },
			stats: { health: 600 },
			sight: 8,
			cost: { gold: 120 },
			buildTime: 15,
			trains: ['tinker']
		},
		{
			id: 'tinker',
			name: 'Tinker',
			kind: 'unit',
			radius: 0.4,
			stats: { health: 150, mana: 50, moveSpeed: 4 },
			sight: 9,
			cost: { gold: 60 },
			supply: 1,
			buildTime: 6,
			abilities: ['zap']
		}
	],
	abilities: [{ id: 'zap', name: 'Zap', target: 'unit', manaCost: 10, cooldown: 4, range: 5, effects: [{ type: 'damage', amount: 40 }] }],
	data: { units: { soldier: { name: 'Gnome guard' } } }
})

const base = { ...fixtureGame(), id: 'fixture', version: '1.0.0', editable: 'all' as const }

describe('a pack of content', () => {
	it('is a race, a building, a unit and its ability from a file, and the unit trains', async () => {
		const game = composeGame(base, [packFromJson(gnomes, 'packs/gnomes/pack.json')])
		expect(game.id).toBe('fixture+gnomes')
		expect(game.races?.map((race) => race.id)).toContain('gnome')
		expect(game.abilities?.find((ability) => ability.id === 'zap')).toMatchObject({ manaCost: 10 })
		// its data over the whole, as a data.json's
		expect(game.units.find((unit) => unit.id === 'soldier')?.name).toBe('Gnome guard')
		expect(packsOf(game)).toEqual([{ id: 'gnomes', version: '1.0.0' }])

		const world = await testWorld(game)
		world.spawn('hall', PLAYER, { x: 12, z: 24 })
		const workshop = world.spawn('workshop', PLAYER, { x: 24, z: 24 })
		run(world, 0.1)
		world.issue({ type: 'train', player: PLAYER, building: workshop.id, unitType: 'tinker' })
		run(world, 0.1)
		expect(productionOf(workshop)!.queue).toHaveLength(1)
		run(world, 7)
		const tinker = [...world.entities.values()].find((entity) => entity.def.id === 'tinker')
		expect(tinker?.abilities.map((ability) => ability.id)).toEqual(['zap'])
		world.dispose()
	})

	it('is the same game from the same bytes, another from others, and a save of it is not one of the game without it', async () => {
		const one = composeGame(base, [packFromJson(gnomes)])
		const again = composeGame(base, [packFromJson(gnomes)])
		expect(gameHash(one)).toBe(gameHash(again))
		// the same definitions in another order: added by id, the same game
		const parsed = JSON.parse(gnomes)
		const reordered = composeGame(base, [packFromJson({ ...parsed, units: [...parsed.units].reverse() })])
		expect(reordered.units.map((unit) => unit.id)).toEqual(one.units.map((unit) => unit.id))
		// other bytes, though they say the same: the hash of the pack is the game's too
		const spaced = composeGame(base, [packFromJson(JSON.stringify(parsed, null, 2))])
		expect(gameHash(spaced)).not.toBe(gameHash(one))
		const world = await testWorld(one)
		await expect(loadWorld(saveWorld(world), { rules: base })).rejects.toThrow()
		world.dispose()
	})

	it('puts a definition of the game’s id in the place of the game’s', () => {
		const stronger = {
			...JSON.parse(gnomes),
			units: [{ id: 'soldier', name: 'Soldier', kind: 'unit', radius: 0.5, stats: { health: 900 }, sight: 10 }],
			data: undefined
		}
		const game = composeGame(base, [packFromJson(stronger)])
		expect(game.units.filter((unit) => unit.id === 'soldier')).toEqual([expect.objectContaining({ stats: { health: 900 } })])
	})

	it('says where a file is not a pack', () => {
		expect(() => packFromJson('{ nope', 'packs/a/pack.json')).toThrow(/packs\/a\/pack.json: is not JSON/)
		expect(() => packFromJson({ id: 'a b', version: '1.0.0' })).toThrow(PackError)
		expect(() => packFromJson({ id: 'a', version: 'one' })).toThrow(/major.minor.patch/)
		expect(() => packFromJson({ id: 'a', version: '1.0.0', units: [{ name: 'x' }] })).toThrow(/units\[0\] has no id/)
		expect(() => packFromJson({ id: 'a', version: '1.0.0', units: [{ id: 'x' }, { id: 'x' }] })).toThrow(/twice/)
		expect(() => packFromJson({ id: 'a', version: '1.0.0', weapons: [] })).toThrow(/"weapons" is nothing a pack has/)
	})
})

describe('the schema of a pack', () => {
	// the check starts Node again and reads the engine's types with TypeScript (`ts-json-schema-generator`): a second
	// alone, over the five a test has on a machine busy with the other packages' tests
	it('is as the types make it, and says where a pack is wrong against it', { timeout: 60_000 }, async () => {
		const { readFileSync } = await import('node:fs')
		const schema = JSON.parse(readFileSync(new URL('../src/pack.schema.json', import.meta.url), 'utf8')) as object
		// as the types make it now: `node scripts/packSchema.mjs` writes it again where not
		const { execFileSync } = await import('node:child_process')
		const { fileURLToPath } = await import('node:url')
		execFileSync('node', [fileURLToPath(new URL('../../../scripts/packSchema.mjs', import.meta.url)), '--check'], { stdio: 'pipe' })
		expect(checkPackSchema(JSON.parse(gnomes), schema)).toBeUndefined()
		expect(checkPackSchema({ ...JSON.parse(gnomes), $schema: '../schemas/pack.schema.json' }, schema)).toBeUndefined()
		const wrong = JSON.parse(gnomes)
		wrong.units[1].stats.health = 'lots'
		expect(checkPackSchema(wrong, schema)).toBe('units[1].stats.health: is a string, not number')
		expect(checkPackSchema({ id: 'a' }, schema)).toBe('the pack: has no version')
		expect(
			checkPackSchema(
				{ id: 'a', version: '1', units: [{ id: 'x', name: 'X', kind: 'unit', radius: 1, stats: { health: 1 }, sight: 1, wings: 2 }] },
				schema
			)
		).toMatch(/units\[0\]\.wings: is nothing/)
	})
})

describe('a server’s packs', () => {
	it('are read from their files in the order named, checked against the schema, and composed into its game', async () => {
		const { mkdtempSync, writeFileSync } = await import('node:fs')
		const { join } = await import('node:path')
		const { tmpdir } = await import('node:os')
		const { readPacks, mergePackFiles } = await import('@v12-engine/engine/server')
		const folder = mkdtempSync(join(tmpdir(), 'v12-packs-'))
		const file = join(folder, 'gnomes.json')
		writeFileSync(file, gnomes)
		const game = mergePackFiles(base, [file])
		expect(game.id).toBe('fixture+gnomes')
		expect(mergePackFiles(base, [])).toBe(base)
		const wrong = join(folder, 'wrong.json')
		writeFileSync(wrong, JSON.stringify({ id: 'wrong', version: '1.0.0', abilities: [{ id: 'zap', name: 'Zap', target: 'everywhere', effects: [] }] }))
		expect(() => readPacks([wrong])).toThrow(/wrong\.json: abilities\[0\]\.target/)
	})
})

describe('a pack’s settings', () => {
	it('are taken from its file, and a file that names them rules is told', () => {
		const slow = packFromJson({ id: 'slow-turns', version: '1.0.0', settings: { movement: { turnRate: 2 } } })
		expect(createRegistry(composeGame(base, [slow])).settings.movement.turnRate).toBe(2)
		expect(() => packFromJson({ id: 'old-key', version: '1.0.0', rules: { movement: { turnRate: 2 } } })).toThrow(/"rules" is now "settings"/)
	})

	it('lays its data’s rules as a data.json’s are: supply and heroes over the settings', () => {
		const roomy = packFromJson({ id: 'roomy', version: '1.0.0', data: { rules: { supply: { max: 150 }, heroes: { maxHeroes: 5 } } } })
		const settings = createRegistry(composeGame(base, [roomy])).settings
		expect(settings.supply.max).toBe(150)
		expect(settings.heroes.maxHeroes).toBe(5)
	})
})
