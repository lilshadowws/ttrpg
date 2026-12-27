#!/usr/bin/env python3
"""Turns the free fifth edition rules into the JSON files that the app loads.

The texts are the System Reference Documents 5.1 and 5.2.1 by Wizards of the Coast (CC BY 4.0), taken from two community
databases: https://github.com/5e-bits/5e-database and https://github.com/open5e/open5e-api.

    python3 -I build.py <5e-database> <open5e-api> <output folder>

Everything this script corrects (typing errors in the databases, wrong levels) is listed in FIXES and LEVELS.
"""
import collections
import json
import os
import re
import sys

BITS, OPEN, OUT = sys.argv[1:4]
YEARS = {'2024': 'srd-2024', '2014': 'srd-2014'}


def bits(year, name):
    return json.load(open(f'{BITS}/src/{year}/en/5e-SRD-{name}.json', encoding='utf-8'))


def open5e(year, name):
    path = f'{OPEN}/data/v2/wizards-of-the-coast/{YEARS[year]}/{name}.json'
    return [{'pk': row['pk'], **row['fields']} for row in json.load(open(path, encoding='utf-8'))]


def slug(text):
    text = text.lower().replace('’', '').replace("'", '').replace('é', 'e').replace('û', 'u')
    return re.sub(r'[^a-z0-9]+', '-', text).strip('-')


# ---------------------------------------------------------------------------------------------- clean text

FIXES = {
    'Studdied Attacks': 'Studied Attacks',
    'Unarmoed Movement': 'Unarmored Movement',
    'Magic Cunning': 'Magical Cunning',
    'Ar mor': 'Armor',
    'ar mor': 'armor',
}
WORDS = collections.Counter()


def learn(texts):
    for text in texts:
        for word in re.findall(r"[A-Za-z]+", text or ''):
            WORDS[word.lower()] += 1


def mend(text):
    """Joins words that a line break had split: "ex- pended", "Blud- geoning"."""
    def join(match):
        left, right = match.group(1), match.group(2)
        whole = (left + right).lower()
        if right.lower() in ('and', 'or', 'to') or WORDS[whole] < 2:
            return match.group(0)
        return left + right
    return re.sub(r'\b([A-Za-z]+)- ([a-z]+)\b', join, text)


def split_words(text):
    """Takes words apart that have run together: "expendthe wand"."""
    def split(match):
        word = match.group(0)
        if WORDS[word.lower()] > 2:
            return word
        for at in range(2, len(word) - 1):
            left, right = word[:at], word[at:]
            if right in LITTLE and WORDS[left.lower()] > 5:
                return f'{left} {right}'
        return word
    return re.sub(r'\b[A-Za-z]{6,}\b', split, text)


LITTLE = {'the', 'and', 'you', 'your', 'with', 'from', 'that', 'this'}


def headings(text):
    """A sentence of nothing but capitalised words was a heading in the book: "Metal Shell. You can ..."."""
    word = r'(?:[A-Z][A-Za-z’-]+|\d+(?:d\d+)?)'
    small = r'(?:of|the|and|to|a|in|or|with|for)'
    return re.sub(rf'(?:(?<=[.:!)] )|(?<=\n)|^)({word}(?: (?:{word}|{small})){{0,5}})\. (?=[A-Z])', lambda m: m.group(0) if m.group(1) in ORDINARY else f'\n\n**{m.group(1)}.** ', text)


ORDINARY = {'Hit Points', 'Armor Class', 'The DM', 'DM'}


