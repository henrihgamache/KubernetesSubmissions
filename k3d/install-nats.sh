#!/usr/bin/env bash
# Exercise 4.6: installs NATS with Helm into the namespace nats. Inside the cluster it
# answers at nats://my-nats.nats:4222 (NATS_URL in todo_app/manifests/configmap.yaml).
set -euo pipefail
helm repo add nats https://nats-io.github.io/k8s/helm/charts/
helm repo update
helm upgrade --install my-nats nats/nats --namespace nats --create-namespace --set promExporter.enabled=true
kubectl rollout status statefulset/my-nats -n nats --timeout=5m
