/**
 * Crowd control: buffs with a flag, put on by the `buff` effect. Stun, root, silence, disarm, knocked up, knocked
 * down, fear, charm, taunt, sleep, polymorph, suppression and a slow; then cleanse and dispel to take them off. The
 * footmen walk up and down so that what holds them, slows them or turns them shows
 */
import { type AbilityDef, type BuffDef, defineCommand, type World } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY } from '../common/units'
import type { Family } from './family'
import { caster, lineUp, put, sparring } from './kit'

/** A crowd control buff of `seconds`, harmful, with its flags */
const held = (id: string, name: string, duration: number, flags: Partial<BuffDef>): BuffDef => ({ id, name, harmful: true, duration, ...flags })

const buffs: BuffDef[] = [
	held('abilitiesStunned', 'Stunned', 2, { stun: true }),
	held('abilitiesRooted', 'Rooted', 3, { root: true }),
	held('abilitiesSilenced', 'Silenced', 3, { silence: true }),
	held('abilitiesDisarmed', 'Disarmed', 3, { disarm: true }),
	// a stun that throws it up, and one that lays it down: stuns with a look
	held('abilitiesKnockedUp', 'Airborne', 1, { stun: true, airborne: true }),
	held('abilitiesKnockedDown', 'Knocked down', 2, { stun: true, down: true }),
	// controls: who carries one walks away from (fear), toward (charm) or attacks (taunt) whoever put it on
	held('abilitiesFeared', 'Terrified', 2.5, { control: 'fear' }),
	held('abilitiesCharmed', 'Charmed', 2.5, { control: 'charm' }),
	held('abilitiesTaunted', 'Taunted', 3, { control: 'taunt' }),
	// a stun broken by the first damage
	held('abilitiesAsleep', 'Asleep', 6, { stun: true, breaksOn: ['damage'] }),
	// a polymorph: can't attack or cast, slower, and drawn as a sheep (`drawnAs` on its look)
	held('abilitiesHexed', 'Hexed', 4, { disarm: true, silence: true, percent: { moveSpeed: -0.4 } }),
	// held like a stun, but tenacity doesn't shorten it nor cleanse take it off
	held('abilitiesSuppressed', 'Suppressed', 2.5, { suppress: true }),
	held('abilitiesFrost', 'Frost', 4, { percent: { moveSpeed: -0.6, attackSpeed: -0.3 } })
]

/** An ability putting a buff on the enemy it is cast on, or on every enemy within `radius` of the spot */
const putOn = (id: string, name: string, hotkey: string, buff: string, description: string, radius?: number): AbilityDef => ({
	id,
	name,
	description,
	hotkey,
	target: radius ? 'point' : 'unit',
	...(!radius && { targets: { enemies: true } }),
	range: 12,
	cooldown: 0.5,
	effects: [{ type: 'buff', buff, ...(radius && { radius }) }]
})

const abilities: AbilityDef[] = [
	putOn('abilitiesThunderBolt', 'Stun', 'Q', 'abilitiesStunned', 'Can not move, attack or cast for 2 seconds; what it was told waits'),
	putOn('abilitiesEntangle', 'Root', 'W', 'abilitiesRooted', 'Can not move for 3 seconds, but still attacks and casts'),
	putOn('abilitiesSilence', 'Silence', 'E', 'abilitiesSilenced', 'Can not cast for 3 seconds, everyone within 3 of the spot', 3),
	putOn('abilitiesDisarm', 'Disarm', 'R', 'abilitiesDisarmed', 'Can not attack for 3 seconds: the brute stops swinging'),
	putOn('abilitiesKnockUp', 'Knock up', 'T', 'abilitiesKnockedUp', 'Thrown in the air for a second, everyone within 2.5 of the spot', 2.5),
	putOn('abilitiesKnockDown', 'Knock down', 'D', 'abilitiesKnockedDown', 'Laid on the ground for 2 seconds'),
	{
		// on everyone near the caster: they run from it
		id: 'abilitiesTerrify',
		name: 'Fear',
		description: 'Every enemy within 12 runs away from the caster for 2.5 seconds',
		hotkey: 'F',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'buff', buff: 'abilitiesFeared', radius: 12 }]
	},
	putOn('abilitiesCharm', 'Charm', 'G', 'abilitiesCharmed', 'Walks helplessly toward the caster for 2.5 seconds'),
	putOn('abilitiesTaunt', 'Taunt', 'Z', 'abilitiesTaunted', 'Must attack the caster for 3 seconds: cast on the brute, it leaves the footman'),
	putOn('abilitiesSleep', 'Sleep', 'X', 'abilitiesAsleep', 'Asleep for 6 seconds, until something hurts it'),
	putOn('abilitiesHex', 'Polymorph', 'C', 'abilitiesHexed', 'A sheep for 4 seconds: can not attack or cast, and slow'),
	putOn('abilitiesNetherGrasp', 'Suppress', 'V', 'abilitiesSuppressed', 'Held for 2.5 seconds; cleanse does not take it off'),
	putOn('abilitiesFrostNova', 'Slow', 'B', 'abilitiesFrost', 'Everyone within 3 of the spot is 60% slower for 4 seconds', 3),
	{
		// cleanse takes off stuns, roots, silences, disarms, controls and slows; allies when not said, the enemies here
		id: 'abilitiesUnbind',
		name: 'Cleanse',
		description: 'Takes stuns, roots, silences, fears and slows off every enemy within 12 (not a suppression)',
		hotkey: 'N',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'cleanse', radius: 12, affects: 'enemies' }]
	},
	{
		// dispel takes off whatever buff may be dispelled, the good and the bad
		id: 'abilitiesPurge',
		name: 'Dispel',
		description: 'Takes every buff that may be dispelled off every unit within 12, a suppression too',
		hotkey: 'Y',
		target: 'none',
		cooldown: 0.5,
		effects: [{ type: 'dispel', radius: 12, affects: 'all' }]
	}
]

