/**
 * Summons and ground objects: units an ability brings into the world. Summons that fight beside the caster, a ward,
 * the dead raised and brought back, illusions; and with the ground objects pack (`groundObjectsPack`), a trap, walls,
 * a wall that eats missiles, a lantern an ally uses, kegs that set each other off, and a shadow and a ball the caster
 * casts from
 */
import { type AbilityDef, defineCommand, type UnitTypeDef } from '@v12-engine/engine'
import { exampleField } from '../define'
import { ENEMY, PLAYER } from '../common/units'
import type { Family } from './family'
import { caster, put, sparring } from './kit'

/** Something put on the ground: small, one hit, out of the way */
const placed = (id: string, name: string, own: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.3,
	stats: { health: 1 },
	sight: 2,
	...own
})

const units: UnitTypeDef[] = [
	sparring('abilitiesElemental', 'Water Elemental', {
		radius: 0.5,
		stats: { health: 500, attackDamage: 20, attackSpeed: 1, attackRange: 4, moveSpeed: 3.5 },
		attacks: [{ damagePoint: 0.3, acquisitionRange: 7, projectileSpeed: 12 }]
	}),
	sparring('abilitiesGloomling', 'Gloomling', {
		radius: 0.3,
		stats: { health: 60, attackDamage: 9, attackSpeed: 1.4, attackRange: 0.5, moveSpeed: 5 },
		attacks: [{ damagePoint: 0.25, acquisitionRange: 7 }]
	}),
	sparring('abilitiesSkeleton', 'Skeleton', {
		stats: { health: 200, attackDamage: 12, attackSpeed: 1, attackRange: 0.5, moveSpeed: 3.6 },
		attacks: [{ damagePoint: 0.4, acquisitionRange: 7 }]
	}),
	// sees round it, unseen by enemies after a second, gone after two hits whatever they deal
	placed('abilitiesWard', 'Sentry Ward', { sight: 10, lifetime: 60, invisible: { after: 1 }, uses: 2 }),
	// goes off as an enemy comes within 0.9, armed a second after it is put down
	placed('abilitiesShroom', 'Noxious Trap', { invisible: { after: 1 }, trigger: { ability: 'abilitiesShroomBurst', radius: 0.9, arm: 1 } }),
	placed('abilitiesIceWall', 'Ice Wall', { radius: 0.55, invulnerable: true, stats: { health: 100 } }),
	// eats every missile that meets it, the caster's own too
	placed('abilitiesGaleScreen', 'Gale Screen', { radius: 0.6, invulnerable: true, lifetime: 6, blocksMissiles: 'all' }),
	// allies use it: walk up and right-click
	placed('abilitiesLantern', 'Lantern', { lifetime: 20, use: { ability: 'abilitiesLanternLight', range: 1.5, times: 1 } }),
	// where one dies its ability goes off, and those of its kind within 4 die too
	placed('abilitiesKeg', 'Blasting Cask', { radius: 0.4, stats: { health: 50 }, burst: { ability: 'abilitiesKegBlast', chain: 4 } }),
	placed('abilitiesShadow', 'Cast Shadow', { radius: 0.4, invulnerable: true }),
	placed('abilitiesBall', 'The Ball', { radius: 0.3, invulnerable: true, sight: 4 })
]

