/** Josk, the Hawkflint: a sniper. Everything he does is from very far, or from where nobody looks */
import {
	applyBuff,
	type BuffDef,
	channelEnded,
	defineComponent,
	defineHook,
	defineListener,
	type EffectOf,
	edgeDistance,
	type Entity,
	type EntityState,
	hasBuff,
	heroState,
	isUntargetable,
	launchMissile,
	madeBy,
	removeBuff,
	revealUnit,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, pile, self, spot } from '../kit'
import type { HeroPart } from './part'

/** Whom he aims at with One Breath. Everybody is told, since everybody sees the line */
export const breath = defineComponent<{ target: number; level: number }>({ id: 'rc.breath', replicate: 'everyone' })
/** Where he lay down under the blanket */
const lying = defineComponent<{ x: number; z: number }>({ id: 'rc.lying' })
/** A trap, and the moment it is set */
const burr = defineComponent<{ from: number }>({ id: 'rc.burr', index: true })

export const TRAP = 'rc.burrtrap'
const SETS = 0.6
/** How near is close enough to be seen under the blanket, edge to edge */
export const CLOSE = 2.5
const EVERY = 4
const SEEN = 3
/** Half as wide as One Breath's line is */
const LINE = 0.5
const held = [1, 1.15, 1.3, 1.5]
const hurts = [60, 95, 130, 165]

const unit: UnitTypeDef = {
	id: 'hawkflint',
	name: 'Josk',
	description: 'He was carried out in a blanket when they burnt his village. There is a mark on the stock for each of them.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'marksman'],
	stats: {
		health: 540,
		healthRegen: 0.8,
		mana: 310,
		manaRegen: 1.6,
		attackDamage: 61,
		attackSpeed: 0.5,
		attackRange: 8.2,
		armor: 20,
		magicResist: 30,
		moveSpeed: 4.15
	},
	sight: 13.5,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 9, projectileSpeed: 36 }],
	hero: {
		growth: {
			stats: { health: 88, mana: 38, attackDamage: 4, armor: 3.8, magicResist: 1.2, healthRegen: 0.08, manaRegen: 0.09 },
			percent: { attackSpeed: 0.016 }
		},
		learns: ['longshot', 'blanket', 'burrtrap', 'onebreath'],
		innate: 'markedstock',
		meter: 'rc.notch'
	}
}

