"""Turns the Dungeon World text (CC BY 3.0) into data files.

    python3 -I tools/build.py <copy of github.com/acodispo/dungeon-world-html-srd> data

Monsters and spells that its LICENSE lists as Open Game Content are left out. Our spells are in our own words.
"""
import html
import json
import re
import sys
import unicodedata
from pathlib import Path

SOURCE, TARGET = Path(sys.argv[1]) / 'content', Path(sys.argv[2])
LICENSE = (SOURCE.parent / 'LICENSE').read_text('utf-8')
OPEN_GAME = {'girallon'} | {line.strip().lower() for line in re.search(r'monsters are open game content:\n(.+?)\n\n', LICENSE, re.S)[1].split('\n')}
CLASSES = ['bard', 'cleric', 'druid', 'fighter', 'paladin', 'ranger', 'thief', 'wizard']


def slug(text):
    text = ''.join(letter for letter in unicodedata.normalize('NFKD', text) if not unicodedata.combining(letter))
    return re.sub(r'[^a-z0-9]+', '-', re.sub(r"[’']", '', text.lower())).strip('-')


def words(text):
    """HTML to Markdown, without anything we do not need."""
    text = re.sub(r'<strong>\s*(.*?)\s*</strong>', r'**\1**', text, flags=re.S)
    text = re.sub(r'<em>\s*(.*?)\s*</em>', r'*\1*', text, flags=re.S)
    text = re.sub(r'<li[^>]*>', '\n- ', text)
    text = re.sub(r'</(p|ul|ol)>', '\n\n', text)
    text = html.unescape(re.sub(r'<[^>]+>', '', text))
    text = re.sub(r'\s*—\s*', ', ', text)
    text = re.sub(r'✴\s*On a', 'On a', text)
    text = text.replace('✴', '').replace('_______________', '_____')
    text = re.sub(r'_{3,}', '…', text)
    text = re.sub(r'(\d)-(\d)', r'\1–\2', text)
    text = re.sub(r"(\w)'(\w)", r'\1’\2', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r' *\n *', '\n', text)
    text = re.sub(r'\n(?=- )\n*', '\n', re.sub(r'\n{2,}', '\n\n', text)).strip()
    # One empty line before a list, none inside it.
    text = re.sub(r'([^\n])\n(?=- )', r'\1\n\n', text)
    while re.search(r'(^|\n)(- [^\n]+)\n\n(?=- )', text):
        text = re.sub(r'(^|\n)(- [^\n]+)\n\n(?=- )', r'\1\2\n', text)
    return text


def bullets(text):
    return [words(item) for item in re.findall(r'<li[^>]*>(.*?)</li>', text, re.S)]


def section(text, title):
    found = re.search(rf'<h2[^>]*>\s*{title}\s*</h2>(.*?)(?=<h2|\Z)', text, re.S)
    return found[1] if found else ''


def moves(text):
    rows = []
    for name, body in re.findall(r'<h3[^>]*>(.*?)</h3>(.*?)(?=<h3|<p class="Instructions|\Z)', text, re.S):
        name = words(name)
        body = words(re.sub(r'<h2.*', '', body, flags=re.S))
        row = {'id': slug(re.sub(r'\s*\((Str|Dex|Con|Int|Wis|Cha)\)', '', name, flags=re.I)), 'name': re.sub(r'\s*\((Str|Dex|Con|Int|Wis|Cha)\)', '', name, flags=re.I)}
        for word, key in (('Replaces', 'replaces'), ('Requires', 'requires')):
            found = re.search(rf'\**{word}:?\**:?\s*(.+)', body)
            if found and body.index(found[0]) < 5:
                row[key] = slug(found[1].strip('* '))
                body = body.replace(found[0], '', 1).strip()
        stat = re.search(r'roll\s*\+\s*(Str|Dex|Con|Int|Wis|Cha)\b', body, re.I)
        if stat:
            row['stat'] = stat[1].lower()
        row['t'] = body
        rows.append(row)
    return rows


