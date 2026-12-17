export type Focusable = { focus: () => void }

export type ListOption = {
  value: string
  label: string
  detail?: string
  icon?: string
}

export type ListGroup = {
  label: string | null
  icon?: string
  options: readonly ListOption[]
}

export const nextIndex = (
  key: string,
  index: number,
  count: number
): number | null => {
  if (count === 0) return null
  if (key === "ArrowDown") return Math.min(index + 1, count - 1)
  if (key === "ArrowUp") return Math.max(index - 1, 0)
  if (key === "Home") return 0
  if (key === "End") return count - 1
  return null
}

export const typeahead = (
  labels: readonly string[],
  index: number,
  key: string
): number | null => {
  if (key.length !== 1 || key.trim() === "") return null
  const letter = key.toLocaleLowerCase()
  for (let step = 1; step <= labels.length; step++) {
    const candidate = (index + step) % labels.length
    if (labels[candidate]?.toLocaleLowerCase().startsWith(letter))
      return candidate
  }
  return null
}
