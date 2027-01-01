/** Ondrel, the Deepcaller: catches people. A hook of light that can be followed, a bell over a friend, and a whirlpool for a whole fight */
import {
	type AbilityAiView,
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	type Entity,
	isUnstoppable,
	isUntargetable,
	moving,
	revealUnit,
	runEffects,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

/** When the light next swings out */
const lure = defineComponent<{ at: number }>({ id: 'rc.lure' })
const SWINGS = { every: 8, reach: 7, seen: 2.5 }

/** The whirlpool somebody was held by already: each holds them once */
const sluiced = defineComponent<{ zone: number }>({ id: 'rc.sluiced' })
/** How fast the water takes them, and how near the middle is the middle */
const WATER = { radius: 5, speed: 2.4, middle: 1.1, holds: 1.5 }

const unit: UnitTypeDef = {
	id: 'deepcaller',
	name: 'Ondrel',
	description: 'Went down farther than the light, and came back with one of its own.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'support'],
	stats: {
		health: 590,
		healthRegen: 1.2,
		mana: 390,
		manaRegen: 2.2,
		attackDamage: 51,
		attackSpeed: 0.62,
		attackRange: 5.5,
		armor: 28,
		magicResist: 31,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 7.5, projectileSpeed: 15 }],
	hero: {
		growth: { stats: { health: 94, mana: 46, attackDamage: 3, armor: 4.1, magicResist: 1.4, healthRegen: 0.12, manaRegen: 0.14 } },
		learns: ['longline', 'undertow', 'divingbell', 'openthesluice'],
		innate: 'lurelight'
	}
}

/** The computer keeps the bell for a hero about to fall: who is under it can do nothing either */
function aboutToFall({ registry, enemies, friends }: AbilityAiView, caster: { id: number }) {
	const [one] = friends
		.filter((friend) => friend.id !== caster.id && registry.unit(friend.type).hero && friend.health < (friend.maxHealth ?? 0) * 0.3)
		.filter((friend) => enemies.some((enemy) => (enemy.x - friend.x) ** 2 + (enemy.z - friend.z) ** 2 < 36))
	return one ? { point: { x: one.x, z: one.z }, target: one.id } : null
}

