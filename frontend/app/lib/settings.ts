import { useEffect, useState } from "react";

export type Settings = {
  /** BCP 47 tag the browser listens for, e.g. "hi-IN". */
  listen: string;
  /** BCP 47 tag of the read-back voice. Read-back text is in English. */
  language: string;
  rate: number;
  large: boolean;
  readback: boolean;
};

export const defaults: Settings = {
  listen: "hi-IN",
  language: "en-IN",
  rate: 0.9,
  large: false,
  readback: true,
};

const KEY = "rupiya-settings";

/** Preferences live in this browser only; storage may be blocked. */
export function useSettings() {
  const [settings, setSettings] = useState(defaults);
  useEffect(() => {
    try {
      setSettings({
        ...defaults,
        ...JSON.parse(localStorage.getItem(KEY) ?? "{}"),
      });
    } catch {}
  }, []);
  const save = (next: Settings) => {
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };
  return [settings, save] as const;
}
