// Todo broadcaster, exercise 4.6
// Listens to NATS for messages about todos (sent by todo-backend on the subject
// todos.<namespace>) and passes each one on to a chat service.
//
// It joins the queue group "broadcaster": NATS gives each message to only one member of
// the group, so with 6 replicas every message is still sent once, never 6 times.
//
// Settings (environment variables):
//   NATS_URL      where NATS is, like nats://my-nats.nats:4222
//   POD_NAMESPACE the namespace, which picks the subject todos.<namespace>
//   MODE          generic, discord, slack or log (log only writes the message to the log,
//                 used in staging from 4.9 on)
//   WEBHOOK_URL   the chat service's incoming webhook (from a Secret; not needed for log)
//   PORT          the port for /healthz (3000)
const http = require('http')
const { connect, JSONCodec } = require('nats')

const requireEnv = (name) => {
  const value = process.env[name]
  if (value === undefined || value === '') {
    console.error(`The environment variable ${name} is missing`)
    process.exit(1)
  }
  return value
}

const NATS_URL = requireEnv('NATS_URL')
const MODE = requireEnv('MODE')
const PORT = Number(process.env.PORT || 3000)
const SUBJECT = `todos.${process.env.POD_NAMESPACE || 'project'}`
const QUEUE_GROUP = 'broadcaster'
const MODES = ['generic', 'discord', 'slack', 'log']
if (!MODES.includes(MODE)) {
  console.error(`MODE must be one of ${MODES.join(', ')}, not ${MODE}`)
  process.exit(1)
}
const WEBHOOK_URL = MODE === 'log' ? null : requireEnv('WEBHOOK_URL')

const jsonCodec = JSONCodec()
let nats = null

// The text of the chat message.
const messageText = ({ action, todo }) => {
  if (action === 'created') {
    return `A todo was created: "${todo.content}"`
  }
  if (action === 'updated') {
    return `A todo was marked as ${todo.done ? 'done' : 'not done'}: "${todo.content}"`
  }
  return `A todo changed: "${todo.content}"`
}

// The body each chat service expects for an incoming webhook.
const webhookBody = (text) => {
  if (MODE === 'discord') {
    return { username: 'Todo broadcaster', content: text }
  }
  if (MODE === 'slack') {
    return { text }
  }
  return { user: 'bot', message: text } // generic
}

const forward = async (data) => {
  const text = messageText(data)
  if (MODE === 'log') {
    console.log(`Message (not sent anywhere in log mode): ${text}`)
    return
  }
  try {
    const response = await fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(webhookBody(text)),
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) {
      throw new Error(`the chat service answered with status ${response.status}`)
    }
    // The webhook address is a secret, so it never goes into the log.
    console.log(`Sent to ${MODE}: ${text}`)
  } catch (error) {
    // A lost message is allowed; sending it again could make a duplicate.
    console.error(`Could not send the message (${error.message}): ${text}`)
  }
}

const start = async () => {
  nats = await connect({ servers: NATS_URL, waitOnFirstConnect: true, maxReconnectAttempts: -1 })
  console.log(`Connected to NATS at ${NATS_URL}, listening to ${SUBJECT} in queue group ${QUEUE_GROUP}, mode ${MODE}`)
  const subscription = nats.subscribe(SUBJECT, { queue: QUEUE_GROUP })
  for await (const message of subscription) {
    let data
    try {
      data = jsonCodec.decode(message.data)
    } catch (error) {
      console.error('Skipped a message that is not JSON')
      continue
    }
    if (!data || !data.todo) {
      console.error('Skipped a message without a todo')
      continue
    }
    await forward(data)
  }
}

// /healthz for the probes: 200 while the NATS connection is open.
const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    const ok = nats !== null && !nats.isClosed()
    res.writeHead(ok ? 200 : 503, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: ok ? 'ok' : 'not connected to NATS' }))
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})
server.listen(PORT, () => console.log(`Health check in port ${PORT}`))

start().catch((error) => {
  console.error(`The broadcaster stopped: ${error.message}`)
  process.exit(1)
})

process.on('SIGTERM', async () => {
  if (nats) {
    await nats.drain().catch(() => {})
  }
  server.close(() => process.exit(0))
})
