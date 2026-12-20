import { cn } from '@v12-engine/client/kit'

/*
 * What waits (warcraftcn-ui's `Skeleton` and `Spinner`, ported): a block of dark stone with the Hearth's light passing
 * over it where something is coming, and a brass ring turning
 */

/** A place where something is coming */
export function Skeleton(props: { class?: string }) {
	return <div class={cn('wd-skeleton', props.class)} aria-hidden='true' data-look='warden' />
}

/** Something turning while it waits */
export function Spinner(props: { class?: string; label?: string }) {
	return <span class={cn('wd-spinner', props.class)} role='status' aria-label={props.label ?? 'Loading'} data-look='warden' />
}
