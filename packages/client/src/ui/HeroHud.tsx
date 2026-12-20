import { createMemo, createSignal, For, Index, type JSX, onCleanup, onMount, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { CallingTag, ItemSlot, ShopInfo, ShopItem, ShopTag } from '#client/client/ui'
import { ResourceChip } from './ResourceChip'
import { Button, IconButton, SearchField } from './kit'
import { text } from './kit/classes'
import { percent } from './hud/format'
import { cn } from './kit/cn'
import { tip } from './kit/overlays'
import { Highlight } from './kit/highlight'
import type { MatchRange } from './kit/search'
import { type ItemsSource, searchItems, splitTags } from './kit/searchItems'
import { capturePointer } from '#client/client/locks'
import { Key } from '@solid-primitives/keyed'
import { useWords } from './words'
import type { Words } from '#client/client/language'
import { Callings } from './hud/pieces/Callings'
import { Picture } from './hud/pieces/glyphs'
import { bindingMatches, pressed } from '#client/client/actions'
import { isTyping } from '#client/client/keys'
import type { ItemDef } from '@v12-engine/engine'

const tipTitle = 'block font-display text-[16px] leading-[normal] font-bold text-accent'
const tipNote = 'block text-[13px] text-muted-foreground'

/** The darkening over something that is cooling down, from the top, and the seconds it still takes */
const cooling = 'pointer-events-none absolute inset-x-0 bottom-0 bg-shade/80'
const seconds =
	'pointer-events-none absolute inset-0 grid place-content-center font-display text-[20px] font-bold text-foreground [text-shadow:0_1px_2px_var(--vg-shade)]'

/** Small words a name's mark leaves out: "Ring of Health" is RH */
const SMALL_WORDS = new Set(['of', 'the', 'a', 'an', 'and'])

/**
 * The letters a thing with no picture is marked by: the first of its first two words that say something ("Iron
 * Treads" IT, "Ring of Health" RH), or the first two of a name of one word ("Oathhorn" Oa)
 *
 * @internal
 */
export function markOf(name: string): string {
	const words = name.split(/[\s-]+/).filter((word) => word && !SMALL_WORDS.has(word.toLowerCase()))
	if (!words.length) return name.slice(0, 2)
	if (words.length === 1) return words[0].slice(0, 2)
	return (words[0][0] + words[1][0]).toUpperCase()
}

/**
 * A picture, or where there is none, the thing's mark (`markOf`) on a face in its colour (an item's first tag's): a
 * name never spills out of its square, and it is in the tooltip whole
 */
function Icon(props: { src?: string; name: string; color?: string }) {
	return (
		<Show
			when={props.src}
			fallback={
				<span
					class='grid size-full place-content-center font-display text-[15px] leading-none font-bold text-foreground [text-shadow:0_1px_2px_var(--vg-shade)]'
					style={{
						background: `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${props.color ?? 'var(--vg-accent)'} 45%, transparent), color-mix(in srgb, ${props.color ?? 'var(--vg-accent)'} 12%, var(--vg-panel-deep)))`
					}}
					data-mark
				>
					{markOf(props.name)}
				</span>
			}
		>
			<img class='size-full object-cover' src={props.src} alt='' draggable={false} />
		</Show>
	)
}

/** A slot of what the hero carries, with its key. Empty ones are there too */
function Item(props: {
	slot: ItemSlot | null
	index: number
	note: (slot: ItemSlot) => string
	onUse: (slot: ItemSlot, shift: boolean) => void
	onAlt: (slot: ItemSlot) => void
}) {
	return (
		<Show when={props.slot} fallback={<span class='relative block size-10 border border-border bg-panel-deep' />}>
			{(slot) => (
				<div class='group relative'>
					<Button
						variant='bare'
						ref={tip(
							() => (
								<>
									<strong class={tipTitle}>{slot().name}</strong>
									{slot().description}
									<span class={tipNote}>{props.note(slot())}</span>
								</>
							),
							{ rich: true, delay: 0.15 }
						)}
						class='key-face relative grid size-10 place-content-center overflow-hidden border border-accent-dim hover:border-accent'
						onClick={(event) => props.onUse(slot(), event.shiftKey)}
						onContextMenu={(event) => {
							event.preventDefault()
							props.onAlt(slot())
						}}
					>
						<Icon src={slot().icon} name={slot().name} />
						<Show when={slot().cooldown > 0}>
							<span class={cooling} style={{ height: percent(slot().cooldown) }} />
							<span class={`${seconds} text-[15px]`}>{slot().seconds}</span>
						</Show>
						<Show when={slot().charges > 0}>
							<span class='pointer-events-none absolute end-0 bottom-0 bg-shade/75 px-[3px] text-[11px] leading-[1.3] font-bold tabular-nums'>
								{slot().charges}
							</span>
						</Show>
						<span class='pointer-events-none absolute start-0 top-0 bg-shade/75 px-[3px] text-[10px] leading-[1.3] font-bold text-muted-foreground'>
							{props.index + 1}
						</span>
					</Button>
				</div>
			)}
		</Show>
	)
}

/** The panel of a hero selected alone: in `hud/HeroPanel.tsx` */
export { HeroPanel } from './hud/HeroPanel'

/**
 * The client's tiers of a shop, with the keys of their headings (a game's own headings are its plain text). A game's
 * tiers that say `epic`, the old word, show the intermediate items (the registry reads `epic` as `intermediate`)
 */
const TIERS: [string, string][] = [
	['consumable', 'ui.shop.tier.consumable'],
	['starter', 'ui.shop.tier.starter'],
	['basic', 'ui.shop.tier.basic'],
	['intermediate', 'ui.shop.tier.intermediate'],
	['legendary', 'ui.shop.tier.legendary'],
	['relic', 'ui.shop.tier.relic']
]

/** Keys said one or the other, as the language says it: `B or Esc` */
const either = (words: Words, keys: (string | undefined)[]) =>
	keys.filter((key): key is string => !!key).reduce((first, second) => (first ? words.text('ui.or', { first, second }) : second), '')

/** Whether a picture is the address of an image, not a glyph's name */
const isImage = (icon: string | undefined): boolean => !!icon && /[/.:]/.test(icon)

/** A tag of an item as a word in its colour: in a tooltip, in the details, as a filter chip */
function TagWord(props: { tag: ShopTag; class?: string }) {
	return (
		<span class={cn('inline-flex items-center gap-1 whitespace-nowrap', props.class)} style={{ color: props.tag.color }} data-tag={props.tag.id}>
			<Show when={props.tag.icon}>
				<Picture
					src={isImage(props.tag.icon) ? props.tag.icon : undefined}
					glyph={isImage(props.tag.icon) ? undefined : props.tag.icon}
					name={props.tag.name}
					size={11}
				/>
			</Show>
			{props.tag.name}
		</span>
	)
}

/** The tags of an item in a row, each in its colour; nothing for an item with none */
function Tags(props: { tags: readonly ShopTag[]; class?: string }) {
	return (
		<Show when={props.tags.length}>
			<span class={cn('flex flex-wrap gap-x-2 gap-y-0.5 text-[12px] font-semibold', props.class)} data-tags>
				<For each={props.tags}>{(tag) => <TagWord tag={tag} />}</For>
			</span>
		</Show>
	)
}

/** The callings an item suits, each named in its colour; nothing for one meant for no one in particular */
function Suits(props: { suits: readonly CallingTag[]; label: string; class?: string }) {
	return (
		<Show when={props.suits.length}>
			<span class={cn('flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]', props.class)} data-suits>
				<span class='text-muted-foreground'>{props.label}</span>
				<For each={props.suits}>
					{(calling) => (
						<span
							class='inline-flex items-center gap-1 font-semibold'
							style={{ color: calling.color ?? 'var(--vg-accent)' }}
							data-calling={calling.id}
						>
							<Picture
								src={isImage(calling.icon) ? calling.icon : undefined}
								glyph={isImage(calling.icon) ? undefined : (calling.icon ?? calling.id)}
								name={calling.name}
								size={12}
							/>
							{calling.name}
						</span>
					)}
				</For>
			</span>
		</Show>
	)
}

/** A square of the shop: the picture of an item and what it costs this hero; lit while the hero can afford it */
function Ware(props: {
	item: ShopItem
	words: Words
	money: ShopInfo['money']
	chosen?: boolean
	small?: boolean
	/** Lit as a part the hero carries: in a build tree */
	carried?: boolean
	onPick: () => void
	onBuy: () => void
}) {
	const dim = () => !!props.item.blocked || !props.item.affordable
	return (
		<Button
			variant='bare'
			class={cn(
				'group relative grid justify-items-center gap-0.5 border p-[3px]',
				props.chosen ? 'border-accent bg-panel-raised' : 'border-transparent hover:border-accent-dim'
			)}
			ref={tip(
				() => (
					<>
						<strong class={tipTitle}>{props.item.name}</strong>
						<span class='flex items-center gap-1.5 font-bold text-gold tabular-nums'>
							<ResourceChip chip={props.money.chip} />
							{props.item.price}
							<Show when={props.item.price !== props.item.total}>
								<span class='font-normal text-muted-foreground line-through'>{props.item.total}</span>
							</Show>
						</span>
						<Tags tags={props.item.tags} class='mt-1' />
						<Suits suits={props.item.suits} label={props.words.text('ui.shop.suits')} class='mt-0.5' />
						<Show when={props.item.description}>
							<span class='mt-1 block'>{props.item.description}</span>
						</Show>
						<span class={cn(tipNote, 'mt-1', props.item.blocked && 'text-health-low')}>
							{props.item.blocked ?? props.words.text('ui.shop.ware', { item: props.item.name })}
						</span>
					</>
				),
				{ rich: true, delay: 0.15 }
			)}
			onClick={props.onPick}
			onDblClick={props.onBuy}
			onContextMenu={(event) => {
				event.preventDefault()
				props.onBuy()
			}}
			data-ware={props.item.id}
			data-affordable={props.item.affordable ? '' : undefined}
			data-blocked={props.item.blocked ? '' : undefined}
		>
			<span
				class={cn(
					'relative block overflow-hidden border bg-panel-deep',
					props.small ? 'size-9' : 'size-11',
					props.item.owned || props.carried
						? 'border-health-high'
						: props.item.affordable && !props.item.blocked
							? 'border-accent-dim'
							: 'border-border'
				)}
			>
				<span class={cn('grid size-full place-content-center', dim() && 'opacity-45')}>
					<Icon src={props.item.icon} name={props.item.name} color={props.item.tags.find((tag) => tag.color)?.color} />
				</span>
			</span>
			<span class={cn('text-[12px] leading-none tabular-nums', dim() ? 'text-muted-foreground' : 'text-gold')}>{props.item.price}</span>
		</Button>
	)
}

/** The shop window's section of the HUD's layout: where it was dragged to */
const SHOP_WINDOW = 'shop-window'

/** The filter for what suits the hero, among the chips of callings */
const FOR_HERO = 'for-hero'

/** A chip of the shop's filters: a tag in its colour, a calling with its glyph, what suits the hero. On, it has the accent's face */
function FilterChip(props: { id: string; on: boolean; color?: string; tip?: string; onToggle: () => void; children: JSX.Element }) {
	return (
		<button
			type='button'
			class={cn(
				'inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full border px-2.5 text-[12px] leading-none font-semibold whitespace-nowrap transition-colors select-none',
				props.on
					? 'border-accent bg-[color-mix(in_srgb,var(--vg-accent)_22%,var(--vg-panel-deep))] text-accent'
					: 'border-border bg-[var(--vg-key-face-mid)] text-foreground hover:border-accent-dim'
			)}
			style={{ color: props.on ? undefined : props.color }}
			aria-pressed={props.on}
			data-tip={props.tip}
			data-filter={props.id}
			onClick={props.onToggle}
		>
			{props.children}
		</button>
	)
}

/**
 * The window of a shop, laid out like the one of a hero arena game: everything it sells by tier on the left, searched
 * (names, stats, tags: `#lifesteal`) and narrowed by tags and callings, what suits the hero first; on the right the
 * item that is picked with its whole build tree, what it builds into, its tags, the callings it suits and why it
 * cannot be bought, if it cannot. A purchase is undone from the footer while the engine allows (`ShopSettings.undo`)
 */
export function ShopWindow(props: { client: HudClient; shop: ShopInfo }) {
	const shop = () => props.shop
	// (the client's controller is the same for as long as the HUD stands)
	const { controller } = props.client
	const words = useWords()
	const options = () => props.client.view.hud?.shop ?? {}
	const [picked, setPicked] = createSignal<string>()
	const [query, setQuery] = createSignal('')
	const [tags, setTags] = createSignal<string[]>([])
	const [calling, setCalling] = createSignal<string>()
	// the tags in one line (scrolled), or all of them
	const [allTags, setAllTags] = createSignal(false)
	let search: HTMLInputElement | undefined
	const byId = createMemo(() => new Map(shop().items.map((item) => [item.id, item])))
	const item = () => byId().get(picked() ?? '') ?? shop().items[0]
	const recommending = () => options().recommend !== false && shop().callings.length > 0
	const filtering = () => options().filters !== false

	// the search runs over the game's items by the kit (`searchItems`), the hits kept to what the shop sells
	const source = (): ItemsSource => props.client.session.registry
	const typed = createMemo(() => splitTags(query()))
	const searching = () => typed().words.length > 0 || typed().tags.length > 0
	const narrowed = () => searching() || tags().length > 0 || calling() !== undefined
	const suitsHero = (entry: ShopItem) => entry.suited > 0
	/** The wares that pass the chips: the tags picked, the calling picked or what suits the hero */
	const passes = (entry: ShopItem) =>
		tags().every((tag) => entry.tags.some((each) => each.id === tag)) &&
		(calling() === undefined || (calling() === FOR_HERO ? suitsHero(entry) : entry.suits.some((each) => each.id === calling())))
	const found = createMemo((): { item: ShopItem; def: ItemDef; ranges: MatchRange[] }[] => {
		if (!searching()) return []
		const hits = searchItems(source(), query(), { tags: tags(), calling: calling() === FOR_HERO ? undefined : calling() })
		return hits.flatMap((hit) => {
			const entry = byId().get(hit.item.id)
			if (!entry || !passes(entry)) return []
			const name = hit.matches.find((match) => match.key === 'name')
			return [{ item: entry, def: hit.item, ranges: name?.ranges ?? [] }]
		})
	})
	const tiers = createMemo(() =>
		(props.client.view.hud?.shopTiers ?? TIERS)
			.map(([tier, label]) => ({
				label: words.text(label),
				items: shop().items.filter((entry) => entry.tier === (tier === 'epic' ? 'intermediate' : tier) && passes(entry))
			}))
			.filter((group) => group.items.length)
	)
	/** What suits the hero, the best suited first, the dearer first among those: the recommendations */
	const recommended = createMemo(() =>
		recommending() && !narrowed()
			? shop()
					.items.filter(suitsHero)
					.sort((a, b) => b.suited - a.suited || b.total - a.total)
					.slice(0, options().recommended ?? 8)
			: []
	)
	/** The callings any ware suits, for the chips; the hero's own first */
	const callingChips = createMemo(() => {
		const suited = new Set(shop().items.flatMap((entry) => entry.suits.map((each) => each.id)))
		const own = shop().callings.map((each) => each.id)
		return shop()
			.allCallings.filter((each) => suited.has(each.id))
			.sort((a, b) => (own.includes(b.id) ? 1 : 0) - (own.includes(a.id) ? 1 : 0))
	})
	const toggleTag = (id: string) => setTags((list) => (list.includes(id) ? list.filter((each) => each !== id) : [...list, id]))
	const toggleCalling = (id: string) => setCalling((now) => (now === id ? undefined : id))
	const clear = () => {
		setQuery('')
		setTags([])
		setCalling(undefined)
	}

	const parts = (entry: ShopItem) => entry.from.map((id) => byId().get(id)).filter((part): part is ShopItem => !!part)
	const intos = (entries: readonly ShopItem[]) =>
		[...new Set(entries.flatMap((entry) => entry.into))].map((id) => byId().get(id)).filter((into): into is ShopItem => !!into)
	/** What the picked item builds into, level by level up to the top: its own, then theirs, none twice */
	const upward = createMemo((): ShopItem[][] => {
		const levels: ShopItem[][] = []
		const seen = new Set<string>([item()?.id ?? ''])
		let level = item() ? intos([item()!]) : []
		while (level.length) {
			const fresh = level.filter((into) => !seen.has(into.id))
			if (!fresh.length) break
			for (const into of fresh) seen.add(into.id)
			levels.push(fresh)
			level = intos(fresh)
		}
		return levels
	})
	// handed the way to the item, not the item: what it costs and whether it can be had changes while the window is open
	const ware = (entry: () => ShopItem, small = false, carried?: () => boolean) => (
		<Ware
			item={entry()}
			words={words}
			money={shop().money}
			small={small}
			carried={carried?.()}
			chosen={entry().id === item()?.id}
			onPick={() => setPicked(entry().id)}
			onBuy={() => controller.buy(entry().id)}
		/>
	)
	/**
	 * Which parts of the picked item's tree the hero carries, by their place in it (`0/1`: the second part of the first
	 * part), as the price was worked out (`priceOf`): a part carried is used whole, so its own parts are not looked for
	 */
	const lit = createMemo((): Set<string> => {
		const found = new Set<string>()
		const entry = item()
		if (!entry) return found
		const left = [...entry.carried]
		const walk = (id: string, path: string, depth: number) => {
			const def = byId().get(id)
			if (!def || depth > 6) return
			def.from.forEach((part, index) => {
				const at = `${path}/${index}`
				const carried = left.indexOf(part)
				if (carried >= 0) {
					left.splice(carried, 1)
					found.add(at)
				} else walk(part, at, depth + 1)
			})
		}
		walk(entry.id, '', 1)
		return found
	})
	/** The whole build tree under an item: its parts, each with its own parts under it, as deep as it goes; the parts carried lit */
	const Tree = (tree: { entry: ShopItem; path: string; depth: number }): JSX.Element => (
		<Show when={tree.entry.from.length && tree.depth <= 6}>
			<span class='h-2 w-px bg-accent-dim' />
			<div class='flex items-start justify-center gap-1' data-tree-level={tree.depth}>
				<Index each={parts(tree.entry)}>
					{(part, index) => (
						<div class='grid justify-items-center gap-1 border-t border-accent-dim pt-1'>
							{ware(part, true, () => lit().has(`${tree.path}/${index}`))}
							<Show when={!lit().has(`${tree.path}/${index}`)}>
								<Tree entry={part()} path={`${tree.path}/${index}`} depth={tree.depth + 1} />
							</Show>
						</div>
					)}
				</Index>
			</div>
		</Show>
	)

	// typing while the window is open goes into its search, unless the game says not to: the keys that open and close
	// the window, and anything held with Ctrl, Alt or Meta, are left to what they do
	onMount(() => {
		if (options().typeToSearch === false) return
		const type = (event: KeyboardEvent) => {
			if (!search || isTyping(event.target) || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
			const press = pressed(event)
			if (['hero.shop', 'back'].some((id) => props.client.keys.bindings(id).some((bound) => bindingMatches(bound, press)))) return
			event.stopPropagation()
			search.focus()
		}
		window.addEventListener('keydown', type, true)
		onCleanup(() => window.removeEventListener('keydown', type, true))
	})
	// Escape in the search: empties it (the field's own), then closes the window
	const escape = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || !isTyping(event.target) || query()) return
		event.preventDefault()
		event.stopPropagation()
		controller.toggleShop()
	}

	// the window is moved by its top. Where it was left is where it opens the next time: a section of the HUD's layout
	// (`client.layout`), kept as the rest of it is
	const { layout } = props.client
	const moved = () => {
		const { dx, dy } = layout.get(SHOP_WINDOW)
		return { x: dx, y: dy }
	}
	let grip: { x: number; y: number; from: { x: number; y: number } } | undefined
	const grab = (event: PointerEvent) => {
		if (event.button !== 0 || (event.target as HTMLElement).closest('button')) return
		grip = { x: event.clientX, y: event.clientY, from: moved() }
		capturePointer(event.currentTarget as HTMLElement, event.pointerId)
	}
	const drag = (event: PointerEvent) => {
		if (!grip) return
		// its top stays within reach, whatever else is dragged off the screen
		// within the game's element, which is the window only when the game is all of it
		const { width, height } = props.client.root.getBoundingClientRect()
		const x = Math.max(Math.min(grip.from.x + event.clientX - grip.x, width / 2 - 60), 60 - width / 2)
		const y = Math.max(Math.min(grip.from.y + event.clientY - grip.y, height * 0.88 - 50), -height * 0.12)
		layout.set(SHOP_WINDOW, { dx: x, dy: y }, { keep: false })
	}
	const release = () => {
		if (grip) layout.keep()
		grip = undefined
	}
	const closeKeys = () => either(words, [props.client.keys.key('hero.shop'), props.client.keys.key('back')])

	return (
		<section
			// over the map, clear of the console under it, whichever way the console is laid out (`--vg-hud-console-height`)
			class='panel absolute top-[8%] left-1/2 animate-hud-in grid w-[min(880px,92%)] -translate-x-1/2 grid-rows-[auto_1fr_auto]'
			style={{
				'margin-left': `${moved().x}px`,
				'margin-top': `${moved().y}px`,
				height: 'min(600px, calc(92% - var(--vg-hud-console-height, 220px) - 16px))'
			}}
			data-shop-window
			onKeyDown={escape}
		>
			<header
				class='flex cursor-move touch-none items-center justify-between gap-3 border-b border-border px-4 py-2.5 select-none'
				data-tip={words.text('ui.shop.drag')}
				onPointerDown={grab}
				onPointerMove={drag}
				onPointerUp={release}
				onPointerCancel={release}
			>
				<h2 class='flex min-w-0 items-baseline gap-2 font-display text-[20px] leading-[normal] font-bold text-accent'>
					{words.text('ui.shop.title')}
					<span class='truncate font-text text-[14px] font-normal text-muted-foreground'>{words.text('ui.shop.for', { hero: shop().heroName })}</span>
					<Callings callings={shop().callings} size={12} class='pointer-events-auto self-center' />
				</h2>
				<div class='flex items-center gap-4'>
					<span class='flex items-center gap-1.5 text-[17px] font-bold text-gold tabular-nums'>
						<ResourceChip chip={shop().money.chip} />
						{shop().money.text ?? shop().money.amount}
					</span>
					<IconButton size='icon-sm' label={words.text('ui.shop.close', { keys: closeKeys() })} onClick={() => controller.toggleShop()}>
						×
					</IconButton>
				</div>
			</header>

			<div class='grid min-h-0 grid-cols-[minmax(0,1fr)_300px]'>
				<div class='grid min-h-0 min-w-0 grid-rows-[auto_1fr]'>
					<div class='grid min-w-0 gap-1.5 border-b border-border/50 px-4 pt-2 pb-1.5' data-shop-tools>
						<SearchField
							ref={(element: HTMLInputElement) => (search = element)}
							size='sm'
							shortcut={false}
							value={query()}
							onValue={setQuery}
							placeholder={words.text('ui.shop.search')}
							aria-label={words.text('ui.shop.search')}
							data-shop-search
						/>
						<Show when={filtering() && (callingChips().length || shop().filters.length)}>
							{/* two rows at most: what suits the hero and the callings (a glyph each, its name once picked), then the
							    tags in one line that scrolls, or all of them on a click */}
							<div class='grid min-w-0 gap-1' role='group' aria-label={words.text('ui.shop.filters')} data-shop-filters>
								<div class='flex flex-wrap items-center gap-1' data-shop-callings>
									<Show when={recommending()}>
										<FilterChip
											id={FOR_HERO}
											on={calling() === FOR_HERO}
											tip={words.text('ui.shop.forHero.tip')}
											onToggle={() => toggleCalling(FOR_HERO)}
										>
											{words.text('ui.shop.forHero', { hero: shop().heroName })}
										</FilterChip>
									</Show>
									<For each={callingChips()}>
										{(each) => (
											<FilterChip
												id={`calling:${each.id}`}
												on={calling() === each.id}
												color={each.color ?? 'var(--vg-accent)'}
												tip={each.description ? `${each.name}: ${each.description}` : each.name}
												onToggle={() => toggleCalling(each.id)}
											>
												<Picture
													src={isImage(each.icon) ? each.icon : undefined}
													glyph={isImage(each.icon) ? undefined : (each.icon ?? each.id)}
													name={each.name}
													size={11}
												/>
												<Show when={calling() === each.id || callingChips().length <= 4}>{each.name}</Show>
											</FilterChip>
										)}
									</For>
									<Show when={narrowed()}>
										<Button
											variant='bare'
											size='sm'
											class='ms-auto text-[12px] text-muted-foreground hover:text-foreground'
											onClick={clear}
											data-shop-clear
										>
											{words.text('ui.shop.clear')}
										</Button>
									</Show>
								</div>
								<Show when={shop().filters.length}>
									<div class='flex min-w-0 items-start gap-1'>
										<div
											class={cn(
												'flex min-w-0 flex-1 items-center gap-1',
												allTags()
													? 'flex-wrap'
													: 'overflow-x-auto [scrollbar-width:none] [mask-image:linear-gradient(to_right,black_92%,transparent)]'
											)}
											onWheel={(event) => {
												// a wheel turned over the line of tags scrolls it along
												if (allTags() || !event.deltaY) return
												event.currentTarget.scrollLeft += event.deltaY
												event.preventDefault()
											}}
											data-shop-tags
										>
											<For each={shop().filters}>
												{(tag) => (
													<FilterChip
														id={`tag:${tag.id}`}
														on={tags().includes(tag.id)}
														color={tag.color}
														tip={tag.description}
														onToggle={() => toggleTag(tag.id)}
													>
														<TagWord tag={{ ...tag, color: undefined }} />
													</FilterChip>
												)}
											</For>
										</div>
										<Button
											variant='bare'
											size='sm'
											class='shrink-0 text-[12px] text-muted-foreground hover:text-foreground'
											aria-expanded={allTags()}
											onClick={() => setAllTags(!allTags())}
											data-shop-all-tags
										>
											{words.text(allTags() ? 'ui.shop.tags.fewer' : 'ui.shop.tags.all')}
										</Button>
									</div>
								</Show>
							</div>
						</Show>
					</div>

					<div class='scroll-thin min-h-0 overflow-y-auto px-4 py-2' data-shop-wares>
						<Show
							when={!searching()}
							fallback={
								// what was typed finds: rows, the letters that matched lit, the best first
								<section data-shop-found>
									<h3 class={text({ kind: 'heading', class: 'mb-1 border-b border-border/50 pb-0.5' })}>
										{words.text('ui.shop.found', { count: found().length })}
									</h3>
									<Show when={found().length} fallback={<p class='py-2 text-[13px] text-muted-foreground'>{words.text('ui.shop.nothingFound')}</p>}>
										<ul class='grid gap-px'>
											<Key each={found()} by={(hit) => hit.item.id}>
												{(hit) => (
													<li class='flex items-center gap-2'>
														{ware(() => hit().item, true)}
														<Button
															variant='bare'
															class='grid min-w-0 flex-1 justify-items-start gap-0.5 py-1 text-start'
															onClick={() => setPicked(hit().item.id)}
															onDblClick={() => controller.buy(hit().item.id)}
														>
															<Highlight text={hit().item.name} ranges={hit().ranges} class='text-[14px] font-semibold' />
															<Tags tags={hit().item.tags} class='text-[11px]' />
														</Button>
													</li>
												)}
											</Key>
										</ul>
									</Show>
								</section>
							}
						>
							<Show when={recommended().length}>
								<section class='mb-2' data-shop-recommended>
									<h3 class={text({ kind: 'heading', class: 'mb-1 flex items-center gap-2 border-b border-border/50 pb-0.5' })}>
										{words.text('ui.shop.forHero', { hero: shop().heroName })}
										<Callings callings={shop().callings} size={11} />
									</h3>
									<div class='flex flex-wrap gap-0.5'>
										<Key each={recommended()} by={(entry) => entry.id}>
											{(entry) => ware(entry)}
										</Key>
									</div>
								</section>
							</Show>
							<Key each={tiers()} by={(group) => group.label}>
								{(group) => (
									<section class='mb-2' data-shop-tier={group().label}>
										<h3 class={text({ kind: 'heading', class: 'mb-1 border-b border-border/50 pb-0.5' })}>{group().label}</h3>
										<div class='flex flex-wrap gap-0.5'>
											<Key each={group().items} by={(entry) => entry.id}>
												{(entry) => ware(entry)}
											</Key>
										</div>
									</section>
								)}
							</Key>
							<Show when={narrowed() && !tiers().length}>
								<p class='py-2 text-[13px] text-muted-foreground'>{words.text('ui.shop.nothingFound')}</p>
							</Show>
						</Show>
					</div>
				</div>

				<Show when={item()}>
					{(entry) => (
						<aside class='scroll-thin grid content-start gap-2.5 overflow-y-auto border-s border-border px-4 py-3' data-shop-picked={entry().id}>
							<Show when={upward().length}>
								<div data-shop-into>
									<h4 class='mb-1 text-[12px] text-muted-foreground'>{words.text('ui.shop.into')}</h4>
									<Index each={upward()}>
										{(level, depth) => (
											<div class={cn('flex flex-wrap gap-0.5', depth > 0 && 'mt-0.5 border-t border-border/50 pt-0.5')} data-into-level={depth}>
												<Key each={level()} by={(into) => into.id}>
													{(into) => ware(into, true)}
												</Key>
											</div>
										)}
									</Index>
								</div>
							</Show>

							{/* the item on top, what it is made of under it, and what those are made of under them, all the way down */}
							<div class='grid justify-items-center gap-1 border-y border-border/50 py-2' data-shop-tree>
								{ware(entry)}
								<Tree entry={entry()} path='' depth={1} />
							</div>

							<div>
								<h3 class='font-display text-[19px] leading-[normal] font-bold'>
									<Highlight text={entry().name} query={searching() ? typed().words : undefined} />
								</h3>
								<p class='flex items-center gap-1.5 font-bold text-gold tabular-nums'>
									<ResourceChip chip={shop().money.chip} />
									{entry().price}
									<Show when={entry().price !== entry().total}>
										<span class='font-normal text-muted-foreground line-through'>{entry().total}</span>
									</Show>
									<Show when={entry().stock !== undefined}>
										<span class='ms-auto text-[12px] font-normal text-muted-foreground'>
											{words.text('ui.shop.stock', { stock: entry().stock ?? 0 })}
										</span>
									</Show>
								</p>
								<Show when={entry().carried.length}>
									<p class='mt-0.5 text-[12px] text-health-high'>{words.text('ui.shop.partsCarried', { count: entry().carried.length })}</p>
								</Show>
								<Tags tags={entry().tags} class='mt-1.5' />
								<Suits suits={entry().suits} label={words.text('ui.shop.suits')} class='mt-1' />
								<p class='mt-1.5 text-[14px]'>{entry().description}</p>
							</div>

							<Button
								variant={entry().blocked ? 'default' : 'primary'}
								class={cn('font-bold', entry().blocked && 'text-muted-foreground')}
								onClick={() => controller.buy(entry().id)}
								data-shop-buy
								aria-disabled={!!entry().blocked}
							>
								{entry().blocked ?? words.text('ui.shop.buy', { price: entry().price })}
							</Button>
						</aside>
					)}
				</Show>
			</div>

			<footer class='flex items-center gap-3 border-t border-border px-4 py-2'>
				<span class='text-[12px] text-muted-foreground'>{words.text('ui.shop.carried')}</span>
				<div class='flex gap-[3px]'>
					<Index each={shop().carried}>
						{(slot, index) => (
							<Item
								slot={slot()}
								index={index}
								note={(carried) => words.text('ui.shop.sell', { price: carried.sells })}
								onUse={(carried) => setPicked(carried.item)}
								onAlt={(carried) => controller.sell(carried.id)}
							/>
						)}
					</Index>
				</div>
				<Show when={shop().undo}>
					{(undo) => (
						<Button
							variant='default'
							size='sm'
							class='font-semibold tabular-nums'
							tip={words.text('ui.shop.undo.tip')}
							onClick={() => controller.undoBuy(undo().id)}
							data-shop-undo={undo().id}
						>
							{words.text('ui.shop.undo', { item: undo().name, seconds: undo().seconds })}
						</Button>
					)}
				</Show>
				<span class='ms-auto text-[12px] text-muted-foreground'>{words.text('ui.shop.help', { keys: closeKeys() })}</span>
			</footer>
		</section>
	)
}
