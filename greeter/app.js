// Greeter, exercise 5.3
// GET / answers with a greeting, like "hello from v1". GREETING and VERSION come from the
// deployment, so v1 and v2 are the same image with different settings.
// GET /healthz answers "ok" (for the probes).
const http = require('http')

const PORT = process.env.PORT || 3000
const GREETING = process.env.GREETING || 'hello'
const VERSION = process.env.VERSION || 'v1'

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    res.end('ok\n')
    return
  }
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`${GREETING} from ${VERSION}\n`)
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => console.log(`Greeter ${VERSION} started in port ${PORT}`))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
