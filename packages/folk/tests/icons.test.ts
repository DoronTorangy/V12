/**
 * Everything the player can see of theirs has a painted picture of its own (`art/icons`): what the rules hold, and every button of every card. When one
 * is missing here, say what it shows in `art/icons/ideas` and run `art/icons/make.py` with its name
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { commandCard } from '@v12-engine/client/testing'
import { grantXp, heroOf, LocalSession, productionOf } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { buildings } from '../src/buildings/index'
import { COMMANDS, icons } from '../src/icons'
import { RACES, type Race, units } from '../src/roster'
import { game } from '../src/trial'

const PLAYER = 1
const root = join(import.meta.dirname, '../public')
const files = readdirSync(join(root, 'images/icons'), { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.webp'))
const named = Object.values(icons).flatMap((of) => Object.values(of))

/** How wide and high a webp is, and whether one sees through it, out of its first bytes */
function webp(path: string) {
	const bytes = readFileSync(path)
	const kind = bytes.toString('latin1', 12, 16)
	if (kind === 'VP8X') return { wide: bytes.readUIntLE(24, 3) + 1, high: bytes.readUIntLE(27, 3) + 1 }
	if (kind === 'VP8 ') return { wide: bytes.readUInt16LE(26) & 0x3fff, high: bytes.readUInt16LE(28) & 0x3fff }
	const bits = bytes.readUInt32LE(21)
	return { wide: (bits & 0x3fff) + 1, high: ((bits >> 14) & 0x3fff) + 1 }
}

describe('the painted pictures', () => {
	it('are there for every ability, state, upgrade, order, unit and building', () => {
		expect(named.filter((path) => !existsSync(join(root, path)))).toEqual([])
	})

	it('are one to each thing: nobody shares theirs', () => {
		expect(named.filter((path, i) => named.indexOf(path) !== i)).toEqual([])
	})

	it('are square, 256 dots a side, and small', () => {
		for (const name of files.filter((name) => !name.startsWith('lands'))) {
			const path = join(root, 'images/icons', name)
			expect(webp(path), name).toEqual({ wide: 256, high: 256 })
			expect(statSync(path).size, name).toBeLessThan(40_000)
		}
	})
})

/** Every button somebody can show: their own, and the menus behind them */
async function buttonsOf(id: string, race: Race) {
	const world = await testWorld(game, {
		size: 64,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], race, resources: { gold: 20000, lumber: 20000 } }]
	})
	const one = world.spawn(id, { owner: PLAYER, at: { x: 24, z: 24 } })
	if (heroOf(one)) grantXp(world, one, 1e6)
	if (productionOf(one) && one.def.revives) world.kill(world.spawn(one.def.trains![0], { owner: PLAYER, at: { x: 30, z: 30 } }))
	run(world, 0.2)
	const card = (press: string[] = []) => commandCard(new LocalSession(world, PLAYER), [one.id], { view: { hud: { icons } }, press })
	const all = card()
	for (const menu of ['build-menu', 'skills-menu']) if (all.some((button) => button.id === menu)) all.push(...card([menu]))
	if (all.some((button) => button.id === 'build-more')) all.push(...card(['build-menu', 'build-more']))
	world.dispose()
	return all
}

for (const race of Object.keys(RACES) as Race[])
	it(`no button of the ${race} is without a picture`, async () => {
		const bare = new Set<string>()
		for (const { id } of [...units, ...buildings].filter((def) => def.race === race))
			for (const button of await buttonsOf(id, race)) if (!button.icon) bare.add(button.id)
		expect([...bare]).toEqual([])
	})

it('names no order twice', () => expect(new Set(COMMANDS).size).toBe(COMMANDS.length))
