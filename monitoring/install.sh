#!/usr/bin/env bash
# Installs the monitoring stack from chapter 3 into the "monitoring" namespace,
# in the order the course gives: Prometheus, Loki, Alloy, then Grafana.
# Run it from this folder. Needs helm and kubectl pointing at the k3d cluster.
set -euo pipefail
cd "$(dirname "$0")"
helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
helm repo add grafana https://grafana.github.io/helm-charts
helm repo update
helm upgrade --install prom prometheus-community/prometheus \
  --namespace monitoring --create-namespace --values prom-values.yaml
helm upgrade --install loki grafana/loki \
  --namespace monitoring --values loki-values.yaml
helm upgrade --install k8smon grafana/k8s-monitoring \
  --namespace monitoring --values k8smon-values.yaml
helm upgrade --install grafana grafana/grafana \
  --namespace monitoring --values grafana-values.yaml
echo "Wait until every pod shows Running: kubectl get pods --namespace monitoring"
echo "Then: kubectl port-forward --namespace monitoring svc/grafana 3000:80 and open http://localhost:3000 (admin / admin)"
