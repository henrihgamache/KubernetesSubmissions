#!/usr/bin/env bash
# Makes the course's GKE cluster (dwk-cluster in europe-north1-b) and points kubectl at it.
#
# THIS COSTS MONEY (your free credits) for every hour the cluster exists:
# 4 e2-small nodes with 32 GB disks, plus anything you add later
# (LoadBalancer services, Ingresses and Gateways each make a paid load balancer,
# and every PersistentVolumeClaim makes a paid disk). Run gke/delete-cluster.sh when you stop.
#
# Usage: PROJECT_ID=<your-project-id> ./gke/create-cluster.sh
# Optional: CLUSTER (default dwk-cluster), ZONE (default europe-north1-b),
#           CLUSTER_VERSION (default 1.36, as in the course).
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project id (it is on the Cloud console home page)}"
CLUSTER="${CLUSTER:-dwk-cluster}"
ZONE="${ZONE:-europe-north1-b}"
CLUSTER_VERSION="${CLUSTER_VERSION:-1.36}"

echo "This makes the GKE cluster $CLUSTER in $ZONE (project $PROJECT_ID). It costs money until you delete it."
read -r -p "Type yes to go on: " answer
[ "$answer" = yes ] || { echo "Nothing was made."; exit 1; }

gcloud config set project "$PROJECT_ID"
# Turns on the Kubernetes Engine API for the project (free; only needed once).
gcloud services enable container.googleapis.com

# --gateway-api=standard turns on the Gateway API now, so exercise 3.3 needs no extra step.
gcloud container clusters create "$CLUSTER" \
  --zone="$ZONE" \
  --cluster-version="$CLUSTER_VERSION" \
  --disk-size=32 \
  --num-nodes=4 \
  --machine-type=e2-small \
  --gateway-api=standard

# Saves the cluster's address and credentials in ~/.kube/config, so kubectl talks to GKE.
# (Needs gke-gcloud-auth-plugin: gcloud components install gke-gcloud-auth-plugin)
gcloud container clusters get-credentials "$CLUSTER" --zone="$ZONE"
kubectl get nodes
