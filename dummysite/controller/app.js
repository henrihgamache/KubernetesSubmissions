// DummySite controller, exercise 5.1
//
// Watches DummySite objects (stable.dwk/v1, see ../manifests/crd.yaml). For each one it makes:
//   - a Deployment: an init container downloads spec.website_url once into an emptyDir, and
//     nginx serves that copy. A <base href> tag is added to the page, so its pictures, styles
//     and links still load from the original site.
//   - a Service in front of the nginx pod.
//   - an HTTPRoute (only when GATEWAY_NAME is set) that shows the copy at /dummysite/<name>/.
// Each object has an ownerReference to its DummySite, so deleting the DummySite makes
// Kubernetes delete them too. Changing website_url changes the Deployment, so a new pod
// downloads the page again.
//
// It talks to the Kubernetes REST API directly (no client library), with the service
// account's token, like the course's example app10. Objects are written with server-side
// apply, so running the same step twice changes nothing.
const fs = require('fs')
const http = require('http')
const https = require('https')

const SA_DIR = '/var/run/secrets/kubernetes.io/serviceaccount'
// Inside the cluster the API server's address comes from these two variables.
// KUBE_API_URL (like http://127.0.0.1:8001 with "kubectl proxy") is for running it outside.
const API_URL =
  process.env.KUBE_API_URL ||
  `https://${process.env.KUBERNETES_SERVICE_HOST}:${process.env.KUBERNETES_SERVICE_PORT}`
const FIELD_MANAGER = 'dummysite-controller'
const GROUP = 'stable.dwk'
const VERSION = 'v1'
const NGINX_IMAGE = process.env.NGINX_IMAGE || 'nginx:1.29-alpine'
const FETCH_IMAGE = process.env.FETCH_IMAGE || 'curlimages/curl:8.11.1'
const USER_AGENT = process.env.USER_AGENT || 'DummySiteController/1.0 (DevOps with Kubernetes course exercise)'
const GATEWAY_NAME = process.env.GATEWAY_NAME || ''
const GATEWAY_NAMESPACE = process.env.GATEWAY_NAMESPACE || ''
const PUBLIC_URL = process.env.PUBLIC_URL || '' // like http://localhost:8081, only for the status

const readIfThere = (file) => {
  try {
    return fs.readFileSync(file)
  } catch (error) {
    return null
  }
}
const ca = readIfThere(`${SA_DIR}/ca.crt`)

// One HTTP request to the API server. The token is read every time, because Kubernetes
// renews it while the pod runs.
const request = (method, path, { body, contentType, stream } = {}) =>
  new Promise((resolve, reject) => {
    const url = new URL(path, API_URL)
    const headers = { Accept: 'application/json' }
    const token = readIfThere(`${SA_DIR}/token`)
    if (token && !process.env.KUBE_API_URL) headers.Authorization = `Bearer ${token.toString().trim()}`
    let payload
    if (body !== undefined) {
      payload = JSON.stringify(body)
      headers['Content-Type'] = contentType || 'application/json'
      headers['Content-Length'] = Buffer.byteLength(payload)
    }
    const lib = url.protocol === 'https:' ? https : http
    const req = lib.request(url, { method, headers, ca: ca || undefined }, (res) => {
      if (stream) {
        resolve(res)
        return
      }
      let text = ''
      res.setEncoding('utf8')
      res.on('data', (chunk) => (text += chunk))
      res.on('end', () => {
        let parsed = text
        try {
          parsed = JSON.parse(text)
        } catch (error) {
          // not JSON; keep the text
        }
        if (res.statusCode >= 400) {
          const message = parsed && parsed.message ? parsed.message : text
          const err = new Error(`${method} ${path} answered ${res.statusCode}: ${message}`)
          err.status = res.statusCode
          reject(err)
        } else {
          resolve(parsed)
        }
      })
    })
    req.on('error', reject)
    if (payload !== undefined) req.write(payload)
    req.end()
  })

// Server-side apply: Kubernetes creates the object, or changes it to match.
const apply = (path, object) =>
  request('PATCH', `${path}/${object.metadata.name}?fieldManager=${FIELD_MANAGER}&force=true`, {
    body: object,
    contentType: 'application/apply-patch+yaml', // JSON is valid YAML
  })

const ownerReference = (site) => ({
  apiVersion: `${GROUP}/${VERSION}`,
  kind: 'DummySite',
  name: site.metadata.name,
  uid: site.metadata.uid,
  controller: true,
  blockOwnerDeletion: true,
})

