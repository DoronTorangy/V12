import { Tabs as KitTabs, type TabsProps } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'

/*
 * Tabs of the look (warcraftcn-ui's `Tabs`, ported): stone plates with a brass top edge along the top, the one shown lit
 * with the Hearth's gold; the kit's tabs underneath (Ark's: the arrows go from one to the next)
 */

/** Tabs of the look */
export function Tabs<T extends string>(props: TabsProps<T>) {
	return (
		<KitTabs
			{...props}
			class={cn('wd wd-tabs', props.class)}
			tabs={props.tabs.map((tab) => ({ ...tab, label: <span class='wd-frame-tab wd-display block px-4 pt-1.5 pb-1 text-[15px]'>{tab.label}</span> }))}
		/>
	)
}
