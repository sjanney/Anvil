import { defaultWorktreesDir } from "renderer/lib/default-folders";
import { electronTrpc } from "renderer/lib/electron-trpc";

export function useDefaultWorktreePath() {
	const { data: homeDir } = electronTrpc.window.getHomeDir.useQuery();
	return defaultWorktreesDir(homeDir || "~");
}
