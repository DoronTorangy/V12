/**
 * What items make of each hero of The Red Centuries, by numbers: the damage of plain attacks and of everything they can do, how long they stand, and what
 * they give a friend, at three levels with nothing, with the best attack items, the best magic ones, and their own way. The same each time: a critical hit
 * counts as what it is on average. From `apps/oathbone`:
 *
 * `npx tsx --conditions=@v12-engine/source scripts/itemTable.ts [hero …] > table.txt`
 */
import {
	applyBuff,
	type BuffDef,
	createItem,
	createWorldFromMap,
	defineHook,
	defineListener,
	type Entity,
	fighting,
	giveItem,
	healed,
	type ItemDef,
	learn,
	notReady,
	setHeroLevel,
	shieldOf,
	statsOf,
	type World
} from '@v12-engine/engine'
import { order, run } from '@v12-engine/engine/testing'
import { waysOf } from '../src/centuries/brain'
import { HEROES, PLACES } from '../src/centuries/heroes/index'
import { laneMap } from '../src/centuries/maps/lane'
import { begin, heroOfPlayer } from '../src/centuries/match'
import { SIDES } from '../src/centuries/numbers'
import { rules } from '../src/centuries/rules'

const LEVELS = [6, 11, 15]
const ATTACK = ['rc.kingsplitter', 'rc.ninefoldstring', 'rc.marrowsaw', 'rc.throatcutter', 'rc.siegenail']
const MAGIC = ['rc.drownedcrown', 'rc.pyrelens', 'rc.echoskull', 'rc.blackwaterphial', 'rc.stoppedhourglass']
/** Whom it is done to: as hard to hurt as a fighter with an item or two, and always three fifths whole */
const TARGET = { health: 3000, armor: 80, magicResist: 50, at: 0.6 }
/** What is done to them while they only stand there: half of it attacks, half magic */
const ATTACKER = 400
const SECONDS = 15
const BUSY = 'table.target'

const seen = { us: 0, them: 0, friend: 0, dealt: 0, helped: 0 }
const base = rules.toRules()
let set: Record<string, number> = {}
const game: typeof base = {
	...base,
	settings: {
		...base.settings,
		combat: {
			...base.settings?.combat,
			critical: (_world: World, _by: Entity, stats: any) => (stats.critChance > 0 ? 1 + stats.critChance * (stats.critDamage - 1) : undefined)
		}
	} as never,
	buffs: [...base.buffs!, { id: BUSY, name: 'Target', description: '', dispellable: false, change: () => ({ stats: set }) } satisfies BuffDef],
	hooks: [
		...(base.hooks ?? []),
		defineHook({
			hook: 'afterDamage',
			id: 'table.dealt',
			run(world, { target, source, dealt }) {
				if (target.id === seen.them && source && source.owner === world.get(seen.us)?.owner) seen.dealt += dealt
			}
		})
	],
	listeners: [
		...(base.listeners ?? []),
		defineListener({
			event: healed,
			id: 'table.healed',
			run(_world, { target, source, amount }: any) {
				if (target.id === seen.friend && source?.id === seen.us) seen.helped += amount
			}
		})
	]
}
const [US, THEM] = [SIDES.sworn.seats[0], SIDES.forsworn.seats[0]]

async function field(hero: string, level: number, items: readonly string[]) {
	const world = await createWorldFromMap({ map: laneMap(), rules: game, seed: 3 })
	begin(world, { [US]: { hero }, [THEM]: { hero: 'skyquiver' } })
	const [us, them] = [heroOfPlayer(world, US)!, heroOfPlayer(world, THEM)!]
	const friend = world.spawn('tidesworn', US, { x: 53, z: 24 })
	setHeroLevel(world, us, level)
	for (let spent = true; spent;) spent = us.def.hero!.learns.map((id) => learn(world, us, id)).some(Boolean)
	for (const item of items) giveItem(world, us, createItem(world, item))
	const was = statsOf(world, them)
	set = { health: TARGET.health - was.health, armor: TARGET.armor - was.armor, magicResist: TARGET.magicResist - was.magicResist }
	applyBuff(world, them, BUSY, Infinity, them)
	world.place(them, { x: 56, z: 22 })
	world.place(us, { x: 56 - Math.min(statsOf(world, us).attackRange, 6) - 1, z: 22 })
	world.step()
	for (const one of [them, friend]) if (one.get(fighting)) one.get(fighting)!.passive = true
	us.health = us.maxHealth
	Object.assign(seen, { us: us.id, them: them.id, friend: friend.id, dealt: 0, helped: 0 })
	return { world, us, them, friend }
}

