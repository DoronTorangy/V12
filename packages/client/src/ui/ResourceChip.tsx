/** The little picture next to an amount of a resource: the game's own (`ResourceLook.chip`), or a plain round one */
export function ResourceChip(props: { chip?: string }) {
	return <i class='inline-block size-3.5 flex-none rounded-[50%] bg-parchment-dim' style={props.chip} />
}
