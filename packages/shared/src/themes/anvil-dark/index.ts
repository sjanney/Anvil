import type { Theme } from "../types";
import { catppuccinMochaTheme } from "./catppuccin-mocha";
import { draculaTheme } from "./dracula";
import { githubDarkColorblindTheme } from "./github-dark-colorblind";
import { gruvboxDarkTheme } from "./gruvbox-dark";
import { nordTheme } from "./nord";
import { oneDarkProTheme } from "./one-dark-pro";
import { rosePineTheme } from "./rose-pine";
import { solarizedDarkTheme } from "./solarized-dark";
import { tokyoNightTheme } from "./tokyo-night";

/**
 * Popular dark themes. Their licenses are in NOTICE. The ids start with "anvil-",
 * because a built-in id removes an imported theme with the same id.
 */
export const anvilDarkThemes: Theme[] = [
	catppuccinMochaTheme,
	draculaTheme,
	githubDarkColorblindTheme,
	gruvboxDarkTheme,
	nordTheme,
	oneDarkProTheme,
	rosePineTheme,
	solarizedDarkTheme,
	tokyoNightTheme,
];
