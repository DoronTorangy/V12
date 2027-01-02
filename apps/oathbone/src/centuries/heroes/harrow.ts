/** Harrow, the Whalebane: a hunter of the largest one there is. His irons are for whoever has the most health */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type Entity,
	type EntityState,
	hasBuff,
	heroState,
	revealUnit,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate } from '../kit'
import type { HeroPart } from './part'

/** From so much health on an enemy is big game: a part more for each hundred beyond, and no more than the most */
export const BIG = { from: 500, perHundred: 0.012, most: 0.3 } as const
export const bigger = (health: number): number => Math.min(Math.max(((health - BIG.from) / 100) * BIG.perHundred, 0), BIG.most)

export const BARREL = 'rc.barrel'
/** How long the barrel hangs on somebody, how much rope there is, and how far off it is when they leap: then it lands beside them */
const ROPE = { seconds: 5, length: 2.6, lost: 9 } as const
/** Seconds in which an ability that hits both the hero and the barrel hits once */
const ONCE = 0.2
/** On a barrel: whom it hangs on, and the abilities that hit one of the two a moment ago */
const tied = defineComponent<{ to: number; hits: Record<string, { at: number; on: 'hero' | 'barrel' }> }>({ id: 'rc.tied', index: true })

/** The barrel a hero drags, if one hangs on them */
export const barrelOf = (world: World, hero: Entity): Entity | undefined => {
	for (const one of world.index.with(tied)) if (one.alive && one.get(tied)!.to === hero.id) return one
	return undefined
}
/** Blows on their way from a barrel to whom it hangs on */
const passing = new WeakSet<World>()

const unit: UnitTypeDef = {
	id: 'whalebane',
	name: 'Harrow',
	description: 'The last of a crew of forty. The rope about his hand is the one he should have let go.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'marksman'],
	stats: {
		health: 600,
		healthRegen: 1,
		mana: 300,
		manaRegen: 1.5,
		attackDamage: 62,
		attackSpeed: 0.64,
		attackRange: 5.8,
		armor: 26,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 7.5, projectileSpeed: 22 }],
	hero: {
		growth: {
			stats: { health: 96, mana: 38, attackDamage: 3.4, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.08 },
			percent: { attackSpeed: 0.026 }
		},
		learns: ['runthrough', 'sealegs', 'reelin', 'lastiron'],
		innate: 'biggame'
	}
}

