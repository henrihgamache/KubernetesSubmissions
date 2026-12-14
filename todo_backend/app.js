// Todo backend, exercise 4.6
// Exercise 4.6: every new todo and every change to one is also sent to NATS, on the
// subject todos.<namespace> (POD_NAMESPACE, so staging and production don't mix from 4.9
// on). The broadcaster (todo_broadcaster/) passes it on to a chat service. When NATS is
// down the backend still works; that message is only lost.
// (Exercise 4.5 below.)
// Exercise 4.5: every todo has a done field (false at first). PUT /todos/<id> with JSON
// {"done": true} (or false) changes it and answers with the todo; with no body, done
// becomes true. An unknown id answers 404.
// (Exercise 4.2 below.)
// GET /todos answers with the list of todos as JSON.
// POST /todos makes a new todo. It takes JSON ({"content": "..."}) or the
// todo app's HTML form (todo=...). A form post is sent back to the page.
// The todos are saved in a Postgres database.
// Every request and every todo sent in is logged, and a todo longer than
// TODO_MAX_LENGTH (140) characters is refused with status 400 and logged as rejected.
// GET / answers 200 "ok" (GKE's Ingress checked every service at /).
// Exercise 4.2:
// - GET /readyz answers 200 only when the database answers (readinessProbe).
// - GET /healthz answers 200 {"status":"ok"} while the app is healthy and
//   500 {"status":"unhealthy"} after it is broken (livenessProbe).
// - POST /todos/break "breaks" the app: isHealthy becomes false, and every request but
//   the probes answers 500. The livenessProbe then fails, Kubernetes restarts the
//   container, and the new process starts healthy again.
const http = require('http')
const { Pool } = require('pg')
const { connect, JSONCodec } = require('nats')

// Every setting comes from an environment variable (exercise 2.6). The database
// settings come from the todo-config ConfigMap and the password from a Secret.
const requireEnv = (name) => {
  const value = process.env[name]
  if (value === undefined || value === '') {
    console.error(`The environment variable ${name} is missing`)
    process.exit(1)
  }
  return value
}

const PORT = Number(requireEnv('PORT'))
// Where a browser is sent after it posts the todo form.
const TODO_APP_URL = requireEnv('TODO_APP_URL')
// The longest todo, in characters (140, from the todo-config ConfigMap).
const TODO_MAX_LENGTH = Number(requireEnv('TODO_MAX_LENGTH'))

const pool = new Pool({
  host: requireEnv('PGHOST'),
  port: Number(requireEnv('PGPORT')),
  user: requireEnv('PGUSER'),
  password: requireEnv('PGPASSWORD'),
  database: requireEnv('PGDATABASE'),
  // A missing database makes a query fail after 2 seconds, within the probe's time.
  connectionTimeoutMillis: 2000,
})
// A database that goes away later must not crash the app: pg reports it here.
pool.on('error', (error) => console.error(`Database connection lost: ${error.message}`))

// Exercise 4.6: where NATS is (nats://my-nats.nats:4222 from the todo-config ConfigMap)
// and the subject the messages go to.
const NATS_URL = requireEnv('NATS_URL')
const NATS_SUBJECT = `todos.${process.env.POD_NAMESPACE || 'project'}`
const jsonCodec = JSONCodec()
let nats = null

// Connects to NATS in the background. With waitOnFirstConnect and no limit on tries, the
// nats package keeps trying until NATS is there, and reconnects if it goes away later.
const connectToNats = async () => {
  try {
    nats = await connect({ servers: NATS_URL, waitOnFirstConnect: true, maxReconnectAttempts: -1 })
    console.log(`Connected to NATS at ${NATS_URL}, sending to ${NATS_SUBJECT}`)
    nats.closed().then(() => {
      console.error('The NATS connection was closed')
      nats = null
    })
  } catch (error) {
    console.error(`Could not connect to NATS: ${error.message}`)
  }
}

// Sends one message about a todo. A missing NATS connection loses the message but
// never stops the request.
const publishTodo = (action, todo) => {
  if (!nats || nats.isClosed()) {
    console.error(`NATS is not connected, the message about todo ${todo.id} was not sent`)
    return
  }
  try {
    nats.publish(NATS_SUBJECT, jsonCodec.encode({ action, todo }))
  } catch (error) {
    console.error(`Could not send to NATS: ${error.message}`)
  }
}

// Exercise 4.2: false after the break button is pressed, until the container restarts.
let isHealthy = true
let databaseReady = false

