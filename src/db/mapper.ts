export function mapOptional<T, E>(value: T | null, map: (value: T) => E): E | null {
  return value === null ? null : map(value);
}
