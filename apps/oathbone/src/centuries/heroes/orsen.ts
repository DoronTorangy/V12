/** Orsen, the Tidesworn: a tank for the top lane. He holds whoever he has roped, and is harder to hurt the worse it goes */
import { type BuffDef, defineListener, entityDied, heroState, type UnitTypeDef } from '@v12-engine/engine'
import { along, great, heroesNear, innate, pile, self } from '../kit'
import type { HeroPart } from './part'

/** How long the rope is, and how far he sees a house fall */
export const ROPE = 5
const SEES = 14

const unit: UnitTypeDef = {
	id: 'tidesworn',
	name: 'Orsen',
	description: 'King of Brinehold. He drowned three of his own villages to stop an army, and counted the houses first.',
	kind: 'unit',
	radius: 0.6,
	tags: ['hero', 'tank'],
	stats: {
		health: 660,
		healthRegen: 1.8,
		mana: 300,
		manaRegen: 1.6,
		attackDamage: 62,
		attackSpeed: 0.65,
		attackRange: 1.1,
		armor: 36,
		magicResist: 32,
		moveSpeed: 4.3
	},
	sight: 13,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 104, mana: 42, attackDamage: 3.4, armor: 4.4, magicResist: 1.6, healthRegen: 0.16, manaRegen: 0.1 } },
		learns: ['breaker', 'hawser', 'standfast', 'highwater'],
		innate: 'countedhouses'
	}
}

const abilities = [
	innate({
		id: 'countedhouses',
		name: 'Counted Houses',
		description:
			'Each time an allied hero or a tower of his side falls near him, he gains 12 armor and 12 magic resist until he dies, up to five times',
		effects: []
	}),
	self({
		id: 'breaker',
		name: 'Breaker',
		description: 'The anchor comes down: {damage} magic damage to all around him, and a stun of 0.75 seconds',
		hotkey: 'Q',
		manaCost: [60, 65, 70, 75],
		cooldown: [10, 9, 8, 7],
		castTime: 0.4,
		effects: [
			{ type: 'damage', amount: [75, 120, 165, 210], scaling: { abilityPower: 0.6, armor: 0.4 }, radius: 3.2, affects: 'enemies' },
			{ type: 'buff', buff: 'rc.stunned', duration: 0.75, radius: 3.2, affects: 'enemies' }
		]
	}),
	along({
		id: 'hawser',
		name: 'Hawser',
		description:
			'Throws the rope of his anchor. The first enemy hero it meets takes {damage} and is tied to him for 3 seconds: neither can get farther from the other than the rope',
		hotkey: 'W',
		range: 8.5,
		manaCost: 60,
		cooldown: [16, 14.5, 13, 11.5],
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 8.5,
				radius: 0.6,
				pierce: false,
				// (by tag: a missile is stopped by whatever it may hit, and `only` does not say what that is)
				tags: ['hero'],
				effects: [
					{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 } },
					{ type: 'buff', buff: 'rc.roped' }
				]
			}
		]
	}),
	self({
		id: 'standfast',
		name: 'Stand Fast',
		description: 'Enemies near him must attack him for a moment, and for 3 seconds he is far harder to hurt',
		hotkey: 'E',
		manaCost: 50,
		cooldown: [18, 16, 14, 12],
		effects: [
			{ type: 'buff', buff: 'rc.steadfast', on: 'caster' },
			{ type: 'buff', buff: 'rc.dared', radius: 4, affects: 'enemies' }
		]
	}),
	great(
		along({
			id: 'highwater',
			name: 'Highwater',
			description: 'A wave as wide as a lane: {damage} to everybody it meets, and carries them back. Allies near him have a shield',
			hotkey: 'R',
			range: 13,
			castTime: 0.5,
			effects: [
				{ type: 'buff', buff: 'rc.highshield', radius: 9, affects: 'allies', only: 'heroes' },
				{
					type: 'missile',
					speed: 11,
					distance: 13,
					radius: 2.8,
					effects: [
						{ type: 'damage', amount: [150, 250, 350], scaling: { abilityPower: 0.8 } },
						{ type: 'knockback', distance: 4.5, speed: 11, direction: 'aim' }
					]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.counted',
		name: 'Counted Houses',
		description: 'Harder to hurt, for each who fell near him',
		maxStacks: 5,
		perStack: true,
		dispellable: false,
		stats: { armor: 12, magicResist: 12 }
	},
	{
		id: 'rc.roped',
		name: 'Hawser',
		description: 'Cannot get farther from Orsen than the rope',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: {
			every: 0.03,
			run(world, carrier, buff) {
				const holder = buff.source === undefined ? undefined : world.get(buff.source)
				if (!holder?.alive) {
					buff.remaining = 0
					return
				}
				const [dx, dz] = [holder.pos.x - carrier.pos.x, holder.pos.z - carrier.pos.z]
				const far = Math.sqrt(dx * dx + dz * dz)
				if (far <= ROPE) return
				// half of what is too much from each, so that neither simply drags the other about; farther than twice the rope it has torn
				if (far > ROPE * 2.2) {
					buff.remaining = 0
					return
				}
				const pull = (far - ROPE) / 2 / far
				for (const [one, way] of [
					[carrier, 1],
					[holder, -1]
				] as const) {
					const to = world.nav.closestPoint({ x: one.pos.x + dx * pull * way, z: one.pos.z + dz * pull * way }, 1)
					if (to) world.place(one, to)
				}
			}
		}
	},
	{ id: 'rc.steadfast', name: 'Stand Fast', duration: 3, stats: { incomingDamage: -0.35 } },
	{ id: 'rc.dared', name: 'Dared', harmful: true, duration: 1.25, stacking: 'refresh', control: 'taunt' },
	{ id: 'rc.highshield', name: 'Highwater', duration: 4, shield: [120, 200, 280], shieldScaling: { abilityPower: 0.5 } }
]

export const orsen: HeroPart = {
	unit,
	build: 'sturdy',
	abilities,
	buffs,
	listeners: [
		defineListener({
			id: 'rc.orsen.counts',
			event: entityDied,
			run(world, { entity }) {
				if (!entity.has(heroState) && !entity.def.tags?.includes('tower')) return
				const counting = heroesNear(world, entity, SEES, 'allies').filter((one) => one.def.id === unit.id)
				for (const one of counting) pile(world, one, 'rc.counted', (one.buffs.find(({ id }) => id === 'rc.counted')?.stacks ?? 0) + 1)
			}
		})
	]
}
