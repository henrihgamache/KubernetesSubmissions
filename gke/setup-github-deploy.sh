#!/usr/bin/env bash
# Exercise 3.6: sets up Google Cloud so that the GitHub Actions workflow can push
# images to Artifact Registry and deploy to the cluster, without any key stored in
# GitHub (workload identity federation). Run it once, after gke/create-cluster.sh.
# It prints the three values to save as GitHub environment secrets at the end.
#
# Costs: Artifact Registry storage is charged above a small free amount; the
# workflow pushes three images per deploy, so delete old ones now and then (see NOTES).
#
# Usage: PROJECT_ID=<project-id> GITHUB_REPO=<your-github-user>/<your-repo> ./gke/setup-github-deploy.sh
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID to your Google Cloud project id}"
: "${GITHUB_REPO:?Set GITHUB_REPO to your GitHub repo, like myname/KubernetesSubmissions}"
REGION="${REGION:-europe-north1}"
REPOSITORY="${REPOSITORY:-dwk-images}" # must match REPOSITORY in .github/workflows/main.yaml
SA_NAME=github-actions-sa
SA="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"

gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

# APIs: Artifact Registry, and the two that let GitHub's token be swapped for a Google one.
gcloud services enable artifactregistry.googleapis.com iamcredentials.googleapis.com sts.googleapis.com

# The Docker repository for the images.
if ! gcloud artifacts repositories describe "$REPOSITORY" --location="$REGION" >/dev/null 2>&1; then
  gcloud artifacts repositories create "$REPOSITORY" --repository-format=docker --location="$REGION" \
    --description="DevOps with Kubernetes images"
fi

# The service account the workflow acts as: it may push images and deploy to GKE.
if ! gcloud iam service-accounts describe "$SA" >/dev/null 2>&1; then
  gcloud iam service-accounts create "$SA_NAME" --display-name="GitHub Actions SA"
fi
gcloud projects add-iam-policy-binding "$PROJECT_ID" --role=roles/artifactregistry.writer \
  --member="serviceAccount:$SA" --condition=None >/dev/null
# container.developer is enough to apply manifests and make namespaces. If a deploy
# fails with "forbidden", use roles/container.admin as the course material does.
gcloud projects add-iam-policy-binding "$PROJECT_ID" --role=roles/container.developer \
  --member="serviceAccount:$SA" --condition=None >/dev/null

# The cluster's nodes pull the images with the Compute Engine default service account.
gcloud artifacts repositories add-iam-policy-binding "$REPOSITORY" --location="$REGION" \
  --role=roles/artifactregistry.reader \
  --member="serviceAccount:$PROJECT_NUMBER-compute@developer.gserviceaccount.com" >/dev/null

# Trust GitHub's tokens, but only from this one repository.
if ! gcloud iam workload-identity-pools describe github-pool --location=global >/dev/null 2>&1; then
  gcloud iam workload-identity-pools create github-pool --location=global --display-name="GitHub Actions Pool"
fi
if ! gcloud iam workload-identity-pools providers describe github-provider --location=global \
  --workload-identity-pool=github-pool >/dev/null 2>&1; then
  gcloud iam workload-identity-pools providers create-oidc github-provider \
    --location=global \
    --workload-identity-pool=github-pool \
    --display-name="GitHub provider" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository" \
    --attribute-condition="assertion.repository=='$GITHUB_REPO'" \
    --issuer-uri="https://token.actions.githubusercontent.com"
fi
gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github-pool/attribute.repository/$GITHUB_REPO" >/dev/null

cat <<END

Done. In GitHub: Settings > Environments > New environment, name it GKE_PROJECT,
and add these environment secrets:

  GKE_PROJECT                 $PROJECT_ID
  SERVICE_ACCOUNT             $SA
  WORKLOAD_IDENTITY_PROVIDER  projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/github-pool/providers/github-provider

(Or with the GitHub CLI, from the repo: gh secret set GKE_PROJECT --env GKE_PROJECT --body "$PROJECT_ID", and the same for the others.)
END
