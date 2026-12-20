import { type JSX, Show, splitProps } from 'solid-js'
import { cn } from './cn'
import type { ListWindow } from './window'

/**
 * The button after a list drawn a page at a time (`createWindow`): how many are left, and a click shows the next page.
 * The list's own look by `class`; a page more comes by itself too as the end is scrolled to
 *
 * @beta
 */
export function WindowMore<T>(props: { window: ListWindow<T>; class?: string } & JSX.HTMLAttributes<HTMLButtonElement>): JSX.Element {
	const [own, rest] = splitProps(props, ['window', 'class'])
	return (
		<Show when={own.window.left()}>
			<button
				data-tip='The next page of them: they come as the end is scrolled to, too'
				{...rest}
				class={cn('px-2 py-1 text-start text-[12px] text-faint-foreground hover:text-accent', own.class)}
				onClick={() => own.window.more()}
			>
				{own.window.left()} more…
			</button>
		</Show>
	)
}
