/** What button of a controller each thing in a match is on, until the player puts it elsewhere. Alone here, for the menus too: nothing of a match comes with it */

/** What no key does (`padActions`) */
export const OWN_BUTTONS = {
	'rc.pad.attack': ['Pad:RT'],
	'rc.pad.minions': ['Pad:A'],
	'rc.pad.towers': ['Pad:LB'],
	'rc.pad.vow': ['Pad:LT+Pad:A'],
	'rc.pad.home': ['Pad:LT+Pad:B'],
	'rc.pad.ping': ['Pad:Right'],
	'rc.pad.look': ['Pad:RS'],
	'rc.pad.practice': ['Pad:LT+Pad:LB']
}

/** What the keys do too */
export const PAD_BUTTONS_OF: Record<string, string[]> = {
	'hero.ability.1': ['Pad:X'],
	'hero.ability.2': ['Pad:Y'],
	'hero.ability.3': ['Pad:B'],
	'hero.ability.4': ['Pad:RB'],
	'hero.learn.1': ['Pad:Up+Pad:X'],
	'hero.learn.2': ['Pad:Up+Pad:Y'],
	'hero.learn.3': ['Pad:Up+Pad:B'],
	'hero.learn.4': ['Pad:Up+Pad:RB'],
	'hero.slot.1': ['Pad:LT+Pad:X'],
	'hero.slot.2': ['Pad:LT+Pad:Y'],
	'hero.slot.3': ['Pad:LT+Pad:RB'],
	'hero.slot.4': ['Pad:LT+Pad:Up'],
	'hero.slot.5': ['Pad:LT+Pad:Right'],
	'hero.slot.6': ['Pad:LT+Pad:Down'],
	'hero.shop': ['Pad:Down'],
	'rc.scores': ['Pad:Left', 'Pad:Back'],
	'rc.numbers': ['Pad:LS'],
	'rc.buyback': ['Pad:Y'],
	menu: ['Pad:Start']
}
