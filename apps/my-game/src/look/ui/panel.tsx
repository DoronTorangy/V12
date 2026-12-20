import { Show, splitProps, type JSX } from 'solid-js'
import { cn } from '@v12-engine/client/kit'
import { frameClass } from './frame'

/*
 * A panel of the look (warcraftcn-ui's `Card`, ported): oiled leather in a stone border with a brass line and brass
 * plates on its corners; or dark stone (`stone`), for the HUD's bands; or parchment (`parchment`), for words. A title
 * in the display face over its body when it is given one
 */

/** @see Panel */
export interface PanelProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'title'> {
	/** What it is made of: leather when left out */
	of?: 'leather' | 'stone' | 'parchment'
	/** Its title, over what is in it */
	title?: JSX.Element
}

/** A panel of the look */
export function Panel(props: PanelProps) {
	const [own, rest] = splitProps(props, ['of', 'title', 'class', 'children'])
	const kind = () => (own.of === 'stone' ? 'stone' : own.of === 'parchment' ? 'parchment' : 'panel')
	return (
		<div {...rest} data-panel={own.of ?? 'leather'} class={cn('wd flex flex-col gap-3', frameClass(kind()), own.class)}>
			<Show when={own.title}>
				<div class={cn('wd-display text-[20px] leading-tight', own.of === 'parchment' ? 'text-[#3a2a18]' : 'text-accent')}>{own.title}</div>
			</Show>
			{own.children}
		</div>
	)
}
