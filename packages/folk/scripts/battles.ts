/**
 * Battles between the five races, to balance them by (`npm run battles -w folk`): armies of the same worth, tier by tier and mixed,
 * marched at each other from both sides, made up and drawn up a little differently every round. Prints how often each
 * wins against each, and what is left of its army on average (less than nothing: of the other's). Four processes share it
 *
 *   npm run battles -w folk -- [rounds] [early | middle | late] [--set unit.key=value,…]
 *   npm run battles -w folk -- [rounds] heroes      each hero against each other, both with a small army of their own
 *
 * `--of <race>`: only its battles. `--processes 2`: how many share it. `--seconds 150`: no battle is begun after that, and what was fought is told
 */
import { parseArgs } from 'node:util'
import './set'
import type { Entity, World } from '@v12-engine/engine'
import { order, run, testWorld } from '@v12-engine/engine/testing'
import { FIGHTERS, type Folk, RACES, type Race, tierOf, unitsOf } from '../src/roster'
import { game } from '../src/trial'
import { shareOut } from './processes'

const NAMES = Object.keys(RACES) as Race[]
const worth = (id: Folk) => FIGHTERS[id].cost[0] + (FIGHTERS[id].cost[1] ?? 0)
const fighting = (race: Race) => unitsOf(race).filter((id) => FIGHTERS[id].role !== 'worker')

/** What an army is made of: as many of each as its share of the gold buys, the dearest first */
type Mix = (race: Race) => [Folk, number][]
const of = (race: Race, tier: number | undefined, roles?: string[]) =>
	fighting(race).filter((id) => tierOf(id) === tier && (!roles || roles.includes(FIGHTERS[id].role)))
const MIXES: Record<string, { gold: number; mix: Mix }> = {
	early: { gold: 1300, mix: (race) => of(race, 1).map((id) => [id, FIGHTERS[id].role === 'line' ? 0.6 : 0.4]) },
	middle: {
		gold: 3000,
		mix: (race) => [...of(race, 1).map((id): [Folk, number] => [id, 0.22]), ...of(race, 2).map((id): [Folk, number] => [id, 0.14])]
	},
	late: {
		gold: 5500,
		mix: (race) => [
			...RACES[race].heroes.map((id): [Folk, number] => [id, 0.04]),
			...of(race, 1).map((id): [Folk, number] => [id, 0.1]),
			...of(race, 2).map((id): [Folk, number] => [id, 0.08]),
			...of(race, 3).map((id): [Folk, number] => [id, 0.13])
		]
	}
}
function army(race: Race, { gold, mix }: (typeof MIXES)[string], random: () => number): Folk[] {
	const all: Folk[] = []
	let left = gold
	for (const [id, share] of mix(race))
		for (let n = Math.max(1, Math.round((share * (0.5 + random()) * gold) / worth(id))); n > 0; n--) (all.push(id), (left -= worth(id)))
	// (a round that bought too much sells its dearest)
	while (left < -200) left += worth(all.splice(Math.floor(random() * all.length), 1)[0])
	// what is left over goes on the first tier, so both sides come to the same
	const small = of(race, 1).sort((a, b) => worth(a) - worth(b))[0]
	while (left >= worth(small) / 2) (all.push(small), (left -= worth(small)))
	while (left <= -worth(small) / 2 && all.includes(small)) (all.splice(all.indexOf(small), 1), (left += worth(small)))
	return all
}

/** In rows by how far they reach, the ones that fight up close ahead */
function deploy(world: World, ids: Folk[], owner: 1 | 2, x: number, ahead: 1 | -1, random: () => number): Entity[] {
	const sorted = [...ids].sort((a, b) => (FIGHTERS[a].range ?? 0) - (FIGHTERS[b].range ?? 0))
	const row = Math.ceil(Math.sqrt(sorted.length * 2.2))
	return sorted.map((id, i) => {
		const [back, along] = [Math.floor(i / row), (i % row) - (row - 1) / 2]
		return world.spawn(id, { at: { x: x - ahead * back * 2.2 + random() - 0.5, z: 32 + along * 2.2 + random() - 0.5 }, owner })
	})
}

