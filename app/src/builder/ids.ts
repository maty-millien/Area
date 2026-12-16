const generated = /^node_(\d+)$/

export const nodeId = (number: number) => `node_${number}`

// The next number is above every node_N already in the workflow and only goes
// up, so a deleted node's id is never given to a new one: a reference left
// behind fails as unknown instead of silently pointing at another step.
export const nextNumberAfter = (ids: Iterable<string>) => {
  let highest = 0
  for (const id of ids) {
    const digits = generated.exec(id)?.[1]
    if (digits) highest = Math.max(highest, Number(digits))
  }
  return highest + 1
}