const abilities = [
	innate({
		id: 'biggame',
		name: 'Big Game',
		description: 'The more health an enemy can have, the harder his irons hit: 1.2% for each 100 of it past 500, and 30% at the most',
		effects: []
	}),
	along({
		id: 'runthrough',
		name: 'Run Through',
		description: 'A lance thrown flat through everybody in line: {damage} physical damage',
		hotkey: 'Q',
		range: 10,
		manaCost: [55, 60, 65, 70],
		cooldown: [9, 8, 7, 6],
		castTime: 0.35,
		effects: [
			{
				type: 'missile',
				speed: 22,
				distance: 10,
				radius: 0.6,
				kinds: ['unit'],
				effects: [{ type: 'damage', amount: [70, 115, 160, 205], scaling: { attackDamage: 0.75 }, damageType: 'physical' }]
			}
		]
	}),
	along({
		id: 'sealegs',
		name: 'Sea Legs',
		description:
			'Rolls {distance} cells. His next iron is thrown at once, and whoever it hits bleeds for 3 seconds: 10, 16, 22 or 28 physical damage every half second, and a tenth of his attack',
		hotkey: 'W',
		range: 3.2,
		manaCost: 40,
		cooldown: [12, 10.5, 9, 7.5],
		castTime: 0,
		// away from who is on top of him, and never towards anybody
		ai: ({ enemies }, caster) => {
			const near = enemies.find((one) => (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 16)
			return near ? { point: { x: caster.x * 2 - near.x, z: caster.z * 2 - near.z } } : null
		},
		effects: [{ type: 'dash', distance: 3.2, speed: 14 }, { type: 'resetAttack' }, { type: 'buff', buff: 'rc.sealegs', on: 'caster' }],
		passive: [{ type: 'onHit', whileBuff: 'rc.sealegs', consumes: true, effects: [{ type: 'buff', buff: 'rc.bleeding' }] }]
	}),
	along({
		id: 'reelin',
		name: 'Barrel',
		description:
			'An iron with a barrel on its line: {damage} physical damage to the first enemy hero it meets. For 5 seconds they drag the barrel: they are slower, seen through the fog, and every hit on the barrel hurts them',
		hotkey: 'E',
		range: 8.5,
		manaCost: 70,
		cooldown: [18, 16.5, 15, 13.5],
		castTime: 0.3,
		effects: [
			{
				type: 'missile',
				speed: 21,
				distance: 8.5,
				radius: 0.5,
				pierce: false,
				only: 'heroes',
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { attackDamage: 0.5 }, damageType: 'physical' },
					{ type: 'buff', buff: 'rc.barreled' }
				]
			}
		]
	}),
	great(
		foe({
			id: 'lastiron',
			name: 'The Last Iron',
			description:
				'The one he has kept, across half a screen at an enemy hero: {damage} physical damage, and a quarter, 30% or 35% of the health they have lost. The rope holds for 2 seconds: cast again, and he hauls himself to them',
			hotkey: 'R',
			targets: { enemies: true, heroes: true, kinds: ['unit'] },
			range: 14,
			castTime: 0.7,
			// for the end of somebody
			ai: ({ enemies, registry }, caster) => {
				const left = (one: EntityState) => one.health / (one.maxHealth ?? one.health)
				const [worst] = enemies
					.filter((one) => registry.unit(one.type).hero && left(one) < 0.45 && (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 14 ** 2)
					.sort((a, b) => left(a) - left(b))
				return worst ? { point: { x: worst.x, z: worst.z }, target: worst.id } : null
			},
			effects: [
				{
					type: 'missile',
					homing: true,
					speed: 24,
					effects: [
						{
							type: 'damage',
							amount: [200, 300, 400],
							scaling: { attackDamage: 0.7 },
							byMissingHealth: [0.25, 0.3, 0.35],
							damageType: 'physical'
						},
						{ type: 'buff', buff: 'rc.lastrope' }
					]
				}
			],
			recast: {
				// (the iron is in the air for a moment before the rope holds)
				window: 2.7,
				mark: 'rc.lastrope',
				cooldown: 'first',
				effects: [
					{ type: 'dash', to: 'target', speed: 20 },
					{ type: 'removeBuff', buff: 'rc.lastrope' }
				]
			}
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.sealegs', name: 'Sea Legs', description: 'The next iron bleeds', duration: 4, stacking: 'refresh' },
	{
		id: 'rc.bleeding',
		name: 'Bleeding',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: { every: 0.5, effects: [{ type: 'damage', amount: [10, 16, 22, 28], scaling: { attackDamage: 0.1 }, damageType: 'physical' }] }
	},
	{
		id: 'rc.barreled',
		name: 'Barrel',
		description: 'A barrel on a line: slower, seen through the fog, and hits on the barrel count',
		harmful: true,
		duration: ROPE.seconds,
		stacking: 'refresh',
		percent: { moveSpeed: -0.22 },
		onApply(world, hero, { source }) {
			if (barrelOf(world, hero)) return
			const from = world.get(source)?.pos ?? hero.pos
			const at = world.nav.closestPoint(behind(hero, from, ROPE.length * 0.8), 3) ?? hero.pos
			world.spawn(BARREL, hero.owner, { x: at.x, z: at.z }).set(tied, { to: hero.id, hits: {} })
		}
	},
	{
		id: 'rc.lastrope',
		name: 'The Last Iron',
		description: 'Harrow has them on the rope and can haul himself to them',
		harmful: true,
		duration: 2,
		stacking: 'refresh'
	},
	{ id: 'rc.adrift', name: 'Adrift', duration: Infinity, phasing: true, dispellable: false }
]

/** So far from a hero on the way to a place */
function behind(hero: Entity, from: { x: number; z: number }, length: number) {
	const [dx, dz] = [from.x - hero.pos.x, from.z - hero.pos.z]
	const far = Math.sqrt(dx * dx + dz * dz) || 1
	return { x: hero.pos.x + (dx / far) * length, z: hero.pos.z + (dz / far) * length }
}

/** What one blow on the barrel, or on whom it hangs on, comes to. An ability that hits both counts once */
function counts(world: World, barrel: Entity, on: 'hero' | 'barrel', key: string): boolean {
	const { hits } = barrel.get(tied)!
	const last = hits[key]
	if (last && last.on !== on && world.time - last.at < ONCE) return false
	hits[key] = { at: world.time, on }
	return true
}

export const harrow: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	units: [
		{
			id: BARREL,
			name: 'Barrel',
			description: 'Hits on it hurt the hero who drags it',
			kind: 'unit',
			radius: 0.45,
			tags: ['thing'],
			stats: { health: 100 },
			sight: 0,
			ignored: true,
			supply: 0,
			corpse: false,
			lifetime: ROPE.seconds + 1
		}
	],
	looksAs: { [BARREL]: 'powderkeg' },
	components: [tied],
	systems: [
		{
			name: 'rc.harrow.barrel',
			update(world) {
				for (const barrel of [...world.index.with(tied)]) {
					if (!barrel.alive) continue
					const hero = world.get(barrel.get(tied)!.to)
					if (!hero?.alive || !hasBuff(hero, 'rc.barreled')) {
						world.kill(barrel, undefined, false, 'expired')
						continue
					}
					if (!hasBuff(barrel, 'rc.adrift')) applyBuff(world, barrel, 'rc.adrift', Infinity, hero)
					for (const { team } of world.players.values())
						if (team !== world.player(hero.owner).team) for (const one of [hero, barrel]) revealUnit(world, one, team, 0.3)
					if (hero.hidden) continue
					const [dx, dz] = [barrel.pos.x - hero.pos.x, barrel.pos.z - hero.pos.z]
					const far = dx * dx + dz * dz
					if (far <= ROPE.length ** 2) continue
					const point = world.nav.closestPoint(behind(hero, barrel.pos, far > ROPE.lost ** 2 ? 1 : ROPE.length), 2)
					if (point) world.place(barrel, { x: point.x, z: point.z })
				}
			}
		}
	],
	hooks: [
		defineHook({
			hook: 'beforeDamage',
			id: 'rc.harrow.biggame',
			run(_world, event) {
				const { source, target, ability } = event
				if (source?.def.id !== unit.id || !source.has(heroState) || !target.isUnit) return
				// (his irons, not what he bought)
				if (event.attack || (ability && unit.hero!.learns.includes(ability))) event.amount *= 1 + bigger(target.maxHealth)
			}
		}),
		defineHook({
			hook: 'beforeDamage',
			id: 'rc.harrow.barrel',
			// before anybody has changed the blow: it is changed as one on the hero
			priority: -100,
			run(world, event) {
				const { source, target, attack, ability } = event
				if (event.cancelled || passing.has(world)) return
				const key = `${source?.id ?? 0}:${ability ?? ''}`
				const own = target.get(tied)
				if (own) {
					event.cancel()
					const hero = world.get(own.to)
					if (!hero?.alive || hero.hidden || (!attack && !counts(world, target, 'barrel', key))) return
					passing.add(world)
					const { amount, type: damageType, crit, tags } = event
					world.damage(hero, amount, source, { damageType, attack, crit, ability, tags: tags && [...tags] })
					passing.delete(world)
				} else if (!attack && hasBuff(target, 'rc.barreled')) {
					const barrel = barrelOf(world, target)
					if (barrel && !counts(world, barrel, 'hero', key)) event.cancel()
				}
			}
		}),
		defineHook({
			hook: 'beforeBuff',
			id: 'rc.harrow.barrel.clean',
			run(_world, event) {
				// a barrel is neither slowed nor set on fire
				if (event.target.has(tied) && event.buff.harmful) event.cancel()
			}
		})
	]
}
