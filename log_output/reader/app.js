// Log output reader, exercise 1.10
// Answers GET / with the newest line of the file that the writer container writes.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
const filePath = path.join(directory, 'log.txt')

const newestLine = () => {
  try {
    const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n')
    return lines[lines.length - 1]
  } catch (error) {
    return 'No log lines yet'
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(newestLine() + '\n')
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => process.exit(0))
