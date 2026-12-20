import { For, type JSX, Show } from 'solid-js'
import type { CallingTag } from '#client/client/ui'
import { cn } from '#client/ui/kit/cn'
import { Picture } from './glyphs'

/** Whether a calling's picture is the address of an image, not a glyph's name */
const isImage = (icon: string | undefined): boolean => !!icon && /[/.:]/.test(icon)

/**
 * A hero's callings (`HeroDef.callings`): each its picture in its colour, with as many pips as its strength (1 to 3),
 * strongest first; its name and what it plays as in its tooltip. With `named`, its name beside it too: a tooltip's
 * line. Nothing for a hero with none
 *
 * @beta
 */
export function Callings(props: { callings?: readonly CallingTag[]; size?: number; named?: boolean; class?: string }): JSX.Element {
	const size = () => props.size ?? 14
	return (
		<Show when={props.callings?.length}>
			<span class={cn('inline-flex flex-wrap items-center gap-x-2 gap-y-1', props.class)} data-callings>
				<For each={props.callings}>
					{(calling) => (
						<span
							class='inline-flex items-center gap-1 leading-none'
							style={{ color: calling.color ?? 'var(--vg-accent)' }}
							data-calling={calling.id}
							data-strength={calling.strength}
							data-tip={props.named ? undefined : `${calling.name} ${calling.strength}${calling.description ? `: ${calling.description}` : ''}`}
							aria-label={`${calling.name} ${calling.strength}`}
						>
							<Picture
								src={isImage(calling.icon) ? calling.icon : undefined}
								glyph={isImage(calling.icon) ? undefined : (calling.icon ?? calling.id)}
								name={calling.name}
								size={size()}
								class={cn('shrink-0', !calling.icon && 'text-[11px]')}
							/>
							<Show when={props.named}>
								<span class='text-[12px] font-semibold'>{calling.name}</span>
							</Show>
							{/* its strength: 1 to 3 pips, lit as far as it goes */}
							<span class='inline-flex gap-[2px]' aria-hidden='true'>
								<For each={[1, 2, 3]}>
									{(pip) => (
										<i
											class='block size-[4px] rounded-full bg-current'
											style={{ opacity: pip <= calling.strength ? 1 : 0.25 }}
										/>
									)}
								</For>
							</span>
						</span>
					)}
				</For>
			</span>
		</Show>
	)
}
