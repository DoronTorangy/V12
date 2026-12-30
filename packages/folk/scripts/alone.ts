/**
 * What each race makes of ten minutes with nobody to fight, by its own computer on hard (`npm run alone -w folk`): workers, what it was paid,
 * and what its soldiers cost, minute by minute. Where one race is richer or armed sooner than the rest, whole games follow from it
 *
 *   npm run alone -w folk -- [seeds] [--set unit.key=value,…]
 */
import './set'
import { createWorldFromMap } from '@v12-engine/engine'
import { field } from '../src/field'
import { RACES, type Race } from '../src/roster'
import { skirmish } from '../src/trial'
import { shareOut } from './processes'

const MINUTES = [3, 5, 7, 10]
const PLAYER = 1

interface Job {
	race: Race
	seed: number
}
type Row = { workers: number; paid: number; soldiers: number }

async function work({ race, seed }: Job): Promise<{ race: Race; rows: Row[] }> {
	const map = field()
	for (const player of map.players) player.race = race
	const world = await createWorldFromMap({ map, rules: skirmish.toRules(), seed })
	// (it stays at home: against nobody it would win in the sixth minute, and the game be over)
	world.computers.seat(PLAYER, {
		difficulty: 'hard',
		enemyBases: [map.players[1].start!],
		settings: { folk: { strikeAt: Infinity, raids: false } }
	})
	const rows: Row[] = []
	// (all it was paid: what it holds and what it spent, counted as its purse goes up)
	let [paid, last] = [0, sum(world.player(PLAYER).resources)]
	while (rows.length < MINUTES.length) {
		world.step()
		const now = sum(world.player(PLAYER).resources)
		if (now > last) paid += now - last
		last = now
		if (world.tick < MINUTES[rows.length] * 60 * world.tickRate) continue
		const own = [...world.index.ownedBy(PLAYER)].filter((one) => one.alive && one.isUnit)
		const soldiers = own.filter((one) => !one.def.harvester).reduce((all, one) => all + sum(one.def.cost ?? {}), 0)
		rows.push({ workers: own.filter((one) => one.def.harvester).length, paid: Math.round(paid), soldiers })
	}
	world.dispose()
	return { race, rows }
}
const sum = (purse: Readonly<Record<string, number>>) => Object.values(purse).reduce((all, one) => all + one, 0)

const seeds = Number(process.argv[2] ?? 4)
const jobs = () => (Object.keys(RACES) as Race[]).flatMap((race) => Array.from({ length: seeds }, (_, i): Job => ({ race, seed: 3 + i * 11 })))
const results = await shareOut(import.meta.url, { jobs, work, processes: 4 })
const table: Record<string, Record<string, string>> = {}
for (const race of Object.keys(RACES) as Race[]) {
	const played = results.filter((one) => one.race === race)
	const mean = (at: number, of: keyof Row) => Math.round(played.reduce((all, { rows }) => all + rows[at][of], 0) / played.length)
	table[race] = Object.fromEntries(
		MINUTES.map((minute, at) => [`${minute} min`, `${mean(at, 'workers')} w, ${mean(at, 'paid')}, ${mean(at, 'soldiers')}`])
	)
}
console.log('workers, gold and lumber they were paid, and what the soldiers and heroes standing cost')
console.table(table)
