#!/usr/bin/env bash
# Builds every Docker Hub image that the manifests use, for both Intel/AMD
# (linux/amd64, what GKE's nodes run) and Apple Silicon (linux/arm64), and
# pushes them to Docker Hub with the same tags.
#
# Why: an image built on an Apple Silicon Mac with plain "docker build" only runs
# on ARM. GKE's e2-small nodes are x86, so pods would fail with "exec format error".
#
# Usage (from the repo root, after "docker login"):
#   DOCKERHUB_USER=<you> ./gke/build-push-images.sh            # every image
#   DOCKERHUB_USER=<you> ./gke/build-push-images.sh ping-pong  # only these names
set -euo pipefail

: "${DOCKERHUB_USER:?Set DOCKERHUB_USER to your Docker Hub user name}"
cd "$(dirname "$0")/.."

# Every "<user>/<name>:<tag>" in the manifests, and in kustomization.yaml (from 3.5 on).
refs="$(
  {
    grep -rhoE "image: *${DOCKERHUB_USER}/[a-z0-9-]+:[A-Za-z0-9._-]+" --include='*.yaml' . | sed 's/image: *//'
    # Every kustomization.yaml (from 4.7 on there are several, like log_output/ and environments/).
    find . -path ./.git -prune -o -name kustomization.yaml -type f -print | while IFS= read -r file; do
      awk -v user="$DOCKERHUB_USER/" '
        /newName:/ { name = $2 }
        /newTag:/  { tag = $2; gsub(/"/, "", tag); if (index(name, user) == 1) print name ":" tag }
      ' "$file"
    done
  } | sort -u
)"

# A builder that can make images for two platforms at once.
if ! docker buildx inspect dwk-multiarch >/dev/null 2>&1; then
  docker buildx create --name dwk-multiarch --driver docker-container >/dev/null
fi

for ref in $refs; do
  name="${ref#*/}"
  name="${name%%:*}"
  if [ "$#" -gt 0 ] && ! printf '%s\n' "$@" | grep -qxF "$name"; then
    continue
  fi
  case "$name" in
    log-output-writer) dir=log_output/writer ;;
    log-output-reader) dir=log_output/reader ;;
    ping-pong) dir=ping-pong ;;
    todo-app) dir=todo_app ;;
    todo-backend) dir=todo_backend ;;
    todo-reminder) dir=todo_reminder ;;
    todo-broadcaster) dir=todo_broadcaster ;;
    dummysite-controller) dir=dummysite/controller ;;
    greeter) dir=greeter ;;
    *) echo "Don't know where the code for $ref is, skipping it"; continue ;;
  esac
  echo "Building and pushing $ref from $dir"
  docker buildx build --builder dwk-multiarch --platform linux/amd64,linux/arm64 --tag "$ref" --push "$dir"
done