// The init container's script. It downloads the page, puts <base href="URL"> right after
// <head ...> (or first, if the page has no <head>), and saves it as index.html for nginx.
const FETCH_SCRIPT = `set -eu
curl -fsSL --max-time 60 --retry 3 -A "$USER_AGENT" -o /tmp/page.html "$WEBSITE_URL"
awk -v url="$WEBSITE_URL" '
  BEGIN { gsub(/&/, "\\\\\\\\&", url); gsub(/"/, "%22", url); tag = "<base href=\\"" url "\\">" }
  !done && sub(/<[hH][eE][aA][dD]([ \\t][^>]*)?>/, "&" tag) { done = 1 }
  { print }
  END { if (!done) print tag }
' /tmp/page.html > /site/index.html
echo "Saved a copy of $WEBSITE_URL ($(wc -c < /site/index.html) bytes)"
`

const objectsFor = (site) => {
  const name = site.metadata.name
  const namespace = site.metadata.namespace
  const labels = { app: 'dummysite', 'dummysite.stable.dwk/name': name }
  const owners = [ownerReference(site)]
  const deployment = {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: { name: `${name}-dummysite`, namespace, labels, ownerReferences: owners },
    spec: {
      replicas: 1,
      selector: { matchLabels: labels },
      template: {
        metadata: { labels },
        spec: {
          volumes: [{ name: 'site', emptyDir: {} }],
          initContainers: [
            {
              name: 'fetch-page',
              image: FETCH_IMAGE,
              command: ['sh', '-c', FETCH_SCRIPT],
              env: [
                { name: 'WEBSITE_URL', value: site.spec.website_url },
                { name: 'USER_AGENT', value: USER_AGENT },
              ],
              volumeMounts: [{ name: 'site', mountPath: '/site' }],
            },
          ],
          containers: [
            {
              name: 'nginx',
              image: NGINX_IMAGE,
              ports: [{ containerPort: 80 }],
              readinessProbe: { httpGet: { path: '/', port: 80 }, periodSeconds: 5 },
              volumeMounts: [{ name: 'site', mountPath: '/usr/share/nginx/html', readOnly: true }],
            },
          ],
        },
      },
    },
  }
  const service = {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: { name: `${name}-dummysite-svc`, namespace, labels, ownerReferences: owners },
    spec: { type: 'ClusterIP', selector: labels, ports: [{ port: 80, targetPort: 80, protocol: 'TCP' }] },
  }
  const objects = [
    { path: `/apis/apps/v1/namespaces/${namespace}/deployments`, object: deployment },
    { path: `/api/v1/namespaces/${namespace}/services`, object: service },
  ]
  if (GATEWAY_NAME) {
    const parentRef = { name: GATEWAY_NAME }
    if (GATEWAY_NAMESPACE) parentRef.namespace = GATEWAY_NAMESPACE
    objects.push({
      path: `/apis/gateway.networking.k8s.io/v1/namespaces/${namespace}/httproutes`,
      object: {
        apiVersion: 'gateway.networking.k8s.io/v1',
        kind: 'HTTPRoute',
        metadata: { name: `${name}-dummysite-route`, namespace, labels, ownerReferences: owners },
        spec: {
          parentRefs: [parentRef],
          rules: [
            {
              matches: [{ path: { type: 'PathPrefix', value: `/dummysite/${name}` } }],
              filters: [{ type: 'URLRewrite', urlRewrite: { path: { type: 'ReplacePrefixMatch', replacePrefixMatch: '/' } } }],
              backendRefs: [{ name: service.metadata.name, port: 80 }],
            },
          ],
        },
      },
    })
  }
  return objects
}

const sitePath = (namespace, name) => `/apis/${GROUP}/${VERSION}/namespaces/${namespace}/dummysites/${name}`

const setStatus = async (site, status) => {
  try {
    await request('PATCH', `${sitePath(site.metadata.namespace, site.metadata.name)}/status`, {
      body: { status: { ...status, observedGeneration: site.metadata.generation } },
      contentType: 'application/merge-patch+json',
    })
  } catch (error) {
    console.error(`Could not save the status of ${site.metadata.namespace}/${site.metadata.name}: ${error.message}`)
  }
}

