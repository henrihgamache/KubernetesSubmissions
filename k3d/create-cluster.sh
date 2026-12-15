#!/usr/bin/env bash
# Chapter 5 (from exercise 4.1 on) runs on a k3d cluster on your own computer, which
# costs nothing. Traefik is switched off, and Envoy Gateway serves the Gateway API
# (gatewayClassName: eg) instead of GKE's load balancers.
#
# Each Gateway listens on its own port, and k3d maps it to a port on your computer:
#   http://localhost:8081   Log output and ping-pong (Gateway port 80, namespace exercises)
#   http://localhost:8083   the course project (Gateway port 8080; namespace project, production from 4.9)
#   http://localhost:8084   the project's staging environment (Gateway port 8081, from 4.9)
#   http://localhost:8086   Knative's Kourier (from 5.6; k3d maps it to port 8090, see knative/)
#
# Chapter 6: the cluster runs Kubernetes 1.35 (K3S_IMAGE), which the newest Knative needs
# (exercise 5.6). Istio (5.2) works on it too.
#
# Usage: ./k3d/create-cluster.sh
# Needs docker, k3d, kubectl and helm. Delete everything later with: k3d cluster delete
set -euo pipefail
cd "$(dirname "$0")"

# The Envoy Gateway release to install. Look for the newest one at
# https://gateway.envoyproxy.io/news/releases/ and change this if you like.
ENVOY_GATEWAY_VERSION="${ENVOY_GATEWAY_VERSION:-v1.5.0}"
K3S_IMAGE="${K3S_IMAGE:-rancher/k3s:v1.35.11-k3s1}"

k3d cluster create --agents 2 \
  -p 8081:80@loadbalancer \
  --port 8082:30080@agent:0 \
  -p 8083:8080@loadbalancer \
  -p 8084:8081@loadbalancer \
  -p 8086:8090@loadbalancer \
  --k3s-arg '--disable=traefik@server:0' \
  --image "$K3S_IMAGE"

# Envoy Gateway also installs the Gateway API's CRDs (Gateway, HTTPRoute and so on).
helm upgrade --install eg oci://docker.io/envoyproxy/gateway-helm \
  --version "$ENVOY_GATEWAY_VERSION" \
  --namespace envoy-gateway-system --create-namespace
kubectl wait --timeout=5m -n envoy-gateway-system deployment/envoy-gateway --for=condition=Available
kubectl apply -f envoy-gatewayclass.yaml

kubectl apply -f ../namespaces/
echo "The cluster is ready. Next: decrypt and apply the Secrets, then the apps (see NOTES.md)."
