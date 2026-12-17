const generated = /^node_(\d+)$/

export const nodeId = (number: number) => `node_${number}`

export const nextNumberAfter = (ids: Iterable<string>) => {
  let highest = 0
  for (const id of ids) {
    const digits = generated.exec(id)?.[1]
    if (digits) highest = Math.max(highest, Number(digits))
  }
  return highest + 1
}
