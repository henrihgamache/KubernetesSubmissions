#!/usr/bin/env bash
# Exercise 4.4: installs Argo Rollouts into the cluster (namespace argo-rollouts).
# The kubectl plugin shows a rollout's progress; on a Mac: brew install argoproj/tap/kubectl-argo-rollouts
set -euo pipefail
kubectl create namespace argo-rollouts --dry-run=client -o yaml | kubectl apply -f -
# --server-side: the definitions are too large for a plain kubectl apply.
kubectl apply -n argo-rollouts --server-side --force-conflicts -f https://github.com/argoproj/argo-rollouts/releases/latest/download/install.yaml
kubectl wait --timeout=5m -n argo-rollouts deployment/argo-rollouts --for=condition=Available
