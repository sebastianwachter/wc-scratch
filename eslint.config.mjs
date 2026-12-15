import neostandard, { resolveIgnoresFromGitignore } from 'neostandard'

export default neostandard({
  ignores: [...resolveIgnoresFromGitignore(), '.github/modernize/**'],
  ts: true
})
