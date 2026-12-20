import { type JSX, Show, splitProps } from 'solid-js'
import { Button, cn } from '@v12-engine/client/kit'
import { Icon } from './icons'

/**
 * A tile with an icon and its name under it, for a brush or a tool: what it does is its tooltip, a dot
 * of a colour in its corner for what it paints, lit when it is the one picked
 */
export function IconTile(
	props: Omit<JSX.ButtonHTMLAttributes<HTMLButtonElement>, 'class'> & {
		icon: string
		label: string
		hint?: string
		picked?: boolean
		/** A CSS colour */
		dot?: string
	}
) {
	const [own, rest] = splitProps(props, ['icon', 'label', 'hint', 'picked', 'dot'])
	return (
		<Button
			variant='bare'
			{...rest}
			class={cn(
				'relative flex h-[50px] flex-col items-center justify-center gap-0.5 rounded-panel px-0.5 border transition-[background-color,border-color,color,scale] active:scale-94',
				own.picked
					? 'border-accent-line bg-accent-soft text-accent'
					: 'border-border bg-panel-deep text-foreground hover:border-border-strong hover:bg-panel-raised'
			)}
			tip={own.hint ? `${own.label}: ${own.hint}` : own.label}
			aria-label={own.label}
			aria-pressed={!!own.picked}
		>
			<Icon name={own.icon} size={19} />
			{/* its name under it: a row of bare icons is a row of guesses */}
			<span class='w-full truncate text-center text-[10px] leading-none' data-tile-label>
				{own.label}
			</span>
			<Show when={own.dot}>
				{(color) => (
					<span class='absolute right-1 bottom-1 size-[7px] rounded-full shadow-[0_0_0_1.5px_var(--vg-panel-deep)]' style={{ background: color() }} />
				)}
			</Show>
		</Button>
	)
}
