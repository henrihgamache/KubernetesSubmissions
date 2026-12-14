#!/usr/bin/env bash
# Exercise 3.10: makes the Cloud Storage bucket for the database backups, a service
# account that may only add and read files in it, and the Kubernetes Secret
# storage-sa-key (namespace project) with that account's key. The key file exists only
# in a temporary folder outside the repo and is deleted at once; it never goes into git.
#
# Costs: storage for the backups (small; the bucket deletes backups after 30 days).
#
# Usage: PROJECT_ID=<project-id> ./gke/setup-backup-bucket.sh
# Optional: BACKUP_BUCKET (default <project-id>-todo-backups; bucket names are global),
#           REGION (default europe-north1), NEW_KEY=1 to replace an existing key,
#           NAMESPACE (default project; production from exercise 4.9 on).
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project id}"
BACKUP_BUCKET="${BACKUP_BUCKET:-$PROJECT_ID-todo-backups}"
REGION="${REGION:-europe-north1}"
NAMESPACE="${NAMESPACE:-project}"
SA_NAME=todo-backup-sa
SA="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
gcloud services enable storage.googleapis.com

if ! gcloud storage buckets describe "gs://$BACKUP_BUCKET" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://$BACKUP_BUCKET" --location="$REGION" --uniform-bucket-level-access
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Delete backups older than 30 days, so the bucket doesn't keep growing.
cat > "$work/lifecycle.json" <<'JSON'
{"rule": [{"action": {"type": "Delete"}, "condition": {"age": 30}}]}
JSON
gcloud storage buckets update "gs://$BACKUP_BUCKET" --lifecycle-file="$work/lifecycle.json"

if ! gcloud iam service-accounts describe "$SA" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_NAME" --display-name="Todo backup SA"
fi
# Rights on this one bucket only (the course gives them to the whole project).
gcloud storage buckets add-iam-policy-binding "gs://$BACKUP_BUCKET" \
  --member="serviceAccount:$SA" --role=roles/storage.objectCreator >/dev/null
gcloud storage buckets add-iam-policy-binding "gs://$BACKUP_BUCKET" \
  --member="serviceAccount:$SA" --role=roles/storage.objectViewer >/dev/null

if kubectl get secret storage-sa-key -n "$NAMESPACE" >/dev/null 2>&1 && [ "${NEW_KEY:-0}" != 1 ]; then
  echo "The Secret storage-sa-key already exists in the namespace $NAMESPACE; kept it (NEW_KEY=1 replaces it)."
else
  (umask 077 && gcloud iam service-accounts keys create "$work/key.json" --iam-account="$SA")
  kubectl create secret generic storage-sa-key -n "$NAMESPACE" --from-file=key.json="$work/key.json" \
    --dry-run=client -o yaml | kubectl apply -f -
  echo "Made the Secret storage-sa-key in the namespace $NAMESPACE (the key file is deleted)."
fi

echo
echo "Bucket: $BACKUP_BUCKET"
echo "Put it in todo_backend/backup/cronjob.yaml (BACKUP_BUCKET), then:"
echo "  kubectl apply -f todo_backend/backup/cronjob.yaml"
echo "  kubectl create job --from=cronjob/todo-db-backup-cronjob todo-db-backup-now -n "$NAMESPACE""
echo "  gcloud storage ls gs://$BACKUP_BUCKET"
