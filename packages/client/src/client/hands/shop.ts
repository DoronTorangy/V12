import { atShop, callingsOf, callingStrength, currencyOf, engineMessage, groupRefusal, priceOf, purchases, shopStock, snapshotOf } from '@v12-engine/engine'
import type { EntityView } from '#client/client/GameState'
import type { CallingTag, CommandButton, ShopInfo, ShopItem, ShopTag } from '#client/client/ui'
import type { Hands } from './hands'
import { callingTags } from './callings'

/** The window of a shop: which hero it is open for, buying and selling, and which heroes stand at which shops */
export class ShopController {
	/** The shop whose window is open, and the hero it is open for */
	private open?: { shop: number; hero: number }

	/** The shop whose window is open, and the hero at it. A new one each time one opens */
	get opened(): { readonly shop: number; readonly hero: number } | undefined {
		return this.open
	}

	constructor(private readonly hands: Hands) {}

	get isOpen(): boolean {
		return !!this.open
	}

	close(): void {
		this.open = undefined
	}

	/** The hero of the player that is closest to a shop, if one is close enough */
	shopperAt(shop: EntityView): EntityView | undefined {
		const { state } = this.hands
		let best: EntityView | undefined
		let bestDistance = Infinity
		for (const entity of state.entities.values()) {
			if (!state.mayCommand(entity) || entity.hidden || !entity.inventory) continue
			const distance = Math.hypot(entity.pos.x - shop.pos.x, entity.pos.z - shop.pos.z)
			if (atShop(entity, shop) && distance <= bestDistance) {
				bestDistance = distance
				best = entity
			}
		}
		return best
	}

	/** The closest shop a hero can trade with from where it stands */
	shopNear(hero: EntityView): EntityView | undefined {
		const { state } = this.hands
		let best: EntityView | undefined
		let bestDistance = Infinity
		for (const entity of state.entities.values()) {
			if (!snapshotOf(entity.state, shopStock) || state.isEnemy(entity) || !entity.operational) continue
			const distance = Math.hypot(entity.pos.x - hero.pos.x, entity.pos.z - hero.pos.z)
			if (atShop(hero, entity) && distance < bestDistance) {
				bestDistance = distance
				best = entity
			}
		}
		return best
	}

	/** A shop that is selected has one thing to press: its window, for the hero standing at it */
	buttons(shop: EntityView): CommandButton[] {
		const { state } = this.hands
		const hero = this.shopperAt(shop)
		const buttons: CommandButton[] = [
			{
				id: 'shop',
				label: this.hands.wordsOf({ key: 'card.shop' })!,
				...this.hands.commandCard.placeOf('shop'),
				description: this.hands.wordsOf(hero ? { key: 'card.shop.about', params: { unit: hero.def.id } } : { key: 'heroToShop' }),
				disabled: !hero
			}
		]
		// what the building does besides selling
		if (state.mayCommand(shop) && shop.def.trains?.length)
			buttons.push({ id: 'rally', label: this.hands.wordsOf({ key: 'card.rally' })!, ...this.hands.commandCard.placeOf('rally') })
		return buttons
	}

	/** Opens the window of the shop the hero stands at, or closes it. Says so when there is none */
	toggle(): boolean {
		if (this.open) {
			this.open = undefined
			return true
		}
		const { selector: selection } = this.hands
		const primary = selection.primary()
		const sells = !!primary && !!snapshotOf(primary.state, shopStock)
		const hero = selection.hero() ?? (sells ? this.shopperAt(primary) : undefined)
		const shop = sells && hero ? primary : hero && this.shopNear(hero)
		if (hero && shop) {
			this.open = { shop: shop.id, hero: hero.id }
			this.hands.modes.mode = { kind: 'normal' }
		} else {
			this.hands.say(hero ? engineMessage('noShopNear') : 'heroToShop')
		}
		return true
	}

	/** Buys from the shop whose window is open, for the hero it is open for */
	buy(item: string): void {
		if (this.open) this.hands.send({ type: 'buy', shop: this.open.shop, item, hero: this.open.hero })
	}

	/** Gives something the hero carries back at the shop whose window is open */
	sell(item: number): void {
		if (this.open) this.hands.send({ type: 'sell', entity: this.open.hero, item })
	}

	/** Takes a purchase of the hero the window is open for back: the latest, or the one named (`ShopSettings.undo`) */
	undoBuy(purchase?: number): void {
		if (this.open) this.hands.send({ type: 'undoBuy', hero: this.open.hero, ...(purchase !== undefined && { purchase }) })
	}

