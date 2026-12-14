// Log output writer, exercise 1.10
// Makes one random string when it starts and every 5 seconds adds a line
// "<timestamp>: <string>" to a file that the reader container also sees.
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
const filePath = path.join(directory, 'log.txt')
const randomString = crypto.randomUUID()

fs.mkdirSync(directory, { recursive: true })

const writeLine = () => {
  const line = `${new Date().toISOString()}: ${randomString}`
  fs.appendFileSync(filePath, line + '\n')
  console.log(line)
}

writeLine()
setInterval(writeLine, 5000)

process.on('SIGTERM', () => process.exit(0))
