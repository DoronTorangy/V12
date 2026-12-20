import { createSignal, For, Index, type JSX, onCleanup, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { AbilitySlot, HeroPanelInfo, ItemSlot, SummonSlot } from '#client/client/ui'
import { ResourceChip } from '#client/ui/ResourceChip.tsx'
import { cn } from '#client/ui/kit/cn'
import { AbilityTooltip } from './AbilityTooltip'
import { Bar } from './pieces/Bar'
import { BuffRow } from './pieces/BuffRow'
import { Callings } from './pieces/Callings'
import { Badge, Corners } from './pieces/Buttons'
import { Face } from './Face'
import { Picture } from './pieces/glyphs'
import { frame } from './pieces/looks'
import { Ring } from './pieces/Ring'
import { Slot } from './pieces/Slot'
import { StatGrid } from './pieces/StatGrid'
import { onHudEvent } from './use'
import { Key } from '@solid-primitives/keyed'
import { Button } from '#client/ui/kit/index'
import { formatNumber } from '#client/client/formatNumber'
import { useWords } from '#client/ui/words'

/**
 * Where a panel of the console's middle stands (the hero's, what is selected): over the bottom, in the room between
 * the minimap and the card, no wider than 800 and centred in it where it is wider (in the corners)
 */
export const MIDDLE = 'absolute bottom-3 start-(--vg-hud-middle-start) end-(--vg-hud-middle-end) mx-auto max-w-[800px]'

const tipTitle = 'block font-display text-[16px] leading-[normal] font-bold text-accent'
const tipNote = 'block text-[13px] text-muted-foreground'

/** Milliseconds an ability's key glows once it comes off its cooldown */
const READY_MS = 700

/**
 * The panel of a hero selected alone (the part `heroPanel`), as a hero arena game lays it out, in a frame of the
 * console's: its stats in a well on the left with its buffs over the frame, its face in a ring of the metal with its
 * experience around it and its level on its foot, standing out of the frame's top, its name and type under it; what
 * it can do with how far each is learned, over its health and mana; what it carries in a well on the right. The card
 * stands beside it (the part `card`, shown only `when` the game says). It fills the room between the minimap and the
 * card (`HudConsole`), no wider than a console's
 */
export function HeroPanel(props: { client: HudClient; hero: HeroPanelInfo }): JSX.Element {
	const hero = () => props.hero
	// an ability that came off cooldown glows a moment (the HUD's own event, as a game's would use it)
	const [ready, setReady] = createSignal<ReadonlySet<string>>(new Set())
	const words = useWords()
	onHudEvent(props.client, 'abilityReady', ({ ability }) => {
		setReady((now) => new Set([...now, ability]))
		setTimeout(() => setReady((now) => new Set([...now].filter((id) => id !== ability))), READY_MS)
	})
	return (
		<section
			class={frame({ class: `${MIDDLE} flex h-[140px] animate-hud-in items-stretch gap-2 p-[10px]` })}
			aria-label={words.text('ui.heroes.hero', { name: hero().name, level: hero().level })}
			data-hero-panel
		>
			<Corners />
			{/* its buffs over the frame's left */}
			<Show when={hero().buffs.length}>
				<BuffRow buffs={hero().buffs} class='absolute start-0 bottom-[calc(100%+12px)] max-w-[300px]' />
			</Show>

			{/* what it brought into the world that is still there, with the time it has left */}
			<Show when={hero().summons?.length}>
				<Summons client={props.client} summons={hero().summons!} />
			</Show>

			{/* what it is capable of */}
			<div class='vg-well grid w-[130px] flex-none content-center px-2.5 py-2' data-hero-stats>
				<StatGrid rows={hero().stats} class='w-full' />
			</div>

			{/* its face (its picture, or itself live) in the ring of its experience, its level on it, its name and type under it */}
			<div class='relative w-[123px] flex-none'>
				<Ring
					value={hero().xp}
					size={117}
					class='absolute start-[3px] -top-[47px]'
					name={words.text('ui.hero.experience')}
					badge={
						<Badge size='lg' tip={words.text('ui.hero.level', { level: hero().level })}>
							{hero().level}
						</Badge>
					}
				>
					<span class='grid size-[91px] place-content-center overflow-hidden rounded-full text-metal-light'>
						<Face
							client={props.client}
							unit={hero().id}
							type={hero().typeId}
							size={91}
							picture={() => (
								<Picture
									src={hero().portrait}
									glyph={hero().typeId}
									name={hero().name}
									size={46}
									class={hero().portrait ? undefined : 'text-[38px]'}
								/>
							)}
						/>
					</span>
				</Ring>
				<div class='absolute inset-x-0 bottom-0 grid justify-items-center leading-tight'>
					<span class='vg-engraved max-w-[123px] truncate font-display text-[13px] font-black text-metal-light'>{hero().name}</span>
					<Show when={hero().typeName !== hero().name}>
						<span class='text-[10px] tracking-[0.08em] text-muted-foreground uppercase [text-shadow:0_1px_2px_#000]'>{hero().typeName}</span>
					</Show>
					{/* what it is good at, each with its strength */}
					<Callings callings={hero().callings} size={10} class='justify-center' />
					{/* in a form: what it is as itself */}
					<Show when={hero().form}>
						{(form) => (
							<span class='text-[10px] tracking-[0.06em] text-key-letter uppercase' data-form={form().from} title={form().fromName}>
								{words.text('ui.hero.form', { name: form().fromName })}
							</span>
						)}
					</Show>
				</div>
			</div>

			{/* what it can do, and its health and mana */}
			<div class='flex min-w-0 flex-1 flex-col justify-between'>
				<div class='flex items-start gap-1' data-hero-abilities>
					<Key each={hero().innate} by={(slot) => slot.id}>
						{(slot) => <Ability client={props.client} slot={slot()} size='sm' ready={ready().has(slot().id)} />}
					</Key>
					<Key each={hero().abilities} by={(slot) => slot.id}>
						{(slot) => <Ability client={props.client} slot={slot()} size='lg' ready={ready().has(slot().id)} />}
					</Key>
					<Show when={hero().spells.length}>
						<span class='vg-metal-fill mx-0.5 w-[3px] flex-none self-stretch shadow-[0_0_0_1px_#000]' aria-hidden='true' />
						<Key each={hero().spells} by={(slot) => slot.id}>
							{(slot) => <Ability client={props.client} slot={slot()} size='sm' ready={ready().has(slot().id)} />}
						</Key>
					</Show>
				</div>
				<div class='grid gap-[3px]'>
					<Bar
						value={hero().health}
						max={hero().maxHealth}
						extra={hero().shield ? { value: hero().shield } : undefined}
						tone='health-auto'
						size='lg'
						ticks={100}
						name={words.text('ui.health')}
						label={`${formatNumber(hero().health)} / ${formatNumber(hero().maxHealth)}`}
						trailing={hero().regen.healthRegen ? `+${hero().regen.healthRegen!.value}` : undefined}
					/>
					<Show when={hero().maxMana}>
						<Bar
							value={hero().mana}
							max={hero().maxMana}
							tone='mana'
							size='md'
							name={words.text('ui.mana')}
							label={`${hero().mana} / ${hero().maxMana}`}
							trailing={hero().regen.manaRegen ? `+${hero().regen.manaRegen!.value}` : undefined}
						/>
					</Show>
					<Index each={hero().pools ?? []}>
						{(pool) => (
							<Bar
								value={pool().value}
								max={pool().max}
								tone={pool().color ?? 'accent'}
								size='md'
								name={pool().name}
								label={`${pool().name} ${pool().value} / ${pool().max}`}
							/>
						)}
					</Index>
					<Show when={hero().meter}>{(meter) => <Meter {...meter()} />}</Show>
				</div>
			</div>

			{/* what it carries, and the gold to shop with */}
			<Inventory client={props.client} hero={hero()} />
		</section>
	)
}

/** The hero's summons: a small icon each with its time left as a sweep over it; a click selects it */
function Summons(props: { client: HudClient; summons: SummonSlot[] }) {
	const { controller } = props.client
	return (
		// over the frame's right: its buffs are over its left
		<div class='pointer-events-none absolute end-0 bottom-[calc(100%+12px)] flex flex-wrap gap-1' data-summons>
			<Key each={props.summons} by={(summon) => summon.id}>
				{(summon) => (
					<Slot
						name={summon().name}
						icon={summon().icon}
						glyph={summon().typeId}
						cooldown={summon().left}
						seconds={summon().seconds || undefined}
						size='xs'
						tip={summon().name}
						onPress={() => controller.select([summon().id])}
					/>
				)}
			</Key>
		</div>
	)
}

/** One thing the hero can do: a slot with its key, mana, cooldown, how far it is learned, and its tooltip */
function Ability(props: { client: HudClient; slot: AbilitySlot; size: 'lg' | 'sm' | 'xs'; ready?: boolean }) {
	const slot = () => props.slot
	const { controller } = props.client
	/** The ground around the hero shows what the ability covers while the pointer is over it */
	const point = (over: boolean) => {
		if (over) controller.hover(slot().id)
		else if (controller.hovered === slot().id) controller.hover(undefined)
	}
	// gone (another selected): the ground stops showing it. No signal is written here
	onCleanup(() => point(false))
	const words = useWords()
	return (
		<Slot
			name={slot().name}
			icon={slot().icon}
			glyph={slot().id}
			hotkey={slot().key || undefined}
			corner={slot().charges !== undefined ? { value: slot().charges! } : slot().mana ? { value: slot().mana!, tone: 'mana' } : undefined}
			cooldown={slot().cooldown}
			seconds={slot().seconds}
			level={slot().level}
			maxLevel={slot().maxLevel}
			unlearned={slot().level < 1}
			disabled={slot().disabled}
			passive={slot().passive}
			active={slot().aiming}
			charged={slot().charged}
			learnable={slot().learnable}
			size={props.size}
			class={cn(props.ready && '[&>button]:shadow-[0_0_12px_3px_color-mix(in_srgb,var(--vg-key-letter)_70%,transparent)]')}
			tip={() => (
				<AbilityTooltip
					client={props.client}
					caster={slot().caster}
					id={slot().id}
					level={slot().level}
					extra={{
						icon: slot().icon,
						hotkey: slot().key || undefined,
						maxLevel: slot().maxLevel,
						notes: slot().learnable
							? [slot().learnKey ? words.text('ui.hero.learnable.key', { key: slot().learnKey! }) : words.text('ui.hero.learnable')]
							: []
					}}
				/>
			)}
			onPress={(event) => controller.press(`ability:${slot().id}`, event.shiftKey)}
			onLearn={() => controller.learn(slot().id)}
			onHover={point}
		/>
	)
}

/** What the hero carries, six slots on the keys 1 to 6 in a well, and the gold it shops with */
function Inventory(props: { client: HudClient; hero: HeroPanelInfo }) {
	const { controller } = props.client
	const shopKey = () => props.client.keys.key('hero.shop')
	const words = useWords()
	return (
		<div class='vg-well flex w-[142px] flex-none flex-col gap-1 px-[7px] pt-[5px] pb-[7px]' data-inventory>
			<div class='flex items-center justify-between gap-1'>
				<span class='vg-engraved truncate font-display text-[9px] font-black tracking-[0.1em] text-metal-light uppercase'>
					{words.text('ui.hero.inventory')}
				</span>
				<Button
					variant='bare'
					class={cn(
						'pointer-events-auto flex flex-none items-center gap-0.5 text-[10px] leading-none font-bold tabular-nums [&_*]:size-[11px]',
						props.hero.shop ? 'text-gold hover:brightness-125' : 'text-muted-foreground'
					)}
					tip={
						props.hero.shop
							? words.text('ui.hero.shop')
							: shopKey()
								? words.text('ui.hero.noShop.key', { key: shopKey() })
								: words.text('ui.hero.noShop')
					}
					data-tip-key={(props.hero.shop && shopKey()) || undefined}
					onClick={() => controller.toggleShop()}
				>
					<ResourceChip chip={props.hero.money.chip} />
					{props.hero.money.text ?? props.hero.money.amount}
				</Button>
			</div>
			<div class='grid grid-cols-3 gap-1'>
				<Index each={props.hero.items}>
					{(slot, index) => (
						<Show
							when={slot()}
							fallback={
								<span class='vg-hollow relative block size-[38px]'>
									<span class='absolute top-[2px] start-[3px] text-[9px] leading-none font-bold text-muted-foreground'>{index + 1}</span>
								</span>
							}
						>
							{(item) => <Item client={props.client} item={item()} index={index} />}
						</Show>
					)}
				</Index>
			</div>
		</div>
	)
}

/** A thing the hero carries: a click uses it, a right-click drops it or hands it over */
function Item(props: { client: HudClient; item: ItemSlot; index: number }) {
	const { controller } = props.client
	const words = useWords()
	return (
		<Slot
			name={props.item.name}
			icon={props.item.icon}
			glyph={props.item.item}
			hotkey={String(props.index + 1)}
			corner={props.item.charges > 0 ? { value: props.item.charges } : undefined}
			cooldown={props.item.cooldown}
			seconds={props.item.seconds}
			size='sm'
			tip={() => (
				<>
					<strong class={tipTitle}>{props.item.name}</strong>
					{props.item.description}
					<span class={tipNote}>{words.text(props.item.usable ? 'ui.hero.item.use' : 'ui.hero.item.drop')}</span>
				</>
			)}
			onPress={(event) => controller.useItem(props.item.id, event.shiftKey)}
			onAlt={() => controller.startDrop(props.item.id)}
		/>
	)
}

/** Points the hero has of something it counts, like charges, out of as many as it can have: lit up when full */
function Meter(props: { value: number; max: number; name: string }) {
	const full = () => props.value >= props.max
	const words = useWords()
	return (
		<div class='flex h-[7px] gap-[3px]' data-tip={words.text('ui.hero.meter', { name: words.text(props.name), value: props.value, max: props.max })}>
			<For each={Array.from({ length: props.max }, (_, i) => i)}>
				{(i) => (
					<span
						class={cn(
							'flex-1 rounded-full border border-shade/70',
							i < props.value ? (full() ? 'bg-accent shadow-[0_0_6px_var(--vg-accent)]' : 'bg-accent-dim') : 'bg-panel-raised/40'
						)}
					/>
				)}
			</For>
		</div>
	)
}
