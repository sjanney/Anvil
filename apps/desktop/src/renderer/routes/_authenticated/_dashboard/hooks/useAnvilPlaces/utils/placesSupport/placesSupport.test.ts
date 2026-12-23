import { expect, test } from "bun:test";
import { placesSupport } from "./placesSupport";

test("tells an old host from one that cannot train elsewhere yet", () => {
	const failed = (code: string) =>
		placesSupport({ isSuccess: false, error: { data: { code } } });
	expect(failed("NOT_IMPLEMENTED")).toBe("unbuilt");
	expect(failed("NOT_FOUND")).toBe("old");
	expect(failed("INTERNAL_SERVER_ERROR")).toBe("error");
	expect(placesSupport({ isSuccess: false, error: null })).toBe("loading");
});
