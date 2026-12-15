# Test results

Run on 14 December 2026 on a Mac with Apple Silicon, using k3d inside Colima (Docker).
Each exercise was built from its own tag, and the images were loaded straight into the cluster,
so nothing was pushed to Docker Hub at the time (the workflows push to ghcr.io, see 4.10). Chapters 2 to 6 of the course (exercises 1.1 to 5.7) are covered,
apart from what is listed under "Not tested". **44 of 44 checks passed.**

"Command output" pictures are the real output of the command shown, drawn as an image. The Kiali graph
for 5.3 was taken at the end of the chapter, so it also shows what later exercises added.

## Not tested

- **Exercises 3.1 to 3.12 (Google Kubernetes Engine):** not run. There are no Google Cloud results or
  screenshots, and nothing here stands in for them.
- **Exercises 5.5 and 5.8:** written answers, so there is nothing to run.
- **Chat service for staging (4.6):** staging only logs its messages (`MODE=log`); only production sends them to Discord.
- **Exercise 4.3** answer: the query was run against the `monitoring` namespace; the exercise asks for
  `count(kube_pod_info{namespace="prometheus", created_by_kind="StatefulSet"})`.

## Fixed during testing

- **4.4:** `k3d/install-argo-rollouts.sh` failed because Argo Rollouts' definitions are too large
  for a plain `kubectl apply`. It now uses `--server-side`.
- **4.7 to 4.10:** the workflows failed (the bottom row of the 4.10 workflows picture) because the repository had no
  Docker Hub secrets. They now push to `ghcr.io` with GitHub's own token when those secrets are missing,
  and write to the configuration repository with a deploy key.
- **5.2:** `istio/install-istio.sh` left every new pod without a network, because Istio 1.32 put its
  plugin in a folder that this k3s does not read. The script now sets the folder.
- **5.6:** Knative 1.24 needs Kubernetes 1.35, but the cluster was made with 1.34, so every Knative
  pod crashed. `k3d/create-cluster.sh` now uses 1.35, and all of chapter 6 was run again on it.

These fixes are on the `main` branch. The older exercise releases still hold the scripts as they were.

## Test-only setting

- **5.7:** Knative looks up image tags in the registry. At the time of this test the images were only loaded
  into k3d, so the lookup was turned off in the test cluster (`registries-skipping-tag-resolving`). The images
  are on Docker Hub now (`henrihhh/...`), and 5.7 was not run again with them.

## Exercise 1.1

- **PASS**: prints the same random string every 5 seconds

logs ([as text](screenshots/1.1/logs.txt)):

![Exercise 1.1, logs](screenshots/1.1/logs.png)

## Exercise 1.2

- **PASS**: server says it started in port 3000

logs ([as text](screenshots/1.2/logs.txt)):

![Exercise 1.2, logs](screenshots/1.2/logs.png)

## Exercise 1.3

- **PASS**: deployment from the manifest runs and logs

apply and logs ([as text](screenshots/1.3/apply-and-logs.txt)):

![Exercise 1.3, apply-and-logs](screenshots/1.3/apply-and-logs.png)

## Exercise 1.4

- **PASS**: project deployment from the manifest runs

apply and logs ([as text](screenshots/1.4/apply-and-logs.txt)):

![Exercise 1.4, apply-and-logs](screenshots/1.4/apply-and-logs.png)

## Exercise 1.5

- **PASS**: page served through port-forward

page:

![Exercise 1.5, page](screenshots/1.5/page.png)

## Exercise 1.6

- **PASS**: page reachable through the NodePort on localhost:8082

nodeport:

![Exercise 1.6, nodeport](screenshots/1.6/nodeport.png)

## Exercise 1.7

- **PASS**: status served through the Ingress

ingress:

![Exercise 1.7, ingress](screenshots/1.7/ingress.png)

resources ([as text](screenshots/1.7/resources.txt)):

![Exercise 1.7, resources](screenshots/1.7/resources.png)

## Exercise 1.8

- **PASS**: project served through the Ingress

ingress:

![Exercise 1.8, ingress](screenshots/1.8/ingress.png)

## Exercise 1.9

- **PASS**: pong counter goes up and log output still answers

pingpong:

![Exercise 1.9, pingpong](screenshots/1.9/pingpong.png)

requests ([as text](screenshots/1.9/requests.txt)):

![Exercise 1.9, requests](screenshots/1.9/requests.png)

## Exercise 1.10

- **PASS**: writer and reader run in one pod and share the file

page:

![Exercise 1.10, page](screenshots/1.10/page.png)

pod ([as text](screenshots/1.10/pod.txt)):

![Exercise 1.10, pod](screenshots/1.10/pod.png)

## Exercise 1.11

- **PASS**: count is shared through the volume and survives a restart (Ping / Pongs: 3)

page:

![Exercise 1.11, page](screenshots/1.11/page.png)

volume ([as text](screenshots/1.11/volume.txt)):

