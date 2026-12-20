import { For, splitProps, type JSX } from 'solid-js'
import { Checkbox as KitCheckbox, type CheckboxProps, cn, TextField } from '@v12-engine/client/kit'

/*
 * The look's fields (warcraftcn-ui's `Checkbox`, `RadioGroup`, `Input`, ported): a box to tick in a brass rim, its mark
 * the Hearth's gold; one of several, a ring of brass round a stone that lights; words typed into a well sunk in the
 * stone. The kit's underneath, so each behaves as the client's do
 */

/** A box to tick of the look */
export function Checkbox(props: CheckboxProps) {
	return (
		<KitCheckbox.Root
			class={cn('wd inline-flex items-center gap-2', props.class)}
			checked={props.checked === 'mixed' ? 'indeterminate' : props.checked}
			disabled={props.disabled}
			onCheckedChange={(details) => props.onValue(details.checked === true)}
		>
			<KitCheckbox.Control class='wd-check' data-state={props.checked === true ? 'checked' : 'unchecked'} />
			<KitCheckbox.Label class='text-[15px]'>{props.children}</KitCheckbox.Label>
			<KitCheckbox.HiddenInput />
		</KitCheckbox.Root>
	)
}

/** One of several of the look: the difficulties of the campaign menu */
export function Radio<T extends string>(props: {
	options: readonly { id: T; label: JSX.Element }[]
	value: T
	onValue: (id: T) => void
	class?: string
	label?: string
}) {
	return (
		<div role='radiogroup' aria-label={props.label} class={cn('wd flex gap-4', props.class)}>
			<For each={props.options}>
				{(option) => (
					<label class='flex cursor-[inherit] items-center gap-2'>
						<span
							role='radio'
							tabindex='0'
							aria-checked={props.value === option.id}
							class='wd-radio'
							data-state={props.value === option.id ? 'checked' : 'unchecked'}
							onClick={() => props.onValue(option.id)}
							onKeyDown={(event) => (event.key === ' ' || event.key === 'Enter') && props.onValue(option.id)}
						/>
						<span class='wd-display text-[15px]'>{option.label}</span>
					</label>
				)}
			</For>
		</div>
	)
}

/** Words to type, in a well of the look */
export function Input(props: Parameters<typeof TextField>[0]) {
	const [own, rest] = splitProps(props, ['class'])
	return (
		<TextField
			{...rest}
			variant='bare'
			class={cn('wd wd-frame-input bg-transparent px-2 py-1 text-[15px] text-foreground outline-none', own.class)}
		/>
	)
}
