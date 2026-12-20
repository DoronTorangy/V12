import { poolBars } from '#client/client/pools'
import { abilityAsCast, abilityRefusal, at, chargesLeft, snapshotOf, summoned } from '@v12-engine/engine'
import { callingTags } from './callings'
import { readyFacts } from '#client/client/facts'
import type { EntityView } from '#client/client/GameState'
import type { AbilitySlot, HeroPanelInfo, HeroPortrait, SummonSlot } from '#client/client/ui'
import type { ViewPack } from '#client/client/viewPack'
import type { Hands } from './hands'
import { css } from './hudModel'
import { describeStats, HERO_STATS } from './statSheet'

/*
 * The heroes' half of the view (design review U12), as `heroesPack` is their half of the rules: what the HUD describes
 * of heroes, their items and the shops, where a game has them. Without it none of it is worked out, and the parts that
 * draw it (`heroPanel`, `heroes`, `shop`) have nothing to draw
 */

/**
 * The heroes, as the HUD shows them (`GameView.packs`): the panel of a hero selected alone (the slot `hero`), the
 * player's heroes by their portraits (`heroes`), and the shop the selection is at (`shop`). The view's half of
 * `heroesPack`; a game's own describer of a slot (`GameView.hud.describe`) goes over the pack's
 *
 * @beta
 */
export function heroesViewPack(): ViewPack {
	return {
		id: 'heroes',
		describe: {
			hero: ({ hands }) => describeHeroPanel(hands),
			heroes: ({ hands }) => describeHeroes(hands),
			shop: ({ hands }) => hands.shop.describe()
		}
	}
}

/** One ability of a hero, the way its panel shows it */
function describeAbility(hands: Hands, hero: EntityView, id: string): AbilitySlot {
	const { session, icons, state, noManaCosts, modes, commandCard: card } = hands
	const info = hero.own?.abilities?.find((ability) => ability.id === id)
	// with its window to be cast again open, the recast (AB8): its cost, its time left where the cooldown shows
	const def = abilityAsCast(session.registry.ability(id), info)
	const learnable = hero.hero?.learnable?.find((ability) => ability.id === id)
	const level = info?.level ?? 0
	const passive = def.target === 'passive'
	const mana = at(def.manaCost, Math.max(level, 1))
	const length = at(def.cooldown, Math.max(level, 1))
	const charges = info?.recast ? info.recast.count : level > 0 ? chargesLeft(def, { level, charges: info?.charges }) : undefined
	// with no charges left, the wait is the next one's refill
	const refilling = !info?.recast && !info?.cooldown && charges === 0
	const refill = refilling ? at(def.charges?.refill, level) : 0
	const cooldown = info?.recast ? info.recast.left : refilling ? (info?.refill ?? 0) : (info?.cooldown ?? 0)
	const charged = !!def.charge && (hero.state.stacks?.[def.charge] ?? 0) >= (session.registry.buff(def.charge).maxStacks ?? 1)
	const mode = modes.mode
	return {
		id,
		caster: hero.id,
		name: hands.nameOf('ability', id),
		description: hands.words.description('ability', id, def.description),
		// charged, it shows what it does then, where there is a picture of that
		icon: (charged && icons.charged?.[id]) || icons.abilities?.[id],
		charged,
		key: (!passive && hands.actions.key(card.actionOf(hero, id) ?? '')) || '',
		learnKey: hands.actions.key(`hero.learn.${hero.learns.indexOf(id) + 1}`),
		level,
		maxLevel: learnable?.maxLevel ?? 1,
		mana: mana || undefined,
		cooldown: info?.recast ? cooldown / (info.recast.total || 1) : (refilling ? refill : length) ? Math.min(cooldown / (refilling ? refill : length), 1) : 0,
		seconds: Math.ceil(cooldown),
		charges,
		passive,
		disabled:
			passive ||
			!!abilityRefusal(
				def,
				readyFacts(state, hero, def, { level, cooldown: info?.cooldown ?? 0, charges: info?.charges, decided: info?.decided, recast: info?.recast }, noManaCosts)
			),
		learnable: learnable?.available ?? false,
		aiming: mode.kind === 'ability' && mode.ability === id && mode.item === undefined
	}
}

/** The id the ability changes pack's `abilityGrants` component goes by in a snapshot (`EntityState.components`) */
const GRANTS = 'core.abilityGrants'

