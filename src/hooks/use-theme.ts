import { useCallback, useSyncExternalStore } from "react"

/** The chosen theme; "system" follows the operating system's light / dark setting. */
export type Theme = "light" | "dark" | "system"
const KEY = "mesh-gradient-generator:theme"
const listeners = new Set<() => void>()
const media = () => matchMedia("(prefers-color-scheme: dark)")

function stored(): Theme {
  const t = localStorage.getItem(KEY)
  return t === "light" || t === "dark" ? t : "system"
}

function apply(t: Theme) {
  document.documentElement.classList.toggle("dark", t === "dark" || (t === "system" && media().matches))
}

export function initTheme() {
  apply(stored())
  // in "system" mode, follow the OS when it switches
  media().addEventListener("change", () => {
    if (stored() === "system") apply("system")
  })
}

export function useTheme() {
  const theme = useSyncExternalStore((cb) => {
    listeners.add(cb)
    return () => listeners.delete(cb)
  }, stored)
  const setTheme = useCallback((t: Theme) => {
    if (t === "system") localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, t)
    apply(t)
    listeners.forEach((l) => l())
  }, [])
  return { theme, setTheme }
}
