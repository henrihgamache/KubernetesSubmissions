#!/usr/bin/env bash
# Exercise 5.6: installs Knative Serving on the k3d cluster, with Kourier as the network layer
# and Magic DNS (sslip.io), following https://knative.dev/docs/install/yaml-install/serving/install-serving-with-yaml/
#
# The cluster must run Kubernetes 1.34 (k3d/create-cluster.sh does that from chapter 6 on). On an
# older cluster Knative's pods end up in CrashLoopBackOff; their logs say which version they need:
#   kubectl logs -n knative-serving deploy/controller
#
# Kourier's load balancer listens on port 8090 here, not 80, because Envoy Gateway already uses 80
# for Log output. k3d maps it to http://localhost:8086.
#
# Usage: ./knative/install-knative.sh
set -euo pipefail

# The Knative release. Look for the newest one on the install page above.
KNATIVE_VERSION="${KNATIVE_VERSION:-knative-v1.24.2}"
serving="https://github.com/knative/serving/releases/download/$KNATIVE_VERSION"
kourier="https://github.com/knative-extensions/net-kourier/releases/download/$KNATIVE_VERSION"

kubectl apply -f "$serving/serving-crds.yaml"
kubectl wait --for=condition=Established --timeout=2m crd/services.serving.knative.dev
kubectl apply -f "$serving/serving-core.yaml"

kubectl apply -f "$kourier/kourier.yaml"
kubectl patch configmap/config-network --namespace knative-serving --type merge \
  --patch '{"data":{"ingress-class":"kourier.ingress.networking.knative.dev"}}'
# Kourier's Service asks for ports 80 and 443 on the k3d load balancer. Port 80 is Envoy Gateway's,
# so move Kourier to 8090 and 8453 (k3d maps 8090 to localhost:8086).
kubectl patch service kourier --namespace kourier-system --type json --patch '[
  {"op": "replace", "path": "/spec/ports/0/port", "value": 8090},
  {"op": "replace", "path": "/spec/ports/1/port", "value": 8453}
]'

# Magic DNS: every Knative Service gets an address like hello.default.<ip>.sslip.io.
kubectl apply -f "$serving/serving-default-domain.yaml"

kubectl wait --timeout=5m -n knative-serving --for=condition=Available deployment --all
kubectl wait --timeout=5m -n kourier-system --for=condition=Available deployment --all
kubectl get pods -n knative-serving
kubectl --namespace kourier-system get service kourier
echo "Knative Serving is ready. Try the examples in knative/examples (see README.md)."
