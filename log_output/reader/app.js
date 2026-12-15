// Log output reader, exercise 5.7 (5.3: the greeter; 5.7: ping-pong is a Knative Service)
// Answers GET / with the text of information.txt and the MESSAGE variable (both
// from a ConfigMap), the newest line of the file that the writer container writes,
// the ping-pong count, which it asks the ping-pong app for over HTTP, and (from 5.3 on)
// a greeting from the greeter service.
// GET /readyz (exercise 4.1) answers 200 only when ping-pong answers with a count. The
// readinessProbe on this container uses it, so the pod shows 1/2 READY until ping-pong
// (and its database) works, and 2/2 after that.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
// The ping-pong service's address inside the cluster (see ping-pong/manifests/ksvc.yaml).
const PING_PONG_URL = process.env.PING_PONG_URL || 'http://pingpong.exercises.svc.cluster.local/pings'
const logPath = path.join(directory, 'log.txt')
// information.txt from the ConfigMap, mounted as a file.
const INFORMATION_FILE = process.env.INFORMATION_FILE || path.join(__dirname, 'config', 'information.txt')
const MESSAGE = process.env.MESSAGE
// Exercise 5.3: the greeter service. Istio's waypoint sends 75% of these calls to v1, 25% to v2.
const GREETER_URL = process.env.GREETER_URL || 'http://greeter-svc/'

const informationText = () => {
  try {
    return fs.readFileSync(INFORMATION_FILE, 'utf8').trim()
  } catch (error) {
    return 'information.txt not found'
  }
}

const newestLine = () => {
  try {
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n')
    return lines[lines.length - 1]
  } catch (error) {
    return 'No log lines yet'
  }
}

const pingPongs = async () => {
  try {
    // 8 seconds: when ping-pong has no pod (Knative scaled it to zero), the first call waits for one to start.
    const response = await fetch(PING_PONG_URL, { signal: AbortSignal.timeout(8000) })
    const body = await response.json()
    return body.pings
  } catch (error) {
    console.error(`Could not get the ping-pong count: ${error.message}`)
    return 'unknown'
  }
}

const greeting = async () => {
  try {
    const response = await fetch(GREETER_URL, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) throw new Error(`the greeter answered ${response.status}`)
    return (await response.text()).trim()
  } catch (error) {
    console.error(`Could not get a greeting: ${error.message}`)
    return 'unknown'
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/readyz') {
    const count = await pingPongs()
    const ready = typeof count === 'number'
    res.writeHead(ready ? 200 : 503, { 'Content-Type': 'text/plain' })
    res.end(ready ? 'ready\n' : 'ping-pong does not answer\n')
    return
  }
  if (req.method === 'GET' && req.url === '/') {
    const [count, greetingText] = await Promise.all([pingPongs(), greeting()])
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(
      `file content: ${informationText()}\n` +
        `env variable: MESSAGE=${MESSAGE}\n` +
        `${newestLine()}.\n` +
        `Ping / Pongs: ${count}\n` +
        `greetings: ${greetingText}\n`
    )
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
