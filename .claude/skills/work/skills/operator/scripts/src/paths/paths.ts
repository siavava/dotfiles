/** Paths that keep each `..`, as text and without a look at the disk. */

/** Removes "//", "/./" and the last "/". It keeps each "..". */
export function canonicalPath(path: string): string {
  if (path === '') {
    return ''
  }

  const root = path.startsWith('/') ? '/' : ''
  const parts = path.split('/').filter(part => part !== '' && part !== '.')

  // Nothing is above the root folder.
  while (root !== '' && parts[0] === '..') {
    parts.shift()
  }

  return root + parts.join('/') || '.'
}

/** Joins a folder and a file name. */
export function joinPath(folder: string, file: string): string {
  const start = canonicalPath(`${folder}/`)
  const end = canonicalPath(file)

  return start.endsWith('/') ? start + end : `${start}/${end}`
}

/**
 * Makes `path` relative to the folder `base`. The working folder completes a
 * relative path.
 */
export function relativePath(
  path: string,
  base: string,
  cwd = process.cwd(),
): string {
  const target = chunks(path, cwd)
  const from = chunks(base, cwd)
  const common: string[] = []

  while (target.length > 0 && from.length > 0 && target[0] === from[0]) {
    common.push(target.shift() ?? '')
    from.shift()
  }

  return [...climb(from, common), ...target].join('/') || '.'
}

function chunks(path: string, cwd: string): string[] {
  const full = path.startsWith('/') ? path : `${cwd}/${path}`

  return canonicalPath(full).split('/').filter(part => part !== '')
}

/**
 * The steps from the folder `from` up to the common folder. A ".." in `from`
 * goes down again into the folder that it left.
 */
function climb(from: string[], common: string[]): string[] {
  const steps: string[] = []

  for (const part of from) {
    if (part !== '..') {
      steps.unshift('..')
      common.push(part)
    } else if (common.length > 0 && steps[0] === '..') {
      steps.shift()
      common.pop()
    } else if (common.length > 0) {
      steps.unshift(common.pop() ?? '')
    }
  }

  return steps
}
