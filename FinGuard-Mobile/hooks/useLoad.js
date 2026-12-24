import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";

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

  useFocusEffect(
    useCallback(() => {
      reload();
      return () => {
        latest.current++;
      };
    }, [reload])
  );

  return { data, error, loading, reload };
}