/** Damage a second over a fight, and what a friend at half health got of it a second */
async function fights(hero: string, level: number, items: readonly string[], casts: boolean) {
	const { world, us, them, friend } = await field(hero, level, items)
	const from = world.time
	let busy = 0
	let shield = 0
	const pressed = new Map<string, number>()
	while (world.time - from < SECONDS) {
		them.health = them.maxHealth * TARGET.at
		us.health = us.maxHealth * 0.7
		us.mana = us.maxMana
		friend.health = friend.maxHealth * 0.5
		const now = shieldOf(friend)
		if (now > shield) seen.helped += now - shield
		shield = now
		if (Math.abs(them.pos.x - 56) > 3) world.place(them, { x: 56, z: 22 })
		if (world.time >= busy) {
			const ready = casts
				? us.abilities.find((state) => {
						const def = world.registry.ability(state.id)
						if (!us.def.hero!.learns.includes(state.id) || state.level < 1 || def.target === 'passive') return false
						if (world.time - (pressed.get(state.id) ?? -9) < 1) return false
						if (us.buffs.some(({ id }) => id === `rc.${state.id}`) && !state.recast) return false
						return (state.cooldown <= 0 || !!state.recast) && !notReady(world, us, def)
					})
				: undefined
			if (ready) {
				const def = world.registry.ability(ready.id)
				const forFriend = def.target === 'unit' && !!def.targets?.allies
				const at = forFriend ? friend : them
				pressed.set(ready.id, world.time)
				order(world, [us], {
					type: 'cast',
					ability: ready.id,
					...(def.target === 'unit' ? { target: at.id } : def.target === 'none' ? {} : { point: { x: at.pos.x, z: at.pos.z } })
				} as never)
				order(world, [us], { type: 'attack', target: them.id } as never, true)
				busy = world.time + 0.4 + Number(def.castTime ?? 0)
			} else if (us.orders[0]?.type !== 'attack') order(world, [us], { type: 'attack', target: them.id } as never)
		}
		world.step()
	}
	const all = { damage: seen.dealt / SECONDS, help: seen.helped / SECONDS }
	world.dispose()
	return all
}

/** Seconds until they fall to somebody who does nothing else */
async function stands(hero: string, level: number, items: readonly string[]) {
	const { world, us, them } = await field(hero, level, items)
	order(world, [us], { type: 'hold' } as never)
	if (us.get(fighting)) us.get(fighting)!.passive = true
	run(world, 2)
	us.health = us.maxHealth
	const from = world.time
	for (let i = 0; us.alive && world.time - from < 60; i++) {
		const blow = { damageType: i % 2 ? 'magic' : 'physical', attack: i % 2 === 0 } as const
		world.damage(us, ATTACKER / 4, them, blow)
		run(world, 0.25)
	}
	const lasted = world.time - from
	world.dispose()
	return lasted
}

const asked = process.argv.slice(2)
const placeOf = (id: string) => Object.entries(PLACES).find(([, parts]) => parts.some(({ unit }) => unit.id === id))![0]
const num = (much: number) => much.toFixed(0).padStart(5)
console.log(
	`Against ${TARGET.armor} armor and ${TARGET.magicResist} magic resist, ${SECONDS} s. Damage a second of plain attacks, of everything; seconds alive against ${ATTACKER} a second; health and shield a second to a friend`
)
console.log(`attack items: ${ATTACK.join(' ')}\nmagic items:  ${MAGIC.join(' ')}\n`)
console.log(`${'hero'.padEnd(12)}${'place'.padEnd(9)}lvl |${['none', 'attack', 'magic', 'own'].map((name) => name.padEnd(23)).join('| ')}`)
console.log(`${''.padEnd(25)}|${Array(4).fill('plain  all alive  help ').join('| ')}`)
const known = (items: readonly string[]) => items.filter((id) => (base.items as ItemDef[]).some((item) => item.id === id))
for (const { unit } of HEROES) {
	if (asked.length && !asked.includes(unit.id)) continue
	for (const level of LEVELS) {
		const row: string[] = []
		for (const items of [[], ATTACK, MAGIC, waysOf.get(unit.id)![0]]) {
			const plain = await fights(unit.id, level, known(items), false)
			const all = await fights(unit.id, level, known(items), true)
			row.push(`${num(plain.damage)}${num(all.damage)}${num(await stands(unit.id, level, known(items)))} ${num(all.help)}  `)
		}
		console.log(`${unit.name.slice(0, 11).padEnd(12)}${placeOf(unit.id).padEnd(9)}${String(level).padStart(3)} |${row.join('| ')}`)
	}
}
