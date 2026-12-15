#!/usr/bin/env bash
# Exercise 5.2: Istio's ambient getting-started with the Bookinfo sample app, from "Deploy the
# sample application" up to (not including) "Clean up", in the namespace default.
#
# ISTIO_DIR is the folder that "curl -L https://istio.io/downloadIstio | sh -" made (it has the
# samples). Usage, from the repo root:
#   ISTIO_DIR=~/istio-1.32.1 ./istio/sample-app.sh deploy     # Bookinfo, its gateway, the mesh
#   kubectl port-forward svc/bookinfo-gateway-istio 8080:80   # in another terminal; keep it open
#   ./istio/sample-app.sh traffic                              # 100 requests, then look at Kiali
#   ISTIO_DIR=~/istio-1.32.1 ./istio/sample-app.sh policies   # authorization policies and waypoint
#   ./istio/sample-app.sh split                                # 90/10 split of reviews
#   ./istio/sample-app.sh cleanup                              # when you are done with it
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
step="${1:?Give a step: deploy, traffic, policies, split or cleanup}"
need_istio_dir() {
  : "${ISTIO_DIR:?Set ISTIO_DIR to the istio-<version> folder}"
  [ -d "$ISTIO_DIR/samples/bookinfo" ] || { echo "$ISTIO_DIR has no samples/bookinfo"; exit 1; }
}

case "$step" in
  deploy)
    need_istio_dir
    kubectl apply -f "$ISTIO_DIR/samples/bookinfo/platform/kube/bookinfo.yaml"
    kubectl apply -f "$ISTIO_DIR/samples/bookinfo/platform/kube/bookinfo-versions.yaml"
    kubectl apply -f "$ISTIO_DIR/samples/bookinfo/gateway-api/bookinfo-gateway.yaml"
    # ClusterIP: the gateway gets no load balancer, so it doesn't compete with Envoy Gateway
    # for port 80. You reach it with kubectl port-forward instead.
    kubectl annotate gateway bookinfo-gateway networking.istio.io/service-type=ClusterIP --namespace=default --overwrite
    # Puts every pod in the namespace into the mesh (ztunnel), with no sidecars and no restarts.
    kubectl label namespace default istio.io/dataplane-mode=ambient --overwrite
    kubectl wait --timeout=5m --for=condition=Available deployment --all -n default
    kubectl get gateway -n default
    echo "Now run: kubectl port-forward svc/bookinfo-gateway-istio 8080:80, and open http://localhost:8080/productpage"
    ;;
  traffic)
    for i in $(seq 1 100); do curl -sSI -o /dev/null http://localhost:8080/productpage; done
    echo "Sent 100 requests. In Kiali (istioctl dashboard kiali): Traffic Graph, namespace default."
    ;;
  policies)
    need_istio_dir
    kubectl apply -f "$here/sample-app/productpage-ztunnel-policy.yaml"
    kubectl apply -f "$ISTIO_DIR/samples/curl/curl.yaml"
    kubectl wait --timeout=3m --for=condition=Available deployment/curl -n default
    echo "--- curl pod -> productpage, blocked by ztunnel (expect an error):"
    kubectl exec deploy/curl -- curl -s "http://productpage:9080/productpage" || true
    istioctl waypoint apply --enroll-namespace --wait
    kubectl get gtw waypoint
    kubectl apply -f "$here/sample-app/productpage-waypoint-policy.yaml"
    sleep 5
    echo "--- DELETE from the curl pod (expect RBAC: access denied):"
    kubectl exec deploy/curl -- curl -s "http://productpage:9080/productpage" -X DELETE || true
    echo; echo "--- GET from reviews-v1 (expect RBAC: access denied):"
    kubectl exec deploy/reviews-v1 -- curl -s http://productpage:9080/productpage || true
    echo; echo "--- GET from the curl pod (expect the page's title):"
    kubectl exec deploy/curl -- curl -s http://productpage:9080/productpage | grep -o "<title>.*</title>"
    ;;
  split)
    kubectl apply -f "$here/sample-app/reviews-route.yaml"
    sleep 5
    echo "--- Which reviews version answered, 100 times (about 90 v1 and 10 v2):"
    kubectl exec deploy/curl -- sh -c "for i in \$(seq 1 100); do curl -s http://productpage:9080/productpage | grep reviews-v.-; done" \
      | sort | uniq -c
    ;;
  cleanup)
    # Istio's "Clean up" page, for the sample app only; Istio and Kiali stay for 5.3.
    kubectl delete httproute reviews --ignore-not-found
    kubectl delete authorizationpolicy productpage-ztunnel productpage-waypoint --ignore-not-found
    istioctl waypoint delete --all || true
    kubectl label namespace default istio.io/dataplane-mode- istio.io/use-waypoint- || true
    if [ -n "${ISTIO_DIR:-}" ]; then
      kubectl delete -f "$ISTIO_DIR/samples/bookinfo/gateway-api/bookinfo-gateway.yaml" --ignore-not-found
      kubectl delete -f "$ISTIO_DIR/samples/bookinfo/platform/kube/bookinfo.yaml" --ignore-not-found
      kubectl delete -f "$ISTIO_DIR/samples/bookinfo/platform/kube/bookinfo-versions.yaml" --ignore-not-found
      kubectl delete -f "$ISTIO_DIR/samples/curl/curl.yaml" --ignore-not-found
    else
      echo "Set ISTIO_DIR to also delete the Bookinfo app and the curl pod."
    fi
    ;;
  *)
    echo "Unknown step $step: use deploy, traffic, policies, split or cleanup"
    exit 1
    ;;
esac
