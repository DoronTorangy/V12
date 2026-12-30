import type { Folk } from './roster'

/**
 * What each one is good for, in a line: under its button where it is trained. What it does by `roster.ts` and its
 * abilities, not who it is (that is `Person.about`, which the trophy room tells)
 */
export const USES: Partial<Record<Folk, string>> = {
	// ---- Brinehold
	netmender: 'Gathers gold and lumber, builds, and mends what is broken. Not a fighter',
	shoalguard: 'The wall. Thick armor and a slow step: keep it in front of those who shoot',
	barbcaster: 'Harpoons from afar, at the ground and the air. Falls fast once somebody reaches it',
	reefpiker: 'A long pike that hits large beasts much harder. Reaches over the one in front',
	pearlseer: 'Heals one of your own at a time, and sees the unseen',
	conchbreaker: 'Breaks buildings and crowds from very far. Cannot hit what flies, or what stands right before it',
	brinewing: 'Flies. What it spits slows whoever it hits and splashes those beside',
	clawtide: 'A beast with wide claws: every blow hits those around too',
	deepcaller: 'Opens the deep under a crowd: hurts them all, and none of them walks for 2 seconds',
	harborshell: 'The hardest to kill they have. All of your own near it are harder to hurt',
	// ---- Coldforge
	ashraker: 'Gathers, builds, and patches the fired folk: nothing else heals them',
	shardrunner: 'Quick and thin. Runs down those who shoot, and does not last in a line',
	slagbarrel: 'Two short barrels: strong, but it has to stand close to use them',
	embermaw: 'Breathes fire a few steps ahead of it. Whoever it touches goes on burning',
	emberwright: 'Throws fire into a crowd, and sees the unseen',
	kilnhurler: 'Throws burning slag into crowds and walls from very far. Cannot hit what flies, or what stands right before it',
	slagdrifter: 'Flies, and drops slag on groups below. Cannot fight anything else in the air',
	kilnback: 'Strikes all around it. When it falls it goes off, and takes those near along',
	glazewarden: 'Holds a line: glazes itself over and takes a great deal before it cracks',
	pyrecantor: 'Its song has all of yours near strike faster. Calls a sun of slag down on a crowd',
	// ---- Windhollow
	flockhand: 'Gathers gold and lumber, and builds. Not a fighter',
	gustcleaver: 'Holds the line for those who shoot',
	hornrider: 'Rides fast and hits hard. Good at reaching those who stand at the back',
	kitelancer: 'Throws from a little way off, at the ground and the air',
	hawkflint: 'A long rifle: far, hard and slow. Sees the unseen. Keep others in front of it',
	drumcaller: 'Drums all of your own near to walk and strike faster',
	cragtalon: 'Throws a ring of bronze that cuts again on its way back',
	boltwain: 'Shoots great bolts at walls and lines from very far. Cannot hit what flies, or what stands right before it',
	thunderram: 'Runs into them, and whoever it runs into is knocked senseless',
	stormroc: 'Flies. Its lightning leaps on from the one it hits to two more',
	galesinger: 'A wind that hurts a crowd, flings it away and slows it',
	// ---- Mothveil
	silkspinner: 'Gathers gold and lumber, and builds. Not a fighter',
	gloomstitch: 'Quick, cheap, and close. Best on those who stand alone',
	duskneedle: 'Shoots from afar, at the ground and the air. Falls fast once somebody reaches it',
	veildancer: 'Hits hard, and everyone around with it. Send it into a crowd, not against a wall',
	lampkeeper: 'Heals one of your own at a time, and sees the unseen from far',
	lullwing: 'Flies. The dust off its wings has them strike slower and softer',
	sporelobber: 'Throws spores into crowds and walls from far, and they go on growing. Cannot hit what flies, or what stands right before it',
	thornmantle: 'Hard to kill. Its cuts go on bleeding, and more with each',
	hushweaver: 'Puts a crowd to sleep for 4 seconds. A blow wakes them',
	gloomstag: 'All of your own near it fade from sight in the middle of a fight',
	// ---- Dreadmarrow
	marrowhand: 'Gathers and builds, with what is left of others',
	fleshhook: 'Its hooks slow whoever they catch, and keep them from healing',
	spitejaw: 'What it spits eats into armor: everyone else hurts them more',
	liarmouth: 'Calls one of them over in a voice they miss. Sees the unseen',
	bonewright: 'Has two of the bodies near get up and fight',
	goreram: 'Made for gates: far more harm to buildings than to anyone',
	skinwing: 'Flies, and feeds as it tears',
	dreadhulk: 'Strikes all around it, and eats the dead to heal',
	painchoir: 'Keeps the Unburied from rotting. Its scream hurts a crowd and has them strike softer',
	promisebound: 'For 9 seconds it strikes far faster and nothing holds it. Then it pays with its own health'
}