![Exercise 1.11, volume](screenshots/1.11/volume.png)

## Exercise 1.12

- **PASS**: picture is downloaded, cached and the same after a restart

cache ([as text](screenshots/1.12/cache.txt)):

![Exercise 1.12, cache](screenshots/1.12/cache.png)

page:

![Exercise 1.12, page](screenshots/1.12/page.png)

## Exercise 1.13

- **PASS**: form with 140 character limit and a todo list

page:

![Exercise 1.13, page](screenshots/1.13/page.png)

## Exercise 2.1

- **PASS**: log output gets the pong count over HTTP

http ([as text](screenshots/2.1/http.txt)):

![Exercise 2.1, http](screenshots/2.1/http.png)

page:

![Exercise 2.1, page](screenshots/2.1/page.png)

## Exercise 2.2

- **PASS**: todos sent as JSON and by form appear on the page

page:

![Exercise 2.2, page](screenshots/2.2/page.png)

## Exercise 2.3

- **PASS**: both apps run in the exercises namespace

namespace ([as text](screenshots/2.3/namespace.txt)):

![Exercise 2.3, namespace](screenshots/2.3/namespace.png)

## Exercise 2.4

- **PASS**: the project runs in the project namespace

namespace ([as text](screenshots/2.4/namespace.txt)):

![Exercise 2.4, namespace](screenshots/2.4/namespace.png)

page:

![Exercise 2.4, page](screenshots/2.4/page.png)

## Exercise 2.5

- **PASS**: ConfigMap file and variable are printed

configmap ([as text](screenshots/2.5/configmap.txt)):

![Exercise 2.5, configmap](screenshots/2.5/configmap.png)

page:

![Exercise 2.5, page](screenshots/2.5/page.png)

## Exercise 2.6

- **PASS**: app stops without settings and works with the ConfigMap

page:

![Exercise 2.6, page](screenshots/2.6/page.png)

settings ([as text](screenshots/2.6/settings.txt)):

![Exercise 2.6, settings](screenshots/2.6/settings.png)

## Exercise 2.7

- **PASS**: counter is stored in Postgres and survives a restart

database ([as text](screenshots/2.7/database.txt)):

![Exercise 2.7, database](screenshots/2.7/database.png)

## Exercise 2.8

- **PASS**: todos are stored in Postgres and survive a restart

database ([as text](screenshots/2.8/database.txt)):

![Exercise 2.8, database](screenshots/2.8/database.png)

page:

![Exercise 2.8, page](screenshots/2.8/page.png)

## Exercise 2.9

- **PASS**: the CronJob adds a todo with a random Wikipedia article

job ([as text](screenshots/2.9/job.txt)):

![Exercise 2.9, job](screenshots/2.9/job.png)

page:

![Exercise 2.9, page](screenshots/2.9/page.png)

## Exercise 2.10

- **PASS**: 141 characters refused with 400, normal todo accepted, both logged
- **PASS**: Grafana (Loki) shows the rejected todos (1 lines)

grafana rejected:

![Exercise 2.10, grafana-rejected](screenshots/2.10/grafana-rejected.png)

limit ([as text](screenshots/2.10/limit.txt)):

![Exercise 2.10, limit](screenshots/2.10/limit.png)

## Exercise 4.1

- **PASS**: pods are not ready without the database, ready by themselves with it (before: 0/1 1/2 )

after database ([as text](screenshots/4.1/after-database.txt)):

![Exercise 4.1, after-database](screenshots/4.1/after-database.png)

before database ([as text](screenshots/4.1/before-database.txt)):

![Exercise 4.1, before-database](screenshots/4.1/before-database.png)

## Exercise 4.2

- **PASS**: break button makes the liveness probe fail, Kubernetes restarts and the app works again

page:

![Exercise 4.2, page](screenshots/4.2/page.png)

restart ([as text](screenshots/4.2/restart.txt)):

![Exercise 4.2, restart](screenshots/4.2/restart.png)

## Exercise 4.3

- **PASS**: the Prometheus query counts StatefulSet pods

query:

![Exercise 4.3, query](screenshots/4.3/query.png)

## Exercise 4.4

- **PASS**: a canary with low CPU use passes the analysis and finishes
- **PASS**: with the CPU limit set very low the analysis fails and the update is stopped

canary passed ([as text](screenshots/4.4/canary-passed.txt)):

![Exercise 4.4, canary-passed](screenshots/4.4/canary-passed.png)

canary rolled back ([as text](screenshots/4.4/canary-rolled-back.txt)):

![Exercise 4.4, canary-rolled-back](screenshots/4.4/canary-rolled-back.png)

canary running ([as text](screenshots/4.4/canary-running.txt)):

![Exercise 4.4, canary-running](screenshots/4.4/canary-running.png)

## Exercise 4.5

- **PASS**: a todo can be marked done and the page lists it under Done

page:

![Exercise 4.5, page](screenshots/4.5/page.png)

