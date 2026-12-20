import { splitProps, type JSX } from 'solid-js'
import { Button as KitButton, cn } from '@v12-engine/client/kit'

/*
 * A button of the look (warcraftcn-ui's `Button`, ported: `standard` and `framed`): a dark stone face in a brass rim,
 * or set in a block of carved stone; the rim lights as the pointer is over it, the face sinks as it is pressed. The
 * kit's `Button` underneath (`variant: 'bare'`), so it is a button as every other of the client's is: its tooltip, its key
 */

/** @see Button */
export type WardenButtonProps = Parameters<typeof KitButton>[0] & {
	/** In a block of carved stone, as the big buttons of a menu: plain when left out */
	framed?: boolean
	/** Its size: `md` when left out; `lg` for a menu's */
	size?: 'sm' | 'md' | 'lg'
}

const SIZES = { sm: 'min-h-8 px-3 text-[13px]', md: 'min-h-10 px-5 text-[15px]', lg: 'min-h-14 px-8 text-[19px]' }

/** A button of the look */
export function Button(props: WardenButtonProps) {
	const [own, rest] = splitProps(props, ['framed', 'size', 'class', 'variant'])
	return (
		<KitButton
			{...rest}
			variant='bare'
			size='unsized'
			data-look='warden'
			class={cn('wd-button', own.framed ? 'wd-frame-button-framed wd-button-framed' : 'wd-frame-button', SIZES[own.size ?? 'md'], own.class)}
		/>
	)
}

/** A square button of the look for an icon: a card's, a bar's */
export function IconButton(props: WardenButtonProps & { label: string; children: JSX.Element }) {
	const [own, rest] = splitProps(props, ['label', 'class'])
	return <Button {...rest} aria-label={own.label} tip={rest.tip ?? own.label} class={cn('aspect-square px-0', own.class)} />
}
