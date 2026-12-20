import { ToggleGroup } from '#client/ui/kit/toggleGroup'
import { For, type JSX, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'

/** A chip to pick: the subgroups of a selection, by type @beta */
export interface Chip {
	/** The chip's id, which `onPick` is told when it is picked */
	id: string
	/** The words on the chip */
	label: string
	/** How many: `×5` after the label */
	count?: number
	/** Words in the chip's tooltip */
	tip?: string
}

/**
 * Chips to pick one of, on Ark's ToggleGroup (the keyboard moves between them): the subgroups of what is selected.
 * The one picked has the gold face; picking is the caller's (`onPick`), and so is what is picked (`value`)
 *
 * @beta
 */
export function Chips(props: {
	chips: readonly Chip[]
	value?: string
	onPick?: (id: string) => void
	label?: string
	/** Whether they go onto more lines where they are too many for one: yes when left out; else the row scrolls */
	wrap?: boolean
	class?: string
}): JSX.Element {
	return (
		<ToggleGroup.Root
			class={cn('flex items-center gap-1.5', props.wrap === false ? 'scroll-none flex-nowrap overflow-x-auto' : 'flex-wrap', props.class)}
			value={props.value === undefined ? [] : [props.value]}
			// always one picked: a click on the picked one leaves it so
			deselectable={false}
			onValueChange={(details) => details.value[0] !== undefined && props.onPick?.(details.value[0])}
			aria-label={props.label}
			data-chips
		>
			<For each={props.chips}>
				{(chip) => (
					<ToggleGroup.Item
						value={chip.id}
						class={cn(
							'vg-engraved pointer-events-auto inline-flex h-[22px] flex-none items-center gap-1 border border-black px-2 font-display text-[10px] leading-none font-bold transition-shadow select-none',
							'bg-[linear-gradient(180deg,rgb(255_255_255/0.08),rgb(0_0_0/0.5))] text-muted-foreground shadow-[inset_0_0_0_1px_var(--vg-metal),inset_0_1px_0_rgb(255_255_255/0.2)] hover:text-foreground',
							'data-[state=on]:bg-[linear-gradient(180deg,var(--vg-metal),var(--vg-metal-dark))] data-[state=on]:text-[#fff6dc] data-[state=on]:shadow-[inset_0_0_0_1px_var(--vg-metal-light),inset_0_1px_0_rgb(255_255_255/0.2)]'
						)}
						data-tip={chip.tip}
						data-chip={chip.id}
					>
						{chip.label}
						<Show when={chip.count !== undefined}>
							<span class='font-text text-[10px] font-semibold tabular-nums'>×{chip.count}</span>
						</Show>
					</ToggleGroup.Item>
				)}
			</For>
		</ToggleGroup.Root>
	)
}
