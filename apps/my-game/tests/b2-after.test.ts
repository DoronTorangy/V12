/** II.8 After, tested with no page: the triage's order, a name written, the night and Caddoc's word, no fighting */
import type { World } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { AFTER, afterCarry, AFTER_NAMES, afterState } from '../src/game/missions/b2/after'
import { hearthLight } from '../src/game/systems/hearth'
import { bodyName, writeTheName } from '../src/game/systems/naming'
import { triageOf, wound } from '../src/game/systems/triage'
import { treated } from '../src/game/units/heroes'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { PLAYER } from '../src/rules'
import { chose, ended, mission, play, problemsOf, status } from './mission'

const MAP = 'b2-08-after'
let world: World
afterEach(() => world?.dispose())

async function begun(): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b2.after.intro'])
	play(world, 1)
	return world
}

/** The wounded still to treat, by how long they have */
const wounded = () =>
	[...world.index.with(wound)]
		.filter((each) => each.alive && each.get(wound))
		.sort((a, b) => a.get(wound)!.until - b.get(wound)!.until || a.id - b.id)

/** Thirty dressed by Edrin, a willow each, in an order */
function dress(order: 'gravest' | 'lightest') {
	const edrin = world.get(world.state(afterState).edrin!)!
	const list = order === 'gravest' ? wounded() : wounded().reverse()
	for (const each of list.slice(0, 30)) world.events.emit(treated, { healer: edrin.id, patient: each.id, hostile: false })
}

describe('II.8 After', () => {
	it('is a map with every name the mission reads, and no problem', () => {
		const map = mapNamed(MAP)
		const names = new Set([
			...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
			...map.points.map((each) => each.name),
			...map.regions.map((each) => each.name),
			...map.paths.map((each) => each.name)
		])
		for (const name of AFTER_NAMES) expect(names.has(name), name).toBe(true)
		expect(problemsOf(MAP)).toEqual([])
	})

	it('lays out sixty wounded and ninety dead, and saves the gravest when they are treated first', async () => {
		await begun()
		expect(wounded()).toHaveLength(AFTER.wounded)
		dress('gravest')
		play(world, 240)
		expect(triageOf(world)).toMatchObject({ saved: 30, lost: 0 })
	}, 120_000)

	it('loses someone who could have been saved when the lightest are treated first', async () => {
		await begun()
		dress('lightest')
		play(world, 240)
		expect(triageOf(world).lost).toBeGreaterThan(0)
	}, 120_000)

	it('grows the Hearth’s light with a name written, and refuses a blow or a building', async () => {
		await begun()
		const hearth = world.named('hearth')!
		const before = hearth.get(hearthLight)!.radius
		const tomas = world.named('tomasBody')!
		expect(tomas.get(bodyName)?.name).toBe('b2.after.tomas.1')
		writeTheName(world, tomas)
		play(world, 1)
		expect(hearth.get(hearthLight)!.radius).toBeGreaterThan(before)
		const caddoc = world.named('caddoc')!
		world.issue({ type: 'order', player: PLAYER, entities: [caddoc.id], order: { type: 'attack', target: hearth.id } } as never)
		play(world, 2)
		expect(hearth.health).toBe(hearth.maxHealth)
	}, 60_000)

	it('ends with the hour, Caddoc’s Watch answered, the names scrolled; the triage, the walk and the word carried', async () => {
		const was = AFTER.hour
		AFTER.hour = 20
		try {
			await begun()
			dress('gravest')
			play(world, 22, () => world.state(afterState).phase === 'outro')
			chose(world, CINE['b2.after.outro'], 'watch', 'yes')
			ended(world, CINE['b2.after.outro'])
			play(world, 1)
			ended(world, CINE['b2.after.page'])
			play(world, 1)
			expect(status(world, OBJ['warden.b2.after.triage'])).toBe('done')
			expect(afterCarry(world)).toMatchObject({ watchWords: 'yes', triage: { saved: 30, lost: 0 } })
		} finally {
			AFTER.hour = was
		}
	}, 60_000)
})
