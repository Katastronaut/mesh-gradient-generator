import { useCallback, useSyncExternalStore } from "react"

export type Theme = "light" | "dark"
const KEY = "mesh-gradient-generator:theme"
const listeners = new Set<() => void>()

function current(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light"
}

export function initTheme() {
  const stored = localStorage.getItem(KEY) as Theme | null
  const theme = stored ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
  document.documentElement.classList.toggle("dark", theme === "dark")
}

export function useTheme() {
  const theme = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    current
  )
  const setTheme = useCallback((t: Theme) => {
    localStorage.setItem(KEY, t)
    document.documentElement.classList.toggle("dark", t === "dark")
    listeners.forEach((l) => l())
  }, [])
  return { theme, setTheme }
}
