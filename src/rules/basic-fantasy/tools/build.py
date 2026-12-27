#!/usr/bin/env python3
"""Turns the pages of Basic Fantasy into data files. Text: CC BY-SA 4.0, https://www.basicfantasy.org

python3 -I src/rules/basic-fantasy/tools/build.py <folder of github.com/jmhimara/bfrpg> src/rules/basic-fantasy/data
"""
import json
import os
import re
import sys

SOURCE, OUT = sys.argv[1], sys.argv[2]


def read(path):
    return open(os.path.join(SOURCE, path), encoding='utf-8').read()


def slug(text):
    return re.sub(r'[^a-z0-9]+', '-', text.lower().replace("'", '').replace('’', '')).strip('-')


def quotes(text):
    text = re.sub(r'"([^"]*)"', r'“\1”', text.replace('–', ', ').replace('—', ', '))
    text = re.sub(r"(\d)['’](?!\w)", r'\1 ft', text)
    text = re.sub(r'(\d)”(?=[ .,)])', r'\1 inches', text)
    text = re.sub(r"(ft|feet) foot", r'\1', text)
    return text.replace("'", '’').replace(' ,', ',')


def prose(block):
    """Paragraphs without the page's own machinery: links, tables, tags."""
    block = re.sub(r'```.*?```', '', block, flags=re.S)
    block = re.sub(r'<[^>]+>', '', block)
    block = re.sub(r'!\[[^\]]*\]\([^)]*\)(\{[^}]*\})?', '', block)
    block = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', block).replace('^', '')
    paragraphs = []
    for part in re.split(r'\n\s*\n', block):
        lines = [line.strip() for line in part.split('\n') if line.strip()]
        lines = [line for line in lines if not re.match(r'[|+:]|TOP$|#|Inputs|viewof|:::', line)]
        text = quotes(re.sub(r'\s+', ' ', ' '.join(lines)))
        if text:
            paragraphs.append(text)
    return paragraphs


def write(name, rows):
    with open(os.path.join(OUT, f'{name}.json'), 'w', encoding='utf-8') as file:
        file.write('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n')
    print(name, len(rows))


def spells():
    rows = []
    for block in re.split(r'\n## ', read('allSpells.qmd'))[1:]:
        name, body = block.split('\n', 1)
        name = name.strip()
        find = lambda word: (re.search(rf'^{word}:\s*(.+)$', body, re.M) or [None, ''])[1].strip()
        levels = {}
        for who, level in re.findall(r'\b(Cleric|Magic[- ]User)s? (\d)', body[:260]):
            levels['mu' if who.startswith('M') else 'cl'] = int(level)
        text = [p for p in prose(body) if not re.match(r'(Range|Duration):|(Cleric|Magic[- ]User) \d', p)]
        rows.append({k: v for k, v in {'id': slug(name), 'name': quotes(name.rstrip('*')), 'rev': 1 if name.endswith('*') else 0, **levels, 'r': quotes(find('Range')), 'd': quotes(find('Duration')), 't': text}.items() if v})
    return rows


AB = [(1, 1), (2, 2), (3, 3), (4, 4), (5, 5), (6, 6), (7, 7), (9, 8), (11, 9), (13, 10), (15, 11), (19, 12), (23, 13), (27, 14), (31, 15)]
DICE = r'\d+d\d+(?:[+-]\d+(?!d))?'


def number(text, usual=0):
    found = re.search(r'\d[\d,]*', text or '')
    return int(found[0].replace(',', '')) if found else usual


def nice(name):
    name = re.sub(r'\s*\([^)]*\)', '', name.replace('*', '')).strip()
    parts = [part.strip() for part in name.split(',')]
    if len(parts) == 2:
        first, second = parts
        if first == 'Dragon':
            return f'{second} Dragon'
        if first == 'Lycanthrope':
            return second
        if first in ('Dinosaur', 'Snake', 'Lizard', 'Fish', 'Trollkin') and first != 'Trollkin' and second not in ('Pit Viper',):
            return second if first == 'Dinosaur' else second if second in ('Python', 'Giant Rattlesnake', 'Spitting Cobra') else f'{second} {first}' if first in ('Lizard', 'Snake') and second in ('Sea', 'Giant Draco') else second
        return f'{second} {first}'
    return parts[-1] if parts[0] == 'Snake' else name