const abilities: AbilityDef[] = [
	{
		// at a spot near the caster (summoned where the caster stands, it would stand inside it); follows its master,
		// fights who fights it, dies with it
		id: 'abilitiesSummonElemental',
		name: 'Water Elemental',
		description: 'An elemental beside the caster for 30 seconds',
		hotkey: 'Q',
		target: 'point',
		range: 4,
		cooldown: 1,
		effects: [{ type: 'summon', unit: 'abilitiesElemental', lifetime: 30 }]
	},
	{
		// four that go for the nearest enemy at once
		id: 'abilitiesVoidSwarm',
		name: 'Gloom Swarm',
		description: 'Four gloomlings for 8 seconds, going for the nearest enemy',
		hotkey: 'W',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'summon', unit: 'abilitiesGloomling', count: 4, lifetime: 8, spread: 1.5, aggro: 'nearest' }]
	},
	{
		id: 'abilitiesPlaceWard',
		name: 'Sentry Ward',
		description: 'A ward at the spot: it sees, and is unseen after a second',
		hotkey: 'E',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesWard' }]
	},
	{
		// corpses round the spot stand up again, the caster's for 30 seconds
		id: 'abilitiesRaiseDead',
		name: 'Raise Dead',
		description: 'The fallen enemies on the left rise as skeletons of yours',
		hotkey: 'R',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'raiseDead', unit: 'abilitiesSkeleton', count: 3, duration: 30, radius: 4 }]
	},
	{
		// the side's own dead back as they were, for good
		id: 'abilitiesResurrection',
		name: 'Resurrection',
		description: 'Your fallen footmen on the right come back as they were',
		hotkey: 'T',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'revive', count: 6, radius: 12 }]
	},
	{
		// copies of the caster that deal a third and take double
		id: 'abilitiesMirrorImage',
		name: 'Mirror Image',
		description: 'Two copies of the caster for 15 seconds, weaker than it',
		hotkey: 'D',
		target: 'none',
		cooldown: 1,
		effects: [{ type: 'illusion', count: 2, duration: 15, dealt: 0.33, taken: 2, on: 'caster' }]
	},
	{
		id: 'abilitiesNoxiousTrap',
		name: 'Noxious Trap',
		description: 'A hidden mushroom under the nearest enemy: it goes off a second later',
		hotkey: 'F',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesShroom' }]
	},
	{
		// several along a line laid across the aim: a wall in front
		id: 'abilitiesCrystallize',
		name: 'Crystallize',
		description: 'A wall of ice across the way for 5 seconds',
		hotkey: 'G',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesIceWall', duration: 5, line: { count: 5, length: 4, across: true } }]
	},
	{
		id: 'abilitiesCastWindWall',
		name: 'Gale Screen',
		description: 'A wall of wind in front that eats missiles: fire a bolt through it',
		hotkey: 'Z',
		target: 'point',
		range: 3,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesGaleScreen', line: { count: 4, length: 3, across: true } }]
	},
	{
		id: 'abilitiesProbe',
		name: 'Bolt',
		description: 'A bolt at the nearest enemy, to see a wind wall eat it',
		hotkey: 'X',
		target: 'direction',
		range: 12,
		cooldown: 0.3,
		effects: [{ type: 'missile', speed: 14, distance: 12, radius: 0.5, pierce: false, effects: [{ type: 'damage', amount: 60 }] }]
	},
	{
		id: 'abilitiesPlaceLantern',
		name: 'Lantern',
		description: 'A lantern by your wounded footman: it walks up and uses it',
		hotkey: 'C',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesLantern' }]
	},
	{
		id: 'abilitiesPlaceKegs',
		name: 'Blasting Casks',
		description: 'Three kegs by the enemies: a fuse sets one off, and it sets off the rest',
		hotkey: 'V',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesKeg', line: { count: 3, length: 6, across: true } }]
	},
	{
		// a keg with a short life: dying, it bursts, and the others within 4 burst after it
		id: 'abilitiesFuse',
		name: 'Light a fuse',
		description: 'A keg that bursts in a second, setting off every keg within 4',
		hotkey: 'B',
		target: 'point',
		range: 12,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesKeg', duration: 1 }]
	},
	{
		id: 'abilitiesPlaceShadow',
		name: 'Cast Shadow',
		description: 'A shadow to the side for 8 seconds: the shuriken flies from it too',
		hotkey: 'N',
		target: 'point',
		range: 10,
		cooldown: 1,
		effects: [{ type: 'spawn', unit: 'abilitiesShadow', duration: 8 }]
	},
	{
		// goes off from the caster and from every shadow of its own (`origin`); the caster's damage still
		id: 'abilitiesShuriken',
		name: 'Razor Star',
		description: 'A shuriken from the caster and from each shadow, at the enemies',
		hotkey: 'Y',
		target: 'point',
		range: 10,
		cooldown: 0.5,
		effects: [
			{
				type: 'missile',
				speed: 17,
				distance: 10,
				radius: 0.6,
				origin: { proxy: 'abilitiesShadow', pick: 'all', caster: true },
				effects: [{ type: 'damage', amount: 70 }]
			}
		]
	},
	{
		// thrown from wherever the ball is, then the ball sent there
		id: 'abilitiesCommandAttack',
		name: 'Orb: Fling',
		description: 'A shot from the ball to the spot, and the ball goes there',
		hotkey: 'U',
		target: 'point',
		range: 12,
		cooldown: 0.5,
		effects: [
			{
				type: 'missile',
				speed: 12,
				toPoint: true,
				distance: 12,
				radius: 0.8,
				origin: { proxy: 'abilitiesBall', caster: 'otherwise' },
				effects: [{ type: 'damage', amount: 60 }]
			},
			{ type: 'sendProxy', speed: 12, origin: { proxy: 'abilitiesBall' } }
		]
	}
]

