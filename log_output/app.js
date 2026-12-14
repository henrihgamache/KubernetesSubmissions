// Log output, exercise 1.7
// Makes one random string when it starts, keeps it in memory,
// prints it with a timestamp every 5 seconds,
// and answers GET / with the current timestamp and the string.
const crypto = require('crypto')
const http = require('http')

const PORT = process.env.PORT || 3000
const randomString = crypto.randomUUID()

const status = () => `${new Date().toISOString()}: ${randomString}`

const printLine = () => {
  console.log(status())
}

printLine()
setInterval(printLine, 5000)

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(status() + '\n')
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

// Node running as PID 1 in a container ignores SIGTERM unless we handle it,
// so without this Kubernetes would wait 30 seconds before killing the pod.
process.on('SIGTERM', () => process.exit(0))