/**
 * Each footman walks up and down its own line, so that what stops, slows or turns it shows; a sentry (the vision
 * example's) across the north. The ranger who hides stays where it is
 */
function patrolAll(world: World): void {
	const ranger = world.named('ranger')
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.owner !== ENEMY || unit === ranger) continue
		if (unit.def.id === 'abilitiesTarget') unit.order('patrol', { x: unit.pos.x, z: unit.pos.z + 6 })
		if (unit.def.id === 'abilitiesSentry') unit.order('patrol', { x: unit.pos.x + 8, z: unit.pos.z + 2 })
	}
}

/** Sends the footmen walking again: what a control or a stun took away from them */
export const walkAgain = defineCommand('abilities.walk', {}, (world) => patrolAll(world))

export const control: Family = {
	abilities,
	buffs,
	commands: [walkAgain],
	units: [
		caster(
			'abilitiesBinder',
			'Binder',
			abilities.map((each) => each.id),
			{
				stats: {
					health: 4000,
					healthRegen: 40,
					mana: 1000,
					manaRegen: 60,
					attackDamage: 30,
					attackSpeed: 1,
					attackRange: 6,
					moveSpeed: 4.2,
					armor: 20
				}
			}
		),
		// a brute that fights what is next to it, for disarm and taunt
		sparring('abilitiesBrute', 'Brute', {
			radius: 0.55,
			stats: { health: 1500, healthRegen: 30, attackDamage: 12, attackSpeed: 1, attackRange: 0.6, moveSpeed: 3.6, armor: 5 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 2 }]
		}),
		// what the polymorph draws its target as (`drawnAs`): a type of its own, never put down
		{ id: 'abilitiesSheep', name: 'Sheep', kind: 'unit', radius: 0.4, stats: { health: 10, moveSpeed: 2 }, sight: 2 }
	],
	example: {
		id: 'abilities-control',
		category: 'abilities',
		title: 'Crowd control',
		summary:
			'Stun, root, silence, disarm, knock up and down, fear, charm, taunt, sleep, polymorph, suppress and slow, then cleanse and dispel to take them off. The footmen walk up and down so each shows; the brute on the right fights a footman of yours.',
		tags: ['crowd control', 'cc', 'stun', 'root', 'silence', 'fear', 'charm', 'taunt', 'polymorph', 'sleep', 'slow', 'cleanse', 'dispel', 'knock up'],
		source: ['examples/abilities/control.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Crowd control', players: 2 }),
		start: (world) => {
			lineUp(world, 'abilitiesBinder', 'abilitiesTarget', 4)
			// the brute, and a footman of yours by it to fight
			put(world, 'abilitiesBrute', ENEMY, { x: 31, z: 22 }, 'brute', -Math.PI / 2)
			put(world, 'abilitiesWounded', 1, { x: 29.8, z: 22 }, 'ally', Math.PI / 2)
		}
	}
}
