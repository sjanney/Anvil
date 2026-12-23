declare module "anvil:routes" {
	export const routes: import("./route-table").RouteEntry[];
	export function loadRoute(file: string): Promise<Record<string, unknown>>;
}
