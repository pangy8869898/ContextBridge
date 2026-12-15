/** String-level relative path check. Symlinks are a filesystem concern. */
export function isSafeRelativePath(value: string): boolean {
  if (value.length === 0 || value.length > 1024 || value.includes('\0')) return false;
  if (value.startsWith('/') || value.startsWith('\\')) return false;
  if (/^[A-Za-z]:[\\/]/.test(value)) return false;
  const parts = value.split(/[/\\]/);
  if (
    parts.length === 0 ||
    parts.some((part) => part.length === 0 || part === '.' || part === '..')
  ) {
    return false;
  }
  return !value.includes('\\');
}