const reconcile = async (site) => {
  const id = `${site.metadata.namespace}/${site.metadata.name}`
  const url = site.spec && site.spec.website_url
  if (typeof url !== 'string' || !/^https?:\/\/\S+$/.test(url)) {
    console.error(`DummySite ${id}: website_url must be an http:// or https:// address, got ${JSON.stringify(url)}`)
    await setStatus(site, { phase: 'Error', message: 'website_url must be an http:// or https:// address' })
    return
  }
  try {
    for (const { path, object } of objectsFor(site)) {
      await apply(path, object)
      console.log(`DummySite ${id}: applied ${object.kind} ${object.metadata.name}`)
    }
    const status = { phase: 'Created', message: `Copy of ${url}` }
    if (GATEWAY_NAME && PUBLIC_URL) status.url = `${PUBLIC_URL}/dummysite/${site.metadata.name}/`
    await setStatus(site, status)
  } catch (error) {
    console.error(`DummySite ${id}: ${error.message}`)
    await setStatus(site, { phase: 'Error', message: error.message.slice(0, 300) })
  }
}

// Remembers the generation handled for each DummySite, so a status change (which also
// comes as MODIFIED) does not start another round.
const handled = new Map()
const handle = async (type, site) => {
  const key = site.metadata.uid
  if (type === 'DELETED') {
    handled.delete(key)
    console.log(`DummySite ${site.metadata.namespace}/${site.metadata.name} deleted; Kubernetes removes its objects`)
    return
  }
  if (handled.get(key) === site.metadata.generation) return
  handled.set(key, site.metadata.generation)
  await reconcile(site)
}

const LIST_PATH = `/apis/${GROUP}/${VERSION}/dummysites`
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Lists every DummySite (in every namespace), handles each, then watches for changes from
// that point. When the watch ends it goes on from the last version seen; when that version is
// too old (410 Gone) it lists everything again.
const run = async () => {
  for (;;) {
    let resourceVersion
    try {
      const list = await request('GET', LIST_PATH)
      resourceVersion = list.metadata.resourceVersion
      console.log(`Found ${list.items.length} DummySite(s)`)
      for (const site of list.items) await handle('ADDED', site)
    } catch (error) {
      console.error(`Could not list DummySites: ${error.message}; trying again in 5 seconds`)
      await sleep(5000)
      continue
    }
    resourceVersion = await watch(resourceVersion)
    while (resourceVersion) {
      resourceVersion = await watch(resourceVersion)
    }
    await sleep(1000)
  }
}

// One watch request. Returns the resourceVersion to go on from, or null to list again.
const watch = async (resourceVersion) => {
  let res
  try {
    res = await request('GET', `${LIST_PATH}?watch=1&allowWatchBookmarks=true&resourceVersion=${resourceVersion}`, {
      stream: true,
    })
  } catch (error) {
    console.error(`Watch failed: ${error.message}`)
    await sleep(3000)
    return resourceVersion
  }
  if (res.statusCode === 410) return null
  if (res.statusCode >= 400) {
    console.error(`Watch answered ${res.statusCode}`)
    res.resume()
    await sleep(3000)
    return null
  }
  let rv = resourceVersion
  let gone = false
  let buffer = ''
  let queue = Promise.resolve()
  await new Promise((resolve) => {
    res.setEncoding('utf8')
    res.on('data', (chunk) => {
      buffer += chunk
      let newline
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (!line) continue
        let event
        try {
          event = JSON.parse(line)
        } catch (error) {
          console.error(`Could not read a watch event: ${line.slice(0, 200)}`)
          continue
        }
        if (event.type === 'ERROR') {
          if (event.object && event.object.code === 410) gone = true
          console.error(`Watch error: ${event.object && event.object.message}`)
          continue
        }
        if (event.object && event.object.metadata && event.object.metadata.resourceVersion) {
          rv = event.object.metadata.resourceVersion
        }
        if (event.type === 'BOOKMARK') continue
        // One event at a time, in order.
        queue = queue.then(() => handle(event.type, event.object)).catch((error) => console.error(error))
      }
    })
    res.on('end', resolve)
    res.on('error', resolve)
    res.on('aborted', resolve)
  })
  await queue
  return gone ? null : rv
}

// A small health endpoint for the probes.
const PORT = process.env.PORT || 8080
http
  .createServer((req, res) => {
    res.writeHead(req.url === '/healthz' ? 200 : 404, { 'Content-Type': 'text/plain' })
    res.end(req.url === '/healthz' ? 'ok\n' : 'Not found\n')
  })
  .listen(PORT, () => console.log(`DummySite controller started, API server ${API_URL}`))

process.on('SIGTERM', () => process.exit(0))
run()