const abilities = [
	innate({
		id: 'markedstock',
		name: 'Marked Stock',
		description: 'Shoots slowly and very far. Every fourth shot hits twice as hard',
		effects: []
	}),
	along({
		id: 'longshot',
		name: 'Long Shot',
		description:
			'A bullet along a line: {damage} physical damage, and 5% more for each cell it flew, up to 1.6 times as much. Each one it went through takes a fifth off it',
		hotkey: 'Q',
		range: 14,
		manaCost: [55, 60, 65, 70],
		cooldown: [10, 9, 8, 7],
		castTime: 0.45,
		effects: [
			{
				type: 'missile',
				speed: 32,
				distance: 14,
				radius: 0.45,
				falloff: 0.2,
				kinds: ['unit'],
				effects: [
					{
						type: 'damage',
						amount: [60, 95, 130, 165],
						scaling: { attackDamage: 0.5 },
						byDistance: { per: 0.05, most: 1.6 },
						damageType: 'physical'
					}
				]
			}
		]
	}),
	self({
		id: 'blanket',
		name: 'The Blanket',
		description: `Lies down under it: unseen until he moves, shoots or casts. Who comes within ${CLOSE} cells of him sees him`,
		hotkey: 'W',
		manaCost: 50,
		cooldown: [22, 18, 14, 10],
		// (the computer has nothing to wait for)
		ai: () => null,
		effects: [{ type: 'buff', buff: 'rc.blanket', on: 'caster' }]
	}),
	spot({
		id: 'burrtrap',
		name: 'Burr Trap',
		description:
			'A trap in the grass for a minute, unseen once it is set. The first enemy hero to step in it takes 60, 95, 130 or 165 physical damage, is held for 1 to 1.5 seconds, and seen for 3',
		hotkey: 'E',
		range: 5,
		manaCost: 50,
		cooldown: [16, 14, 12, 10],
		ai: ({ enemies, registry }, caster) => {
			const near = enemies.find((one) => registry.unit(one.type).hero && (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 6 ** 2)
			return near ? { point: { x: (near.x + caster.x) / 2, z: (near.z + caster.z) / 2 } } : null
		},
		effects: [{ type: 'spawn', unit: TRAP, duration: 60 }]
	}),
	great(
		foe({
			id: 'onebreath',
			name: 'One Breath',
			description:
				'Aims at an enemy hero across the screen for a second and a half, and everybody sees the line. {damage} physical damage to them, or to whichever enemy hero steps into it',
			hotkey: 'R',
			targets: { enemies: true, heroes: true, kinds: ['unit'] },
			range: 17,
			castTime: 0.1,
			values: { damage: { amount: [250, 375, 500], scaling: { attackDamage: 1.1 } } },
			ai: ({ enemies, registry }, caster) => {
				const left = (one: EntityState) => one.health / (one.maxHealth ?? one.health)
				const close = enemies.some((one) => (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 5 ** 2)
				const [worst] = close ? [] : enemies.filter((one) => registry.unit(one.type).hero && left(one) < 0.5).sort((a, b) => left(a) - left(b))
				return worst ? { point: { x: worst.x, z: worst.z }, target: worst.id } : null
			},
			effects: [],
			channel: {
				duration: 1.5,
				every: 0.1,
				// out of reach of it there is no shot
				leash: 22,
				run(world, caster, level, target) {
					if (!target) return
					if (!caster.has(breath)) caster.set(breath, { target: target.id, level })
					// both ends of the line are seen by both sides for as long as it is there
					revealUnit(world, target, world.player(caster.owner).team, 0.3)
					revealUnit(world, caster, world.player(target.owner).team, 0.3)
					applyBuff(world, target, 'rc.aimedat', undefined, caster)
				},
				interrupted: (_world, caster) => caster.remove(breath)
			}
		})
	)
]

const BULLET: EffectOf<'missile'> = {
	type: 'missile',
	homing: true,
	speed: 75,
	effects: [{ type: 'damage', amount: [250, 375, 500], scaling: { attackDamage: 1.1 }, damageType: 'physical' }]
}

const buffs: BuffDef[] = [
	{ id: 'rc.notch', name: 'Marked Stock', description: 'With three, the next shot hits twice as hard', maxStacks: EVERY - 1, dispellable: false },
	{
		id: 'rc.blanket',
		name: 'The Blanket',
		description: 'Unseen until he moves or shoots, or somebody comes close',
		invisible: true,
		breaksOn: ['attack', 'cast'],
		onApply: (_world, carrier) => carrier.set(lying, { x: carrier.pos.x, z: carrier.pos.z }),
		onTick: {
			every: 0.1,
			run(world, carrier, buff) {
				const was = carrier.get(lying)
				// (a nudge by who walks past is no move)
				if (!was || (was.x - carrier.pos.x) ** 2 + (was.z - carrier.pos.z) ** 2 > 0.06) {
					buff.remaining = 0
					return
				}
				for (const one of world.spatial.query(carrier.pos.x, carrier.pos.z, CLOSE + 1, []))
					if (one.alive && !one.hidden && one.isUnit && world.areEnemies(carrier.owner, one.owner) && edgeDistance(carrier, one) <= CLOSE)
						revealUnit(world, carrier, world.player(one.owner).team, 0.25)
			}
		},
		onRemove: (_world, carrier) => carrier.remove(lying)
	},
	{
		id: 'rc.underfoot',
		name: 'Underfoot',
		description: 'Nothing hits it and nobody walks round it',
		untargetable: true,
		phasing: true,
		dispellable: false
	},
	{ id: 'rc.burred', name: 'Burr Trap', description: 'Seen by his side', harmful: true, duration: SEEN, stacking: 'refresh' },
	{ id: 'rc.aimedat', name: 'One Breath', description: 'Somebody aims at you', harmful: true, duration: 0.3, stacking: 'refresh' }
]

/** Of the enemy heroes on the line from one place to another, the first; whom it was meant for stands at its end */
function firstOnLine(world: World, from: Entity, to: Entity): Entity {
	const [dx, dz] = [to.pos.x - from.pos.x, to.pos.z - from.pos.z]
	const long = Math.sqrt(dx * dx + dz * dz) || 1
	let [first, nearest] = [to, long]
	for (const one of world.index.with(heroState)) {
		if (one === to || !one.alive || one.hidden || !world.areEnemies(from.owner, one.owner) || isUntargetable(world, one)) continue
		const [x, z] = [one.pos.x - from.pos.x, one.pos.z - from.pos.z]
		const on = (x * dx + z * dz) / long
		if (on > 0 && on < nearest && Math.abs(x * dz - z * dx) / long <= LINE + one.def.radius) [first, nearest] = [one, on]
	}
	return first
}

export const josk: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	components: [breath, lying, burr],
	units: [
		{
			id: TRAP,
			name: 'Burr Trap',
			kind: 'unit',
			radius: 0.35,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 2,
			invulnerable: true,
			ignored: true,
			invisible: { after: SETS },
			supply: 0,
			corpse: false
		}
	],
	hooks: [
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.josk.shoots',
			run(world, event) {
				const { attacker } = event
				if (attacker.def.id !== unit.id || event.cancelled) return
				removeBuff(world, attacker, 'rc.blanket')
				const marks = attacker.buffs.find(({ id }) => id === 'rc.notch')?.stacks ?? 0
				if (marks < EVERY - 1) pile(world, attacker, 'rc.notch', marks + 1)
				else {
					removeBuff(world, attacker, 'rc.notch')
					event.damage *= 2
					event.look = 'rc.fourth'
				}
			}
		}),
		// under the blanket he does not shoot at whoever walks by unless told to
		defineHook({
			hook: 'idle',
			id: 'rc.josk.lies',
			run(_world, event) {
				if (event.entity.def.id === unit.id && hasBuff(event.entity, 'rc.blanket')) event.handled = true
			}
		}),
		defineHook({
			hook: 'spawn',
			id: 'rc.josk.sets',
			run(world, one) {
				if (one.def.id !== TRAP) return
				one.set(burr, { from: world.time + SETS })
				applyBuff(world, one, 'rc.underfoot', Infinity, one)
			}
		})
	],
	listeners: [
		defineListener({
			id: 'rc.josk.breathes',
			event: channelEnded,
			run(world, { caster, ability, interrupted }) {
				if (ability.id !== 'onebreath') return
				const aimed = caster.get(breath)
				caster.remove(breath)
				const target = aimed && world.get(aimed.target)
				if (interrupted || !aimed || !target?.alive || !caster.alive) return
				const hit = firstOnLine(world, caster, target)
				launchMissile({ world, caster, ability, level: aimed.level, target: hit, point: { x: hit.pos.x, z: hit.pos.z } }, BULLET)
			}
		})
	],
	systems: [
		{
			name: 'rc.josk.traps',
			every: 2,
			update(world) {
				for (const trap of [...world.index.with(burr)]) {
					if (!trap.alive || world.time < trap.get(burr)!.from) continue
					const caught = world.spatial
						.query(trap.pos.x, trap.pos.z, 1.5, [])
						.find(
							(one) => one.alive && !one.hidden && one.has(heroState) && world.areEnemies(trap.owner, one.owner) && edgeDistance(trap, one) <= 0.3
						)
					if (!caught) continue
					const made = trap.get(madeBy)
					const level = made?.level ?? 1
					const maker = made && world.get(made.by)
					const by = maker?.alive ? maker : trap
					applyBuff(world, caught, 'rc.rooted', held[level - 1], by)
					applyBuff(world, caught, 'rc.burred', undefined, by)
					revealUnit(world, caught, world.player(trap.owner).team, SEEN)
					world.damage(caught, hurts[level - 1], by, { ability: 'burrtrap', damageType: 'physical' })
					world.kill(trap, undefined, false, 'depleted')
				}
			}
		}
	]
}