	/** A tag of items as the shop shows it: named, coloured and pictured where the game names it (`Rules.tags`), its own word else */
	tagOf(id: string): ShopTag {
		const def = this.hands.session.registry.tags.find(id)
		return {
			id,
			name: def?.name ?? id,
			...(def?.description && { description: def.description }),
			...(def?.color && { color: def.color }),
			...(def?.icon && { icon: def.icon })
		}
	}

	/** The game's callings as the shop shows them, by id */
	private callingOf(known: Map<string, CallingTag>, id: string): CallingTag {
		return known.get(id) ?? { id, name: id, strength: 0 }
	}

	/** The open window, the way the HUD shows it. Closes it when the hero walked away, fell, or the shop is gone */
	describe(): ShopInfo | null {
		if (!this.open) return null
		const { state, session, icons, hud } = this.hands
		const shop = state.get(this.open.shop)
		const hero = state.get(this.open.hero)
		const near = !!shop && !!hero && atShop(hero, shop)
		const stock = shop && snapshotOf(shop.state, shopStock)
		if (!shop || !stock || !shop.operational || !hero?.inventory || hero.hidden || !near) {
			this.open = undefined
			return null
		}
		const { registry } = session
		const money = hud.money()
		const carried = hero.inventory.flatMap((slot) => (slot ? [slot.item] : []))
		const full = !hero.inventory.includes(null)
		const sold = stock.map((ware) => ware.item)
		// the game's callings, each as the HUD shows it, with no strength of its own: what an item suits
		const callings = new Map<string, CallingTag>(
			callingsOf(registry).map((calling) => [
				calling.id,
				{
					id: calling.id,
					name: calling.name,
					strength: 0,
					...(calling.description && { description: calling.description }),
					...(calling.icon && { icon: calling.icon }),
					...(calling.color && { color: calling.color })
				}
			])
		)
		const items: ShopItem[] = stock.map((stock) => {
			const def = registry.item(stock.item)
			const { price, uses } = priceOf(registry, def.id, carried)
			const affordable = price <= money.amount
			// why it cannot be bought, said before it is tried: the engine's reasons, in its order of asking them
			const refused = groupRefusal(registry, carried, def.id, uses)
			const blocked =
				stock.count === 0
					? this.hands.wordsOf({ key: 'outOfStock' })
					: refused
						? this.hands.wordsOf(refused)
						: full && uses.length === 0
							? this.hands.wordsOf({ key: 'shop.noRoom' })
							: !affordable
								? this.hands.wordsOf({ key: 'notEnough', params: { resource: money.id } })
								: undefined
			return {
				id: def.id,
				name: this.hands.nameOf('item', def.id),
				description: this.hands.words.description('item', def.id, def.description),
				icon: icons.items?.[def.id],
				tier: def.tier === 'epic' ? 'intermediate' : (def.tier ?? 'basic'),
				total: currencyOf(registry, def.cost),
				price,
				from: def.from ?? [],
				into: sold.filter((other) => registry.item(other).from?.includes(def.id)),
				stock: stock.count,
				owned: carried.filter((item) => item === def.id).length,
				blocked,
				tags: (def.tags ?? []).map((tag) => this.tagOf(tag)),
				suits: (def.suits ?? []).map((id) => this.callingOf(callings, id)),
				affordable,
				carried: uses,
				suited: (def.suits ?? []).reduce((sum, calling) => sum + callingStrength(hero.def, calling), 0)
			}
		})
		// the filters: the game's tags marked as such, of those the wares have, in the game's order
		const tagged = new Set(items.flatMap((item) => item.tags.map((tag) => tag.id)))
		const filters = registry.tags.all().filter((tag) => tag.filter && tagged.has(tag.id)).map((tag) => this.tagOf(tag.id))
		// the latest purchase that may still be undone, as the engine has it
		const latest = snapshotOf(hero.state, purchases)?.at(-1)
		return {
			shop: shop.id,
			hero: hero.id,
			heroName: this.hands.nameOf('unit', hero.def.id),
			callings: callingTags(registry, hero.def) ?? [],
			money,
			carried: hud.describeInventory(hero) ?? [],
			items,
			filters,
			allCallings: [...callings.values()],
			...(latest && { undo: { id: latest.id, item: latest.item, name: this.hands.nameOf('item', latest.item), seconds: latest.left } })
		}
	}
}
