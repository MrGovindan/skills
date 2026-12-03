#!/usr/bin/env sh
# Detects which of pnpm / bun can be used.
# Prints exactly one of: pnpm | bun | ask | none
#   pnpm / bun -> use it without prompting
#   ask        -> both are installed and nothing disambiguates; prompt the user
#   none       -> neither is installed; prompt the user and help install one
# Optional arg: target directory (checked for lockfiles / packageManager hints).
dir="${1:-.}"

# 1. Explicit hints in the target directory win.
if [ -f "$dir/pnpm-lock.yaml" ] || [ -f "$dir/pnpm-workspace.yaml" ]; then echo pnpm; exit 0; fi
if [ -f "$dir/bun.lock" ] || [ -f "$dir/bun.lockb" ] || [ -f "$dir/bunfig.toml" ]; then echo bun; exit 0; fi
if [ -f "$dir/package.json" ]; then
  pm=$(sed -n 's/.*"packageManager"[[:space:]]*:[[:space:]]*"\([a-z]*\)@.*/\1/p' "$dir/package.json" | head -n1)
  if [ "$pm" = "pnpm" ] || [ "$pm" = "bun" ]; then echo "$pm"; exit 0; fi
fi

# 2. The package manager that invoked us (e.g. `pnpm dlx`, `bunx`).
case "${npm_config_user_agent:-}" in
  pnpm/*) echo pnpm; exit 0 ;;
  bun/*) echo bun; exit 0 ;;
esac

# 3. What is installed on the system.
has_pnpm=0; has_bun=0
command -v pnpm >/dev/null 2>&1 && has_pnpm=1
command -v bun >/dev/null 2>&1 && has_bun=1

if [ $has_pnpm -eq 1 ] && [ $has_bun -eq 0 ]; then echo pnpm; exit 0; fi
if [ $has_bun -eq 1 ] && [ $has_pnpm -eq 0 ]; then echo bun; exit 0; fi
if [ $has_bun -eq 1 ] && [ $has_pnpm -eq 1 ]; then echo ask; exit 0; fi
echo none