def clean(text):
    if not text:
        return ''
    if isinstance(text, list):
        text = '\n\n'.join(text)
    for wrong, right in FIXES.items():
        text = text.replace(wrong, right)
    text = mend(text)
    text = text.replace('\u00a0', ' ').replace('\u2019', '’').replace("'", '’').replace('\u2212', '−')
    text = split_words(text)
    # "*Name.* text" in the middle of a paragraph starts a new one.
    text = re.sub(r'(?<=[.:!)]) +\*{1,3}([A-Z][^*\n]{2,60}?[.:])\*{1,3} ?', r'\n\n**\1** ', text)
    text = re.sub(r'^\*{1,3}([A-Z][^*\n]{2,60}?[.:])\*{1,3} ?', r'**\1** ', text, flags=re.M)
    text = re.sub(r'\*\*_([^_*\n]+?)([.:]?)_\*\*([.:]?)', lambda m: f'**{m.group(1)}{m.group(2) or m.group(3) or "."}**', text)
    text = re.sub(r'[ \t]+\n', '\n', text)
    text = re.sub(r'\n[ \t]+(?=\S)', '\n', text)
    text = re.sub(r'[ \t]{2,}', ' ', text)
    # Markdown needs an empty line between paragraphs. Lists and tables stay together.
    text = re.sub(r'(?<!\n)\n(?=[^\n|#-])(?!\d+\. )', '\n\n', text)
    text = re.sub(r'(?<=[^\n])\n(?=\|)(?<!\|\n)', '\n\n', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def write(year, name, rows):
    folder = f'{OUT}/{year}'
    os.makedirs(folder, exist_ok=True)
    with open(f'{folder}/{name}.json', 'w', encoding='utf-8') as file:
        file.write('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n')
    print(f'{year}/{name}: {len(rows)} rows, {os.path.getsize(f"{folder}/{name}.json") // 1024} KB')


def title(name):
    """The rules sort by the thing itself: "Clothes, Fine". On a sheet it reads better the right way round."""
    name = name.replace("'", '’').strip()
    match = re.match(r'^([^,(]+), ([^,(]+?)( \(.*\))?$', name)
    if not match:
        return name
    thing, kind, more = match[1], match[2], match[3] or ''
    if kind.startswith('+'):
        return f'{thing} {kind}{more}'
    if kind.startswith('Level') or kind == 'Cantrip':
        return f'{thing} ({kind.lower()}){more}'
    if kind.islower():
        return f'{kind[0].upper()}{kind[1:]} {thing.lower()}{more}'
    return f'{kind} {thing}{more}'


def tidy(row):
    """Leaves out what is empty."""
    return {key: value for key, value in row.items() if value not in (None, '', [], {}, False)}


# ------------------------------------------------------------------------------------------------- classes

# Where the databases have a wrong or missing level. Key: class or subclass, then feature.
LEVELS = {
    ('monk', 'Deflect Attacks'): [3],
    ('monk', 'Stunning Strike'): [5],
    ('draconic-sorcery', 'Dragon Companion'): [18],
    ('bard', 'Expertise'): [2, 9],
    ('bard', 'Bard Subclass'): [3],
}
LEVELS_2014 = {
    ('monk', 'Ki'): [2],
    ('monk', 'Martial Arts'): [1],
    ('monk', 'Unarmored Movement'): [2, 9],
    ('rogue', 'Sneak Attack'): [1],
    ('druid', 'Timeless Body'): [18],
}
SKIP_FEATURES = re.compile(r'^(Core .* Traits|(?!Expanded).* Spell List|Cantrips Known|Cleric Subclasses|Proficiency Bonus|\d\w\w)$')
RENAMED = {'Life Domain Spells (table)': 'Domain Spells'}


def classes(year):
    items = open5e(year, 'ClassFeatureItem')
    levels, table = collections.defaultdict(list), collections.defaultdict(dict)
    for item in items:
        if item['column_value'] is None:
            levels[item['parent']].append(item['level'])
        else:
            table[item['parent']][item['level']] = item['column_value']
    features = collections.defaultdict(list)
    options = {}
    fixed = LEVELS if year == '2024' else LEVELS_2014
    for row in open5e(year, 'ClassFeature'):
        owner, name = row['parent'].split('_')[1], FIXES.get(row['name'], row['name'])
        name = RENAMED.get(name, name)
        if row.get('feature_type') == 'CLASS_FEATURE_OPTION_LIST':
            options[owner] = row['desc']
            continue
        if row.get('feature_type') == 'CORE_TRAITS_TABLE' and 'Cleric' not in name:
            continue
        if row.get('feature_type') and name != 'Cleric Subclasses':
            continue
        at = fixed.get((owner, name)) or sorted(set(levels.get(row['pk'], [])))
        if SKIP_FEATURES.match(name) or not at:
            continue
        text = clean(row['desc']).replace(' (table)', '')
        if name == 'Domain Spells':
            text = f'You always have these spells prepared, and they don’t count against the number you can prepare.\n\n|{text}'
        features[owner].append({'id': f'{owner}-{slug(name)}', 'n': title(name), 'l': at, 't': text})
    rows = []
    for row in open5e(year, 'CharacterClass'):
        id = row['pk'].split('_')[1]
        parent = row['subclass_of']
        listed = sorted(features[id], key=lambda feature: (feature['l'][0], feature['n']))
        rows.append(tidy({'id': id, 'n': title(row['name']), 'of': parent and parent.split('_')[1], 'f': listed}))
    return rows, options


def option_list(text, year):
    """The invocations and metamagic options: a name in bold or a heading, then its text."""
    parts = re.split(r'\n(?=#{2,6} |\*\*[A-Z][^*\n]+\*\*\s*\n)', '\n' + text)
    rows = []
    for part in parts:
        match = re.match(r'(?:#{2,6} |\*\*)([^\n*]+?)(?:\*\*)?\s*\n(.*)', part.strip(), re.S)
        if match:
            rows.append((match.group(1).strip(), match.group(2).strip()))
    return rows


def options_2014():
    """Invocations, metamagic, fighting styles, pacts and what a hunter chooses. Each is a feature of its own in one of the databases."""
    kinds = [('eldritch-invocation-', 'warlock'), ('metamagic-', 'sorcerer'), ('fighter-fighting-style-', 'style'), ('pact-of-', 'pact'), ('hunters-prey-', 'hunters-prey'),
             ('defensive-tactics-', 'defensive-tactics'), ('multiattack-', 'multiattack'), ('superior-hunters-defense-', 'superior-hunters-defense')]
    rows = []
    for feature in bits('2014', 'Features'):
        found = next((kind for start, kind in kinds if feature['index'].startswith(start) and not re.search(r'-\d$', feature['index'])), None)
        if not found:
            continue
        name = feature['name'].split(': ')[-1]
        needs = [need['feature'].rsplit('/', 1)[1] for need in feature['prerequisites'] if need['type'] == 'feature']
        spell = [need['spell'].rsplit('/', 1)[1] for need in feature['prerequisites'] if need['type'] == 'spell']
        rows.append(tidy({'id': slug(name), 'n': title(name), 'of': found, 'l': feature['level'], 'need': needs and needs[0], 'spell': spell and spell[0], 't': clean('\n\n'.join(feature['desc']))}))
    return rows


# -------------------------------------------------------------------------------------------------- spells

SHORT = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
TIMES = {'action': 'Action', 'bonus-action': 'Bonus Action', 'reaction': 'Reaction'}


def class_spells():
    """The class lists of 5.1. The other database mixes the spells of the subclasses in and leaves out the paladin."""
    lists = {slug(spell['name']): [entry['index'] for entry in spell['classes']] for spell in bits('2014', 'Spells')}
    lists['faerie-fire'] = sorted({*lists['faerie-fire'], 'bard'})
    return lists


def spells(year):
    lists = class_spells() if year == '2014' else {}
    more = collections.defaultdict(dict)
    for option in open5e(year, 'SpellCastingOption'):
        kind = option['type']
        if kind.startswith(('slot_level_', 'player_level_')):
            key = ('s' if kind.startswith('slot') else 'p') + kind.rsplit('_', 1)[1]
            more[option['parent']][key] = {'d': option.get('damage_roll'), 'n': option.get('target_count')}
    rows = []
    for spell in open5e(year, 'Spell'):
        text = clean(spell['desc'])
        healing = bool(re.search(r'regains? (?:a number of )?hit points equal to|regains? \d+d\d+', text, re.I))
        with_modifier = bool(re.search(r'(?:plus|\+) your spellcasting ability modifier', text, re.I))
        dice, times = {}, {}
        for key, value in more[spell['pk']].items():
            if value['d'] and value['d'] != spell['damage_roll']:
                dice[key] = value['d'].replace(' ', '')
            if value['n'] and value['n'] > 1 and spell['name'] in MISSILES:
                times[key] = value['n']
        duration = spell['duration']
        rows.append(tidy({
            'id': slug(spell['name']),
            'n': spell['name'].replace("'", '’'),
            'l': spell['level'],
            's': spell['school'],
            'c': lists[slug(spell['name'])] if lists else [name.split('_')[1] for name in spell['classes']],
            'ct': TIMES.get(spell['casting_time'], re.sub(r'^(\d+)([a-z]+)$', r'\1 \2', spell['casting_time'])),
            'rc': clean(spell['reaction_condition']),
            'r': spell['range_text'],
            'v': ('V' if spell['verbal'] else '') + ('S' if spell['somatic'] else '') + ('M' if spell['material'] else ''),
            'm': clean(spell['material_specified']),
            'd': duration[0].upper() + duration[1:],
            'conc': spell['concentration'],
            'rit': spell['ritual'],
            'atk': 'spell attack' in text,
            'sv': SHORT.get(spell['saving_throw_ability']),
            'dr': (spell['damage_roll'] or '').replace(' ', ''),
            'dt': spell['damage_types'],
            'heal': healing and not spell['damage_types'],
            'mod': with_modifier and spell['name'] != 'Arcane Hand',
            'up': dice,
            'nr': MISSILES.get(spell['name']),
            'nu': times,
            'sh': [spell['shape_type'], spell['shape_size']] if spell['shape_type'] else None,
            't': text,
            'h': clean(spell['higher_level']),
        }))
    return sorted(rows, key=lambda row: (row['l'] if 'l' in row else 0, row['n']))


# Spells that throw several bolts, and how many at the lowest level.
MISSILES = {'Eldritch Blast': 1, 'Magic Missile': 3, 'Scorching Ray': 3}


# ------------------------------------------------------------------------------------------------ monsters

ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']


def feet(text):
    match = re.search(r'(\d+)', str(text))
    return int(match.group(1)) if match else 0


def usage(entry):
    use = entry.get('usage')
    if not use:
        return None
    if use['type'] == 'recharge on roll':
        low = use['min_value']
        return f'{low}–6' if low < 6 else '6'
    if use['type'] == 'per day':
        extra = f', {use["times_in_lair"]} in its lair' if use.get('times_in_lair') else ''
        return f'{use["times"]} a day{extra}'
    if use['type'].startswith('recharge'):
        return 'after a rest'
    return None


def spell_lists(entry):
    casting = entry.get('spellcasting')
    if not casting:
        return ''
    groups = collections.OrderedDict()
    for spell in casting['spells']:
        use = spell.get('usage') or {}
        if use.get('type') == 'per day':
            label = f'{use["times"]} a day each'
        elif use.get('type') == 'at will' or spell.get('level') == 0:
            label = 'As often as it likes'
        else:
            level = spell['level']
            slots = (casting.get('slots') or {}).get(str(level))
            label = f'Level {level}' + (f' ({slots} slots)' if slots else '')
        groups.setdefault(label, []).append(spell['name'].replace("'", '’'))
    return '\n\n'.join(f'**{label}:** {", ".join(names)}' for label, names in groups.items())


def entries(monster, key):
    rows = []
    for entry in monster.get(key) or []:
        text = clean(entry['desc'])
        listed = spell_lists(entry)
        # The 2014 texts list the spells themselves.
        named = all(name in text for name in re.sub(r'\*\*.*?\*\*', '', listed).replace('\n', ',').split(',') if name.strip())
        if listed and not named and not re.search(r'\bAt will\b|1st level|Cantrips', text):
            text += '\n\n' + listed
        rows.append([clean(entry['name']), text] + ([usage(entry)] if usage(entry) else []))
    return rows


def monsters(year):
    start = {slug(row['name']): row for row in open5e(year, 'Creature')}
    rows = []
    for monster in bits(year, 'Monsters'):
        armor = monster['armor_class']
        armor = armor if isinstance(armor, list) else [{'value': armor}]
        saves, skills = {}, {}
        for item in monster.get('proficiencies') or []:
            name = item['proficiency']['index']
            if name.startswith('saving-throw-'):
                saves[name[13:]] = item['value']
            elif name.startswith('skill-'):
                skills[name[6:]] = item['value']
        speed = {key: value if isinstance(value, bool) else feet(value) for key, value in monster['speed'].items()}
        senses = dict(monster['senses'])
        passive = senses.pop('passive_perception', None)
        name = monster['name'].replace("'", '’')
        twin = start.get(slug(re.split(r',| \(', monster['name'])[0]))
        kinds = {'natural': 'natural armor', 'spell': 'with a spell', 'condition': 'in another form', 'armor': 'armor'}
        rows.append(tidy({
            'id': monster['index'],
            'n': name,
            's': 'medium' if 'medium' in monster['size'].lower() else monster['size'].split(' or ')[-1].lower(),
            't': monster['type'].lower(),
            'st': monster.get('subtype'),
            'al': monster['alignment'],
            'ac': armor[0]['value'],
            'acn': ', '.join(part['name'].lower() for part in armor[0].get('armor') or []) or (kinds.get(armor[0].get('type'), '') if armor[0].get('type') != 'dex' else ''),
            'hp': monster['hit_points'],
            'hd': (monster.get('hit_points_roll') or monster['hit_dice']).replace(' ', ''),
            'sp': speed,
            'ab': [monster[ability] for ability in ABILITIES],
            'sv': saves,
            'sk': skills,
            'res': [clean(item) for item in monster['damage_resistances']],
            'imm': [clean(item) for item in monster['damage_immunities']],
            'vul': [clean(item) for item in monster['damage_vulnerabilities']],
            'ci': [item['name'] for item in monster['condition_immunities']],
            'se': senses,
            'pp': passive,
            'la': clean(monster['languages']),
            'cr': monster['challenge_rating'],
            'xp': monster['xp'],
            'in': twin.get('initiative_bonus') if twin and year == '2024' else None,
            'tr': entries(monster, 'special_abilities'),
            'a': entries(monster, 'actions'),
            'b': entries(monster, 'bonus_actions'),
            'r': entries(monster, 'reactions'),
            'le': entries(monster, 'legendary_actions'),
        }))
    return rows


# --------------------------------------------------------------------------------------------------- things


def coins(cost):
    if not cost or not cost.get('quantity'):
        return None
    return f'{cost["quantity"]:,} {cost["unit"].upper()}'


# The two editions call the same shelf by different names.
SAME_GROUP = {'Musical Instrument': 'Musical instruments', 'Gaming Sets': 'Gaming sets', 'Holy Symbols': 'Holy symbol', 'Arcane Foci': 'Arcane focus', 'Druidic Foci': 'Druidic focus'}


def equipment(year):
    rows = []
    for item in bits(year, 'Equipment'):
        kinds = {entry['index'] for entry in item.get('equipment_categories') or [item['equipment_category']]}
        text = item.get('description') or item.get('desc') or ''
        row = {
            'id': item['index'],
            'n': title(item['name']),
            'k': None,
            'cost': coins(item.get('cost')),
            'lb': item.get('weight'),
            't': clean(text),
        }
        if 'damage' in item or 'weapon' in kinds or 'weapons' in kinds:
            two = item.get('two_handed_damage')
            row.update({
                'k': 'weapon',
                'dmg': item.get('damage', {}).get('damage_dice', '').replace(' ', ''),
                'dt': item.get('damage', {}).get('damage_type', {}).get('index'),
                'two': two and two['damage_dice'],
                'martial': 'martial-weapons' in kinds or item.get('weapon_category') == 'Martial',
                'ranged': 'ranged-weapons' in kinds or item.get('weapon_range') == 'Ranged',
                # "Monk" is a note of the database and no property of the weapon.
                'p': [entry['index'] for entry in item.get('properties') or [] if entry['index'] != 'monk'],
                'rng': [value for value in ((item.get('range') or {}).get('normal'), (item.get('range') or {}).get('long')) if value and value != 5],
                'thr': [value for value in ((item.get('throw_range') or {}).get('normal'), (item.get('throw_range') or {}).get('long')) if value],
                'ms': (item.get('mastery') or {}).get('index'),
            })
        elif 'armor_class' in item:
            armor = item['armor_class']
            kind = item.get('armor_category', '').lower() or ('shield' if 'shields' in kinds else next(name[:-6] for name in ('light-armor', 'medium-armor', 'heavy-armor') if name in kinds))
            row.update({
                'k': 'armor',
                'ac': armor['base'],
                'dex': armor.get('dex_bonus'),
                'max': armor.get('max_bonus'),
                'w': kind,
                'str': item.get('str_minimum'),
                'loud': item.get('stealth_disadvantage'),
            })
        else:
            tool = kinds & {'tools', 'artisans-tools', 'gaming-sets', 'musical-instruments', 'other-tools'} or item.get('tool_category')
            pack = item.get('contents')
            kind = 'pack' if pack else 'tool' if tool else 'ammunition' if 'ammunition' in kinds or (item.get('gear_category') or {}).get('index') == 'ammunition' else 'mount' if 'mounts-and-vehicles' in kinds else 'gear'
            group = item.get('tool_category') or (item.get('gear_category') or {}).get('name') or item.get('vehicle_category') or next((label for key, label in (('artisans-tools', 'Artisan’s tools'), ('gaming-sets', 'Gaming sets'), ('musical-instruments', 'Musical instruments'), ('arcane-foci', 'Arcane focus'), ('druidic-foci', 'Druidic focus'), ('holy-symbols', 'Holy symbol')) if key in kinds), '')
            row.update({'k': kind, 'g': SAME_GROUP.get(group, group).replace("'", '’'), 'in': [[part['item']['index'], part['quantity']] for part in pack or []]})
            notes = []
            for key, label in (('ability', 'Ability'), ('utilize', 'Use'), ('craft', 'Craft')):
                value = item.get(key)
                if key == 'ability' and value:
                    notes.append(f'**Ability:** {value["name"] if isinstance(value, dict) else value}')
                elif key == 'utilize' and value:
                    notes.append('**Use:** ' + '; '.join(f'{entry["name"]} (DC {entry["dc"]["dc_value"]})' if isinstance(entry, dict) and entry.get('dc') else str(entry.get('name', entry)) for entry in value))
                elif key == 'craft' and value:
                    notes.append('**You can make:** ' + ', '.join(entry['name'] for entry in value))
            if notes:
                row['t'] = (row['t'] + '\n\n' + '\n\n'.join(notes)).strip().replace("'", '’')
            speed = item.get('speed')
            if speed:
                row['t'] = (row['t'] + f'\n\n**Speed:** {speed["quantity"]} {speed["unit"]}').strip()
        rows.append(tidy(row))
    return rows


def magic_items(year):
    rows = []
    better = {slug(row['name']): row for row in open5e(year, 'MagicItem')}
    for item in bits(year, 'Magic-Items'):
        text = item['desc'] if isinstance(item['desc'], str) else '\n\n'.join(item['desc'][1:]) if len(item['desc']) > 1 else item['desc'][0]
        first = item['desc'].split('\n', 1)[0] if isinstance(item['desc'], str) else item['desc'][0]
        if isinstance(item['desc'], str) and '\n' in item['desc'] and len(first) < 90:
            text = item['desc'].split('\n', 1)[1]
        twin = better.get(slug(item['name']))
        if twin and len(twin['desc']) > 30:
            text = twin['desc']
        text = headings(re.sub(r'\s*•\s*', '\n- ', text))
        rows.append(tidy({
            'id': item['index'],
            'n': title(item['name']),
            'k': item['equipment_category']['name'].replace("'", '’'),
            'ra': item['rarity']['name'],
            'at': item.get('attunement', 'requires attunement' in first.lower()),
            'by': clean((re.search(r'requires attunement (by [^)]+)\)', first, re.I) or [None, ''])[1]),
            'of': clean(first) if len(first) < 120 else '',
            'va': bool(item.get('variants')),
            't': clean(text),
        }))
    return rows


# -------------------------------------------------------------------------------- rules pages and conditions


def rules(year):
    sets = {row['pk']: row['name'] for row in open5e(year, 'RuleSet')}
    rows = []
    for rule in open5e(year, 'Rule'):
        text = clean(rule['desc'])
        if len(text) < 40:
            continue
        rows.append(tidy({'id': slug(rule['pk'].split('_', 1)[1]), 'n': clean(rule['name']), 'g': clean(sets.get(rule['ruleset'], '')), 'o': rule.get('index'), 't': text}))
    return rows


def conditions(year):
    return [{'id': row['index'], 'n': row['name'], 't': clean(row.get('description') or row.get('desc'))} for row in bits(year, 'Conditions')]


def feats(year):
    rows = []
    for feat in bits(year, 'Feats'):
        text = feat.get('description') or feat.get('desc')
        rows.append(tidy({'id': feat['index'], 'n': feat['name'], 'k': feat.get('type'), 'min': (feat.get('prerequisites') or {}).get('minimum_level') if isinstance(feat.get('prerequisites'), dict) else None, 'again': bool(feat.get('repeatable')), 't': clean(text)}))
    return rows


def properties(year):
    rows = [{'id': row['index'], 'n': row['name'], 'k': 'property', 't': clean(row.get('description') or row.get('desc'))} for row in bits(year, 'Weapon-Properties') if row['index'] != 'monk']
    if year == '2024':
        rows += [{'id': row['index'], 'n': row['name'], 'k': 'mastery', 't': clean(row.get('description') or row.get('desc'))} for row in bits(year, 'Weapon-Mastery-Properties')]
    return rows


# The numbers of a people are in the code, so these need no text of their own.
PLAIN_TRAITS = {'Ability Score Increase', 'Speed', 'Age', 'Alignment', 'Size', 'Languages', 'Draconic Ancestry table'}


def species(year):
    traits = collections.defaultdict(list)
    for trait in open5e(year, 'SpeciesTrait'):
        traits[trait['parent']].append(trait)
    rows = []
    for row in open5e(year, 'Species'):
        id = row['pk'].split('_')[1]
        listed = sorted(traits[row['pk']], key=lambda trait: trait.get('order') or 0)
        rows.append(tidy({'id': id, 'n': title(row['name']), 'of': row.get('subspecies_of') and row['subspecies_of'].split('_')[1], 'f': [{'id': f'{id}-{slug(trait["name"])}', 'n': title(trait['name']), 't': clean(trait['desc'])} for trait in listed if trait.get('type') not in ('SIZE', 'SPEED', 'CREATURE_TYPE') and trait['name'] not in PLAIN_TRAITS]}))
    return rows


if __name__ == '__main__':
    for year in YEARS:
        learn(row.get('desc') for name in ('Spell', 'ClassFeature', 'CreatureAction', 'Rule') for row in open5e(year, name))
    for year in YEARS:
        write(year, 'spells', spells(year))
        write(year, 'monsters', monsters(year))
        write(year, 'equipment', equipment(year))
        write(year, 'magic-items', magic_items(year))
        write(year, 'rules', rules(year))
        write(year, 'conditions', conditions(year))
        write(year, 'feats', feats(year))
        write(year, 'properties', properties(year))
    for year in YEARS:
        rows, options = classes(year)
        write(year, 'classes', rows)
        write(year, 'species', species(year))
        if year == '2014':
            write(year, 'options', options_2014())
            continue
        write(year, 'options', [{'id': slug(name), 'n': name.replace("'", '’'), 'of': owner, 't': clean(text)} for owner, listed in options.items() for name, text in option_list(listed, '2024')])
