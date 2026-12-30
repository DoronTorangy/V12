"""
A page to listen by. First every ability of the five peoples as the game plays it, from the gathering to what it leaves; then the other sounds,
as they were before and as they are now. Each with marks to keep the one or the other. What is settled (`SETTLED`) is not on it.

  <python> listen.py <folder with the sounds as they were, <name>_<take>.mp3>

writes `listen.html` beside this and copies the old ones to `listen/` (neither is in the repository). It opens as a file, or from the
game's own server: http://localhost:3527/art/sounds/listen.html
"""
import inspect
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import build
from credits import USED

# the files of recipes that have been listened to and kept
SETTLED = ('recorded',)
# which file of recipes belongs under which head
HEADS = {
	'effects': 'What befalls somebody, and the great things of the story',
	'fights': 'Staffs: each people’s element leaving the hand, and arriving',
	'ruins': 'What falls, breaks and burns',
	'kingdoms': 'Kingdoms falling, land dying',
	'story': 'The story’s own: gates, bells, horns, the wave',
	'buildings': 'Buildings: put down, done, picked, at work',
	'ambiences': 'Places: rain, sea, wind, wood, camp',
	'interface': 'The menu, orders, gold, what the player is told',
	'answers': 'Answers of the units, and somebody new at the door',
	'dead': 'The Dreadmarrow: answers, doors, staffs, deaths'
}
PEOPLE = {'brinehold': 'Brinehold', 'coldforge': 'Coldforge', 'windhollow': 'Windhollow', 'mothveil': 'Mothveil', 'dreadmarrow': 'Dreadmarrow'}
# what an ability sends arrives so many seconds after it goes off, as it does in the game at a middling distance (`<id>-hit` where nothing is said)
LANDS = {
	'highwater': [('highwater-hit', 0.4), ('highwater-hit', 0.8)],
	'runthrough': [('iron-hit', 0.35)],
	'fanquill': [('arrow-hit', 0.4), ('arrow-hit', 0.5)],
	'grandfinale': [('rocket-hit', 0.8 + 0.22 * i) for i in range(9)],
	'reelin': [('reelin-hit', 0.4)],
	'lastiron': [('lastiron-hit', 0.6)],
	'cinderleap': [('cinderleap-hit', 0.5)],
	'forklight': [('forklight-hit', 0.12 * i) for i in range(1, 5)],
	'stampede': [('stampede-hit', 0.9), ('stampede-hit', 1.25), ('stampede-hit', 1.5)],
	'webline': [('webline-hit', 0.35)],
	'cinderlob': [('cinderlob-hit', 0.6)],
	'sunfall': [('sunfall-hit', 0.9)],
	'opengate': [('opengate-hit', 0.5), ('gate-shuts', 0.6)]
}
# and what it leaves, or what it was from the first, in those it befalls (long waits are cut short)
LEAVES = {
	'brine': [('slowed-down', 0)],
	'pearlmend': [('mends-brinehold', 0)],
	'undertow': [('slowed-down', 0.1)],
	'breaker': [('stunned', 0.02)],
	'rekiln': [('mends-coldforge', 0)],
	'scorch': [('catches-fire', 0)],
	'lastfire': [('lastfire', 0)],
	'glazeguard': [('glaze-gives', 3)],
	'heartfire': [('catches-fire', 0.1)],
	'phoenixfire': [('phoenix-rises', 10.5)],
	'secondskin': [('glass-breaks', 3)],
	'secondfiring': [('mends-coldforge', 0.4)],
	'kegtoss': [('kegburst', 1.6), ('kegburst', 1.8), ('kegburst', 2.1)],
	'trample': [('stunned', 0)],
	'forkbolt': [('storm-hit', 0)],
	'squall': [('slowed-down', 0.5)],
	'updraft': [('comes-down', 1.5), ('comes-down', 1.6)],
	'antlertoss': [('comes-down', 1.4)],
	'sporeburst': [('poisoned', 0)],
	'thornvenom': [('poisoned', 0)],
	'lullaby': [('falls-asleep', 0.1), ('falls-asleep', 0.25), ('wakes', 4)],
	'nightfall': [('fades', 0.1), ('fades', 0.3)],
	'moonfall': [('mends-mothveil', 0.2)],
	'moonrise': [('mends-mothveil', 4)],
	'cocoon': [('cocoon-tears', 3)],
	'redthread': [('redthread-cut', 0.3 * i) for i in range(1, 11)],
	'mirrorcourt': [('illusion-ends', 4)],
	'eclipse': [('terrified', 0.65), ('terrified', 0.8)],
	'gaff': [('slowed-down', 0)],
	'sourspit': [('poisoned', 0)],
	'rouse': [('gets-up', 0.1)],
	'nobodyleft': [('gets-up', 0.9), ('gets-up', 1.4)],
	'duesday': [('due-asked', 4)],
	'fairbargain': [('bargain-paid', 1.6), ('bargain-paid', 2.4), ('bargain-paid', 3.3)],
	'withchild': [('born', 5)],
	'drownedlung': [('drowns', 1), ('drowns', 2), ('drowns', 3), ('drowns', 4)],
	'kingsword': [('gets-up', 0.4)]
}
PAGE = '''<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Oathbone: abilities, effects and the rest</title>
<style>
	:root { color-scheme: dark }
	body { margin: 0 auto; max-width: 1080px; padding: 24px 24px 120px; background: #16171a; color: #d9d6cf; font: 15px/1.45 system-ui, sans-serif }
	h1 { font-size: 24px; margin: 0 0 6px }
	nav { display: flex; flex-wrap: wrap; gap: 6px 16px } nav a { color: #d8a657 }
	h2 { font-size: 18px; margin: 36px 0 8px; padding-bottom: 6px; border-bottom: 1px solid #3a3c42 }
	p { max-width: 70ch; color: #aaa69c }
	.row { display: grid; grid-template-columns: minmax(200px, 1fr) 270px 270px 190px; gap: 12px; align-items: center; padding: 7px 8px; border-radius: 6px }
	.row:hover { background: #1f2125 }
	.name { font-weight: 600 }
	.about { display: block; color: #928e85; font-size: 13px; font-weight: 400 }
	.side { display: flex; flex-wrap: wrap; gap: 4px; align-items: center }
	button { font: inherit; font-size: 13px; padding: 4px 9px; border: 1px solid #44474e; border-radius: 5px; background: #26282d; color: inherit; cursor: pointer }
	button:hover { background: #33363d }
	button:focus-visible { outline: 2px solid #d8a657 }
	button.on { background: #d8a657; border-color: #d8a657; color: #16171a }
	.new button.all { border-color: #7a9a6a }
	.bar { position: fixed; inset: auto 0 0; background: #1f2125; border-top: 1px solid #3a3c42; padding: 12px 24px; display: flex; gap: 12px; align-items: center; justify-content: center }
	@media (max-width: 960px) { .row { grid-template-columns: 1fr 1fr } }
</style>
<h1>Abilities, effects and the rest</h1>
<p>Every ability is played as the game plays it: it gathers, goes off, flies, lands, and leaves what it leaves. "Now" is cut from recordings,
"Before" was made by code; where there is no "Before" it was silent. Long waits are cut short. Below are the other new sounds, one by one.
The marks stay in this browser, and "Copy the marks" gives them as text to send back.</p>
<nav></nav>
<main></main>
<div class="bar"><span id="count"></span><button id="copy">Copy the marks</button><button id="stop">Stop</button><span id="said" role="status"></span></div>
<script>
const DATA = __DATA__
const served = location.protocol !== 'file:'
const NEW = served ? '/sounds/' : '../../public/sounds/'
const at = { old: name => `listen/${name}`, new: name => NEW + name }
const marks = JSON.parse(localStorage.getItem('sound-marks') ?? '{}')
let playing = []
let turn = 0
const file = (sound, take) => sound.takes > 1 ? `${sound.name}_${take}.mp3` : `${sound.name}.mp3`
const make = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: cls ?? '' })
function stop() {
	turn++
	for (const one of playing) one.pause()
	playing = []
	for (const one of document.querySelectorAll('.side .on')) one.classList.remove('on')
}
function start(path) {
	const one = new Audio(path)
	playing.push(one)
	return new Promise(done => {
		one.onended = done
		one.onerror = done
		one.onpause = done
		one.play().catch(done)
	})
}
const wait = ms => new Promise(done => setTimeout(done, ms))
async function run(button, what) {
	stop()
	const mine = turn
	button.classList.add('on')
	for (const step of what) {
		await step()
		if (turn !== mine) return
		await wait(180)
		if (turn !== mine) return
	}
	button.classList.remove('on')
}
function side(which, sound) {
	const box = make('div', '', `side ${which}`)
	if (which === 'old' && !sound.was) return box
	const count = which === 'old' ? sound.was : sound.takes
	const of = { name: sound.name, takes: count }
	const takes = Array.from({ length: count }, (_, i) => () => start(at[which](file(of, i + 1))))
	const all = make('button', which === 'old' ? 'Old' : 'New', 'all')
	all.onclick = () => run(all, takes)
	box.append(all)
	if (count > 1) takes.forEach((take, i) => {
		const one = make('button', String(i + 1))
		one.setAttribute('aria-label', `${sound.name}, ${which}, take ${i + 1}`)
		one.onclick = () => run(one, [take])
		box.append(one)
	})
	return box
}
function count() {
	const names = [...new Set([...DATA.peoples.flatMap(people => people.abilities.map(one => one.id)), ...DATA.groups.flatMap(group => group.sounds.map(sound => sound.name))])]
	document.querySelector('#count').textContent = `${names.filter(name => marks[name]).length} of ${names.length} marked`
}
function choice(name) {
	const box = make('div', '', 'side')
	const buttons = ['new', 'old'].map(which => {
		const one = make('button', `Keep ${which}`)
		one.onclick = () => {
			if (marks[name] === which) delete marks[name]
			else marks[name] = which
			localStorage.setItem('sound-marks', JSON.stringify(marks))
			show()
			count()
		}
		return [which, one]
	})
	const show = () => buttons.forEach(([which, one]) => {
		one.style.cssText = marks[name] === which ? 'background:#d8a657;color:#16171a' : ''
		one.setAttribute('aria-pressed', String(marks[name] === which))
	})
	show()
	box.append(...buttons.map(([, one]) => one))
	return box
}
function row(name, about, ...sides) {
	const line = make('div', '', 'row')
	const title = make('div', name, 'name')
	title.append(make('span', about, 'about'))
	line.append(title, ...sides)
	return line
}
const main = document.querySelector('main')
const nav = document.querySelector('nav')
function head(title) {
	const at = make('h2', title)
	at.id = title.toLowerCase().replace(/[^a-z]+/g, '-')
	nav.append(Object.assign(make('a', title), { href: `#${at.id}` }))
	main.append(at)
}
let round = 0
function whole(which, steps) {
	const box = make('div', '', `side ${which}`)
	const heard = steps.filter(step => step[which])
	if (!heard.length) return box
	const all = make('button', which === 'old' ? 'Before' : 'Now', 'all')
	all.onclick = () => run(all, [async () => {
		const mine = turn
		round++
		await Promise.all(heard.map(async (step, i) => {
			await wait(step.at * 1000)
			if (turn === mine) await start(at[which](file({ name: step.sound, takes: step[which] }, 1 + (round + i) % step[which])))
		}))
	}])
	box.append(all)
	return box
}
for (const people of DATA.peoples) {
	head(people.title)
	for (const one of people.abilities) main.append(row(one.name, one.about, whole('old', one.steps), whole('new', one.steps), choice(one.id)))
}
for (const group of DATA.groups) {
	head(group.title)
	for (const sound of group.sounds) main.append(row(sound.name, sound.about, side('old', sound), side('new', sound), choice(sound.name)))
}
count()
document.querySelector('#stop').onclick = stop
document.querySelector('#copy').onclick = async () => {
	const text = ['new', 'old'].map(which => `keep ${which}: ${Object.keys(marks).filter(name => marks[name] === which).join(' ') || 'none'}`).join('\\n')
	const said = document.querySelector('#said')
	try {
		await navigator.clipboard.writeText(text)
		said.textContent = 'Copied'
	} catch {
		prompt('The marks, to copy:', text)
	}
}
</script>
</html>
'''


