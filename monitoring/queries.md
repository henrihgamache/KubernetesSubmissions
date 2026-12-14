# Prometheus queries

## Exercise 4.3: pods made by StatefulSets in one namespace

```promql
count(kube_pod_info{namespace="prometheus", created_by_kind="StatefulSet"})
```

`kube_pod_info` (from kube-state-metrics) has one series for every pod, with labels for its
namespace and for the kind of object that made it (`created_by_kind`). `count` adds them up.
The course's example installs Prometheus in the namespace `prometheus`; in this repo the monitoring
stack is in `monitoring`, so there the query is

```promql
count(kube_pod_info{namespace="monitoring", created_by_kind="StatefulSet"})
```

To see it:

```sh
kubectl -n monitoring get svc
kubectl port-forward svc/prom-prometheus-server -n monitoring 9090:80
# then open http://localhost:9090 and run the query
```
