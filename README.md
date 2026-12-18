# Counter

Everyone opens the same HTML file. It loads `script.js` and `style.css` from here, and `script.js` loads the rest.

## Where things are

| I want to change... | File |
| --- | --- |
| Goth, Candy, Lilac and the other MySpace layouts | `themes/myspace/layouts/` one `.css` (colours, sizes) and one `.html` (drawings, words) each |
| Streamer, Strawberry milk, Doodle cat | `themes/cutecore/layouts/` the same |
| Frutiger Aero | `themes/frutiger-aero/frutiger-aero.css` |
| Dreamcore | `themes/dreamcore/dreamcore.css` |
| A theme's pictures | its `pictures` folder |
| The pictures in the Frutiger Aero player | `images/` put any picture in, or take one out |
| Theme names, fonts, which themes there are | `themes/themes.json` |
| What MySpace and Cutecore share (menus, pop-ups) | `themes/pages.css` |
| The windows, buttons and pop-ups themselves | `counter/page.html` |
| How it counts, saves, and handles breaks | `counter/code/` |
| What every theme starts from | `counter/base.css` changes here show in all of them |

Leave `script.js` and `style.css` alone, they only start things. `markup.html` is there for the older `counter.html`.

## Changing something

1. Open the file here on GitHub and press the pencil.
2. In a layout's `.css`, the colours are at the top, each with a note saying what it paints. The second list is for when you're late for a break.
3. Commit. Everyone gets it the next time they refresh, usually within a minute.

In a theme's files, `url(pictures/x.jpg)` means that theme's `pictures` folder. To change a picture, upload a new one with the same name.

The version in the corner is in `counter/files.json`.

## Trying it on your PC first

Keep a `test.html` next to `script.js` on your PC: the same as `index.html`, but with plain `style.css` and `script.js` as its links. Open it with Live Server and it uses the files in the folder instead of the ones here. Signing in there is the real thing: it opens and changes your real saved days.

## Adding a layout

Copy a layout's `.css` and `.html`, give them a new name, change its `data-look="..."` inside the `.css`, and add a line to `themes/themes.json` with the same id.

## The work links

They are in `counter/code/work-links.js`, scrambled but not secret. Aspect and the form only open inside the company. Never put passwords or anyone's ID in this repository, it's public.

## The choice screen

It's in `script.js`. Each picture is in `start/small`, named after the theme and layout ids in `themes/themes.json`. `script_old.js` and `style_old.css` are the old counter.

## Credits

The sky photo in Frutiger Aero is by arman1992, CC BY-SA.