def peoples(was):
	"""Every ability as it is heard, by whose it is; before them all the ultimates of the demons and of the heroes"""
	app = os.path.join(HERE, '..', '..')
	said = subprocess.run(['npx', 'tsx', '--conditions=@v12-engine/source', 'art/sounds/abilities.ts'], cwd=app, capture_output=True, text=True, check=True)
	abilities = json.loads(said.stdout[said.stdout.index('[{'):])
	heard = []
	for one in abilities:
		id_, casts = one['id'], one.get('casts', 0)
		steps = [(f'gathers-{one["race"]}', 0)] if one['ultimate'] else []
		if id_ in build.BOOK and 'casts' in one:
			steps.append((id_, casts))
		steps += [(sound, casts + after) for sound, after in [*LANDS.get(id_, []), *LEAVES.get(id_, [])]]
		if not steps:
			continue
		rows = [{'sound': sound, 'at': round(at, 2), 'new': build.BOOK[sound].takes, 'old': was.get(sound, 0)} for sound, at in steps]
		about = f'{one["unit"]}. {one["says"].split(" Its first level")[0]}'
		heard.append({**one, 'about': about, 'steps': rows})
	great = [one for one in heard if one['ultimate']]
	great.sort(key=lambda one: one['race'] != 'dreadmarrow')
	own = [{'title': title, 'abilities': [one for one in heard if one['race'] == race and not one['ultimate']]} for race, title in PEOPLE.items()]
	return [{'title': 'Ultimates', 'abilities': great}, own[-1], *own[:-1]]


