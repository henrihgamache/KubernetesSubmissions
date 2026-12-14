// Log output reader, exercise 2.1
// Answers GET / with the newest line of the file that the writer container writes,
// and the ping-pong count, which it asks the ping-pong app for over HTTP.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
// The ping-pong service's address inside the cluster (see ping-pong/manifests/service.yaml).
const PING_PONG_URL = process.env.PING_PONG_URL || 'http://ping-pong-svc:2346/pings'
const logPath = path.join(directory, 'log.txt')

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
    const response = await fetch(PING_PONG_URL, { signal: AbortSignal.timeout(3000) })
    const body = await response.json()
    return body.pings
  } catch (error) {
    console.error(`Could not get the ping-pong count: ${error.message}`)
    return 'unknown'
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    const count = await pingPongs()
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`${newestLine()}.\nPing / Pongs: ${count}\n`)
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
