/**
 * The engine's nine hero spells (`defaultHeroSpells`: Flash, Second Wind, Barrier, Brand, Wither, Phantom Stride,
 * Purify, Waystone, Reap) and their buffs, under ids of the MOBA examples' own (`flash` is `mobaFlash`): the game is one
 * for every example, and their plain ids are words another example could use
 */
import { type AbilityDef, type BuffDef, defaultHeroSpellBuffs, defaultHeroSpells, type EffectDef } from '@v12-engine/engine'

/** `flash` as `mobaFlash` */
const own = (id: string) => `moba${id[0].toUpperCase()}${id.slice(1)}`

/** An effect with the buffs it names (its own and its effects', at any depth) under their new ids */
function renamed(effect: EffectDef): EffectDef {
	const out: Record<string, unknown> = { ...effect }
	if (typeof out.buff === 'string') out.buff = own(out.buff)
	for (const key of ['effects', 'otherwise', 'onEnd', 'finished']) if (Array.isArray(out[key])) out[key] = (out[key] as EffectDef[]).map(renamed)
	return out as unknown as EffectDef
}

/** The hero spells and their buffs, renamed: a new list each time, as the engine's are */
function heroSpells(): { abilities: AbilityDef[]; buffs: BuffDef[] } {
	const abilities = defaultHeroSpells().map((spell) => ({
		...spell,
		id: own(spell.id),
		effects: spell.effects.map(renamed),
		...(spell.channel && { channel: { ...spell.channel, ...(spell.channel.finished && { finished: spell.channel.finished.map(renamed) }) } })
	}))
	const buffs = defaultHeroSpellBuffs().map((buff) => ({ ...buff, id: own(buff.id) }))
	return { abilities, buffs }
}

export const HERO_SPELLS = heroSpells()

/** The spells' ids, in the engine's order */
export const SPELL_IDS = HERO_SPELLS.abilities.map((each) => each.id)
