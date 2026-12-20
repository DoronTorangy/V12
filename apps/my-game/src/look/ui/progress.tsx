import { cn } from '@v12-engine/client/kit'

/*
 * A bar of the look (warcraftcn-ui's `Progress`, ported): molten gold in a brass trough, as a loading screen's, a
 * mission's clock, a building going up
 */

/** A bar of the look, `value` of `max` full */
export function Progress(props: { value: number; max?: number; class?: string; label?: string }) {
	const share = () => Math.max(0, Math.min(1, props.value / (props.max ?? 1)))
	return (
		<div
			class={cn('wd-frame-progress h-5 w-full', props.class)}
			role='progressbar'
			aria-label={props.label}
			aria-valuemin={0}
			aria-valuemax={props.max ?? 1}
			aria-valuenow={props.value}
			data-look='warden'
		>
			<div class='wd-progress-fill' style={{ width: `${Math.round(share() * 1000) / 10}%` }} />
		</div>
	)
}
