# KubernetesSubmissions

My exercise submissions for [DevOps with Kubernetes 2026](https://courses.mooc.fi/org/uh-cs/courses/devops-with-kubernetes-2026).
Each exercise has its own release and tag. The apps are written in Node.js.
Secrets are kept encrypted with [SOPS](https://github.com/getsops/sops) and age (`*.enc.yaml`); the age private key is never in this repo.

## Folders

- `log_output/`: the Log output app (from 1.10 on, a writer and a reader container in one pod)
- `ping-pong/`: the ping-pong app
- `todo_app/`: the course project's page and picture
- `todo_backend/`: the course project's todo list (from 2.2 on)
- `todo_reminder/`: the hourly CronJob that adds a "Read <Wikipedia article>" todo (from 2.9 on)
- `volumes/`: persistent volumes and claims, kept apart from the apps
- `monitoring/`: Helm value files for Prometheus, Loki, Alloy and Grafana (from 2.10 on)
- `kustomization.yaml`: the whole course project as one Kustomize app (from 3.5 on): `kubectl apply -k .`
- `namespaces/`: the namespaces `exercises` (Log output, ping-pong) and `project` (the course project)
- `.github/workflows/`: GitHub Actions that build and deploy the course project to GKE (from 3.6 on)
- `gke/`: scripts to create and delete the Google Kubernetes Engine cluster and to build images that run on it (from 3.1 on)

## Google Kubernetes Engine (chapter 4)

The cluster costs money while it exists, so it is made and deleted with scripts:

```sh
PROJECT_ID=<project-id> ./gke/create-cluster.sh        # make the cluster, point kubectl at it
DOCKERHUB_USER=<user> ./gke/build-push-images.sh       # images for x86 nodes as well as Apple Silicon
PROJECT_ID=<project-id> ./gke/delete-cluster.sh        # remove everything that costs money
```

## Exercises

### Chapter 2

- [1.1](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.1/log_output) Getting started
- [1.2](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.2/todo_app) The project, step 1
- [1.3](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.3/log_output) Declarative approach
- [1.4](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.4/todo_app) The project, step 2
- [1.5](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.5/todo_app) The project, step 3
- [1.6](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.6/todo_app) The project, step 4
- [1.7](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.7/log_output) External access with Ingress
- [1.8](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.8/todo_app) The project, step 5
- [1.9](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.9/ping-pong) More services
- [1.10](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.10/log_output) Even more services
- [1.11](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.11/ping-pong) Persisting data
- [1.12](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.12/todo_app) The project, step 6
- [1.13](https://github.com/henrihgamache/KubernetesSubmissions/tree/1.13/todo_app) The project, step 7

### Chapter 3

- [2.1](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.1/log_output) Connecting pods
- [2.2](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.2/todo_backend) The project, step 8
- [2.3](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.3/log_output) Keep them separated
- [2.4](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.4/todo_app) The project, step 9
- [2.5](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.5/log_output) Documentation and ConfigMaps
- [2.6](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.6/todo_app) The project, step 10
- [2.7](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.7/ping-pong) Stateful applications
- [2.8](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.8/todo_backend) The project, step 11
- [2.9](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.9/todo_reminder) The project, step 12
- [2.10](https://github.com/henrihgamache/KubernetesSubmissions/tree/2.10/todo_backend) The project, step 13

### Chapter 4

- [3.1](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.1/ping-pong) Pingpong GKE
- [3.2](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.2/log_output) Back to Ingress
- [3.3](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.3/log_output) To the Gateway
- [3.4](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.4/ping-pong) Rewritten routing
- [3.5](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.5) The project, step 14 (Kustomize: `kustomization.yaml`)
- [3.6](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.6/.github/workflows) The project, step 15 (GitHub Actions: `.github/workflows/main.yaml`)
- [3.7](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.7/.github/workflows) The project, step 16 (an environment for each branch)
- [3.8](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.8/.github/workflows) The project, step 17 (deleting a branch deletes its environment: `delete-environment.yaml`)

Release for each exercise: `https://github.com/henrihgamache/KubernetesSubmissions/releases/tag/<exercise>`
