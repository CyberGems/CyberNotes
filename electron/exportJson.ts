function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Serializes a JSON value as a stream of chunks (one per property or array
 * item) with the same shape as JSON.stringify(value, null, 2), so large
 * exports can be written without building one huge string on the main thread.
 */
export function* jsonChunks(value: unknown, depth = 0): Generator<string> {
  const pad = '  '.repeat(depth);
  const childPad = '  '.repeat(depth + 1);

  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    yield 'null';
    return;
  }
  if (!Array.isArray(value) && !isPlainObject(value)) {
    const serialized = JSON.stringify(value);
    yield serialized === undefined ? 'null' : serialized;
    return;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      yield '[]';
      return;
    }
    yield '[\n';
    for (let index = 0; index < value.length; index++) {
      yield childPad;
      yield* jsonChunks(value[index], depth + 1);
      yield index < value.length - 1 ? ',\n' : '\n';
    }
    yield `${pad}]`;
    return;
  }

  const entries = Object.entries(value).filter(([, item]) =>
    item !== undefined && typeof item !== 'function' && typeof item !== 'symbol');
  if (entries.length === 0) {
    yield '{}';
    return;
  }
  yield '{\n';
  for (let index = 0; index < entries.length; index++) {
    const [key, item] = entries[index];
    yield `${childPad}${JSON.stringify(key)}: `;
    yield* jsonChunks(item, depth + 1);
    yield index < entries.length - 1 ? ',\n' : '\n';
  }
  yield `${pad}}`;
}

/** Writes a JSON value through a caller-provided sequential chunk writer. */
export async function writeJsonChunks(
  write: (chunk: string) => Promise<void>,
  value: unknown,
): Promise<void> {
  for (const chunk of jsonChunks(value)) {
    await write(chunk);
  }
}
