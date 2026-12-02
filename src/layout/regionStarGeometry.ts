// Radii are in atlas world units so layout and rendering reserve the same space.
export function regionStarRadius(repositoryCount: number) {
  return Math.min(28, 12 + Math.sqrt(repositoryCount) * 4)
}

export function regionStarClearance(repositoryCount: number) {
  return regionStarRadius(repositoryCount) + 10
}