def attacks(kinds, damage):
    """[name, how often, dice, rest] for "2 claws/1 bite + hug" and "1d4/1d4/1d6 + 2d6 hug"."""
    first = re.split(r'\s+or\s+(?=\d)', kinds)[0]
    names = []
    for part in re.split(r'/|, ?|\s\+\s(?=\d)', first):
        found = re.match(r'\s*(\d+)?\s*(.*)', part)
        name = re.sub(r'\(.*?\)|\+.*|\bon \d.*', '', found[2]).strip() or 'attack'
        names += [name] * min(8, int(found[1] or 1))
    pieces = [piece.strip() for piece in re.split(r'/(?=\d+d|petr|poison|grab)|, ', damage) if piece.strip()]
    rows = []

    def add(name, dice, extra, times=1):
        name = re.sub(r's$', '', name) if name not in ('horns', 'goat horns') else name
        for row in rows:
            if row[0] == name and row[2] == dice:
                row[1] += times
                return
        rows.append([name, times, dice, extra])

    if len(pieces) == len(names):
        for name, piece in zip(names, pieces):
            dice = re.search(DICE, piece)
            add(name, dice[0] if dice else '', re.sub(DICE, '', piece, count=1).strip(' +'))
    else:
        for piece in re.split(r', | or ', damage):
            for found in re.finditer(rf'({DICE})\s*([a-z]+)?', piece):
                word = found[2] if found[2] and found[2] not in ('or', 'per', 'if', 'all', 'at') else None
                known = next((name for name in names if word and word.rstrip('s') in name), None)
                name = known or word or names[0]
                times = names.count(name) if name in names else 1
                add(name, found[1], '', times)
                break
    return rows


# Entries that the page writes in a way of their own.
FIXES = {
    'plains-dragon': {'at': [['claw', 2, '1d6', ''], ['bite', 1, '2d10', 'or breath'], ['tail', 1, '1d8', '']]},
    'cloud-dragon': {'at': [['claw', 2, '2d4', ''], ['bite', 1, '6d6', 'or breath'], ['tail', 1, '2d4', '']]},
    'minotaur': {'at': [['gore', 1, '1d6', ''], ['bite', 1, '1d6', ''], ['weapon', 1, '1d6+2', 'instead of gore and bite']]},
    'wyvern': {'at': [['bite', 1, '2d8', ''], ['talon', 2, '1d10', 'instead of the bite'], ['stinger', 1, '1d6', 'poison']]},
    'triceratops': {'at': [['gore', 1, '3d6', ''], ['trample', 1, '3d6', 'instead of the gore']]},
    'stegosaurus': {'at': [['tail', 1, '2d8', ''], ['bite', 1, '1d6', ''], ['trample', 1, '2d8', 'instead of tail and bite']]},
    'blood-rose': {'at': [['stalk', 1, '1d6', 'blood drain, 1d6 each round']]},
    'hydra': {'at': [['bite', 5, '1d10', 'one for each head']]},
    'ghoul': {'at': [['claw', 2, '1d4', 'paralysis'], ['bite', 1, '1d4', 'paralysis']]},
    'ghast': {'at': [['claw', 2, '1d4', 'paralysis, stench'], ['bite', 1, '1d4', 'paralysis, stench']]},
    'giant-octopus': {'at': [['tentacle', 8, '1d4', ''], ['bite', 1, '1d6', '']]},
    'giant-male-squid': {'at': [['tentacle', 8, '1d4', ''], ['bite', 1, '1d10', '']]},
    'giant-female-squid': {'at': [['tentacle', 8, '1d4', ''], ['bite', 1, '1d12', '']]},
    'tentacle-worm': {'at': [['tentacle', 6, '', 'paralysis']]},
    'common-deceiver': {'at': [['snake bite', 1, '1d6', ''], ['panther bite', 2, '1d8', '']]},
    'greater-deceiver': {'at': [['snake bite', 1, '1d6', 'poison'], ['panther bite', 2, '2d6', '']]},
    'owlbear': {'at': [['claw', 2, '1d8', ''], ['bite', 1, '1d8', '2d8 hug']]},
    'greater-basilisk': {'at': [['bite', 1, '1d12', 'poison'], ['gaze', 1, '', 'petrification']]},
    'giant-frog': {'at': [['bite', 1, '1d4+1', ''], ['tongue', 1, '', 'grab']]},
    'sand-salamander': {'ab': 7},
    'infant-trollkin': {'xp': 37}, 'juvenile-trollkin': {'xp': 175}, 'adolescent-trollkin': {'xp': 405},
    **{name: {'at': [['butt', 1, '1d4', ''], ['trample', 1, '2d4', 'instead of the butt']]} for name in ('cattle', 'aurochs', 'bison')},
}


