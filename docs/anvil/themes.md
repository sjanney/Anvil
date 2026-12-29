# Themes

Choose a theme in **Settings → Appearance**. A theme is one JSON file with colors. It sets the
colors of the app, the terminal and the code editor.

![The same experiment in four themes: Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.](../../apps/anvil-site/assets/docs/themes.webp "One experiment in Nord, Tokyo Night, Gruvbox Dark and Rosé Pine.")

Anvil has light and dark themes built in. Move through the list to see each one on the app
before you choose it.

![The list of themes in the Appearance settings.](../../apps/anvil-site/assets/docs/theme-list.webp "The themes in the settings, with the people who made them.")

## Get more themes

This repository has 27 ready-made themes in
[`apps/marketing/public/marketplace/themes`](../../apps/marketing/public/marketplace/themes).

1. Open a theme there, for example `nord.json`, and download the file.
2. In **Settings → Appearance**, next to **Custom themes**, choose **Import**.
3. Choose the theme in the list, under **Custom**.

## Make a theme

Choose **Download starter** to get a file with all colors of the theme that you use now. Or start
small: a color that you leave out comes from the built-in Light or Dark theme.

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

Import the file. If you change it later, import it again: a theme with the same `id` is replaced.

| Part | What it sets |
| --- | --- |
| `type` | `dark` or `light`. It decides which built-in theme fills the gaps |
| `ui` | The app. `chart1` to `chart5` color the curves of runs |
| `terminal` | The terminal, with its 16 standard colors. Without it, the terminal uses plain defaults |
| `editor` | Code and diffs. Without it, Anvil makes these colors from `ui` and `terminal` |

All color names are in [`types.ts`](../../packages/shared/src/themes/types.ts).

## Before you share it

- Use flat colors, no gradients.
- Text needs a contrast of 4.5 or more against its background.
- Open a run, a comparison, the terminal and a diff. The curves must be easy to tell apart.
- Do not let red and green alone carry a meaning.
- If you adapted a theme of someone else, check its license and name its author.

A file can hold several themes in a list, and can be up to 256 KB. The IDs of the built-in themes and
`system` are taken.
