#!/usr/bin/env bash
# Exercise 5.2: installs Istio in ambient mode on the k3d cluster, then Kiali.
#
# Needs istioctl (the Istio CLI). Get it once:
#   curl -L https://istio.io/downloadIstio | sh -       # makes the folder istio-<version>
#   export PATH="$PWD/istio-<version>/bin:$PATH"
# (or: brew install istioctl). Prometheus must already run in the namespace monitoring
# (monitoring/install.sh), because Kiali reads its numbers from there (istio/kiali.yaml).
#
# Usage: ./istio/install-istio.sh
set -euo pipefail
cd "$(dirname "$0")"

command -v istioctl >/dev/null || { echo "istioctl is not installed (see the top of this script)"; exit 1; }

# The Gateway API CRDs are already there: Envoy Gateway installed them (k3d/create-cluster.sh).
kubectl get crd gateways.gateway.networking.k8s.io >/dev/null

# platform=k3d tells Istio's CNI where k3d keeps its CNI files, which is not the usual place.
# cniBinDir: Istio 1.32 still assumes /bin, but the k3s in k3d/create-cluster.sh only looks
# for plugins in the folder below, and without this no new pod gets a network.
istioctl install --set profile=ambient --set values.global.platform=k3d \
  --set values.cni.cniBinDir=/var/lib/rancher/k3s/data/cni --skip-confirmation
kubectl wait --timeout=5m -n istio-system --for=condition=Available deployment/istiod
kubectl rollout status -n istio-system daemonset/ztunnel --timeout=5m

kubectl apply -f kiali.yaml
kubectl wait --timeout=5m -n istio-system --for=condition=Available deployment/kiali
echo "Istio and Kiali are ready. Open Kiali with: istioctl dashboard kiali"