/** Numbers from a seed, the same each time */
function seeded(seed: number): () => number {
	let s = seed >>> 0
	return () => {
		s = (s + 0x6d2b79f5) >>> 0
		let t = Math.imul(s ^ (s >>> 15), s | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** Two armies marched at each other: what is left of the first, less what is left of the second, in gold */
async function fight(a: Folk[], b: Folk[], seed: number, random = seeded(seed)): Promise<number> {
	const world = await testWorld(game, { size: 64, seed })
	const us = deploy(world, a, 1, 19, 1, random)
	const them = deploy(world, b, 2, 45, -1, random)
	order(world, us, { type: 'attackMove', point: { x: 50, z: 32 } })
	order(world, them, { type: 'attackMove', point: { x: 14, z: 32 } })
	const [left, right] = [() => us.filter((unit) => unit.alive), () => them.filter((unit) => unit.alive)]
	run(world, 100, () => !left().length || !right().length)
	const rest = (side: Entity[]) => side.reduce((sum, unit) => sum + worth(unit.def.id as Folk) * (unit.health / unit.maxHealth), 0)
	const [l, r] = [rest(left()), rest(right())]
	world.dispose()
	return l - r
}

/** One fight: of two races' armies of a kind, or of two heroes with a small army of their own */
interface Job {
	kind: string
	a: Race
	b: Race
	seed: number
	heroes?: [Folk, Folk]
}
interface Result {
	job: Job
	/** What is left of the first's army less what is left of the second's, as a part of what each cost */
	left: number
}

async function work(job: Job): Promise<Result> {
	const { kind, a, b, seed, heroes } = job
	const random = seeded(seed)
	const [us, them] = [army(a, MIXES[kind], random), army(b, MIXES[kind], random)]
	if (heroes) (us.unshift(heroes[0]), them.unshift(heroes[1]))
	return { job, left: (await fight(us, them, seed, random)) / MIXES[kind].gold }
}

const { values: asked } = parseArgs({
	allowPositionals: true,
	strict: false,
	options: { of: { type: 'string' }, processes: { type: 'string', default: '4' }, seconds: { type: 'string', default: 'Infinity' } }
})
const rounds = Number(process.argv[2] ?? 4)
const what = process.argv[3]?.startsWith('--') ? undefined : process.argv[3]
const kinds = what && what !== 'heroes' ? [what] : Object.keys(MIXES)
const HEROES = NAMES.flatMap((race) => RACES[race].heroes.map((hero): [Folk, Race] => [hero, race]))

/** Every pairing from either side, turn about */
function jobs(): Job[] {
	const all: Job[] = []
	const pair = (kind: string, i: number, [a, one]: [Race, Folk?], [b, other]: [Race, Folk?]) => {
		if (asked.of && asked.of !== a && asked.of !== b) return
		const [first, second] = i % 2 ? [b, a] : [a, b]
		all.push({ kind, a: first, b: second, seed: 11 + i * 17, ...(one && other && { heroes: i % 2 ? [other, one] : [one, other] }) })
	}
	for (let i = 0; i < rounds; i++) {
		if (what === 'heroes') HEROES.forEach(([one, a], at) => HEROES.slice(at + 1).forEach(([other, b]) => pair('early', i, [a, one], [b, other])))
		else for (const kind of kinds) NAMES.forEach((a, at) => NAMES.slice(at + 1).forEach((b) => pair(kind, i, [a], [b])))
	}
	return all
}

const results = await shareOut<Job, Result>(import.meta.url, { jobs, work, processes: Number(asked.processes), seconds: Number(asked.seconds) })
const percent = (part: number, whole: number) => `${((100 * part) / whole).toFixed(0)}%`
if (what === 'heroes') {
	const won = new Map(HEROES.map(([hero]) => [hero, 0]))
	const fought = new Map(won)
	for (const { job, left } of results) {
		const winner = job.heroes![left > 0 ? 0 : 1]
		won.set(winner, won.get(winner)! + 1)
		for (const hero of job.heroes!) fought.set(hero, fought.get(hero)! + 1)
	}
	console.table(Object.fromEntries([...won].sort((x, y) => y[1] - x[1]).map(([hero, wins]) => [hero, percent(wins, fought.get(hero)!)])))
} else
	for (const kind of kinds) {
		/** What one race had left against another, or against all of them */
		const leftOf = (a: Race, b?: Race) =>
			results
				.filter(({ job }) => job.kind === kind && ((job.a === a && (!b || job.b === b)) || (job.b === a && (!b || job.a === b))))
				.map(({ job, left }) => (job.a === a ? left : -left))
		const table: Record<string, Record<string, string>> = {}
		for (const a of NAMES)
			for (const b of [...NAMES, undefined]) {
				if (a === b) continue
				const left = leftOf(a, b)
				if (!left.length) continue
				const mean = left.reduce((sum, one) => sum + one, 0) / left.length
				;(table[a] ??= {})[b ?? 'all'] = `${percent(left.filter((one) => one > 0).length, left.length)} (${(mean * 100).toFixed(0)})`
			}
		console.log(`\n${kind} (${MIXES[kind].gold} gold): how often won (and what was left, in a hundred of the army)`)
		console.table(table, [...NAMES, 'all'])
	}
