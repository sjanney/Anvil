// ANVIL: the folders Anvil uses in place of Paradev's `~/.paradev`.
export const defaultProjectsDir = (homeDir: string) =>
	`${homeDir}/.anvil/projects`;

export const defaultWorktreesDir = (homeDir: string) =>
	`${homeDir}/.anvil/local/desktop/worktrees`;
