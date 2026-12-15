# KubernetesSubmissions

My exercise submissions for [DevOps with Kubernetes 2026](https://courses.mooc.fi/org/uh-cs/courses/devops-with-kubernetes-2026).
Each exercise has its own release and tag. The apps are written in Node.js.
The images the exercises use are on Docker Hub as `henrihhh/<name>:<exercise>`, each built from the release of that exercise
(for both Intel/AMD and Apple Silicon). The workflows below push newer ones to `ghcr.io/henrihgamache`.
Secrets are kept encrypted with [SOPS](https://github.com/getsops/sops) and age (`*.enc.yaml`); the age private key is never in this repo.

## Folders

- `log_output/`: the Log output app (from 1.10 on, a writer and a reader container in one pod)
- `ping-pong/`: the ping-pong app (a Knative Service from 5.7 on)
- `todo_app/`: the course project's page and picture
- `todo_backend/`: the course project's todo list (from 2.2 on); the daily database backup is in the configuration repository from 4.10 on
- `todo_broadcaster/`: sends a chat message for every new or changed todo, from NATS (from 4.6 on)
- `todo_reminder/`: the hourly CronJob that adds a "Read <Wikipedia article>" todo (from 2.9 on)
- `monitoring/`: Helm value files for Prometheus, Loki, Alloy and Grafana (from 2.10 on), and Prometheus queries (from 4.3 on)
- The course project's Kubernetes configuration (its manifests, `environments/staging` and `environments/production`, and their ArgoCD Applications) is in its own repository from 4.10 on: [henrihgamache/KubernetesSubmissionsConfig](https://github.com/henrihgamache/KubernetesSubmissionsConfig)
- `namespaces/`: the namespaces `exercises` (Log output, ping-pong) and `project` (the course project until 4.8)
- `argocd/`: ArgoCD Applications that deploy from this repo (from 4.7 on)
- `.github/workflows/`: GitHub Actions that build the images and commit their new tags for ArgoCD (from 4.7 on)
- `gke/github-workflows/`: the GitHub Actions from 3.6 to 3.8 that deployed the course project to GKE. From 4.1 on they are kept here, outside `.github/workflows/`, so they no longer run (the GKE cluster is gone)
- `k3d/`: the script that makes the local k3d cluster with Envoy Gateway, used from chapter 5 on (Kubernetes 1.35 from chapter 6 on)
- `dummysite/`: the DummySite custom resource and its controller (from 5.1 on)
- `istio/`: Istio in ambient mode, Kiali, and Istio's Bookinfo sample steps (from 5.2 on)
- `greeter/`: the greeter service that Log output shows a greeting from, in two versions (from 5.3 on)
- `wikipedia/`: a pod that serves Wikipedia pages with an init container and a sidecar (from 5.4 on)
- `knative/`: Knative Serving with Kourier, and Knative's getting-started examples (from 5.6 on)
- `images/`: pictures for this README
- `docs/`: [test results and screenshots](docs/test-results.md) from running the exercises on k3d
- `gke/`: scripts to create and delete the Google Kubernetes Engine cluster and to build images that run on it (from 3.1 on)

## Chapter 5 on k3d

From exercise 4.1 on, everything runs on a k3d cluster on my own computer, which costs nothing.
Traefik is switched off and Envoy Gateway serves the Gateway API:

```sh
./k3d/create-cluster.sh       # cluster, Envoy Gateway, namespaces
```

- Log output and ping-pong: http://localhost:8081 and http://localhost:8081/pingpong
- The course project: http://localhost:8083

### Readiness probes (4.1)

Ping-pong answers `/readyz` with 200 only when its database answers (`SELECT 1`). Until then the
pod is 0/1 READY and gets no traffic. Log output's reader container answers `/readyz` with 200 only
when ping-pong gives it a count, so without the database the Log output pod is 1/2 READY.
Applying the database StatefulSet makes them 1/1 and 2/2 by themselves.

### Probes and the break button (4.2)

- todo-backend: the readinessProbe asks `/readyz`, which answers 200 only when the database answers.
  The livenessProbe asks `/healthz`.
- The page has a "Break the app" button. It posts to `/todos/break`; the backend sets
  `isHealthy = false`, answers 500 to everything, and `/healthz` answers 500. After three failed
  liveness checks Kubernetes restarts the container, and the app works again.
- todo-app: both probes ask its own `/healthz`.

### Prometheus (4.3)

The number of pods made by StatefulSets in the `prometheus` namespace (more in `monitoring/queries.md`):

```promql
count(kube_pod_info{namespace="prometheus", created_by_kind="StatefulSet"})
```

### Canary release (4.4)

(Until 5.6; from 5.7 on ping-pong is a Knative Service, see below.)
Ping-pong was an Argo Rollouts `Rollout` (`ping-pong/manifests/rollout.yaml`) with two pods. A new
version first replaces one of them, then the AnalysisTemplate `cpu-usage`
(`ping-pong/manifests/analysistemplate.yaml`) asks Prometheus once a minute for five minutes:

```promql
scalar(sum(rate(container_cpu_usage_seconds_total{namespace="exercises", container!=""}[5m])))
```

If the CPU use of all containers in the namespace reaches the limit (0.2 cores), the update is
stopped and the old version comes back. With the limit set very low (0.0001) no update gets through.

### Done todos (4.5)

Every todo has a `done` field. `PUT /todos/<id>` with `{"done": true}` marks it done. The page shows
two lists, and each todo that is not done has a "Mark as done" button.

### The broadcaster (4.6)

todo-backend sends a NATS message (subject `todos.<namespace>`) for every new todo and every change.
todo-broadcaster listens in the queue group `broadcaster`, so with 6 replicas each message still
goes to the chat service once. `MODE` picks the format: `generic` (`{"user": "bot", "message": ...}`),
`discord`, `slack` or `log`. The webhook address is in the encrypted Secret
`todo_broadcaster/secrets/webhook-secret.enc.yaml`. If NATS is down the todos still work; the
message is only lost.

### GitOps for Log output (4.7)

A push to main that changes `log_output/reader` or `log_output/writer` runs
`.github/workflows/log-output.yaml`: it builds the images, pushes them to a registry tagged with the
commit id, sets those tags in `log_output/kustomization.yaml` and commits it. ArgoCD
(`argocd/log-output-app.yaml`) follows `log_output/` on main and updates the cluster by itself.

Both workflows push to Docker Hub when the repository has the secrets `DOCKERHUB_USERNAME` and
`DOCKERHUB_TOKEN`. Without them they push to GitHub's registry, `ghcr.io/henrihgamache`, with the
token GitHub gives every run.

### GitOps for the project (4.8)

A push to main that changes the project's code runs `.github/workflows/project.yaml`: it builds the
four images, pushes them tagged with the commit id, sets the tags in `kustomization.yaml` and commits
it. ArgoCD (`argocd/project-app.yaml`) follows the repo root on main and updates the namespace `project`.

### Staging and production (4.9)

The project runs twice, in the namespaces `staging` and `production`, each followed by its own ArgoCD
Application (`argocd/staging-app.yaml`, `argocd/production-app.yaml`).

- A push to main builds new images and writes their tags into `environments/staging`.
- A pushed tag builds new images and writes their tags into `environments/production`.
- In staging the broadcaster only logs its messages (`MODE=log`), and there is no database backup.
- Production backs the database up every day (`todo_backend/backup`).
- The Secrets are applied by hand, outside ArgoCD.

Staging answers at http://localhost:8084 and production at http://localhost:8083.

### Separate repositories for code and configuration (4.10)

This repository has the code. The project's Kubernetes configuration is in
[henrihgamache/KubernetesSubmissionsConfig](https://github.com/henrihgamache/KubernetesSubmissionsConfig), and ArgoCD
follows that repository only. `.github/workflows/project.yaml` builds the images here, then checks
out the configuration repository with a deploy key (the secret `CONFIG_REPO_SSH_KEY`) and commits the new image tags
there: into staging for a push to main, into production for a pushed tag.

## Chapter 6

### DummySite: a custom resource and its controller (5.1)

`dummysite/manifests/crd.yaml` adds the resource `DummySite` (`stable.dwk/v1`) with one field,
`spec.website_url`. The controller (`dummysite/controller/app.js`, Node.js with no packages) talks to
the Kubernetes API directly with its ServiceAccount's token. It lists and watches DummySites in every
namespace, and for each one it makes, with server-side apply:

- a Deployment: an init container (curl) downloads the page once into an emptyDir and adds
  `<base href="website_url">` to it, so its pictures, styles and links still load from the original
  site; nginx serves the copy
- a Service in front of it
- an HTTPRoute on Log output's Gateway, so the copy is at `http://localhost:8081/dummysite/<name>/`

Every object it makes has an ownerReference to its DummySite, so `kubectl delete dummysite <name>`
removes them too. The controller writes what happened into the DummySite's status
(`kubectl get dummysites -A`).

```sh
kubectl apply -f dummysite/manifests/namespace.yaml -f dummysite/manifests/crd.yaml
kubectl apply -f dummysite/manifests/clusterrole.yaml -f dummysite/manifests/serviceaccount.yaml \
  -f dummysite/manifests/clusterrolebinding.yaml   # role, account and binding
kubectl apply -f dummysite/manifests/deployment.yaml  # the controller
kubectl apply -f dummysite/manifests/dummysite-example.yaml  # a copy of https://example.com/
```

### Istio service mesh in ambient mode (5.2)

`istio/install-istio.sh` installs Istio with the ambient profile (no sidecars: a ztunnel on each node
carries the traffic and adds mTLS, and a waypoint proxy is added only where layer 7 features are
needed) and Kiali. `istio/kiali.yaml` is Istio's Kiali sample, changed so that Kiali reads our own
Prometheus at `http://prom-prometheus-server.monitoring:80`.

`istio/sample-app.sh` goes through Istio's ambient getting-started with the Bookinfo app, up to the
clean-up: deploy the app and put the namespace in the mesh, send traffic and look at it in Kiali,
authorization policies in ztunnel and in a waypoint, and a 90/10 traffic split.

### Log output in the service mesh (5.3)

The namespace `exercises` is in the ambient mesh (`namespaces/exercises.yaml` has the labels
`istio.io/dataplane-mode: ambient` and `istio.io/use-waypoint: waypoint`), so Log output, ping-pong
and the greeter talk to each other over mTLS without sidecars.

- `greeter/` is a new service that answers `GET /` with a greeting. Log output's reader asks
  `http://greeter-svc/` and shows the answer as `greetings: ...`.
- Two versions run: `greeter-v1` says "hello from v1" and `greeter-v2` says "hei from v2" (one image,
  different settings).
- The split: the HTTPRoute `greeter/manifests/httproute.yaml` is attached to the Service
  `greeter-svc` and sends 75% of the calls to `greeter-svc-1` (v1) and 25% to `greeter-svc-2` (v2).
  The waypoint proxy (`greeter/manifests/waypoint.yaml`) carries it out, because ztunnel alone only
  sees connections, not HTTP requests.
- `log_output/kustomization.yaml` includes `greeter/`, so ArgoCD deploys it with Log output, and
  the GitHub workflow builds its image too.

In Kiali (Traffic Graph, namespace `exercises`) the edges from `greeter-svc` to v1 and v2 show about
75% and 25% of the requests.

### Wikipedia with an init container and a sidecar (5.4)

`wikipedia/manifests/deployment.yaml` is one pod with three containers that share an `emptyDir`
(nginx's public www folder):

- the init container `fetch-first-page` (curl) runs first and saves
  https://en.wikipedia.org/wiki/Kubernetes as `index.html`; nginx starts only after it has finished
- the sidecar `random-page` (an init container with `restartPolicy: Always`, so it keeps running
  beside nginx) waits a random 5 to 15 minutes, saves https://en.wikipedia.org/wiki/Special:Random
  over `index.html`, and starts over
- `nginx` serves whatever is in the folder

The scripts are in `wikipedia/manifests/configmap.yaml`. They add `<base href="https://en.wikipedia.org/">`
to each page so its styles and pictures load. The page is at http://localhost:8081/wikipedia/
(`kubectl apply -k wikipedia`).

### Platform comparison: Rancher vs OpenShift (5.5)

Rancher is better than OpenShift:

- Works with any Kubernetes: Rancher manages clusters we already have (k3s, GKE, EKS, AKS) from one UI. OpenShift is its own distribution that we would have to move to.
- Cost: Rancher is free and open source, support is optional. OpenShift needs a paid Red Hat subscription (OKD is free, but unsupported).
- Lighter: Rancher runs on a small cluster and k3s even on edge devices. OpenShift needs several large nodes.
- Plain upstream Kubernetes: kubectl, Helm, Ingress and the Gateway API work as taught in this course. OpenShift adds its own Routes, ImageStreams and strict security rules that break many public images that run as root.
- Fleet gives GitOps for many clusters out of the box.
- OpenShift's built-in pipelines and hardened security are strong, but come with lock-in and a high price.

### Knative Serving (5.6)

Knative needs Kubernetes 1.35, so from chapter 6 on `k3d/create-cluster.sh` makes the cluster with
`rancher/k3s:v1.35.11-k3s1` (on an older version Knative's pods crash, and their logs say so).
`knative/install-knative.sh` installs Knative Serving with the Kourier network layer and Magic DNS
(sslip.io). Kourier's load balancer port is moved from 80 to 8090 because Envoy Gateway already
listens on 80, and k3d maps 8090 to http://localhost:8086.

`knative/examples/try-it.sh` goes through Knative's getting-started: the hello Service
(`knative/examples/hello.yaml`), scaling to zero when no requests come and starting again on the
next request, and a 50/50 split between two revisions (`knative/examples/hello-split.yaml`):

```sh
kubectl get ksvc                                         # the host name is in the URL column
curl -H "Host: hello.default.<ip>.sslip.io" http://localhost:8086
```

### Ping-pong on Knative (5.7)

Ping-pong is a Knative Service (`ping-pong/manifests/ksvc.yaml`) instead of a Rollout and a Service.
The image and the code are the same; Knative now makes the pods, gives every change its own
revision, and scales the pods with the requests (from none up to 3).

- Log output asks for the count at `http://pingpong.exercises.svc.cluster.local/pings`. The full name
  avoids host name problems with Knative's Kourier gateway.
- `http://localhost:8081/pingpong` still works: `log_output/manifests/httproute.yaml` sends
  `/pingpong` to Kourier's internal Service with the host name rewritten to
  `pingpong.exercises.svc.cluster.local` and the path to `/`. `ping-pong/manifests/referencegrant.yaml`
  allows the route to use a Service in the namespace `kourier-system`.
- Log output's readiness probe asks ping-pong every 5 seconds, so ping-pong keeps one pod. If
  nothing called it, Knative would remove the pod after about a minute.

### The CNCF landscape (5.8)

![The CNCF landscape with what I used circled](images/landscape.png)

Pink circles mark what was used, orange what was used under the hood (picture taken from <https://landscape.cncf.io/>).

What I used (first color):

- **Kubernetes**, as **k3s** (through k3d) on my own computer (the chapter 4 manifests are written for
  Google Kubernetes Engine but have not been run there)
- **Helm** to install Prometheus, Grafana, Loki, NATS and Envoy Gateway
- **Prometheus** for metrics (and for Argo Rollouts' analysis in 4.4), **Grafana** for dashboards,
  **Loki** for logs
- **PostgreSQL** as the database of ping-pong and the course project
- **NATS** for the todo broadcaster (4.6)
- **Argo CD** for GitOps (4.7 to 4.10) and **Argo Rollouts** for the canary release (4.4)
- **Envoy Gateway** for the Gateway API in k3d (chapters 5 and 6)
- **Istio** and **Kiali** for the service mesh (5.2 and 5.3)
- **Knative** Serving for serverless ping-pong (5.6 and 5.7)
- **Kustomize**, **SOPS** (encrypted secrets), **Docker** and **GitHub Actions**

What something I used depended on (second color):

- **containerd** runs the containers in k3s, **Flannel** is k3s's network, **CoreDNS** its DNS
- **Traefik** was k3s's default ingress until I switched it off in chapter 5
- **Envoy** is inside Envoy Gateway, Istio's waypoint proxy and Knative's Kourier
- **Lima** runs the Linux virtual machine under Colima, which ran Docker for the tests

## Google Kubernetes Engine (chapter 4)

The cluster costs money while it exists, so it is made and deleted with scripts:

```sh
PROJECT_ID=<project-id> ./gke/create-cluster.sh        # make the cluster, point kubectl at it
DOCKERHUB_USER=<user> ./gke/build-push-images.sh       # images for x86 nodes as well as Apple Silicon
PROJECT_ID=<project-id> ./gke/delete-cluster.sh        # remove everything that costs money
```

## DBaaS vs DIY

How the project's Postgres could run in Google Cloud: as a managed database
(DBaaS, Google Cloud SQL), or as we do it now (DIY: our own Postgres StatefulSet
with a PersistentVolumeClaim that GKE turns into a persistent disk).

### Google Cloud SQL (DBaaS)

Pros
- Setting up is a form or one `gcloud sql instances create` command. Google installs,
  configures and secures Postgres; there are no StatefulSets, volumes or images to write.
- Maintenance is Google's: minor version upgrades and security patches are applied in a
  maintenance window you choose, and a dead machine is replaced for you.
- Backups are built in: automatic daily backups and point-in-time recovery are switched on
  with a checkbox, kept for a set number of days, and restored with one command or a click.
- High availability (a standby in another zone with automatic failover), read replicas,
  storage that grows by itself, and monitoring dashboards are all ready to switch on.

Cons
- It costs more. The instance is billed by the hour whether it is used or not, on top of
  its storage and backups, and high availability doubles the instance cost. For a small
  course project it is much more than a pod on nodes we already pay for.
- Connecting from GKE is extra work: the Cloud SQL Auth Proxy (a sidecar) or a private IP,
  an IAM service account, and credentials for the app.
- Less control: only the Postgres versions, extensions and settings Google supports, and
  maintenance restarts happen on Google's schedule.
- Lock-in: the setup, backups and access are specific to Google Cloud, so moving to another
  cloud or to k3d means doing them again.
- Making a new instance takes several minutes, so short-lived copies (like one database per
  branch, exercise 3.7) are slow and expensive.

### Our own Postgres in Kubernetes (DIY)

Pros
- Cheap: it runs on the nodes we already pay for, plus a small persistent disk.
- The same YAML works everywhere (k3d on a laptop, GKE, another cloud), and lives in git
  with the rest of the project, so Kustomize and the GitHub workflow deploy it too.
- Full control over the Postgres version, settings and extensions.
- A new database for every branch environment is just another StatefulSet in another
  namespace, made in seconds.

Cons
- More setup work: a StatefulSet, a headless Service, a volume claim template, the
  password Secret (with SOPS), and knowing which data folder to mount.
- All maintenance is ours: upgrading Postgres (a major version needs a dump and restore),
  watching disk space, and fixing it when the pod or its disk has trouble.
- No high availability: one pod with one disk in one zone. If the node goes down, the
  database is down until the pod starts again elsewhere; replication would need an
  operator such as CloudNativePG.
- Backups are ours to build and test: a CronJob running `pg_dump` and copying the file to
  Cloud Storage (exercise 3.10), deleting old backups, and restoring by hand with `psql`.
  There is no point-in-time recovery, so the changes since the last dump can be lost.
  Persistent disk snapshots are another option, but they have to be set up as well.

### Summary

For this course project the DIY Postgres is the better fit: it is far cheaper and works the
same in k3d and GKE. For a real service where losing data or being down costs money,
Cloud SQL's backups, upgrades and failover are usually worth its price.

## Logs in GKE

GKE sends every container's output to Google Cloud Logging when the cluster's logging
includes workloads (it does by default). To check, or to turn it on:

```sh
gcloud container clusters describe dwk-cluster --zone=europe-north1-b --format="value(loggingConfig.componentConfig.enableComponents)"
gcloud container clusters update dwk-cluster --zone=europe-north1-b --logging=SYSTEM,WORKLOAD
```

To find the project's logs: in the Cloud console, open Kubernetes Engine > Workloads >
todo-backend-dep > Logs, or open Logging > Logs Explorer and run this query:

```
resource.type="k8s_container"
resource.labels.cluster_name="dwk-cluster"
resource.labels.namespace_name="project"
resource.labels.container_name="todo-backend"
```

Adding `textPayload:"Todo received"` shows only the lines for new todos.
There is no picture of these logs: chapter 4 has not been run on Google Cloud.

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
- [3.9](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.9#dbaas-vs-diy) DBaaS vs DIY (the comparison is below)
- [3.10](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.10/todo_backend/backup) The project, step 18 (daily database backup to Cloud Storage)
- [3.11](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.11) The project, step 19 (resource requests and limits in every container of the project)
- [3.12](https://github.com/henrihgamache/KubernetesSubmissions/tree/3.12#logs-in-gke) The project, step 20 (the project's logs in Google Cloud)

Release for each exercise: `https://github.com/henrihgamache/KubernetesSubmissions/releases/tag/<exercise>`
