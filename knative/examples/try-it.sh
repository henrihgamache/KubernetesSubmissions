#!/usr/bin/env bash
# Exercise 5.6: goes through Knative's three getting-started examples with knative/examples.
# Usage: ./knative/examples/try-it.sh
set -euo pipefail
cd "$(dirname "$0")"

host_of_hello() {
  kubectl get ksvc hello -n default -o jsonpath='{.status.url}' | sed 's#^http://##'
}

echo "== Deploying a Knative Service"
kubectl apply -f hello.yaml
kubectl wait --timeout=3m -n default --for=condition=Ready ksvc/hello
kubectl get ksvc -n default
host="$(host_of_hello)"
curl -s -H "Host: $host" http://localhost:8086

echo "== Autoscaling: Knative removes the pod when no requests come (after about a minute)"
kubectl get pods -n default -l serving.knative.dev/service=hello
echo "Waiting 90 seconds..."
sleep 90
kubectl get pods -n default -l serving.knative.dev/service=hello
echo "A new request starts a pod again (a cold start):"
time curl -s -H "Host: $host" http://localhost:8086
kubectl get pods -n default -l serving.knative.dev/service=hello

echo "== Traffic splitting: hello-00001 and hello-00002 get half each"
kubectl apply -f hello-split.yaml
kubectl wait --timeout=3m -n default --for=condition=Ready ksvc/hello
kubectl get revisions -n default
for i in $(seq 1 10); do curl -s -H "Host: $host" http://localhost:8086; done | sort | uniq -c
