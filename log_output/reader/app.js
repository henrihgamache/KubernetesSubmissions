// Log output reader, exercise 1.11
// Answers GET / with the newest line of the file that the writer container writes,
// and the ping-pong count that the ping-pong app saves on the persistent volume.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
const sharedDirectory = process.env.SHARED_DIR || path.join(__dirname, 'shared')
const logPath = path.join(directory, 'log.txt')
const pingPongPath = path.join(sharedDirectory, 'pingpong.txt')

const newestLine = () => {
  try {
    const lines = fs.readFileSync(logPath, 'utf8').trim().split('\n')
    return lines[lines.length - 1]
  } catch (error) {
    return 'No log lines yet'
  }
}

const pingPongs = () => {
  try {
    return Number(fs.readFileSync(pingPongPath, 'utf8')) || 0
  } catch (error) {
    return 0
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`${newestLine()}.\nPing / Pongs: ${pingPongs()}\n`)
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => process.exit(0))
