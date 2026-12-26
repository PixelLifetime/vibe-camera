#!/bin/sh
# Builds the app and pushes the finished files to the gh-pages branch of the repository's origin.
set -e
cd "$(dirname "$0")/.."
npm run build
touch dist/.nojekyll
tree=$(GIT_INDEX_FILE=$(mktemp -u) sh -c 'git --work-tree=dist add -A . && git write-tree')
commit=$(git commit-tree "$tree" -m "Site from $(git rev-parse --short HEAD)")
git push origin "+$commit:refs/heads/gh-pages"
