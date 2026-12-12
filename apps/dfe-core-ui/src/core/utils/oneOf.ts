/**
 * The member of `allowed` equal to `value`, or undefined.
 * Narrows a URL parameter to the engine's enum without a cast.
 */
export const oneOf = <const T extends readonly string[]>(
  allowed: T,
  value: string | null | undefined,
): T[number] | undefined => allowed.find((member) => member === value);
