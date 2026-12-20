import { createMemo, For, Index, Show } from 'solid-js'
import type { EaseRegistry, FloatDef, FloatMotion } from '@v12-engine/client'
import {
	easePath,
	MOTION_FIELDS,
	motionKind,
	motionLabel,
	motionList,
	type MotionsAt,
	NEW_MOTIONS,
	addMotion,
	moveMotion,
	removeMotion,
	setMotionField,
	getAt
} from '#editor/editor/floatDefs'
import { Button, cn, NumberField } from '@v12-engine/client/kit'
import { EaseField } from './CinematicInspector'
import { Icon } from './icons'
import { chip, chips, iconButton, note, removeButton, row, rowName } from './shared'
import { InCode, orNumber } from './FloatsRows'

/*
 * The Words panel's motions (design review D18): a list of motions, each with its fields and ease, moved, taken away,
 * added by kind. What is written is the model's (`edit`)
 */

/**
 * A list of motions: each with its fields and ease, moved, taken away; one of each kind added
 *
 * @internal
 */
export function Motions(props: {
	at: MotionsAt
	motions: FloatMotion | readonly FloatMotion[] | false | undefined
	eases: EaseRegistry
	edit: (change: (def: FloatDef) => void, name: string, merge?: string) => void
	empty: string
}) {
	const list = createMemo(() => motionList(props.motions))
	return (
		<div class='grid gap-1' data-floats-motions={props.at}>
			<Show when={list().length} fallback={<p class={`${note} m-0`}>{props.empty}</p>}>
				<Index each={list()}>
					{(each, index) => {
						// (by its place in the list, not the motion: a field changed keeps its row, and the focus in it)
						const motion = () => each()
						const kind = () => motionKind(motion())
						const ease = () => easePath(kind())
						return (
							<div class='rounded-md border border-border bg-panel-deep p-1.5' data-floats-motion={kind()}>
								<div class='flex items-center gap-1'>
									<span class='truncate font-semibold'>{motionLabel(motion())}</span>
									<span class='ml-auto' />
									<Button
										variant='bare'
										class={iconButton}
										tip='Up'
										disabled={index === 0}
										onClick={() => props.edit((def) => moveMotion(def, props.at, index, -1), 'Move a motion')}
									>
										<Icon name='up' size={14} />
									</Button>
									<Button
										variant='bare'
										class={iconButton}
										tip='Down'
										disabled={index === list().length - 1}
										onClick={() => props.edit((def) => moveMotion(def, props.at, index, 1), 'Move a motion')}
									>
										<Icon name='down' size={14} />
									</Button>
									<Button
										variant='bare'
										class={removeButton}
										tip='Take it away'
										onClick={() => props.edit((def) => removeMotion(def, props.at, index), 'Take a motion away')}
										data-floats-motion-remove
									>
										<Icon name='delete' size={14} />
									</Button>
								</div>
								<Show
									when={kind() !== 'custom' && !(kind() === 'scaleBy' && typeof (motion() as { scaleBy: unknown }).scaleBy === 'function')}
									fallback={<InCode />}
								>
									<For
										each={
											kind() === 'scaleBy' && typeof (motion() as { scaleBy: unknown }).scaleBy === 'number'
												? [{ path: 'scaleBy', label: 'Times', step: 0.1 }]
												: (MOTION_FIELDS[kind()] ?? [])
										}
									>
										{(spec) => (
											<div class={row} data-tip={spec.tip} data-floats-motion-field={spec.path}>
												<span class={rowName}>{spec.label}</span>
												<NumberField
													size='sm'
													step={spec.step ?? 1}
													class={cn('w-[100px]', getAt(motion(), spec.path) === undefined && 'opacity-60')}
													value={(getAt(motion(), spec.path) as number | undefined) ?? orNumber(spec.placeholder)}
													placeholder={spec.placeholder}
													onValue={(value) =>
														props.edit(
															(def) => setMotionField(def, props.at, index, spec.path, value),
															`Set a motion's ${spec.label.toLowerCase()}`,
															`${props.at}:${index}:${spec.path}`
														)
													}
													onEmpty={() =>
														props.edit(
															(def) => setMotionField(def, props.at, index, spec.path, undefined),
															`Set a motion's ${spec.label.toLowerCase()}`
														)
													}
													aria-label={spec.label}
												/>
											</div>
										)}
									</For>
									<Show when={ease()}>
										{(path) => (
											<div class={row}>
												<span class={rowName}>Ease</span>
												<EaseField
													value={getAt(motion(), path()) as string | undefined}
													eases={props.eases}
													onValue={(value) => props.edit((def) => setMotionField(def, props.at, index, path(), value), 'Ease a motion')}
												/>
											</div>
										)}
									</Show>
								</Show>
							</div>
						)
					}}
				</Index>
			</Show>
			<div class={chips}>
				<For each={Object.entries(NEW_MOTIONS)}>
					{([kind, made]) => (
						<Button
							variant='bare'
							class={chip}
							data-floats-add-motion={kind}
							tip={made.tip}
							onClick={() => props.edit((def) => addMotion(def, props.at, kind), `Add a ${made.label.toLowerCase()}`)}
						>
							+ {made.label}
						</Button>
					)}
				</For>
			</div>
		</div>
	)
}