/** What the placed things set off: not on the card */
const more: AbilityDef[] = [
	{ id: 'abilitiesShroomBurst', name: 'Noxious Burst', target: 'none', effects: [{ type: 'damage', amount: 120, radius: 2 }] },
	{ id: 'abilitiesLanternLight', name: 'Lantern Light', target: 'none', effects: [{ type: 'heal', amount: 400, radius: 2.5 }] },
	{ id: 'abilitiesKegBlast', name: 'Keg Blast', target: 'none', effects: [{ type: 'damage', amount: 90, radius: 2.5 }] }
]

/**
 * The fallen, laid once the game runs (the card sends it as it opens): enemies on the left to raise, footmen of yours
 * on the right to bring back
 */
export const layFallen = defineCommand('abilities.fallen', {}, (world) => {
	for (const z of [21, 22.5, 24]) world.kill(put(world, 'abilitiesTarget', ENEMY, { x: 16, z }), undefined)
	for (const z of [20, 21.5]) world.kill(put(world, 'abilitiesSoldier', PLAYER, { x: 31, z }), undefined)
})

/** Your wounded footman walks to the nearest lantern and uses it */
export const useLantern = defineCommand('abilities.useLantern', {}, (world, player) => {
	const ally = world.named('ally')
	if (!ally || ally.owner !== player) return
	const lantern = [...world.units.values()].find((each) => each.alive && each.def.id === 'abilitiesLantern')
	if (lantern) ally.order('useObject', lantern)
})

export const summons: Family = {
	abilities,
	more,
	units: [
		caster(
			'abilitiesSummoner',
			'Summoner',
			abilities.map((each) => each.id)
		),
		...units
	],
	commands: [useLantern, layFallen],
	example: {
		id: 'abilities-summons',
		category: 'abilities',
		title: 'Summons and ground objects',
		summary:
			'Summons, a ward, the dead raised and brought back, illusions; a trap, an ice wall, a wall that eats missiles, a lantern, kegs that chain, and a shadow and a ball the caster casts from. Press a button to see each.',
		tags: ['summon', 'spawn', 'ward', 'raise dead', 'revive', 'illusion', 'trap', 'wall', 'wind wall', 'lantern', 'barrel', 'keg', 'proxy', 'shadow'],
		source: ['examples/abilities/summons.ts', 'examples/abilities/kit.ts'],
		map: () => exampleField({ name: 'Summons', players: 2 }),
		start: (world) => {
			put(world, 'abilitiesSummoner', PLAYER, { x: 24, z: 17 }, 'caster')
			put(world, 'abilitiesWounded', PLAYER, { x: 21, z: 17 }, 'ally').health = 300
			put(world, 'abilitiesBall', PLAYER, { x: 26, z: 18 })
			for (const [i, x] of [21, 24, 27].entries()) put(world, 'abilitiesTarget', ENEMY, { x, z: 25 }, `enemy${i + 1}`, Math.PI)
		}
	}
}
