// Ping-pong, exercise 1.11
// Answers GET /pingpong with "pong N" and adds 1 to N after each answer.
// N is saved to a file on the persistent volume, so Log output can read it
// and the count survives a restart.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const directory = process.env.SHARED_DIR || path.join(__dirname, 'shared')
const filePath = path.join(directory, 'pingpong.txt')

fs.mkdirSync(directory, { recursive: true })

const readCounter = () => {
  try {
    return Number(fs.readFileSync(filePath, 'utf8')) || 0
  } catch (error) {
    return 0
  }
}

let counter = readCounter()

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/pingpong') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(`pong ${counter}\n`)
    counter += 1
    fs.writeFileSync(filePath, String(counter))
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}, counter is ${counter}`)
})

process.on('SIGTERM', () => process.exit(0))