def main(before):
	with open(USED) as file:
		used = json.load(file)
	with open(os.path.join(os.path.dirname(os.path.normpath(before)), 'sounds.json')) as file:
		was = json.load(file)
	folk = peoples(was)
	in_abilities = {one['id'] for people in folk for one in people['abilities']} | {name for name in build.BOOK if name.startswith('gathers-')}
	groups = {module: [] for module in HEADS}
	olds = os.path.join(HERE, 'listen')
	shutil.rmtree(olds, ignore_errors=True)
	os.makedirs(olds)
	for name, entry in build.BOOK.items():
		module = entry.make.__module__
		if name not in used:
			continue
		if module in HEADS and name not in in_abilities:
			about = (inspect.getdoc(entry.make) or '').split(' (`')[0]
			groups[module].append({'name': name, 'takes': entry.takes, 'was': was.get(name, 0), 'about': about})
		elif module in SETTLED and not any(step['sound'] == name for people in folk for one in people['abilities'] for step in one['steps']):
			continue
		for take in range(1, was.get(name, 0) + 1):
			file = f'{name}_{take}.mp3' if was[name] > 1 else f'{name}.mp3'
			shutil.copyfile(os.path.join(before, file), os.path.join(olds, file))
	data = {'peoples': folk, 'groups': [{'title': HEADS[module], 'sounds': sounds} for module, sounds in groups.items() if sounds]}
	with open(os.path.join(HERE, 'listen.html'), 'w') as file:
		file.write(PAGE.replace('__DATA__', json.dumps(data, ensure_ascii=False)))
	print(sum(len(people['abilities']) for people in folk), 'abilities and', sum(len(sounds) for sounds in groups.values()), 'sounds on the page')


if __name__ == '__main__':
	main(sys.argv[1])
