#!/usr/bin/env bash
# Prepare a tested candidate before moving the fork's published branch or tag.
set -euo pipefail

release_git() {
  git -c user.name='github-actions[bot]' -c user.email='41898282+github-actions[bot]@users.noreply.github.com' "$@"
}

upstream_release=$(gh api "repos/$UPSTREAM_REPOSITORY/releases/latest" --jq '.tag_name')
if [[ ! "$upstream_release" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "::error::Unexpected upstream stable version"
  exit 1
fi

published=$(gh release list -R "$GITHUB_REPOSITORY" --exclude-drafts --exclude-pre-releases \
  --limit 1 --json tagName --jq '.[0].tagName // ""')
if [[ "$published" == "$upstream_release" ]]; then
  jq -cn --arg tag "$published" '{event:"release_already_published",tag:$tag}'
  exit 0
fi
if [[ -n "$published" ]]; then
  python3 - "$published" "$upstream_release" <<'PYTHON'
import re
import sys

def version(tag):
    if not re.fullmatch(r"v\d+\.\d+\.\d+", tag):
        raise SystemExit(f"Unexpected release version: {tag!r}")
    return tuple(map(int, tag[1:].split(".")))

if version(sys.argv[2]) <= version(sys.argv[1]):
    raise SystemExit("Upstream stable version is older than the published fork release.")
PYTHON
fi

git fetch --no-tags "https://github.com/$UPSTREAM_REPOSITORY.git" "refs/tags/$upstream_release"
upstream_commit=$(git rev-parse 'FETCH_HEAD^{commit}')
fork_commit=$(git rev-parse HEAD)
release_git merge --no-commit --no-ff "$upstream_commit" || {
  if ! git rev-parse -q --verify MERGE_HEAD >/dev/null; then
    echo "::error::Upstream merge could not be started."
    exit 1
  fi
}
if git rev-parse -q --verify MERGE_HEAD >/dev/null; then
  # Upstream CI belongs to the upstream repository. Keep the fork's workflows across merges.
  git rm -r -f -q --ignore-unmatch -- .github/workflows
  git checkout "$fork_commit" -- .github/workflows
  if [[ -n "$(git diff --name-only --diff-filter=U)" ]]; then
    git diff --name-only --diff-filter=U
    git merge --abort
    echo "::error::Upstream merge requires conflict resolution."
    exit 1
  fi
  release_git commit -m "chore(upstream): merge $upstream_release"
fi

candidate=$(git rev-parse HEAD)
if existing=$(git rev-parse -q --verify "refs/tags/$upstream_release^{commit}"); then
  if [[ "$existing" != "$candidate" ]]; then
    echo "::error::The release tag already targets a different commit."
    exit 1
  fi
fi

{
  printf 'tag=%s\n' "$upstream_release"
  printf 'commit=%s\n' "$candidate"
} >> "$GITHUB_OUTPUT"
jq -cn --arg tag "$upstream_release" --arg commit "$candidate" \
  --arg upstream "$upstream_commit" '{event:"release_candidate",tag:$tag,commit:$commit,upstream:$upstream}'
