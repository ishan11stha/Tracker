import { useEffect, useState } from 'react';

/**
 * Delays updating the returned value until `delayMs` have elapsed without
 * further changes, keeping search inputs responsive on large datasets.
 */
export function useDebouncedValue<T>(value: T, delayMs = 120): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
