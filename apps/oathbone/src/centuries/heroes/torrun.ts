/** Torrun, the Stormshepherd: magic for large fights. He grows with every hero he helps to bring down */
import {
	type BuffDef,
	defineComponent,
	defineListener,
	type Entity,
	entityDied,
	hasBuff,
	heroAssisted,
	heroBehind,
	heroState,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { foe, great, innate, pile, self, spot } from '../kit'
import type { HeroPart } from './part'

/** The names on his arm: kept for the match, through his own deaths */
const names = defineComponent<{ count: number }>({ id: 'rc.names' })
const MOST = 15
/** A piece of Headwind's wall */
const WALL = 'rc.windwall'

const unit: UnitTypeDef = {
	id: 'stormshepherd',
	name: 'Torrun',
	description: 'Leader of the Windhollow. He writes his dead on his arm, and there is no room left.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'mage'],
	stats: {
		health: 570,
		healthRegen: 1,
		mana: 440,
		manaRegen: 2.4,
		attackDamage: 52,
		attackSpeed: 0.63,
		attackRange: 6.2,
		armor: 22,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 18 }],
	hero: {
		growth: {
			stats: { health: 94, mana: 48, attackDamage: 3, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.14 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['forklight', 'headwind', 'skybreak', 'tempest'],
		innate: 'anothername'
	}
}

const abilities = [
	innate({
		id: 'anothername',
		name: 'Another Name',
		description: 'Each enemy hero he helps to bring down gives him 6 magic power for the match, up to 15 times',
		effects: []
	}),
	foe({
		id: 'forklight',
		name: 'Forklight',
		description: 'A bolt that jumps on to three more: {damage} to the first, a fifth less each time',
		hotkey: 'Q',
		range: 7,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [
			{
				type: 'missile',
				homing: true,
				speed: 34,
				bounce: { count: 3, range: 4.5, falloff: 0.2 },
				effects: [{ type: 'damage', amount: [70, 110, 150, 190], scaling: { abilityPower: 0.65 } }]
			}
		]
	}),
	spot({
		id: 'headwind',
		name: 'Headwind',
		description: 'A wall of wind for 2 seconds: it throws enemies back and stops what they shoot through it',
		hotkey: 'W',
		range: 5,
		manaCost: 70,
		cooldown: [20, 18, 16, 14],
		effects: [
			{ type: 'spawn', unit: WALL, duration: 2, line: { count: 7, length: 6, across: true } },
			{
				type: 'zone',
				duration: 2,
				shape: 'rect',
				length: 1.4,
				width: 3.2,
				affects: 'enemies',
				effects: [],
				onEnter: [
					{ type: 'damage', amount: [50, 80, 110, 140], scaling: { abilityPower: 0.4 } },
					{ type: 'knockback', distance: 2.6, speed: 11 }
				]
			}
		]
	}),
	spot({
		id: 'skybreak',
		name: 'Skybreak',
		description: 'Calls the sky down on a place. After a moment: {damage} to all within',
		hotkey: 'E',
		range: 8.5,
		manaCost: [70, 80, 90, 100],
		cooldown: [10, 9, 8, 7],
		effects: [
			{
				type: 'after',
				delay: 0.65,
				effects: [{ type: 'damage', amount: [85, 135, 185, 235], scaling: { abilityPower: 0.8 }, radius: 2.3, affects: 'enemies' }]
			}
		]
	}),
	great(
		self({
			id: 'tempest',
			name: 'Tempest',
			description: 'The storm goes where he goes for 8 seconds: {damage} every quarter of a second to all in it, who are slowed',
			hotkey: 'R',
			castTime: 0.5,
			effects: [
				{
					type: 'zone',
					follow: 'caster',
					radius: 5.5,
					duration: 8,
					affects: 'enemies',
					effects: [
						{ type: 'damage', amount: [14, 22, 30], scaling: { abilityPower: 0.08 }, radius: 5.5, affects: 'enemies' },
						{ type: 'buff', buff: 'rc.slowed', duration: 0.5, radius: 5.5, affects: 'enemies' }
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.name',
		name: 'Another Name',
		description: 'Stronger magic, for each name on his arm',
		maxStacks: MOST,
		perStack: true,
		dispellable: false,
		stats: { abilityPower: 6 }
	}
]

/** Puts on him what he has written down: after one more, and after he has come back */
function wear(world: World, hero: Entity): void {
	const count = hero.get(names)?.count ?? 0
	if (count) pile(world, hero, 'rc.name', count)
}

function write(world: World, hero: Entity | undefined): void {
	if (hero?.def.id !== unit.id) return
	hero.set(names, { count: Math.min((hero.get(names)?.count ?? 0) + 1, MOST) })
	if (hero.alive) wear(world, hero)
}

export const torrun: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [names],
	units: [
		{
			id: WALL,
			name: 'Headwind',
			kind: 'unit',
			radius: 0.5,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 1,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false,
			blocksMissiles: 'enemies'
		}
	],
	listeners: [
		defineListener({
			id: 'rc.torrun.killed',
			event: entityDied,
			run(world, { entity, killer }) {
				if (entity.has(heroState) && killer && world.areEnemies(killer.owner, entity.owner)) write(world, heroBehind(world, killer))
			}
		}),
		defineListener({
			id: 'rc.torrun.helped',
			event: heroAssisted,
			run(world, { hero }) {
				write(world, world.get(hero))
			}
		})
	],
	systems: [
		{
			// the engine's walls stop missiles of abilities; this one stops arrows too
			name: 'rc.torrun.wall',
			update(world, dt) {
				if (!world.projectiles.length) return
				const walls = [...world.units.values()].filter((one) => one.alive && one.def.id === WALL)
				if (!walls.length) return
				for (let i = world.projectiles.length - 1; i >= 0; i--) {
					const shot = world.projectiles[i]
					// as near as its next step comes: an arrow is over a cell farther on each tick
					const reach = 0.5 + shot.speed * dt * 0.5
					if (
						walls.some((wall) => world.areEnemies(wall.owner, shot.owner) && (wall.pos.x - shot.x) ** 2 + (wall.pos.z - shot.z) ** 2 <= reach * reach)
					)
						world.projectiles.splice(i, 1)
				}
			}
		},
		{
			name: 'rc.torrun.wears',
			every: 15,
			update(world) {
				for (const one of world.units.values())
					if (one.alive && one.def.id === unit.id && one.get(names)?.count && !hasBuff(one, 'rc.name')) wear(world, one)
			}
		}
	]
}
