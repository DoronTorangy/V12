/**
 * A hero: a unit type with `hero`. It earns experience from what is killed near it, levels up (stronger each level by
 * its `growth`), and gets a point a level to learn one of the spells it `learns` or raise one a level. Camps of creeps
 * round the field are worth hunting; the altar trains another hero and brings a fallen one back
 */
import { defineCommand, grantXp, heroesOf, oneOf, type World } from '@v12-engine/engine'
import { PLAYER } from '../common/units'
import { type ExampleDef, exampleField } from '../define'
import { clear, ownedOf, purse } from './base'
import { camps, type CampSpot, withCamps } from './camps'
import { RTS } from './data'

/** The camps round the field, from the easiest to the ogre */
export const HERO_CAMPS: readonly CampSpot[] = [
	{ name: 'gnolls', at: { x: 22, z: 32 }, types: [RTS.gnoll, RTS.gnoll] },
	{ name: 'brutes', at: { x: 34, z: 28 }, types: [RTS.brute, RTS.gnoll, RTS.gnoll] },
	{ name: 'ogre', at: { x: 30, z: 38 }, types: [RTS.ogre, RTS.gnoll] }
]

/** The paladin and two footmen by the altar, the camps round them */
function layOut(world: World): void {
	clear(world)
	purse(world, PLAYER, 600, 200)
	world.spawn(RTS.altar, { at: { x: 16.5, z: 16.5 }, owner: PLAYER })
	// the supply the hero and the footmen take
	world.spawn(RTS.farm, { at: { x: 13, z: 21 }, owner: PLAYER })
	world.spawn(RTS.farm, { at: { x: 16, z: 21 }, owner: PLAYER })
	world.spawn(RTS.paladin, { at: { x: 21, z: 18 }, owner: PLAYER, facing: 0.6 })
	world.spawn(RTS.footman, { at: { x: 19.5, z: 19.5 }, owner: PLAYER })
	world.spawn(RTS.footman, { at: { x: 22.5, z: 19.5 }, owner: PLAYER })
	camps(world, HERO_CAMPS)
}

/** The hero and its footmen go for a camp, fighting what they meet on the way */
export const hunt = defineCommand('rts.hunt', { camp: oneOf('gnolls', 'brutes', 'ogre') }, (world, player, { camp }) => {
	const spot = HERO_CAMPS.find((each) => each.name === camp)!
	const party = ownedOf(world, player).filter((each) => each.isUnit)
	world.issue({ type: 'order', player, entities: party.map((each) => each.id), order: { type: 'attackMove', point: spot.at } })
})

/** Experience for the hero, as a kill would give it: enough for a level or two */
export const giveXp = defineCommand('rts.heroXp', {}, (world, player) => {
	for (const hero of heroesOf(world, player)) if (hero.alive) grantXp(world, hero, 300)
})

/** The hero learns a spell, or raises one a level, with a point it has: what its card's learn buttons send */
export const learnSpell = defineCommand(
	'rts.learn',
	{ ability: oneOf('rtsHolyLight', 'rtsThunderClap', 'rtsBulwarkAura') },
	(world, player, { ability }) => {
		for (const hero of heroesOf(world, player)) world.issue({ type: 'learn', player, entity: hero.id, ability })
	}
)

export const resetHero = defineCommand('rts.resetHero', {}, (world) => layOut(world))

export const hero: ExampleDef = {
	id: 'rts-hero',
	category: 'rts',
	title: 'A hero levels up',
	summary:
		'A paladin hunts creep camps for experience, levels up, and spends a point a level on Holy Light, Thunder Clap or Bulwark Aura. Hunt a camp, or give experience and learn from the card; Q and W cast.',
	tags: ['hero', 'level', 'experience', 'xp', 'skills', 'learn', 'spells', 'aura', 'creeps', 'altar', 'revive'],
	map: () => withCamps(exampleField({ name: 'Hunting grounds', size: 48 }), HERO_CAMPS),
	start: (world) => layOut(world),
	source: ['examples/rts/hero.ts', 'examples/rts/camps.ts', 'examples/rts/data.ts', 'examples/rts/looks.ts']
}