def monsters():
    blocks = {}
    for block in re.split(r'<div class="monster"', read('monstersAll.qmd'))[1:]:
        text = prose(re.sub(r'^## .*$', '', block.split('>', 1)[1], flags=re.M))
        for name in re.findall(r'data-tag\d*="([^"]+)"', block.split('>', 1)[0]):
            blocks[slug(name)] = text
        header = re.search(r'^\|(.+)\|\s*$', block, re.M)
        for cell in header[1].split('|') if header else []:
            blocks[slug(cell)] = text
        title = re.search(r'^##+ (.+)$', block, re.M)
        blocks[slug(title[1]).replace('lighting', 'lightning') if title else ''] = text
    rows, before = [], {}
    source = json.loads(read('monsters.json'))
    order = ['Air', 'Cold', 'Earth', 'Fire', 'Lightning', 'Metal', 'Water', 'Wood']
    counter = 0
    for raw in source:
        cells = {re.sub(r'[^a-z]', '', key.lower()): str(value).replace('’', "'").strip(' –-') if key != 'Name' else str(value).replace('’', "'").strip() for key, value in raw.items()}
        words = lambda text: set(re.findall(r'[A-Za-z]{3,}', text)) - {'Giant', 'Normal', 'Common'}
        family = words(cells['name']) & words(before.get('name', '')) or cells['name'] in ('Emu', 'African Elephant', 'Mastodon', 'Aurochs', 'Bison')
        for key in before:
            value = cells.get(key, '')
            if not value or 'same' in value.lower() and len(value) < 8:
                cells[key] = before[key] if family else value
        before = dict(cells)
        name = cells['name']
        text = blocks.get(slug(name)) or blocks.get(slug(name.split('(')[0])) or []
        if 'Elemental' in name:
            text = blocks.get(f'elemental-{order[counter // 3].lower()}', text)
            name = f'{["Lesser", "Common", "Greater"][counter % 3]} {order[counter // 3]} Elemental'
            counter += 1
        else:
            name = nice(name)
        hd = cells['hitdice']
        special = hd.count('*')
        low = re.search(r'1d4|½|1/2', hd)
        one = re.search(r'1 (Hit Point|hp)', hd)
        size = 0 if low or one else number(hd, 1)
        plus = re.search(r'^\d+([+-]\d+)', hd)
        ab = re.search(r'\(\+(\d+)\)', hd)
        bonus = 0 if size == 0 or hd.startswith('1-1') else next((value for limit, value in AB if size <= limit), 16)
        ac = number(cells['armorclass'], 10)
        move = {}
        for kind, feet in re.findall(r"(?:(Fly|Swim|Burrow|Web|Unarmored|Human Form)\s*)?(\d+)\s?(?:'|\()", re.sub(r"\(\d+'[^)]*\)|\(not armor\)", '', cells.get('movement', '')), re.I):
            move.setdefault((kind or 'walk').lower(), int(feet))
        rows.append({k: v for k, v in {
            'id': slug(name), 'name': quotes(name), 'ac': ac, 'need': 's' if '(s)' in cells['armorclass'] else 'm' if '(m)' in cells['armorclass'] else '',
            'hd': size, 'plus': int(plus[1]) if plus else 0, 'hp': 1 if one else 0, 'sp': special, 'ab': int(ab[1]) if ab else bonus,
            'at': attacks(cells.get('noofattacks', ''), cells.get('damage', '')), 'as': quotes(cells.get('noofattacks', '')), 'dm': quotes(cells.get('damage', '')),
            'mv': move, 'no': quotes(cells.get('noappearing', '')), 'sv': quotes(cells.get('saveas', '')), 'ml': number(cells.get('morale', ''), 12), 'tt': quotes(cells.get('treasuretype', '')), 'xp': number(cells.get('xp', '')),
            't': text,
        }.items() if v or k == 'hd'})
    for row in rows:
        if row['id'] in FIXES:
            row.update(FIXES[row['id']])
        for attack in row.get('at', []):
            attack[0] = {'hoove': 'hoof', 'special': 'strike', 'Special': 'special'}.get(attack[0], attack[0])
    seen = set()
    return [row for row in rows if not (row['id'] in seen or seen.add(row['id']))]


