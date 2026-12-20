import { For, Show } from 'solid-js'
import type { ModelLightDef } from '@v12-engine/client'
import { type ModelSetupModel, USUAL_POINTS } from '#editor/editor/modelSetupModel'
import { button, chosen, field, note } from '#editor/ui/looks'
import { Button, Checkbox, cn, Label, NumberField, Select, Slider, TextField } from '@v12-engine/client/kit'
import { LightFields } from './LightFields'

/*
 * The Set up dialog's points and lights (design review D18): places on the model by name, on a bone or at its feet,
 * moved by their offset; the lights it gives, on a point or a bone; the stage at night. What it does is the model's
 */

const AXES = ['x', 'y', 'z'] as const
const control = `${button} px-2 py-1`
const input = `${field} cursor-text`

/**
 * The Set up dialog's points
 *
 * @internal
 */
export function ModelSetupPoints(props: { model: ModelSetupModel }) {
	const { model, points, point, pickPoint, addPoint, editPoint, removePoint, newPoint, setNewPoint, bones } = props.model
	return (
		<>
			<p class={note}>
				Places on it by name. Its shots leave from launch; on a bone, a point moves with the clips. A new one goes on the bone marked under Bones, or
				at its feet. Code finds them with kit.point
			</p>
			<For each={points()}>
				{(name) => {
					const def = () => model().points?.[name] ?? {}
					return (
						<div class={cn('grid gap-1 border border-[#fff1] p-1', { 'border-accent-line!': point() === name })}>
							<div class='flex items-center gap-1'>
								<Button
									variant='bare'
									class={cn(control, 'min-w-0 flex-1 truncate text-left', { [chosen]: point() === name })}
									tip='Mark it on the model, and move it'
									onClick={() => pickPoint(name)}
								>
									{name}
								</Button>
								<Select
									searchable
									size='sm'
									class='min-w-0 flex-1'
									value={def().at ?? ''}
									none='Its feet (the origin)'
									data-tip='What it is on'
									options={[...bones().map((b) => ({ value: b.name, label: b.name }))]}
									onValue={(value) => editPoint(name, { ...def(), at: value || undefined })}
								/>
								<Button variant='bare' class={control} onClick={() => removePoint(name)} tip='Take it away'>
									×
								</Button>
							</div>
							<Show when={point() === name}>
								<For each={AXES}>
									{(axis, i) => {
										const set = (value: number) => {
											if (!Number.isFinite(value)) return
											const offset: [number, number, number] = [...(def().offset ?? [0, 0, 0])]
											offset[i()] = value
											editPoint(name, { ...def(), offset })
										}
										return (
											<Label class='flex items-center gap-1' data-tip="In the model's own units, from what it is on">
												<span class='w-3 text-muted-foreground'>{axis}</span>
												<Slider
													show={false}
													class='min-w-0 flex-1'
													min={-4}
													max={4}
													step={0.01}
													value={def().offset?.[i()] ?? 0}
													onValue={(value) => set(value)}
												/>
												<NumberField
													size='sm'
													class='w-16'
													steppers={false}
													step={0.01}
													value={def().offset?.[i()] ?? 0}
													onValue={(value) => set(value)}
												/>
											</Label>
										)
									}}
								</For>
							</Show>
						</div>
					)
				}}
			</For>
			<div class='flex flex-wrap gap-1'>
				<For each={USUAL_POINTS.filter((usual) => !model().points?.[usual.name])}>
					{(usual) => (
						<Button variant='bare' class={control} tip={usual.hint} onClick={() => addPoint(usual.name)}>
							+ {usual.name}
						</Button>
					)}
				</For>
			</div>
			<div class='flex gap-1'>
				<TextField
					variant='bare'
					class={`${input} min-w-0 flex-1`}
					placeholder='Another, by its name'
					value={newPoint()}
					onInput={(e) => setNewPoint(e.currentTarget.value.trim())}
					onKeyDown={(e) => e.key === 'Enter' && addPoint(newPoint())}
				/>
				<Button variant='bare' class={control} disabled={!/^[a-z0-9][a-z0-9_.-]*$/i.test(newPoint())} onClick={() => addPoint(newPoint())}>
					Add
				</Button>
			</div>
		</>
	)
}

/**
 * The Set up dialog's lights
 *
 * @internal
 */
export function ModelSetupLights(props: { model: ModelSetupModel }) {
	const { points, bones, lights, setLights, light, pickLight, addLight, editLight, night, nightOn } = props.model
	return (
		<>
			<p class={note}>
				The light it gives, as every copy of it does in a game: on a point or a bone, from there. A new one goes on the point or bone marked under
				Points or Bones. Seen better at night
			</p>
			<Label class='flex items-center gap-1'>
				<Checkbox checked={night()} onValue={nightOn}>
					Night on the stage
				</Checkbox>
			</Label>
			<For each={lights()}>
				{(def, index) => (
					<div class={cn('grid gap-1 border border-[#fff1] p-1', { 'border-accent-line!': light() === index() })} data-model-light={index()}>
						<div class='flex items-center gap-1'>
							<Button
								variant='bare'
								class={cn(control, 'min-w-0 flex-1 truncate text-left', { [chosen]: light() === index() })}
								tip='Mark it on the model, and set it'
								onClick={() => pickLight(index())}
							>
								{def.name ?? `light ${index() + 1}`}
							</Button>
							<Select
								searchable
								size='sm'
								class='min-w-0 flex-1'
								value={def.at ?? ''}
								none='Its feet (the origin)'
								data-tip='What it is on: a point of the model, or a bone'
								options={[
									...points().map((name) => ({ value: name, label: `point ${name}` })),
									...bones().map((b) => ({ value: b.name, label: b.name }))
								]}
								onValue={(value) => editLight(index(), { at: value || undefined })}
							/>
							<Button variant='bare' class={control} onClick={() => setLights(lights().filter((_, i) => i !== index()))} tip='Take it away'>
								×
							</Button>
						</div>
						<Show when={light() === index()}>
							<For each={AXES}>
								{(axis, i) => (
									<Label class='flex items-center gap-1' data-tip="In the model's own units, from what it is on">
										<span class='w-3 text-muted-foreground'>{axis}</span>
										<Slider
											show={false}
											class='min-w-0 flex-1'
											min={-4}
											max={4}
											step={0.01}
											value={def.offset?.[i()] ?? 0}
											onValue={(value) => {
												const offset: [number, number, number] = [...(def.offset ?? [0, 0, 0])]
												offset[i()] = value
												editLight(index(), { offset })
											}}
										/>
									</Label>
								)}
							</For>
							<LightFields value={def} onChange={(change) => editLight(index(), change as Partial<ModelLightDef>)} />
						</Show>
					</div>
				)}
			</For>
			<Button variant='bare' class={control} onClick={addLight} tip='A light on the point or bone marked, or at its feet'>
				+ a light
			</Button>
		</>
	)
}
