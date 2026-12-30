# Themes

You'll be looking at Anvil a lot, so make it look the way you like. Choose a theme in
**Settings → Appearance**, and it changes the app, the terminal and the code editor.

![The same experiment in four themes: Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.](../../apps/anvil-site/assets/docs/themes.webp "One experiment in Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.")

Light and dark themes are both built in. As you move through the list, the app shows you each one,
so you can try them on before you choose.

![The list of themes in the Appearance settings.](../../apps/anvil-site/assets/docs/theme-list.webp "The themes in the settings, with the people who made them.")

## Get more themes

Nothing you like? There are 27 ready-made themes in
[`apps/marketing/public/marketplace/themes`](../../apps/marketing/public/marketplace/themes).

1. Open one there, for example `nord.json`, and download the file.
2. In **Settings → Appearance**, next to **Custom themes**, choose **Import**.
3. Your theme is now in the list, under **Custom**.

## Make a theme

A theme is just one JSON file with colors. Choose **Download starter** to get a file with every
color of the theme you're using now. Or start small, like this one. Any color you leave out comes
from the built-in Light or Dark theme.

```json
{
	"id": "deep-sea",
	"name": "Deep Sea",
	"author": "Your name",
	"type": "dark",
	"ui": {
		"background": "#0b1a24",
		"foreground": "#d7e6ee",
		"card": "#102431",
		"cardForeground": "#d7e6ee",
		"popover": "#102431",
		"popoverForeground": "#d7e6ee",
		"mutedForeground": "#8fa9b7",
		"border": "#1d3645",
		"sidebar": "#081520",
		"sidebarForeground": "#d7e6ee",
		"success": "#5fc9a0",
		"warning": "#e8b765",
		"destructive": "#f07178",
		"chart1": "#4fb3d9",
		"chart2": "#e8b765",
		"chart3": "#5fc9a0",
		"chart4": "#c39be0",
		"chart5": "#f07178"
	},
	"terminal": {
		"background": "#0b1a24",
		"foreground": "#d7e6ee",
		"cursor": "#4fb3d9"
	}
}
```

Import the file, and you're done. If you change it later, import it again. It replaces the theme
with the same `id`.

| Part | What it sets |
| --- | --- |
| `type` | `dark` or `light`. It decides which built-in theme fills the gaps |
| `ui` | The app. `chart1` to `chart5` color the curves of runs |
| `terminal` | The terminal, with its 16 standard colors. Without it, the terminal uses plain defaults |
| `editor` | Code and diffs. Without it, Anvil makes these colors from `ui` and `terminal` |

You'll find all the color names in [`types.ts`](../../packages/shared/src/themes/types.ts).

## Before you share it

- Use flat colors, no gradients.
- Give text a contrast of 4.5 or more against its background.
- Open a run, a comparison, the terminal and a diff. Can you easily tell the curves apart?
- Don't let red and green alone carry a meaning, because not everyone can tell them apart.
- If you started from someone else's theme, check its license and name its author.

One file can have several themes in a list, and can be up to 256 KB. You can't use `system` or the ID
of a built-in theme.