/** The panel of a hero: for the player's own, when it is all that is selected */
function describeHeroPanel(hands: Hands): HeroPanelInfo | null {
	const { selector: selection, session, icons, state, view } = hands
	const hero = selection.hero()
	const info = hero?.hero
	if (!hero || !info?.xp || info.points === undefined || selection.ids.length !== 1) return null
	const def = hero.def.hero!
	// what stands for a while in the place of one it learns (a stolen ultimate, an awakened stance: AB16) shows there
	const grants = hero.state.components?.[GRANTS] as { ability: string; replaces?: string }[] | undefined
	const inPlace = (id: string) => grants?.find((grant) => grant.replaces === id)?.ability ?? id
	const learns = hero.learns.map(inPlace)
	const learned = new Set([...learns, ...(def.spells ?? [])])
	const span = info.xp.nextXp - info.xp.levelXp
	return {
		id: hero.id,
		typeId: hero.def.id,
		name: hero.state.name ?? hands.nameOf('unit', hero.def.id),
		typeName: hands.nameOf('unit', hero.def.id),
		callings: callingTags(session.registry, hero.def),
		...(hero.form && { form: { from: hero.form.from, fromName: hands.nameOf('unit', hero.form.from) } }),
		portrait: icons.portraits?.[hero.def.id] ?? icons.units?.[hero.def.id],
		color: css(state.player(hero.owner).color),
		level: info.level,
		xp: span > 0 ? (info.xp.xp - info.xp.levelXp) / span : 1,
		points: info.points,
		health: Math.ceil(hero.health),
		maxHealth: hero.maxHealth,
		shield: Math.ceil(hero.state.shield ?? 0),
		mana: Math.floor(hero.state.mana ?? 0),
		maxMana: hero.maxMana,
		pools: poolBars(hero),
		meter: def.meter
			? {
					value: hero.state.stacks?.[def.meter] ?? 0,
					max: session.registry.buff(def.meter).maxStacks ?? 1,
					name: hands.nameOf('buff', def.meter)
				}
			: undefined,
		// the stats the game's view picks for the panel, or what the hero has anything of
		stats: view.hud?.stats
			? view.hud?.stats(hero, describeStats(hero, view.hud?.heroStats ?? HERO_STATS))
			: describeStats(hero, view.hud?.heroStats ?? HERO_STATS),
		regen: Object.fromEntries(describeStats(hero, ['healthRegen', 'manaRegen']).map((line) => [line.id, line])),
		buffs: hands.hud.buffsOf(hero),
		innate: (hero.own?.abilities ?? []).filter((ability) => !learned.has(ability.id)).map((ability) => describeAbility(hands, hero, ability.id)),
		abilities: learns.map((id) => describeAbility(hands, hero, id)),
		spells: (def.spells ?? []).map((id) => describeAbility(hands, hero, id)),
		items: hands.hud.describeInventory(hero) ?? [],
		summons: view.hud?.summons === false ? undefined : describeSummons(hands, hero),
		money: hands.hud.money(),
		shop: !!hands.shop.shopNear(hero),
		activity: hands.hud.activity(hero)
	}
}

/** What a hero brought (`summoned`) that is still there, in the order they were made */
function describeSummons(hands: Hands, hero: EntityView): SummonSlot[] {
	const { state, icons } = hands
	const found: SummonSlot[] = []
	for (const view of state.entities.values()) {
		if (snapshotOf(view.state, summoned)?.by !== hero.id || view.health <= 0) continue
		const lifetime = view.state.lifetime
		found.push({
			id: view.id,
			typeId: view.def.id,
			name: hands.nameOf('unit', view.def.id),
			icon: icons.units?.[view.def.id],
			seconds: lifetime ? Math.ceil(lifetime.left) : 0,
			left: lifetime && lifetime.total > 0 ? Math.min(Math.max(lifetime.left / lifetime.total, 0), 1) : 1
		})
	}
	return found.sort((a, b) => a.id - b.id)
}

/** The player's heroes, by their portraits */
function describeHeroes(hands: Hands): HeroPortrait[] {
	const { selector: selection, state, icons } = hands
	const selected = new Set(selection.ids)
	return state.me.heroes.map((hero, index) => ({
		id: hero.id,
		name: hands.nameOf('unit', hero.type),
		portrait: icons.portraits?.[hero.type] ?? icons.units?.[hero.type],
		level: hero.level,
		alive: hero.alive,
		health: hero.health,
		mana: hero.mana,
		points: hero.points,
		reviving: hero.reviving,
		...(hero.respawnIn !== undefined && { respawnIn: hero.respawnIn }),
		selected: selected.has(hero.id),
		key: hands.actions.key(`hero.select.${index + 1}`),
		callings: hands.session.registry.units.has(hero.type) ? callingTags(hands.session.registry, hands.session.registry.unit(hero.type)) : undefined
	}))
}
