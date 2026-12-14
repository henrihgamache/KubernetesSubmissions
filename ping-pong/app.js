// Ping-pong, exercise 1.9
// Answers GET /pingpong with "pong N" and adds 1 to N after each answer.
// The counter lives in memory, so it goes back to 0 when the pod restarts.
const http = require('http')

const PORT = process.env.PORT || 3000
let counter = 0

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/pingpong') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`pong ${counter}\n`)
    counter += 1
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => process.exit(0))
