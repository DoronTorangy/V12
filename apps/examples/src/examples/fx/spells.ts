/**
 * Spell styles, on the rules' side: a caster with an ability for each way the client draws one, and dummies to cast
 * them at. The abilities do little (a little damage, a buff); what each looks like is its look's `style`
 * (`./spells.look.ts`). The card casts them through `fx.cast`, and puts a buff of each glow on the caster with `fx.aura`
 */
import { type AbilityDef, applyBuff, type BuffDef, defineCommand, type EffectDef, type Game, removeBuff, text } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

export const CASTER = 'fxCaster'

/** Where the caster stands, and the dummy it casts at */
export const CASTER_AT = { x: 24, z: 19 }
export const MARK_AT = { x: 24, z: 27 }

/** A bit of damage over a radius: what most of the spells do, for something to happen */
const hurt = (radius?: number, amount = 30): EffectDef => ({ type: 'damage', amount, ...(radius && { radius }) })

/** A spell with no cost and no wait, aimed as `target` says */
const spell = (id: string, name: string, target: AbilityDef['target'], effects: EffectDef[], own: Partial<AbilityDef> = {}): AbilityDef => ({
	id,
	name,
	target,
	range: 14,
	manaCost: 0,
	cooldown: 0,
	effects,
	...(target === 'unit' && { targets: { enemies: true } }),
	...own
})

/** A missile flying 14 cells the way it is aimed, hurting what it passes */
const missile = (own: Partial<EffectDef> = {}): EffectDef =>
	({ type: 'missile', speed: 13, distance: 14, radius: 0.8, effects: [hurt()], ...own }) as EffectDef

/** Every spell, by the style that draws it: its id, its name on the card */
export const SPELLS: readonly AbilityDef[] = [
	spell('fxRing', 'Ring', 'point', [hurt(2)]),
	spell('fxBurst', 'Burst', 'none', [{ type: 'heal', amount: 40 }]),
	spell('fxSlam', 'Slam', 'none', [hurt(3)]),
	// a second's windup: its circle shown on the ground for everyone until it lands (the telegraph every ability gets)
	spell('fxSmash', 'Smash (telegraphed)', 'point', [hurt(2.5)], { castTime: 1 }),
	spell('fxSonar', 'Sonar', 'point', [{ type: 'reveal', duration: 3, radius: 6 }]),
	spell('fxStar', 'Falling star', 'point', [{ type: 'after', delay: 1.2, effects: [hurt(2.5, 80)] }]),
	spell('fxField', 'Field', 'point', [{ type: 'zone', duration: 4, radius: 3, effects: [hurt(3, 6)] }]),
	spell(
		'fxBarrage',
		'Barrage',
		'point',
		[1, 1.5, 2, 2.6].map((delay): EffectDef => ({ type: 'after', delay, effects: [hurt(3, 40)] }))
	),
	spell('fxArrow', 'Arrow', 'direction', [missile()]),
	spell('fxHawk', 'Hawk', 'direction', [missile({ speed: 10 })]),
	spell('fxRock', 'Rock', 'direction', [missile({ speed: 9 })]),
	spell('fxOrb', 'Orb', 'direction', [missile({ speed: 11 })]),
	spell('fxTornado', 'Tornado', 'direction', [missile({ delay: 0.75, speed: 8, radius: 1.4 })]),
	spell('fxTether', 'Tether', 'unit', [{ type: 'buff', buff: 'fxBound', duration: 3 }]),
	spell('fxBleed', 'Bleed (stacks)', 'unit', [{ type: 'buff', buff: 'fxBleeding', duration: 6, stack: true }])
]

/** The glows a buff can wear on its carrier (the `glow` style's shapes), one buff each */
export const GLOWS = ['rise', 'fall', 'dust', 'about', 'column', 'ring', 'shell'] as const
export const glowBuff = (shape: string) => `fxGlow${shape[0]!.toUpperCase()}${shape.slice(1)}`

const buffs: BuffDef[] = [
	{ id: 'fxBound', name: 'Bound', duration: 3, harmful: true },
	{ id: 'fxBleeding', name: 'Bleeding', duration: 6, harmful: true, maxStacks: 5 },
	...GLOWS.map((shape): BuffDef => ({ id: glowBuff(shape), name: `Glow (${shape})`, duration: 60 }))
]

/** The caster casts a spell by its id: at the dummy, at its spot, toward it, or with no aim, as the spell is aimed */
export const cast = defineCommand('fx.cast', { ability: text }, (world, _player, { ability }) => {
	const caster = [...world.units.values()].find((unit) => unit.def.id === CASTER && unit.alive)
	const dummy = [...world.units.values()].find((unit) => unit.def.id === UNIT.dummy && unit.alive)
	const def = SPELLS.find((each) => each.id === ability)
	if (!caster || !dummy || !def) return
	if (def.target === 'none') caster.order('cast', { ability })
	else if (def.target === 'unit') caster.order('cast', { ability, target: dummy.id })
	else caster.order('cast', { ability, point: { x: dummy.pos.x, z: dummy.pos.z } })
})

/** Puts the glow of a shape on the caster, the others off; `none` takes them all off */
export const aura = defineCommand('fx.aura', { shape: text }, (world, _player, { shape }) => {
	const caster = [...world.units.values()].find((unit) => unit.def.id === CASTER && unit.alive)
	if (!caster) return
	for (const each of GLOWS) removeBuff(world, caster, glowBuff(each))
	if ((GLOWS as readonly string[]).includes(shape)) applyBuff(world, caster, glowBuff(shape), 60, caster)
})

export const spells: ExampleDef = {
	id: 'fx-spell-styles',
	category: 'fx',
	title: 'How spells are drawn',
	summary:
		'A caster with a spell for each style the client draws abilities in: rings, bursts, slams, a smash telegraphed on the ground as it winds up, a falling star, a barrage, missiles of four shapes, a tornado, a tether, stacks. Pick a spell to cast it at the dummy, or an aura to wear.',
	tags: ['spell styles', 'abilities', 'AbilityLook', 'styles', 'aura', 'glow', 'buff', 'missile', 'tornado', 'tether', 'barrage'],
	// two players: the caster's and the dummies'
	map: () => exampleField({ name: 'Spells', players: 2 }),
	start: (world) => {
		world.spawn(CASTER, { at: CASTER_AT, owner: PLAYER, facing: 0 })
		world.spawn(UNIT.dummy, { at: MARK_AT, owner: ENEMY })
		for (const dx of [-4, 4]) world.spawn(UNIT.dummy, { at: { x: MARK_AT.x + dx, z: MARK_AT.z + 2 }, owner: ENEMY })
	},
	source: ['examples/fx/spells.ts', 'examples/fx/spells.look.ts']
}

/** Registers the caster, its spells, the buffs and the commands */
export function spellsRules(game: Game<any>): void {
	for (const buff of buffs) game.buff(buff)
	for (const ability of SPELLS) game.ability(ability)
	game.unit({
		id: CASTER,
		name: 'Spellweaver',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 800, mana: 500, manaRegen: 50, attackDamage: 10, attackRange: 6, moveSpeed: 0 },
		sight: 16,
		abilities: SPELLS.map((each) => each.id)
	})
	game.command(cast)
	game.command(aura)
}
