import { For, Show, type JSX } from 'solid-js'
import type { ModelAnatomy } from '@v12-engine/client/common'
import type { InspectedModel } from '#editor/editor/EditorClient'
import type { DrawnCost } from '#editor/editor/ModelStage'
import { type PartNode, primitivesOf } from '#editor/editor/modelParts'
import { bytesOf, countOf, MODEL_BUDGET } from '#editor/editor/modelViewModel'
import { cn } from '@v12-engine/client/kit'
import { h3, note } from './shared'

/*
 * What the Model view says a model is made of (design review D18): how much of everything there is and what it costs
 * as the game draws it, a part's facts, its materials. Read from its file (`modelAnatomy`)
 */

const hex = (rgb: readonly number[]) =>
	`#${rgb
		.slice(0, 3)
		.map((c) =>
			Math.round(Math.min(1, Math.max(0, c)) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`

/**
 * A line of what it is and how much: a name on the left, the number on the right
 *
 * @internal
 */
export function ModelFact(props: { name: string; children: JSX.Element; warn?: string | false }) {
	return (
		<div class='mb-0.5 flex min-w-0 items-baseline justify-between gap-2' data-tip={props.warn || undefined}>
			<span class='min-w-0 truncate text-muted-foreground'>{props.name}</span>
			<span class={cn('flex-none text-right tabular-nums', { 'text-[#e9a35b]': !!props.warn })}>{props.children}</span>
		</div>
	)
}

/**
 * How much of everything there is, as the file has it and as the game draws it, with what is over the budget said
 *
 * @internal
 */
export function ModelSummary(props: {
	anatomy: ModelAnatomy
	drawn: DrawnCost | undefined
	heavy: Record<'triangles' | 'bones' | 'bytes', string | false>
	as: InspectedModel['as']
}) {
	const totals = () => props.anatomy.totals
	return (
		<>
			<ModelFact name='Triangles' warn={props.heavy.triangles}>
				{countOf(totals().triangles)}
			</ModelFact>
			<ModelFact name='Vertices'>{countOf(totals().vertices)}</ModelFact>
			<ModelFact
				name='Parts'
				warn={totals().primitives > MODEL_BUDGET.draws && `${totals().primitives} parts: a draw each, where the game cannot put them together`}
			>
				{totals().meshes} meshes · {totals().primitives} draws
			</ModelFact>
			<ModelFact name='Materials'>{totals().materials}</ModelFact>
			<ModelFact name='Textures'>{totals().textures}</ModelFact>
			<ModelFact name='Bones' warn={props.heavy.bones}>
				{totals().bones || 'none'}
			</ModelFact>
			<ModelFact name='Clips'>{totals().animations}</ModelFact>
			<Show when={totals().morphTargets}>
				<ModelFact name='Shapes'>{totals().morphTargets}</ModelFact>
			</Show>
			<ModelFact name='Size' warn={props.heavy.bytes}>
				{bytesOf(props.anatomy.file.bytes)}
			</ModelFact>
			<ModelFact name='On the card'>
				<span
					data-tip={`${bytesOf(totals().vertexBytes)} of vertices, ${bytesOf(totals().indexBytes)} of indices, ${bytesOf(totals().textureMemory)} of textures`}
				>
					{bytesOf(totals().vertexBytes + totals().indexBytes + totals().textureMemory)}
				</span>
			</ModelFact>
			<Show when={props.drawn}>
				{(drawn) => (
					<>
						<ModelFact name='Measures'>
							{drawn()
								.size.map((n) => n.toFixed(2))
								.join(' × ')}
						</ModelFact>
						<h4 class={cn(h3, 'mt-3 mb-1 text-[14px]')}>As the game draws it</h4>
						<For each={props.as === 'scenery' ? (['scenery', 'unit'] as const) : (['unit', 'scenery'] as const)}>
							{(as) => {
								const cost = () => (as === 'unit' ? drawn().unit : drawn().scenery)
								return (
									<ModelFact name={as === 'unit' ? 'As a unit' : 'As scenery'}>
										{cost() ? `${cost()!.draws} draws · ${countOf(cost()!.triangles)} ▲` : 'its parts do not go together'}
									</ModelFact>
								)
							}}
						</For>
						<p class={note}>
							A unit is a copy with its own skeleton, its parts that move with it put together; scenery is one mesh for the whole of it, all its
							copies drawn at once. Each draw is drawn again into every cascade of the shadows.
						</p>
					</>
				)}
			</Show>
		</>
	)
}

/**
 * What a part is made of: its vertices and triangles, what each vertex carries, its material, its corners
 *
 * @internal
 */
