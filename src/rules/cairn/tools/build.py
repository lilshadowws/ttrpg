#!/usr/bin/env python3
"""Turns the Cairn pages into data files. Text: CC BY-SA 4.0, by Yochai Gal, https://cairnrpg.com

python3 -I src/rules/cairn/tools/build.py <folder of github.com/yochaigal/cairn> src/rules/cairn/data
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


def clean(text):
    text = re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', text)
    text = text.replace('&#124;', ':').replace("'", '’').replace(' - ', ', ').replace('–', ', ').replace('—', ', ')
    text = re.sub(r'"([^"]*)"', r'“\1”', text)
    text = re.sub(r'(\d)”', r'\1 inches', text)
    text = re.sub(r'(\d)”? ?ft\b', r'\1 ft', text)
    text = re.sub(r'(\d)’(?= )', r'\1 ft', text)
    return re.sub(r'\s+', ' ', text).replace(' ,', ',').replace(' .', '.').replace('mentally 1 move item', 'mentally move 1 item').replace('60lbs', '60 lbs').strip()


def write(name, rows):
    path = os.path.join(OUT, f'{name}.json')
    with open(path, 'w', encoding='utf-8') as file:
        file.write('[\n' + ',\n'.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) for row in rows) + '\n]\n')
    print(name, len(rows))


def spells():
    rows = []
    for number, name, text in re.findall(r'^\| (\d+)\s+\| \[([^\]]+)\]\([^)]*\)\s*\| (.+?)\s*\|\s*$', read('first-edition/cairn-srd.md'), re.M):
        rows.append({'n': int(number), 'id': slug(name), 'name': name.replace("'", '’'), 't': clean(text)})
    return rows


def monsters():
    rows = []
    for file in sorted(os.listdir(os.path.join(SOURCE, 'resources/monsters'))):
        body = read(f'resources/monsters/{file}').split('---', 2)[2].strip()
        name = re.search(r'^# (.+)$', body, re.M).group(1).strip()
        lines = [line.strip() for line in body.split('\n')[1:] if line.strip()]
        numbers = next(line for line in lines if re.search(r'\d+ ?HP', line))
        value = lambda word, usual: int((re.search(r'(\d+) ?' + word, numbers, re.I) or [None, usual])[1])
        rest = re.split(r'\d+ ?(?:HP|Armor|STR|DEX|WIL),?', numbers, flags=re.I)[-1].strip()
        details = [clean(re.sub(r'^[-*] ', '', line)) for line in lines[lines.index(numbers) + 1:]]
        rows.append({k: v for k, v in {
            'id': file[:-3], 'name': name.replace("'", '’'), 'hp': value('HP', 4), 'ar': value('Armor', 0),
            'str': value('STR', 10), 'dex': value('DEX', 10), 'wil': value('WIL', 10), 'at': clean(rest.replace('_', '')), 't': details,
        }.items() if v not in ('', []) and (k != 'ar' or v)})
    return rows


write('spells', spells())
write('monsters', monsters())