def classes():
    rows = []
    for name in CLASSES:
        text = (SOURCE / 'classes' / f'{name}.html').read_text('utf-8')
        stats = section(text, 'Stats')
        start = section(text, 'Starting Moves')
        split = start.index('You start with these moves')
        advanced = section(text, 'Advanced Moves')
        high = re.search(r'When you gain a level from 6', advanced)
        names = {}
        for race, listed in re.findall(r'<em>(.*?)</em>:?(.*?)</p>', section(text, 'Names'), re.S):
            names[slug(words(race))] = [entry.strip() for entry in words(listed).strip(': ').split(',') if entry.strip()]
        looks = [[part.strip() for part in re.split(r',\s*(?:or\s+)?|\s+or\s+', words(line)) if part.strip()] for line in re.findall(r'<p[^>]*>(.*?)</p>', section(text, 'Look'), re.S)[1:]]
        rows.append({
            'id': name,
            'hp': int(re.search(r'HP is (\d+)', words(stats))[1]),
            'die': int(re.search(r'd(\d+)', words(stats[stats.index('base damage'):]))[1]),
            'load': int(re.search(r'load is (\d+)', words(section(text, 'Gear')))[1]),
            'names': names,
            'looks': looks,
            'races': moves(start[:split]),
            'moves': moves(start[split:]),
            'alignments': moves(section(text, 'Alignment')),
            'bonds': [words(line) for line in re.findall(r'<p[^>]*>(.*?)</p>', section(text, 'Bonds'), re.S)[1:]],
            'advanced': moves(advanced[:high.start()]) + [{**row, 'high': 1} for row in moves(advanced[high.start():])],
        })
    return rows


def basic():
    text = (SOURCE / 'moves.html').read_text('utf-8')
    text = re.sub(r'(</?)h1', r'\1h2', re.sub(r'(</?)h2', r'\1h3', text))
    rows = []
    for title, kind in (('Basic Moves', 'Basic'), ('Special Moves', 'Special')):
        for row in moves(section(text, title)):
            rows.append({**row, 'kind': kind})
    return rows


def monsters():
    rows = []
    for path in sorted((SOURCE / 'monsters').glob('*.html')):
        if path.stem == 'overview':
            continue
        text = path.read_text('utf-8')
        text = re.sub(r'<p class="MonsterName">(.*?)</p>', r'<h3 class="MonsterName">\1</h3>', text, flags=re.S)
        for entry in re.split(r'<h[23][^>]*>', text)[1:]:
            title, _, body = re.split(r'(</h[23]>)', entry, maxsplit=1)
            tags = re.search(r'<span class="Tags">(.*?)</span>', title, re.S)
            name, tags = words(re.sub(r'<span.*', '', title, flags=re.S)), tags[1] if tags else ''
            if 'MonsterDescription' not in body and 'Instinct' not in body:
                continue
            if name.lower() in OPEN_GAME or any(name.lower() in entry or entry in name.lower() for entry in OPEN_GAME if len(entry) > 5):
                continue
            stats = [words(line) for line in re.findall(r'<p class="MonsterStats">(.*?)</p>', body, re.S)]
            line = stats[0] if stats else ''
            attack = re.match(r'(.*?)\s*\((.*?)\)(?=\s*[,;]|\s*$)', line)
            hp, armor = re.search(r'(\d+) HP', line), re.search(r'(\d+) [Aa]rmor(?:$|[^)]*$)', line)
            quality = re.search(r'<p class="MonsterQualities">(.*?)</p>', body, re.S)
            described = words(' '.join(re.findall(r'<p class="MonsterDescription">.*?</p>', body, re.S)))
            instinct = re.search(r'\*Instinct\*:?\s*([^\n]+)', described)
            rows.append({key: value for key, value in {
                'id': slug(name), 'name': name, 'tags': [tag.strip() for tag in words(tags).split(',') if tag.strip()], 'home': path.stem,
                'attack': attack[1] if attack else '', 'dice': attack[2] if attack else '', 'hp': int(hp[1]) if hp else 0, 'armor': int(armor[1]) if armor else 0,
                'reach': stats[1] if len(stats) > 1 else '', 'q': words(re.sub(r'<strong>.*?</strong>', '', quality[1])) if quality else '',
                't': described[:instinct.start()].strip() if instinct else described, 'instinct': instinct[1].strip().rstrip('.') if instinct else '',
                'moves': bullets(body),
            }.items() if value or key in ('hp', 'armor')})
    return rows


def write(name, rows):
    lines = ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows)
    (TARGET / f'{name}.json').write_text(f'[\n{lines}\n]\n', 'utf-8')
    print(name, len(rows))


write('classes', classes())
write('moves', basic())
write('monsters', monsters())
