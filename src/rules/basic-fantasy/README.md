# Basic Fantasy

Everything in this folder is adapted from the Basic Fantasy Role-Playing Game Core Rules, 4th Edition, by Chris Gonnerman
and contributors, <https://www.basicfantasy.org>, and is shared under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), like the original.

Changes: the material was put into data files, short summaries, looks for the 3D figures and help for beginners were added.

`data/*.json` is made by `tools/build.py` from a copy of <https://github.com/jmhimara/bfrpg>:

    python3 -I src/rules/basic-fantasy/tools/build.py <folder of the copy> src/rules/basic-fantasy/data
