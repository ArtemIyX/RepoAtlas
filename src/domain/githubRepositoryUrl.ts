const repositoryRoot = /^https:\/\/github\.com(?::443)?\/([a-z0-9-]+)\/([a-z0-9._-]+)\/?$/i

export function parseGitHubRepositoryUrl(input: string) {
  // Check the authored URL before WHATWG parsing can collapse ambiguous syntax.
  const match = repositoryRoot.exec(input)
  if (!match || match[0] !== input || !match[1] || !match[2]) return
  const [, owner, name] = match
  if (name === '.' || name === '..') return

  const url = new URL(input)
  return { owner, name, url: `${url.origin}/${owner}/${name}` }
}
