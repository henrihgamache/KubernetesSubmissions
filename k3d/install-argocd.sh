#!/usr/bin/env bash
# Exercise 4.7: installs ArgoCD into the namespace argocd and prints the admin password.
# The course opens ArgoCD with a LoadBalancer, but on this k3d cluster port 80 already
# belongs to the exercises' Gateway, so use a port-forward instead:
#   kubectl port-forward svc/argocd-server -n argocd 8085:443
# and open https://localhost:8085 (user admin; the browser warns about the certificate).
set -euo pipefail
kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -
# --server-side: some of ArgoCD's CRDs are too big for a normal apply.
kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
kubectl wait --timeout=5m -n argocd deployment/argocd-server --for=condition=Available
echo "ArgoCD admin password:"
kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d
echo
