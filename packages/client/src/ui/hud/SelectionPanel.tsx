import { createMemo, Index, type JSX, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { HeroDetails, SelectionItem } from '#client/client/ui'
import { cn } from '#client/ui/kit/cn'
import { Key } from '@solid-primitives/keyed'
import { Bar } from './pieces/Bar'
import { BuffRow } from './pieces/BuffRow'
import { Badge, Corners } from './pieces/Buttons'
import { Chips } from './pieces/Chips'
import { Face } from './Face'
import { Picture } from './pieces/glyphs'
import { frame } from './pieces/looks'
import { Ring } from './pieces/Ring'
import { Slot } from './pieces/Slot'
import { StatGrid } from './pieces/StatGrid'
import { TipCard } from './pieces/TipCard'
import { UnitTile } from './pieces/UnitTile'
import { useHud } from './use'
import { formatNumber } from '#client/client/formatNumber'
import { useWords } from '#client/ui/words'

/** The panel's frame: on the bottom, as wide as the room between the minimap and the card (`HudConsole`), up to a console's */
const panel = 'mb-3 w-full max-w-[800px] mx-auto animate-hud-in'

/**
 * What is selected (the part `selection`), when it is not a hero alone: several in the group panel (how many, a chip
 * for each type that picks the one the card is about, and a tile for each), one alone in its sheet
 *
 * @beta
 */
export function SelectionPanel(props: { client: HudClient }): JSX.Element {
	const selection = () => props.client.ui.selection()
	return (
		<Show when={selection().length > 1} fallback={<Show when={selection()[0]}>{(item) => <UnitSheet client={props.client} item={item()} />}</Show>}>
			<GroupPanel client={props.client} />
		</Show>
	)
}

/** Whether two of a unit's items are the same tile */
const sameTile = (a: SelectionItem, b: SelectionItem): boolean =>
	a.id === b.id &&
	a.health === b.health &&
	a.maxHealth === b.maxHealth &&
	a.active === b.active &&
	a.typeId === b.typeId &&
	a.name === b.name &&
	a.icon === b.icon &&
	a.color === b.color &&
	a.hero?.level === b.hero?.level

/**
 * Several selected: "12 SELECTED", the subgroups as chips (a pick makes the card about that type; Tab goes to the next),
 * and a tile each: a click selects it alone, Shift and a click takes it out, Ctrl and a click keeps its type only,
 * a right-click makes the card about its type
 */
export function GroupPanel(props: { client: HudClient }): JSX.Element {
	const hud = useHud(props.client)
	const { controller } = props.client
	const words = useWords()
	const ids = () => hud.selection().map((item) => item.id)
	const press = (item: SelectionItem, event: MouseEvent) => {
		if (event.shiftKey) controller.select(ids().filter((id) => id !== item.id))
		else if (event.ctrlKey || event.metaKey) controller.select(hud.selection().flatMap((each) => (each.typeId === item.typeId ? [each.id] : [])))
		else controller.select([item.id])
	}
	const tab = () => props.client.keys.key('selection.next') || 'Tab'
	// the group's focus: the first of the subgroup the card is about (Tab), whose face the panel shows where faces are live
	const focus = () => hud.selection().find((item) => item.active) ?? hud.selection()[0]
	return (
		<section
			class={frame({ class: `${panel} flex h-[185px] items-stretch gap-3 px-3 py-2.5` })}
			aria-label={words.text('ui.selection.label')}
			data-group-panel
		>
			<Corners />
			{/* the face of the group's focus */}
			<Show when={focus()}>
				{(item) => (
					<div class='flex flex-none items-center' data-group-face={item().id}>
						<Portrait client={props.client} item={item()} size={128} />
					</div>
				)}
			</Show>
			<div class='flex min-w-0 flex-1 flex-col gap-[7px]'>
				<header class='flex h-[23px] flex-none items-center gap-1.5'>
					<h2 class='vg-engraved me-1.5 font-display text-[13px] leading-none font-black whitespace-nowrap text-metal-light uppercase'>
						{words.text('ui.selection.count', { count: hud.selection().length })}
					</h2>
					<Chips
						class='min-w-0'
						wrap={false}
						chips={hud.subgroups().map((group) => ({
							id: group.id,
							label: group.name,
							count: group.count,
							tip: words.text('ui.selection.subgroup', { name: group.name, key: tab() })
						}))}
						value={hud.activeSubgroup()?.id}
						onPick={(type) => hud.pickSubgroup(type)}
						label={words.text('ui.selection.subgroups')}
					/>
					<span class='ms-auto ps-2 text-[10px] whitespace-nowrap text-muted-foreground [text-shadow:0_1px_2px_#000]'>
						{words.text('ui.selection.help', { key: tab() })}
					</span>
				</header>
				<div class='vg-well scroll-thin grid min-h-0 flex-1 auto-rows-[38px] grid-cols-7 content-start gap-1 overflow-y-auto p-[5px]' data-tiles>
					<Key each={hud.selection()} by={(item) => item.id}>
						{(item, index) => {
							// (only what changed of what a tile shows is drawn: most of a large group is as it was)
							const tile = createMemo(item, undefined, { equals: sameTile })
							return (
								<UnitTile
									name={tile().name}
									icon={tile().icon}
									glyph={tile().typeId}
									health={tile().health}
									maxHealth={tile().maxHealth}
									level={tile().hero?.level}
									active={tile().active}
									tint={`color-mix(in srgb, ${tile().color} 40%, #1a1712)`}
									class='animate-pop-in'
									tip={words.text('ui.selection.tile', { name: tile().name })}
									onPress={(event) => press(tile(), event)}
									onAlt={() => controller.activateSubgroup(tile().id)}
									// one after the other as the selection comes in
									style={{ 'animation-delay': `calc(${Math.min(index(), 24) * 18}ms * var(--vg-motion))` }}
								/>
							)
						}}
					</Key>
				</div>
			</div>
		</section>
	)
}

/** The face of one that is selected (its picture, or itself live: `Face`), in a square of the metal; what is put in it lies over its corner */
function Portrait(props: { client: HudClient; item: SelectionItem; size: number; children?: JSX.Element }): JSX.Element {
	const item = () => props.item
	return (
		<div class='vg-metal-fill relative p-[3px] shadow-[0_0_0_1px_#000,0_4px_9px_rgb(0_0_0/0.8)]'>
			<span
				class='grid place-content-center overflow-hidden border-2 border-black text-metal-light'
				style={{
					width: `${props.size}px`,
					height: `${props.size}px`,
					background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${item().color} 30%, #06080b), #06080b 75%)`
				}}
			>
				<Face
					client={props.client}
					unit={item().id}
					type={item().typeId}
					size={props.size - 4}
					pictured={!!item().icon}
					picture={() => (
						<Picture
							src={item().icon}
							glyph={item().typeId}
							name={item().name}
							size={Math.round(props.size * 0.44)}
							class={item().icon ? undefined : 'text-[48px]'}
						/>
					)}
				/>
			</span>
			{props.children}
		</div>
	)
}

/** A hero's level, large, in the ring of its experience where that is known (the player's own) */
function Level(props: { hero: HeroDetails }): JSX.Element {
	const words = useWords()
	const level = () => words.text('ui.selection.level', { level: props.hero.level })
	return (
		<Show
			when={props.hero.xp}
			fallback={
				<Badge size='lg' class='absolute -right-2.5 -bottom-2' tip={level()}>
					{props.hero.level}
				</Badge>
			}
		>
			{(xp) => (
				<span
					class='pointer-events-auto absolute -right-3 -bottom-2'
					data-level
					data-tip={`${level()} · ${words.text('ui.bar.xp', { have: xp().have, need: xp().need })}`}
				>
					<Ring value={xp().progress} size={52} thickness={5} name={words.text('ui.bar.experience')}>
						<b class='vg-engraved font-display text-[20px] leading-none font-black text-metal-light tabular-nums'>{props.hero.level}</b>
					</Ring>
				</span>
			)}
		</Show>
	)
}

/**
 * One unit or building alone, not a hero of the player's: its face, large, with a hero's level in the ring of its experience, its name with what it is
 * doing, its health, mana and how far it is built, its stats by their icons, what it carries or trains; what is on it in a row over the frame
 */
export function UnitSheet(props: { client: HudClient; item: SelectionItem }): JSX.Element {
	const item = () => props.item
	const { controller } = props.client
	const words = useWords()
	return (
		<section
			class={frame({ class: cn(panel, 'flex max-h-[226px] min-h-[172px] items-stretch gap-[15px] px-[13px] py-3') })}
			aria-label={item().name}
			data-unit-sheet
		>
			<Corners />
			{/* what is on it: over the frame, a word on each as it is pointed at */}
			<Show when={item().buffs?.length}>
				<BuffRow buffs={item().buffs!} class='absolute start-0 bottom-[calc(100%+10px)] max-w-full flex-nowrap' />
			</Show>

			<div class='flex flex-none items-center'>
				<Portrait client={props.client} item={item()} size={142}>
					<Show when={item().hero}>{(hero) => <Level hero={hero()} />}</Show>
				</Portrait>
			</div>

			{/* its name and what it is doing, its bars, its stats */}
			<div class='flex min-w-0 flex-1 flex-col gap-[7px]'>
				<div class='flex min-w-0 items-baseline gap-2.5'>
					<h2 class='vg-engraved truncate font-display text-[22px] leading-none font-black text-metal-light [text-shadow:0_2px_0_#000,0_0_7px_#000]'>
						{item().name}
					</h2>
					<p class='truncate text-[11px] tracking-[0.06em] text-muted-foreground uppercase [text-shadow:0_1px_2px_#000]'>
						{item().own ? item().activity || words.text('ui.selection.ready') : [item().ownerName, item().activity].filter(Boolean).join(', ')}
					</p>
				</div>
				<Show when={item().resource} fallback={<Bars item={item()} />}>
					{(resource) => (
						<p class='text-[14px] [text-shadow:0_1px_2px_#000]'>
							<b class='text-[17px] tabular-nums'>{formatNumber(resource().amount)}</b>{' '}
							{words.text('ui.selection.resourceLeft', { resource: resource().name.toLocaleLowerCase(words.language()) || resource().kind })}
						</p>
					)}
				</Show>
				<Show when={item().stats.length || item().carrying || item().carries?.length}>
					<div class='vg-well scroll-thin grid min-h-0 flex-1 gap-1.5 overflow-x-hidden overflow-y-auto px-3 py-2 [align-content:safe_center]'>
						<StatGrid
							rows={[
								...item().stats,
								...(item().carrying
									? [
											{
												id: 'carrying',
												glyph: item().carryingKind,
												label: words.text('ui.selection.carrying'),
												value: `${item().carrying} ${item().carryingName ?? item().carryingKind ?? ''}`.trim()
											}
										]
									: [])
							]}
							columns={item().stats.length > 6 ? 4 : 3}
							icons
						/>
						<Show when={item().carries?.length}>
							<p class='truncate text-[10px] text-muted-foreground'>{words.text('ui.selection.carries', { items: item().carries!.join(', ') })}</p>
						</Show>
					</div>
				</Show>
			</div>

			{/* what it trains, else what it carries: a place for each thing it could */}
			<Show when={item().queue?.length || item().inventory}>
				<div class='vg-well flex w-[167px] flex-none flex-col justify-center gap-[5px] px-2 py-[7px]'>
					<span class={heading}>
						{item().queue?.length ? (item().queueTitle ?? words.text('ui.selection.training')) : words.text('ui.selection.inventory')}
					</span>
					<Show when={item().queue?.length} fallback={<Bag client={props.client} item={item()} />}>
						<ol class='grid grid-cols-3 gap-1'>
							<Index each={item().queue}>
								{(entry, index) => (
									<li class='grid gap-[3px]'>
										<Slot
											name={entry().name}
											glyph={entry().id}
											size={item().queue!.length > 6 ? 'sm' : 'lg'}
											tip={words.text('ui.selection.cancel', { name: entry().name })}
											class={cn(index === 0 && '[&>button]:border-metal-light')}
											onPress={() => controller.cancelTraining(item().id, index)}
										/>
										<Show when={index === 0}>
											<Bar value={entry().progress} tone='progress' size='xs' name={words.text('ui.selection.trained')} />
										</Show>
									</li>
								)}
							</Index>
						</ol>
					</Show>
				</div>
			</Show>
		</section>
	)
}

/** What one carries: a slot for each place it has, the empty ones with the number of their key */
function Bag(props: { client: HudClient; item: SelectionItem }): JSX.Element {
	const { controller } = props.client
	const words = useWords()
	return (
		<div class='grid grid-cols-3 gap-1' data-inventory>
			<Index each={props.item.inventory}>
				{(slot, index) => (
					<Show
						when={slot()}
						fallback={
							<span class='vg-hollow grid size-[47px] place-content-center text-[12px] text-faint-foreground tabular-nums' data-slot-empty>
								{index + 1}
							</span>
						}
					>
						{(carried) => (
							<Slot
								name={carried().name}
								icon={carried().icon}
								glyph={carried().item}
								hotkey={String(index + 1)}
								corner={carried().charges > 0 ? { value: carried().charges } : undefined}
								cooldown={carried().cooldown}
								size='lg'
								tip={() => (
									<TipCard
										name={carried().name}
										icon={carried().icon}
										notes={[words.text(carried().usable ? 'ui.hero.item.use' : 'ui.hero.item.drop')]}
									>
										{carried().description}
									</TipCard>
								)}
								onPress={(event) => controller.useItem(carried().id, event.shiftKey)}
								onAlt={() => controller.startDrop(carried().id)}
							/>
						)}
					</Show>
				)}
			</Index>
		</div>
	)
}

/** The heading of a well of the sheet: what it carries, what it trains */
const heading = 'vg-engraved font-display text-[9px] font-black tracking-[0.1em] text-metal-light uppercase'

/** The bars of one unit: health with its shield, the largest, mana, how far it is built, how long it lasts */
function Bars(props: { item: SelectionItem }) {
	const item = () => props.item
	const words = useWords()
	return (
		<div class='grid gap-1'>
			<Bar
				value={item().health}
				max={item().maxHealth}
				extra={item().shield ? { value: item().shield! } : undefined}
				tone='health-auto'
				size='xl'
				name={words.text('ui.bar.health')}
				label={`${formatNumber(item().health)} / ${formatNumber(item().maxHealth)}`}
			/>
			<Show when={item().maxMana}>
				<Bar
					value={item().mana ?? 0}
					max={item().maxMana!}
					tone='mana'
					size='lg'
					name={words.text('ui.bar.mana')}
					label={`${item().mana} / ${item().maxMana}`}
				/>
			</Show>
			<Index each={item().pools ?? []}>
				{(pool) => (
					<Bar
						value={pool().value}
						max={pool().max}
						tone={pool().color ?? 'accent'}
						size='lg'
						name={pool().name}
						label={`${pool().name} ${pool().value} / ${pool().max}`}
					/>
				)}
			</Index>
			<Show when={item().construction !== undefined}>
				<Bar
					value={item().construction ?? 0}
					tone='progress'
					size='lg'
					name={words.text('ui.bar.built')}
					label={`${Math.floor((item().construction ?? 0) * 100)}%`}
				/>
			</Show>
			<Show when={item().lifetime}>
				{(lifetime) => (
					<Bar
						value={lifetime().left}
						max={lifetime().total || 1}
						tone='progress'
						size='lg'
						name={words.text('ui.bar.lasts')}
						label={words.text('ui.bar.secondsLeft', { seconds: Math.ceil(lifetime().left) })}
					/>
				)}
			</Show>
		</div>
	)
}
