import { useCallback, useEffect, useRef, useState } from "react";
import { useIsFocused } from "expo-router";

// Loads data each time the screen is opened, so it is fresh after a change
// on another screen. `load` must be stable: wrap it in useCallback.
export function useLoad(load) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    setLoading(true);
    try {
      const result = await load();
      if (id !== latest.current) return; // a newer request has started
      setData(result);
      setError("");
    } catch (e) {
      if (id === latest.current) setError(e.message);
    }
    if (id === latest.current) setLoading(false);
  }, [load]);

  // Not useFocusEffect: it waits for a "focus" event, which the dashboard misses
  // when it opens straight after logging in, and then it would never load.
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    reload();
    return () => {
      latest.current++;
    };
  }, [focused, reload]);

  return { data, error, loading, reload };
}
