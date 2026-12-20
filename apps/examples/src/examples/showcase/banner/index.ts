/**
 * The docs' banner on the rules' side: a paladin and a skeleton fighting under the V12 shield for ever. Neither can fall
 * (health far past what the other deals, and back fast), and each has two spells it casts at the other in turn (one of
 * each throws the other back, and they close in again), by
 * the screen's command (`bannerCast`), going back to its blows after. The shield, the fire round it, the explosions,
 * the blood and how each spell is drawn are the screen's (`./looks.ts`). Opened bare (`/?showcase-banner&bare`) it is
 * the docs' home page's picture
 */
import { type AbilityDef, defineCommand, defineIds, type EffectDef, type Entity, type Game, text, type UnitTypeDef, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../common/units'
import { type ExampleDef, exampleField } from '../../define'

export const BANNER = defineIds('bannerPaladin', 'bannerSkeleton')

/** The four spells: the paladin's two, then the skeleton's */
export const BANNER_SPELL = defineIds('bannerSmite', 'bannerConsecrate', 'bannerFrost', 'bannerOrb')

/** A little damage over a radius: the spells are for the eye */
const hurt = (radius?: number, amount = 25): EffectDef => ({ type: 'damage', amount, ...(radius && { radius }), affects: 'enemies' })

const spells: AbilityDef[] = [
	// a star of light falls on the skeleton a second after he points
	{ id: BANNER_SPELL.bannerSmite, name: 'Smite', target: 'point', range: 12, cooldown: 0, castTime: 0.4, effects: [{ type: 'after', delay: 1, effects: [hurt(1.8, 40)] }] },
	// he strikes the ground, and the skeleton is thrown back off his feet
	{
		id: BANNER_SPELL.bannerConsecrate,
		name: 'Consecrate',
		target: 'none',
		cooldown: 0,
		castTime: 0.35,
		effects: [hurt(3), { type: 'knockback', distance: 3, speed: 11, leap: 1.2, radius: 3, affects: 'enemies' }]
	},
	// a ring of frost bursts under the paladin and shoves him back
	{
		id: BANNER_SPELL.bannerFrost,
		name: 'Grave Frost',
		target: 'point',
		range: 12,
		cooldown: 0,
		castTime: 0.35,
		effects: [hurt(2), { type: 'knockback', distance: 2, speed: 9, radius: 2, affects: 'enemies' }]
	},
	// an orb of shadow flung at him
	{
		id: BANNER_SPELL.bannerOrb,
		name: 'Shadow Orb',
		target: 'direction',
		range: 12,
		cooldown: 0,
		castTime: 0.3,
		effects: [{ type: 'missile', speed: 9, distance: 9, radius: 0.8, effects: [hurt()] } as EffectDef]
	}
]

/** Whose each spell is */
const CASTER_OF: Record<string, string> = {
	[BANNER_SPELL.bannerSmite]: BANNER.bannerPaladin,
	[BANNER_SPELL.bannerConsecrate]: BANNER.bannerPaladin,
	[BANNER_SPELL.bannerFrost]: BANNER.bannerSkeleton,
	[BANNER_SPELL.bannerOrb]: BANNER.bannerSkeleton
}

/** Neither falls: health far past what the other deals in a minute, and most of it back in seconds */
const UNDYING = { health: 100000, healthRegen: 2000 }

/** The middle of the field, where they fight and the shield floats over */
export const BANNER_AT = { x: 48, z: 48 }

const units: UnitTypeDef[] = [
	{
		id: BANNER.bannerPaladin,
		name: 'Paladin',
		kind: 'unit',
		radius: 0.8,
		stats: { ...UNDYING, attackDamage: 45, attackSpeed: 0.8, attackRange: 0.9, moveSpeed: 3.5 },
		sight: 10,
		turnRate: 9,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
		abilities: [BANNER_SPELL.bannerSmite, BANNER_SPELL.bannerConsecrate]
	},
	{
		id: BANNER.bannerSkeleton,
		name: 'Skeleton',
		kind: 'unit',
		radius: 0.6,
		stats: { ...UNDYING, attackDamage: 30, attackSpeed: 1, attackRange: 0.7, moveSpeed: 3.5 },
		sight: 10,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }],
		abilities: [BANNER_SPELL.bannerFrost, BANNER_SPELL.bannerOrb]
	}
]

const alive = (world: World, type: string): Entity | undefined => [...world.units.values()].find((unit) => unit.def.id === type && unit.alive)

/** The two a few steps apart, each told to go for the other */
function face(world: World): void {
	const paladin = world.spawn(BANNER.bannerPaladin, { at: { x: BANNER_AT.x - 1.6, z: BANNER_AT.z }, owner: PLAYER })
	const skeleton = world.spawn(BANNER.bannerSkeleton, { at: { x: BANNER_AT.x + 1.6, z: BANNER_AT.z }, owner: ENEMY })
	paladin.order('attack', skeleton)
	skeleton.order('attack', paladin)
}

/** One of them casts a spell at the other, then goes back to its blows */
export const bannerCast = defineCommand('banner.cast', { ability: text }, (world, _player, { ability }) => {
	const def = spells.find((each) => each.id === ability)
	const caster = def && alive(world, CASTER_OF[def.id]!)
	const foe = caster && alive(world, caster.def.id === BANNER.bannerPaladin ? BANNER.bannerSkeleton : BANNER.bannerPaladin)
	if (!def || !caster || !foe) return
	if (def.target === 'none') caster.order('cast', { ability })
	else caster.order('cast', { ability, point: { x: foe.pos.x, z: foe.pos.z } })
	caster.order('attack', foe, { queue: true })
})

/** Takes away whoever is left and sets the two up again: should one ever fall */
export const bannerAgain = defineCommand('banner.again', {}, (world) => {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	face(world)
})

export const bannerExample: ExampleDef = {
	id: 'showcase-banner',
	category: 'showcase',
	title: "The docs' banner: the V12 shield",
	summary:
		"The picture on the docs' home page: the V12 shield as a 3D shape of the renderer's kit, floating and turning in a ring of fire, explosions round it, and a paladin and a skeleton fighting under it for ever, casting two spells each, blood and all. Opened with `&bare` it shows with no frame, no HUD and no hands on it.",
	tags: ['banner', 'logo', 'kit', 'shape', 'fire', 'explosion', 'blood', 'paladin', 'skeleton', 'docs'],
	map: () => exampleField({ name: 'Banner', size: 96, players: 2, tile: 'dirt' }),
	start: face,
	environment: 'dusk',
	source: ['examples/showcase/banner/index.ts', 'examples/showcase/banner/looks.ts']
}

/** Registers the two, their spells and the commands */
export function bannerRules(game: Game<any>): void {
	for (const spell of spells) game.ability(spell)
	for (const unit of units) game.unit(unit)
	game.command(bannerAgain)
	game.command(bannerCast)
}
