import { For, Show } from 'solid-js'
import type { HudPreviewKnobs } from '#editor/editor/stageValues'
import { Button, Label, NumberField, SearchSelect, Select, Slider, Toggle } from '@v12-engine/client/kit'
import { chip, chips, row, rowName, sliderRow } from './shared'

/*
 * The Unit HUD panel's stand-in (design review D18): its state as knobs, what its HUD is looked at in (hurt, mana, level,
 * buffs, selected, under the pointer, whose it is to who looks), and how far the camera is
 */

/**
 * The stand-in's state: what the HUD is looked at in
 *
 * @internal
 */
export function UnitHudKnobs(props: {
	knobs: HudPreviewKnobs
	set: <K extends keyof HudPreviewKnobs>(key: K, value: HudPreviewKnobs[K]) => void
	buffs: { value: string; label: string; words: string }[]
	distance: number
	onDistance: (value: number) => void
}) {
	const toggle = (key: 'selected' | 'hovered' | 'constructing' | 'asleep' | 'remembered', label: string, tip: string) => (
		<Label class='flex items-center gap-1 text-[12px] text-muted-foreground' data-tip={tip}>
			<Toggle on={props.knobs[key]} onValue={(on) => props.set(key, on)} label={label} data-unit-hud-knob={key} />
			{label}
		</Label>
	)
	return (
		<div class='mt-2 grid gap-[3px] rounded-md border border-border p-2' data-unit-hud-knobs>
			<Label class={sliderRow} data-tip='How much of its health is lost'>
				<span class='text-muted-foreground'>Hurt</span>
				<Slider
					min={0}
					max={100}
					step={1}
					value={Math.round(props.knobs.hurt * 100)}
					show={(value) => `${value}%`}
					onValue={(value) => props.set('hurt', value / 100)}
					data-unit-hud-knob='hurt'
				/>
			</Label>
			<Label class={sliderRow} data-tip='How full its mana is'>
				<span class='text-muted-foreground'>Mana</span>
				<Slider
					min={0}
					max={100}
					step={1}
					value={Math.round(props.knobs.mana * 100)}
					show={(value) => `${value}%`}
					onValue={(value) => props.set('mana', value / 100)}
					data-unit-hud-knob='mana'
				/>
			</Label>
			<Label
				class={sliderRow}
				data-tip='Cells from the camera: within, far and a plate that is not fixed in size go by it. The wheel over the view too'
			>
				<span class='text-muted-foreground'>Distance</span>
				<Slider
					min={2}
					max={120}
					step={0.5}
					value={props.distance}
					show={(value) => `${value}`}
					onValue={props.onDistance}
					data-unit-hud-knob='distance'
				/>
			</Label>
			<div class={row}>
				<span class={rowName}>Level</span>
				<NumberField
					size='sm'
					class='w-[88px]'
					min={0}
					value={props.knobs.level}
					onValue={(value) => props.set('level', Math.max(0, Math.round(value)))}
					aria-label='Level'
					data-tip='The level the unit on the stage is at: what a plate shows of it'
				/>
			</div>
			<div class={row}>
				<span class={rowName}>Seen by</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					value={props.knobs.viewedAs}
					onValue={(value) => props.set('viewedAs', value)}
					options={[
						{ value: 'self', label: 'Its owner' },
						{ value: 'ally', label: 'An ally' },
						{ value: 'enemy', label: 'An enemy' },
						{ value: 'neutral', label: 'Neutral' }
					]}
					aria-label='Seen by'
					data-tip='Who looks: what is for some is left out for the others'
				/>
			</div>
			<div class={row}>
				<span class={rowName}>Buffs</span>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					value={undefined}
					placeholder='Add a buff'
					onValue={(value) => value && !props.knobs.buffs.includes(value) && props.set('buffs', [...props.knobs.buffs, value])}
					options={props.buffs}
					aria-label='Add a buff'
					data-tip='A buff the unit on the stage has, to see its icon on the plate: type to find one'
				/>
			</div>
			<Show when={props.knobs.buffs.length}>
				<div class={chips}>
					<For each={props.knobs.buffs}>
						{(buff) => (
							<Button
								variant='bare'
								class={chip}
								onClick={() =>
									props.set(
										'buffs',
										props.knobs.buffs.filter((each) => each !== buff)
									)
								}
								tip='Take it off'
							>
								{buff} ×
							</Button>
						)}
					</For>
				</div>
			</Show>
			<div class='flex flex-wrap gap-x-3 gap-y-1'>
				{toggle('selected', 'Selected', 'Selected by who looks')}
				{toggle('hovered', 'Hovered', 'Under the pointer')}
				{toggle('constructing', 'Being built', 'Half way up')}
				{toggle('asleep', 'Asleep', 'A creep asleep')}
				{toggle('remembered', 'Remembered', 'A building under the fog, as it was last seen')}
			</div>
		</div>
	)
}
