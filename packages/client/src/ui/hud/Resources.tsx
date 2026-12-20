import { Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { ObservedPlayer, ResourceAmount } from '#client/client/ui'
import { ResourceChip } from '#client/ui/ResourceChip.tsx'
import { loaf } from './format'
import { cn } from '#client/ui/kit/cn'
import { Key } from '@solid-primitives/keyed'
import { Glyph, glyphOf } from './pieces/glyphs'
import { formatNumber } from '#client/client/formatNumber'
import { useWords } from '#client/ui/words'

/** What the upkeep's plate is coloured, by its tier: none, low, high */
const UPKEEP = [
	'text-success shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--vg-success)_55%,#000)]',
	'text-key-letter shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--vg-key-letter)_45%,#000)]',
	'text-danger shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--vg-danger)_55%,#000)]'
]

/** The colours of the numbers of the resources everyone knows: gold's warm, lumber's green; any other the words' */
const NUMBER: Record<string, string> = { gold: 'text-[#ffe9a8]', lumber: 'text-[#d6f0c4]', wood: 'text-[#d6f0c4]' }

/** The colours of the pictures of the resources everyone knows; any other is the accent's */
const TINT: Record<string, string> = {
	gold: 'text-gold',
	lumber: 'text-health-high',
	wood: 'text-health-high',
	food: 'text-food',
	gems: 'text-tone-magic'
}

/** A resource's picture: the game's chip where its look gives one (`ResourceLook.chip`), else its glyph, else its chip's default */
function Picture(props: { amount: ResourceAmount }) {
	return (
		<Show when={!props.amount.chip && glyphOf(props.amount.id)} fallback={<ResourceChip chip={props.amount.chip} />}>
			<span class={TINT[props.amount.id] ?? 'text-accent'}>
				<Glyph name={props.amount.id} size={18} />
			</span>
		</Show>
	)
}

/**
 * What the player has, in the top bar: their resources, supply and upkeep. Every player's for who only watches
 *
 * @beta
 */
export function Resources(props: { client: HudClient }) {
	const resources = () => props.client.ui.resources()
	// who only watches sees everyone's, a line each, under the bar
	return (
		<Show when={resources().players} fallback={<Own client={props.client} />}>
			{(players) => <Everyone players={players()} supply={resources().supply} />}
		</Show>
	)
}

/** Every player's resources and supply, for who only watches: a line each, in their colour, hanging under the bar */
function Everyone(props: { players: ObservedPlayer[]; supply: boolean }) {
	const words = useWords()
	return (
		<div class='panel absolute top-[calc(100%+6px)] end-0 grid gap-1 px-[14px] pt-[6px] pb-[7px] text-[15px] leading-[normal] font-semibold tabular-nums'>
			<Key each={props.players} by={(player) => player.id}>
				{(player) => (
					<div class={cn('flex items-center gap-[18px]', { 'opacity-50 line-through': player().defeated })}>
						<span class='flex min-w-24 items-center gap-2 truncate font-display' style={{ color: player().color }}>
							<i class='inline-block size-2.5 shrink-0 rounded-full' style={{ background: player().color }} />
							{player().name}
						</span>
						<Key each={player().amounts} by={(resource) => resource.id}>
							{(resource) => (
								<span class='flex items-center gap-1.5' data-tip={resource().name}>
									<Picture amount={resource()} />
									{resource().text ?? formatNumber(resource().amount)}
								</span>
							)}
						</Key>
						<Show when={props.supply}>
							<span
								class={cn('flex items-center gap-1.5', { 'text-danger': player().supplyUsed >= player().supplyCap })}
								data-tip={words.text('ui.resources.food')}
							>
								<i class={loaf} />
								{player().supplyUsed} / {player().supplyCap}
							</span>
						</Show>
					</div>
				)}
			</Key>
		</div>
	)
}

/** What the player has: their resources, supply and upkeep. Nothing at all for a game that has none of them */
function Own(props: { client: HudClient }) {
	const resources = () => props.client.ui.resources()
	const words = useWords()
	const capped = () => resources().supplyUsed >= resources().supplyCap
	const any = () => resources().amounts.length > 0 || resources().supply || resources().supplies.length > 0 || resources().upkept.length > 0
	return (
		<Show when={any()}>
			<div
				class='vg-engraved flex items-center gap-[15px] text-[16px] leading-none font-bold whitespace-nowrap tabular-nums @max-[1500px]:gap-3'
				data-resources
			>
				<Key each={resources().amounts} by={(resource) => resource.id}>
					{(resource) => (
						<span class={cn('flex items-center gap-[5px]', NUMBER[resource().id])} data-tip={resource().name} data-resource={resource().id}>
							<Picture amount={resource()} />
							{resource().text ?? formatNumber(resource().amount)}
						</span>
					)}
				</Key>
				{/* what the game does not have is not shown: food without supply, upkeep without its tiers */}
				<Show when={resources().supply}>
					<span
						class={cn('flex items-center gap-[5px]', { 'text-danger': capped() })}
						data-tip={words.text('ui.resources.supply')}
						data-resource='supply'
					>
						<span class={capped() ? 'text-danger' : 'text-foreground'}>
							<Glyph name='supply' size={18} />
						</span>
						<span>
							{resources().supplyUsed}
							<span class='font-medium text-muted-foreground'> / {resources().supplyCap}</span>
						</span>
					</span>
				</Show>
				{/* the game's other pools, each by its name (the game's own words) */}
				<Key each={resources().supplies} by={(pool) => pool.id}>
					{(pool) => (
						<span
							class={cn('flex items-center gap-2', { 'text-danger': pool().used >= pool().cap })}
							data-tip={words.text('ui.resources.pool', { name: words.text(pool().name) })}
							data-pool={pool().id}
						>
							<span class='text-[13px] font-medium text-muted-foreground'>{words.text(pool().name)}</span>
							{pool().used} / {pool().cap}
						</span>
					)}
				</Key>
				<Show when={resources().upkept.length}>
					<span
						class={cn(
							'border border-black bg-black/50 px-[7px] py-[3px] font-display text-[10px] leading-none font-bold whitespace-nowrap normal-nums',
							UPKEEP[Math.min(resources().upkeep.tier, 2)]
						)}
						data-tip={words.text('ui.resources.upkeep', {
							percent: Math.round(resources().upkeep.income * 100),
							resources: new Intl.ListFormat(words.language(), { type: 'conjunction' }).format(resources().upkept).toLocaleLowerCase(words.language())
						})}
						data-upkeep
					>
						{resources().upkeep.name && words.text(resources().upkeep.name)}
					</span>
				</Show>
			</div>
		</Show>
	)
}