def items():
    text = read('magicItems.qmd')
    text = text[text.index('### Potions\n', text.index('## Explanation of Magic Items')):]
    kinds = {'Potions': 'Potion', 'Scrolls': 'Scroll', 'Rings': 'Ring', 'Wands, Staves and Rods': 'Wand or staff', 'Miscellaneous Item Effects': 'Wondrous', 'Rare Items': 'Rare', 'Devices for Summoning Elementals': 'Rare'}
    rows, seen = [], set()
    for section in re.split(r'\n?### ', text)[1:]:
        title, body = section.split('\n', 1)
        kind = kinds.get(title.strip())
        if not kind:
            continue
        body = re.sub(r'\n(?=\*\*[A-Z][^*\n]+\*\*\s*:|\*\*[A-Z][^*\n]+:\*\*)', '\n\n', body)
        now = None
        for paragraph in prose(body):
            found = re.match(r'\*\*([^*]+?):?\*\*:?\s*(.+)', paragraph)
            if found and (f'**{found[1]}:**' in paragraph or f'**{found[1]}**:' in paragraph):
                name = found[1].strip()
                full = f'Potion of {name}' if kind == 'Potion' and not name.startswith('Potion') else f'Ring of {name}' if kind == 'Ring' else f'Item of {name}' if kind == 'Wondrous' else name
                now = {'id': slug(full), 'name': full, 'k': kind, 't': [found[2]]}
                if now['id'] in seen:
                    now['id'] += '-2'
                seen.add(now['id'])
                rows.append(now)
            elif now:
                now['t'].append(paragraph)
    return rows



def classes():
    """Experience, hit dice, attack bonus, spells and saving throws for every level, thief abilities and turning."""
    text = read('class.qmd')
    rows = lambda part: [[cell.strip() for cell in line.strip().strip('|').split('|')] for line in part.split('\n') if re.match(r'\|\s*\**(\d|NM)', line)]
    result = {}
    for title, key in (('## Cleric', 'cleric'), ('## Fighter', 'fighter'), ('## Magic Users', 'magic-user'), ('## Thief\n', 'thief')):
        part = re.split(r'\n## ', text[text.index(title) + 3:])[0]
        levels, saves = [row for row in rows(part) if '**' not in row[0]], [row for row in rows(part) if '**' in row[0]]
        kind = {'levels': [], 'saves': {}}
        for row in levels[:20]:
            entry = {'xp': int(row[1].replace(',', '')), 'ab': int(row[3])}
            slots = [int(cell) if cell.isdigit() else 0 for cell in row[4:10]]
            if any(slots):
                entry['slots'] = slots
            kind['levels'].append(entry)
        for row in saves:
            name = row[0].strip('* ')
            low, high = (name.split('-') + [name])[:2] if '-' in name else (name, name)
            for level in ([0] if name == 'NM' else range(int(low), int(high) + 1)):
                kind['saves'][level] = [int(cell) for cell in row[1:6]]
        result[key] = kind
        if key == 'thief':
            result['skills'] = [[int(cell) for cell in row[1:8]] for row in levels[20:40]]
    turning = read('combat.qmd').split('| Cleric Lvl |')[1]
    result['turning'] = [row[1:10] for row in rows(turning)[:20]]
    return result


write('classes', [classes()])
write('spells', spells())
write('monsters', monsters())
write('items', items())
