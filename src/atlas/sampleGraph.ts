export const worldWidth = 1050
export const worldHeight = 690

const clusters = [
  { x: 235, y: 233, color: 0x7de3ca },
  { x: 530, y: 159, color: 0xffc880 },
  { x: 831, y: 277, color: 0xb9a7ff },
  { x: 359, y: 515, color: 0x86b9ff },
  { x: 675, y: 508, color: 0xff9fbe },
]

const satellitesPerCluster = 9

export interface SampleNode {
  id: string
  label: string
  x: number
  y: number
  color: number
  radius: number
}

export const sampleNodes: readonly SampleNode[] = clusters
  .flatMap((cluster, clusterIndex) => [
    { ...cluster, radius: 11 },
    ...Array.from({ length: satellitesPerCluster }, (_, index) => {
      const angle = (index / satellitesPerCluster) * Math.PI * 2 + clusterIndex * 0.63
      const radius = 62 + ((index * 19 + clusterIndex * 7) % 46)
      return {
        x: cluster.x + Math.cos(angle) * radius,
        y: cluster.y + Math.sin(angle) * radius,
        color: cluster.color,
        radius: 4 + ((index + clusterIndex) % 3),
      }
    }),
  ])
  .map((node, index) => {
    const number = index + 1
    return {
      ...node,
      id: `sample-${number}`,
      label: `Sample repository ${String(number).padStart(2, '0')}`,
    }
  })

export const sampleEdges = clusters.flatMap((_, clusterIndex) => {
  const hub = clusterIndex * (satellitesPerCluster + 1)
  const branches = Array.from({ length: satellitesPerCluster }, (_, index) => ({
    from: hub,
    to: hub + index + 1,
  }))
  const nextHub = hub + satellitesPerCluster + 1
  if (nextHub < sampleNodes.length) {
    branches.push({ from: hub, to: nextHub })
  }
  return branches
})