export function ModelPartFacts(props: { part: PartNode; anatomy: ModelAnatomy }) {
	const primitives = () => primitivesOf(props.part)
	const one = () => (primitives().length === 1 ? primitives()[0] : undefined)
	return (
		<div class='mt-2 border-t border-border pt-2'>
			<p class='mb-1 font-bold'>{props.part.label}</p>
			<ModelFact name='Triangles'>{countOf(primitives().reduce((sum, p) => sum + p.triangles, 0))}</ModelFact>
			<ModelFact name='Vertices'>{countOf(primitives().reduce((sum, p) => sum + p.vertices, 0))}</ModelFact>
			<ModelFact name='Draws'>{primitives().length}</ModelFact>
			<Show when={props.part.node?.skin !== undefined}>
				<ModelFact name='Bent by'>{props.anatomy.skins[props.part.node!.skin!]?.name ?? 'a skeleton'}</ModelFact>
			</Show>
			<Show when={one()}>
				{(primitive) => (
					<>
						<ModelFact name='Drawn as'>
							{primitive().mode}
							{primitive().indexed ? ', indexed' : ''}
							{primitive().compressed ? ', squeezed' : ''}
						</ModelFact>
						<ModelFact name='Material'>
							{primitive().material !== undefined ? props.anatomy.materials[primitive().material!]?.name : 'none'}
						</ModelFact>
						<ModelFact name='Memory'>{bytesOf(primitive().vertexBytes + primitive().indexBytes)}</ModelFact>
						<Show when={primitive().targets}>
							<ModelFact name='Shapes'>{primitive().targets}</ModelFact>
						</Show>
						<Show when={primitive().min && primitive().max}>
							<ModelFact name='Measures'>
								{primitive()
									.max!.map((n, i) => (n - primitive().min![i]).toFixed(2))
									.join(' × ')}
							</ModelFact>
						</Show>
						<p class={cn(note, 'mb-1')}>Each vertex carries</p>
						<div class='flex flex-wrap gap-1'>
							<For each={primitive().attributes}>{(name) => <span class='bg-panel-deep px-1.5 text-[11px]'>{name}</span>}</For>
						</div>
					</>
				)}
			</Show>
		</div>
	)
}

/**
 * The materials of the file, with their colours, and the textures each reads
 *
 * @beta
 */
export function ModelMaterials(props: { anatomy: ModelAnatomy }) {
	return (
		<>
			<Show when={props.anatomy.materials.length} fallback={<p class={note}>No materials: drawn in the engine's own.</p>}>
				<For each={props.anatomy.materials}>
					{(material) => (
						<div class='mb-2'>
							<div class='flex items-center gap-1.5'>
								<span class='size-3 flex-none rounded-[2px] border border-border' style={{ background: hex(material.color) }} />
								<span class='min-w-0 flex-1 truncate font-bold'>{material.name}</span>
								<span class='text-muted-foreground'>{material.kind === 'unlit' ? 'unlit' : 'PBR'}</span>
							</div>
							<p class={cn(note, 'mt-0.5')}>
								metal {material.metallic.toFixed(2)} · rough {material.roughness.toFixed(2)} · {material.alpha}
								{material.alphaCutoff !== undefined ? ` at ${material.alphaCutoff}` : ''}
								{material.doubleSided ? ' · both sides' : ''}
								{material.emissive.some((c) => c > 0) ? ' · glows' : ''}
							</p>
							<For each={material.textures}>
								{(slot) => {
									const texture = () => props.anatomy.textures[slot.texture]
									return (
										<p class={cn(note, 'mt-0 pl-4')}>
											{slot.slot}: {texture()?.name}
										</p>
									)
								}}
							</For>
						</div>
					)}
				</For>
			</Show>
			<Show when={props.anatomy.textures.length}>
				<h4 class={cn(h3, 'mt-3 mb-1 text-[14px]')}>Textures</h4>
				<For each={props.anatomy.textures}>
					{(texture) => (
						<div class='mb-1.5'>
							<div class='flex items-baseline justify-between gap-2'>
								<span class='truncate'>{texture.name}</span>
								<span class='flex-none text-muted-foreground tabular-nums'>
									{texture.width ? `${texture.width} × ${texture.height}` : 'size unknown'}
								</span>
							</div>
							<p class={cn(note, 'mt-0')}>
								{texture.mime?.replace('image/', '') ?? 'a file next to it'}
								{texture.bytes ? ` · ${bytesOf(texture.bytes)} in the file` : ''}
								{texture.memory ? ` · ${bytesOf(texture.memory)} on the card` : ''} · {texture.filter}, {texture.wrap}
							</p>
						</div>
					)}
				</For>
			</Show>
		</>
	)
}
