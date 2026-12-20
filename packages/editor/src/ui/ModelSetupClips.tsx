import { For, Show } from 'solid-js'
import type { ClipImportModel } from '#editor/editor/clipImport'
import { button, field, heading, note } from '#editor/ui/looks'
import { Button, Checkbox, pickFiles, Select, TextField } from '@v12-engine/client/kit'

/*
 * Model Setup's Import clips (E2E plan AN1): a file brought, its bones against the model's, its clips named, previewed
 * on the model and written beside it. What it does is its model (`createClipImport`)
 */

const control = `${button} px-2 py-1`

/**
 * Import clips, in the Set up dialog's animations
 *
 * @internal
 */
export function ModelSetupClips(props: { imports: ClipImportModel }) {
	const { source, sourceBones, targetBones, bones, preset, presets, clips, working, problem, previewed } = props.imports
	const { bring, pickPreset, setBone, setClip, preview, play, write, cancel } = props.imports
	const targets = () => targetBones().map((bone) => ({ value: bone.name, label: bone.name }))
	const matched = () => Object.keys(bones()).length
	return (
		<div
			class='grid gap-1'
			data-setup-clips
			onDragOver={(event) => event.preventDefault()}
			onDrop={(event) => {
				event.preventDefault()
				const files = [...(event.dataTransfer?.files ?? [])]
				if (files.length) void bring(files)
			}}
		>
			<div class='flex items-center gap-1'>
				<h3 class={`${heading} flex-1`}>Clips of another file</h3>
				<Button
					variant='bare'
					class={control}
					disabled={working()}
					data-setup-clips-import
					tip='A GLB, or a glTF with the files it names: Mixamo’s FBX by way of fbx2gltf, which the dev server runs where it is on the path. Or drop it here'
					onClick={() =>
						void pickFiles({ accept: '.glb,.gltf,.bin,.fbx', multiple: true }).then((files) => {
							if (files.length) void bring(files)
						})
					}
				>
					Import clips…
				</Button>
			</div>
			<Show when={problem()}>
				<p data-setup-clips-problem>{problem()}</p>
			</Show>
			<Show when={source()}>
				{(brought) => (
					<>
						<p class={note}>
							{brought().name}: {matched()} of its {sourceBones().length} bones on bones of the model. What has none does not move it; a bone of the
							model no bone of the file is stays at its rest. Both are to face the same way as they were made
						</p>
						<div class='flex items-center gap-1'>
							<span class='min-w-[78px] text-muted-foreground'>Names by</span>
							<Select
								size='sm'
								class='min-w-0 flex-1'
								value={preset()}
								none='Their names alone'
								options={presets.map((each) => ({ value: each.id, label: each.name }))}
								onValue={pickPreset}
							/>
						</div>
						<div class='grid max-h-56 gap-0.5 overflow-y-auto bg-[#0004] p-1' data-setup-clips-bones>
							<For each={sourceBones()}>
								{(bone) => (
									<div class='flex items-center gap-1' data-setup-clips-bone={bone.name}>
										<span class='w-[48%] shrink-0 truncate' style={{ 'padding-left': `${Math.min(bone.depth, 8) * 6}px` }} data-tip={bone.name}>
											{bone.name}
										</span>
										<Select
											searchable
											size='sm'
											class='min-w-0 flex-1'
											value={bones()[bone.name] ?? ''}
											none='Not used'
											options={targets()}
											onValue={(value) => setBone(bone.name, value)}
										/>
									</div>
								)}
							</For>
						</div>
						<For each={clips()}>
							{(clip) => (
								<div class='flex items-center gap-1' data-setup-clips-clip={clip.from}>
									<Checkbox checked={clip.on} onValue={(on) => setClip(clip.from, { on })} aria-label={`Bring ${clip.from}`} />
									<TextField
										variant='bare'
										class={`${field} min-w-0 flex-1 cursor-text`}
										value={clip.name}
										aria-label='Its name on the model'
										onInput={(event) => setClip(clip.from, { name: event.currentTarget.value })}
									/>
									<span class={note}>{clip.seconds.toFixed(2)} s</span>
									<Show when={previewed().includes(clip.name)}>
										<Button variant='bare' class={control} tip='Play it on the model' onClick={() => play(clip.name)}>
											▶
										</Button>
									</Show>
								</div>
							)}
						</For>
						<div class='flex flex-wrap gap-1'>
							<Button
								variant='bare'
								class={control}
								disabled={working()}
								data-setup-clips-preview
								tip='On the model, as the table says, written nowhere'
								onClick={() => void preview()}
							>
								Preview on the model
							</Button>
							<Button
								variant='bare'
								class={control}
								disabled={working()}
								data-setup-clips-write
								tip='Into its file of clips beside it, <model>.clips.glb'
								onClick={() => void write()}
							>
								Write the clips
							</Button>
							<Button variant='bare' class={control} disabled={working()} data-setup-clips-cancel onClick={() => void cancel()}>
								Put away
							</Button>
						</div>
					</>
				)}
			</Show>
		</div>
	)
}