## Exercise 4.6

- **PASS**: 6 broadcasters send each of 5 messages exactly once (to a test webhook: received 5)
- **PASS**: a todo created in production reaches a real Discord channel through the broadcaster, sent once by one of 6 pods

discord ([as text](screenshots/4.6/discord.txt)):

![Exercise 4.6, discord](screenshots/4.6/discord.png)

six replicas ([as text](screenshots/4.6/six-replicas.txt)):

![Exercise 4.6, six-replicas](screenshots/4.6/six-replicas.png)

## Exercise 4.7

- **PASS**: ArgoCD deploys Log output from the GitHub repo (the image-building workflow is checked under 4.10)

argocd:

![Exercise 4.7, argocd](screenshots/4.7/argocd.png)

sync ([as text](screenshots/4.7/sync.txt)):

![Exercise 4.7, sync](screenshots/4.7/sync.png)

## Exercise 4.8

- **PASS**: ArgoCD deploys the project from the GitHub repo (the image-building workflow is checked under 4.10)

argocd:

![Exercise 4.8, argocd](screenshots/4.8/argocd.png)

sync ([as text](screenshots/4.8/sync.txt)):

![Exercise 4.8, sync](screenshots/4.8/sync.png)

## Exercise 4.9

- **PASS**: staging and production run apart; staging only logs messages and has no backup

argocd:

![Exercise 4.9, argocd](screenshots/4.9/argocd.png)

environments ([as text](screenshots/4.9/environments.txt)):

![Exercise 4.9, environments](screenshots/4.9/environments.png)

production:

![Exercise 4.9, production](screenshots/4.9/production.png)

staging:

![Exercise 4.9, staging](screenshots/4.9/staging.png)

## Exercise 4.10

- **PASS**: both environments deploy from the separate configuration repository
- **PASS**: the workflows build the images, push them to ghcr.io and write the new tags into the configuration repository (staging for a push to main, production for the pushed tag production-1)
- **PASS**: a new cluster runs staging and production from images downloaded from ghcr.io; the todo added in staging is not in production

argocd:

![Exercise 4.10, argocd](screenshots/4.10/argocd.png)

config repo ([as text](screenshots/4.10/config-repo.txt)):

![Exercise 4.10, config-repo](screenshots/4.10/config-repo.png)

images from ghcr ([as text](screenshots/4.10/images-from-ghcr.txt)):

![Exercise 4.10, images-from-ghcr](screenshots/4.10/images-from-ghcr.png)

workflows ([as text](screenshots/4.10/workflows.txt)):

![Exercise 4.10, workflows](screenshots/4.10/workflows.png)

## Exercise 5.1

- **PASS**: the controller turns a DummySite into a served copy of the page

example:

![Exercise 5.1, example](screenshots/5.1/example.png)

resources ([as text](screenshots/5.1/resources.txt)):

![Exercise 5.1, resources](screenshots/5.1/resources.png)

wikipedia:

![Exercise 5.1, wikipedia](screenshots/5.1/wikipedia.png)

## Exercise 5.2

- **PASS**: Bookinfo runs in the mesh, policies deny, and traffic splits between review versions

bookinfo:

![Exercise 5.2, bookinfo](screenshots/5.2/bookinfo.png)

kiali:

![Exercise 5.2, kiali](screenshots/5.2/kiali.png)

policies ([as text](screenshots/5.2/policies.txt)):

![Exercise 5.2, policies](screenshots/5.2/policies.png)

split ([as text](screenshots/5.2/split.txt)):

![Exercise 5.2, split](screenshots/5.2/split.png)

## Exercise 5.3

- **PASS**: the greeter splits about 75/25 through the waypoint (75 of 99)

kiali:

![Exercise 5.3, kiali](screenshots/5.3/kiali.png)

page:

![Exercise 5.3, page](screenshots/5.3/page.png)

split ([as text](screenshots/5.3/split.txt)):

![Exercise 5.3, split](screenshots/5.3/split.png)

## Exercise 5.4

- **PASS**: init container fetches the first page and the sidecar later replaces it

first page:

![Exercise 5.4, first-page](screenshots/5.4/first-page.png)

random page:

![Exercise 5.4, random-page](screenshots/5.4/random-page.png)

sidecar ([as text](screenshots/5.4/sidecar.txt)):

![Exercise 5.4, sidecar](screenshots/5.4/sidecar.png)

## Exercise 5.6

- **PASS**: a Knative Service answers, scales to zero and splits traffic between revisions

try it ([as text](screenshots/5.6/try-it.txt)):

![Exercise 5.6, try-it](screenshots/5.6/try-it.png)

## Exercise 5.7

- **PASS**: ping-pong runs as a Knative Service and Log output still shows the count

page:

![Exercise 5.7, page](screenshots/5.7/page.png)

serverless ([as text](screenshots/5.7/serverless.txt)):

![Exercise 5.7, serverless](screenshots/5.7/serverless.png)
