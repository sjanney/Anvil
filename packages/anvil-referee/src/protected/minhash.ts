/** Hashes in each signature. More find near copies more surely, and cost more. */
export const HASHES = 64;
const BANDS = 16;
const ROWS_PER_BAND = HASHES / BANDS;
const SHINGLE = 5;
/** Shorter rows repeat by chance too often to call them near copies. */
export const MIN_NEAR_LENGTH = 20;

const SEED_A = Int32Array.from(
	{ length: HASHES },
	(_, index) => (Math.imul(index + 1, 0x9e3779b1) | 1) >>> 0,
);
const SEED_B = Int32Array.from({ length: HASHES }, (_, index) =>
	Math.imul(index + 7, 0x85ebca6b),
);

/**
 * A MinHash signature of the 5-letter pieces of a text. The share of equal
 * values of two signatures estimates how much of the two texts is the same.
 */
export function signature(text: string): Uint32Array | null {
	if (text.length < MIN_NEAR_LENGTH) return null;
	const result = new Uint32Array(HASHES).fill(0xffffffff);
	for (let start = 0; start + SHINGLE <= text.length; start++) {
		let piece = 0x811c9dc5;
		for (let at = start; at < start + SHINGLE; at++)
			piece = Math.imul(piece ^ text.charCodeAt(at), 0x01000193);
		for (let index = 0; index < HASHES; index++) {
			const value =
				((Math.imul(SEED_A[index] as number, piece) +
					(SEED_B[index] as number)) |
					0) >>>
				0;
			if (value < (result[index] as number)) result[index] = value;
		}
	}
	return result;
}

export function similarity(a: Uint32Array, b: Uint32Array) {
	let same = 0;
	for (let index = 0; index < HASHES; index++)
		if (a[index] === b[index]) same++;
	return same / HASHES;
}

/** Keys that two similar signatures likely share at least one of. */
export function bands(value: Uint32Array) {
	return Array.from(
		{ length: BANDS },
		(_, band) =>
			`${band}:${Array.from(value.subarray(band * ROWS_PER_BAND, (band + 1) * ROWS_PER_BAND)).join(",")}`,
	);
}

export function packSignatures(values: (Uint32Array | null)[]) {
	const all = new Uint32Array(values.length * HASHES);
	values.forEach((value, index) => {
		if (value) all.set(value, index * HASHES);
	});
	return Buffer.from(all.buffer).toString("base64");
}

export function unpackSignatures(text: string) {
	const buffer = Buffer.from(text, "base64");
	const all = new Uint32Array(
		buffer.buffer.slice(
			buffer.byteOffset,
			buffer.byteOffset + buffer.byteLength,
		),
	);
	return Array.from({ length: all.length / HASHES }, (_, index) => {
		const value = all.subarray(index * HASHES, (index + 1) * HASHES);
		return value.every((part) => part === 0) ? null : value;
	});
}