// Makes the table if it doesn't exist yet. The database may still be starting
// when this pod starts, so it tries again every 3 seconds.
const setUpDatabase = async () => {
  for (;;) {
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS todos (
        id SERIAL PRIMARY KEY,
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`)
      // Exercise 4.5: the done column, added to a table that already has todos in it.
      await pool.query('ALTER TABLE todos ADD COLUMN IF NOT EXISTS done BOOLEAN NOT NULL DEFAULT false')
      databaseReady = true
      console.log('Connected to the database')
      return
    } catch (error) {
      console.error(`Database not ready (${error.message}), trying again in 3 seconds`)
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }
}

// Reads the whole request body as text.
const readBody = (req) =>
  new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })

const isJson = (req) => (req.headers['content-type'] || '').includes('application/json')

// Finds the todo text in a JSON body or a form body.
const parseContent = (req, body) => (isJson(req) ? JSON.parse(body).content : new URLSearchParams(body).get('todo'))

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

// One log line per request when its answer is sent: method, path, status, time taken.
const logRequest = (req, res) => {
  const started = Date.now()
  res.on('finish', () => {
    console.log(`${req.method} ${req.url} ${res.statusCode} ${Date.now() - started} ms`)
  })
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/plain' })
    res.end('ok\n')
    return
  }
  // The probes come every few seconds, so they are not logged.
  if (req.method === 'GET' && req.url === '/healthz') {
    if (!isHealthy) {
      sendJson(res, 500, { status: 'unhealthy' })
      return
    }
    sendJson(res, 200, { status: 'ok' })
    return
  }
  if (req.method === 'GET' && req.url === '/readyz') {
    try {
      if (!databaseReady) {
        throw new Error('the table is not made yet')
      }
      await pool.query('SELECT 1')
      sendJson(res, 200, { status: 'ready' })
    } catch (error) {
      sendJson(res, 503, { status: 'not ready', reason: error.message })
    }
    return
  }
  logRequest(req, res)
  if (!isHealthy) {
    sendJson(res, 500, { error: 'The app is broken, it will be restarted soon' })
    return
  }
  if (req.method === 'POST' && req.url === '/todos/break') {
    isHealthy = false
    console.log('The break button was pressed: the app is now unhealthy')
    if (isJson(req)) {
      sendJson(res, 200, { status: 'broken' })
    } else {
      // The browser's form post: back to the page, which now shows the app as broken.
      res.writeHead(303, { Location: TODO_APP_URL })
      res.end()
    }
    return
  }
  try {
    if (req.method === 'GET' && req.url === '/todos') {
      const result = await pool.query('SELECT id, content, done FROM todos ORDER BY id')
      sendJson(res, 200, result.rows)
      return
    }
    if (req.method === 'POST' && req.url === '/todos') {
      let content
      try {
        content = parseContent(req, await readBody(req))
      } catch (error) {
        console.log('Todo rejected: the body is not valid JSON')
        sendJson(res, 400, { error: 'The body is not valid JSON' })
        return
      }
      if (typeof content !== 'string' || content.trim() === '') {
        console.log('Todo rejected: it has no text')
        sendJson(res, 400, { error: 'A todo needs some text' })
        return
      }
      content = content.trim()
      // JSON.stringify puts the todo in quotes and escapes new lines, so one todo is one log line.
      if (content.length > TODO_MAX_LENGTH) {
        console.log(
          `Todo rejected: ${content.length} characters, the limit is ${TODO_MAX_LENGTH}: ${JSON.stringify(content)}`
        )
        sendJson(res, 400, { error: `A todo can have at most ${TODO_MAX_LENGTH} characters` })
        return
      }
      console.log(`Todo received: ${JSON.stringify(content)}`)
      // $1 is a parameter: pg sends the text apart from the SQL, so a todo can't change the query.
      const result = await pool.query('INSERT INTO todos (content) VALUES ($1) RETURNING id, content, done', [content])
      publishTodo('created', result.rows[0])
      if (isJson(req)) {
        sendJson(res, 201, result.rows[0])
      } else {
        // The browser's form post: send the browser back to the todo page.
        res.writeHead(303, { Location: TODO_APP_URL })
        res.end()
      }
      return
    }
    // Exercise 4.5: PUT /todos/<id> marks a todo done (or not done).
    const match = req.method === 'PUT' && req.url.match(/^\/todos\/(\d+)$/)
    if (match) {
      let done = true
      const body = await readBody(req)
      if (body.trim() !== '') {
        try {
          const parsed = JSON.parse(body)
          if (parsed.done !== undefined) {
            done = parsed.done
          }
        } catch (error) {
          sendJson(res, 400, { error: 'The body is not valid JSON' })
          return
        }
      }
      if (typeof done !== 'boolean') {
        sendJson(res, 400, { error: 'done must be true or false' })
        return
      }
      const result = await pool.query('UPDATE todos SET done = $1 WHERE id = $2 RETURNING id, content, done', [
        done,
        Number(match[1]),
      ])
      if (result.rows.length === 0) {
        sendJson(res, 404, { error: `There is no todo ${match[1]}` })
        return
      }
      console.log(`Todo ${match[1]} marked ${done ? 'done' : 'not done'}`)
      publishTodo('updated', result.rows[0])
      sendJson(res, 200, result.rows[0])
      return
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found\n')
  } catch (error) {
    console.error(error.message)
    sendJson(res, 500, { error: 'Database error' })
  }
})

// The server starts at once, so the readiness probe can answer "not ready" while the
// database is still missing.
server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})
setUpDatabase()
connectToNats()

process.on('SIGTERM', () =>
  server.close(async () => {
    if (nats) {
      await nats.drain().catch(() => {})
    }
    await pool.end()
    process.exit(0)
  })
)
