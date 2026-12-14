// Log output, exercise 1.1
// Makes one random string when it starts, keeps it in memory,
// and prints it with a timestamp every 5 seconds.
const crypto = require('crypto')

const randomString = crypto.randomUUID()

const printLine = () => {
  console.log(`${new Date().toISOString()}: ${randomString}`)
}

printLine()
setInterval(printLine, 5000)

// Node running as PID 1 in a container ignores SIGTERM unless we handle it,
// so without this Kubernetes would wait 30 seconds before killing the pod.
process.on('SIGTERM', () => process.exit(0))
