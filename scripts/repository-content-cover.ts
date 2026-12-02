import type {
  CachedCover,
  CachedReadmeAttachment,
  CoverPolicy,
} from './repository-content-model.ts'
import {
  approvedCoverUrl,
  coverLimit,
  isGitHubReadmeAttachment,
  sha256,
} from './repository-content-model.ts'

export function coverFormat(bytes: Buffer): CachedCover['format'] | undefined {
  if (
    bytes.length >= 33 &&
    bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) &&
    bytes.toString('ascii', 12, 16) === 'IHDR'
  ) {
    const width = bytes.readUInt32BE(16)
    const height = bytes.readUInt32BE(20)
    if (width > 0 && width <= 4096 && height > 0 && height <= 4096) return 'png'
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes[2] === 255 &&
    bytes[bytes.length - 2] === 255 &&
    bytes[bytes.length - 1] === 217
  )
    return 'jpg'
  if (
    bytes.length >= 20 &&
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16)) &&
    bytes.readUInt32LE(4) + 8 === bytes.length
  )
    return 'webp'
  return undefined
}

function checkedRaster(asset: Pick<CachedCover, 'base64' | 'format'>, digest: string) {
  const bytes = Buffer.from(asset.base64, 'base64')
  if (bytes.length <= coverLimit && coverFormat(bytes) === asset.format && sha256(bytes) === digest)
    return bytes
}

export function checkedReadmeAttachment(attachment: CachedReadmeAttachment) {
  if (!isGitHubReadmeAttachment(attachment.url)) return
  return checkedRaster(attachment, attachment.sha256)
}

export function checkedCover(
  cover: CachedCover | undefined,
  approved: CoverPolicy,
  githubId: number,
) {
  if (!cover || cover.url !== approved.url || approvedCoverUrl(approved.url) !== githubId) return
  return checkedRaster(cover, approved.sha256)
}
