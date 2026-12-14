#!/usr/bin/env bash
# Stops the costs: removes the course's namespaces first (so Google deletes their
# load balancers and disks), then deletes the GKE cluster, then lists anything
# that still costs money.
#
# Usage: PROJECT_ID=<your-project-id> ./gke/delete-cluster.sh
# Optional: CLUSTER (default dwk-cluster), ZONE (default europe-north1-b).
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project id}"
CLUSTER="${CLUSTER:-dwk-cluster}"
ZONE="${ZONE:-europe-north1-b}"

gcloud config set project "$PROJECT_ID"

if gcloud container clusters describe "$CLUSTER" --zone="$ZONE" >/dev/null 2>&1; then
  gcloud container clusters get-credentials "$CLUSTER" --zone="$ZONE"
  # Deleting a namespace deletes its LoadBalancer services, Ingresses, Gateways and
  # volume claims, and waits until Google has removed the load balancers and disks.
  # The branch environments from exercise 3.7 carry the label dwk-environment=branch.
  kubectl delete namespace exercises project monitoring --ignore-not-found --timeout=10m
  kubectl delete namespace -l dwk-environment=branch --ignore-not-found --timeout=10m
  gcloud container clusters delete "$CLUSTER" --zone="$ZONE"
else
  echo "There is no cluster $CLUSTER in $ZONE."
fi

echo
echo "Things that may still cost money (each list should be empty):"
echo "-- Disks left from volume claims:"
gcloud compute disks list --filter="name~^pvc-"
echo "-- Load balancer forwarding rules:"
gcloud compute forwarding-rules list
echo "-- Reserved IP addresses:"
gcloud compute addresses list
echo "Delete anything left with: gcloud compute disks delete <name> --zone=$ZONE (and similar)."
echo "Images in Artifact Registry (from exercise 3.6) and backups in Cloud Storage (3.10) are kept;"
echo "they cost a little each month. See NOTES.md to remove them at the end of the course."
