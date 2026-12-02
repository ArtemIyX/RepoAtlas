import type { RelationType } from './types.ts'

export function isSymmetricRelationship(type: RelationType): boolean {
  return type === 'alternative-to' || type === 'integrates-with' || type === 'related-to'
}