const abilities = [
	innate({
		id: 'lurelight',
		name: 'Lure Light',
		description: 'Every 8 seconds the light swings out: hidden enemies near are seen and slowed',
		effects: []
	}),
	along({
		id: 'longline',
		name: 'Long Line',
		description:
			'A hook of light: {damage} to the first enemy it catches, who is pulled half of the way. Cast again within 3 seconds, Ondrel is pulled the other half',
		hotkey: 'Q',
		range: 9.5,
		manaCost: [60, 65, 70, 75],
		cooldown: [16, 14.5, 13, 11.5],
		castTime: 0.35,
		effects: [
			{
				type: 'missile',
				speed: 17,
				distance: 9.5,
				radius: 0.5,
				pierce: false,
				kinds: ['unit'],
				effects: [
					{ type: 'damage', amount: [70, 115, 160, 205], scaling: { abilityPower: 0.5 } },
					{ type: 'buff', buff: 'rc.hooked' }
				]
			}
		],
		recast: {
			// (the line is out for a moment before it catches anybody)
			window: 3.6,
			mark: 'rc.hooked',
			cooldown: 'first',
			effects: [
				{ type: 'dash', to: 'target', speed: 17 },
				{ type: 'removeBuff', buff: 'rc.hooked' }
			]
		}
	}),
	spot({
		id: 'undertow',
		name: 'Undertow',
		description: 'The deep opens under a place: {damage} to all within, and none of them can walk for a moment',
		hotkey: 'W',
		range: 7.5,
		manaCost: [70, 75, 80, 85],
		cooldown: [14, 13, 12, 11],
		effects: [
			{
				type: 'after',
				delay: 0.5,
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 }, radius: 2.2, affects: 'enemies' },
					{ type: 'buff', buff: 'rc.rooted', duration: [1, 1.15, 1.3, 1.5], radius: 2.2, affects: 'enemies', layers: ['ground'] }
				]
			}
		]
	}),
	{
		...self({
			id: 'divingbell',
			name: 'Diving Bell',
			description: 'A bell closes over an ally for 1.5 seconds: nothing can hurt them, and they can do nothing',
			hotkey: 'E',
			range: 7,
			manaCost: 80,
			cooldown: [22, 19, 16, 13],
			castTime: 0.1,
			effects: [{ type: 'buff', buff: 'rc.belled' }]
		}),
		target: 'unit' as const,
		targets: { allies: true, self: false, kinds: ['unit' as const] },
		ai: aboutToFall
	},
	great(
		spot({
			id: 'openthesluice',
			name: 'Open the Sluice',
			description:
				'A whirlpool for 4 seconds drags every enemy in it to its middle: {damage} every quarter of a second. Whoever gets there is held for 1.5 seconds',
			hotkey: 'R',
			range: 8,
			cooldown: [110, 95, 80],
			castTime: 0.5,
			effects: [
				{
					// (the dragging and the holding: the system below)
					type: 'zone',
					radius: WATER.radius,
					duration: 4,
					affects: 'enemies',
					effects: [{ type: 'damage', amount: [12, 20, 28], scaling: { abilityPower: 0.05 }, radius: WATER.radius, affects: 'enemies' }]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.lured', name: 'Lure Light', harmful: true, duration: SWINGS.seen, stacking: 'refresh', percent: { moveSpeed: -0.3 } },
	{ id: 'rc.swung', name: 'Lure Light', description: 'The light swings out', duration: 0.8, stacking: 'refresh' },
	{
		id: 'rc.hooked',
		name: 'Long Line',
		description: 'Ondrel has them on the line',
		harmful: true,
		duration: 3,
		stacking: 'independent',
		onApply(world, carrier, { source, level }) {
			const ondrel = world.get(source)
			if (!ondrel?.alive) return
			const half = { x: (carrier.pos.x + ondrel.pos.x) / 2, z: (carrier.pos.z + ondrel.pos.z) / 2 }
			const point = world.nav.closestPoint(half, 2)
			if (!point) return
			runEffects({ world, caster: ondrel, ability: world.registry.ability('longline'), level, target: carrier, point }, [
				{ type: 'pull', seconds: 0.35, toPoint: true }
			])
		}
	},
	{
		id: 'rc.belled',
		name: 'Diving Bell',
		description: 'Nothing can hurt them, and they can do nothing',
		duration: 1.5,
		stacking: 'refresh',
		dispellable: false,
		stun: true,
		invulnerable: true,
		untargetable: true
	}
]

/** The light swings out: whoever near him his side does not see is seen, and slowed */
function swing(world: World, ondrel: Entity): void {
	const { team } = world.player(ondrel.owner)
	applyBuff(world, ondrel, 'rc.swung', undefined, ondrel)
	for (const one of world.spatial.query(ondrel.pos.x, ondrel.pos.z, SWINGS.reach, [])) {
		if (!one.alive || one.hidden || !one.isUnit || !world.areEnemies(ondrel.owner, one.owner) || world.isVisibleTo(one, team)) continue
		revealUnit(world, one, team, SWINGS.seen)
		applyBuff(world, one, 'rc.lured', undefined, ondrel)
	}
}

export const ondrel: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [lure, sluiced],
	systems: [
		{
			name: 'rc.ondrel.lure',
			every: 6,
			update(world) {
				for (const one of world.units.values()) {
					if (one.def.id !== unit.id || !one.alive || one.hidden) continue
					const next = one.get(lure)?.at ?? world.time + SWINGS.every
					if (world.time >= next) swing(world, one)
					one.set(lure, { at: world.time >= next ? world.time + SWINGS.every : next })
				}
			}
		},
		{
			name: 'rc.ondrel.water',
			update(world, dt) {
				if (!world.zones.length) return
				for (const zone of world.zones) {
					if (zone.ability.id !== 'openthesluice') continue
					for (const one of world.spatial.query(zone.x, zone.z, WATER.radius, [])) {
						if (!one.alive || one.hidden || !one.isUnit || !one.get(moving) || one.get(dashing)) continue
						if (!world.areEnemies(zone.caster.owner, one.owner) || isUntargetable(world, one) || isUnstoppable(world, one)) continue
						const [dx, dz] = [zone.x - one.pos.x, zone.z - one.pos.z]
						const far = Math.sqrt(dx * dx + dz * dz)
						if (far > WATER.middle) {
							const step = Math.min(WATER.speed * dt, far) / far
							const to = world.nav.closestPoint({ x: one.pos.x + dx * step, z: one.pos.z + dz * step }, 1)
							if (!to) continue
							world.place(one, to)
							// being put elsewhere ends a walk: where they were going, they go on trying to go
							const [order] = one.orders
							if (order?.type === 'move' || order?.type === 'attackMove') order.started = false
						} else if (one.get(sluiced)?.zone !== zone.id) {
							one.set(sluiced, { zone: zone.id })
							applyBuff(world, one, 'rc.rooted', WATER.holds, zone.caster, zone.level, zone.ability.id)
						}
					}
				}
			}
		}
	]
}
