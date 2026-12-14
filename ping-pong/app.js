// Ping-pong, exercise 4.4 (the same code as 4.1; the new tag is the update the canary checks)
// GET / answers "pong N" and adds 1 to N after each answer. The HTTPRoute turns the
// outside path /pingpong into /.
// GET /pings answers with N alone, for the Log output app.
// GET /healthz answers 200 "ok" without counting (GKE's load balancer checks it).
// GET /readyz (exercise 4.1) answers 200 only when the database answers. The deployment's
// readinessProbe uses it, so the pod shows 0/1 READY and gets no traffic while the
// database is missing, and becomes 1/1 by itself once the database is there.
// N is saved in a Postgres database. The pg package reads the connection settings from
// the standard variables PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE.
const http = require('http')
const { Pool } = require('pg')

const PORT = process.env.PORT || 3000

// connectionTimeoutMillis: a missing database makes a query fail after 2 seconds,
// instead of waiting until the probe gives up.
const pool = new Pool({ connectionTimeoutMillis: 2000 })
// A database that goes away later must not crash the app: pg reports it here.
pool.on('error', (error) => console.error(`Database connection lost: ${error.message}`))

let databaseReady = false

// Makes the table and its one row if they don't exist yet. Until the database answers,
// it tries again every 3 seconds. The server is already running meanwhile, so the
// readiness probe can answer "not ready" instead of the pod crashing.
const setUpDatabase = async () => {
  for (;;) {
    try {
      await pool.query('CREATE TABLE IF NOT EXISTS pingpong (id INTEGER PRIMARY KEY, counter INTEGER NOT NULL)')
      await pool.query('INSERT INTO pingpong (id, counter) VALUES (1, 0) ON CONFLICT (id) DO NOTHING')
      databaseReady = true
      console.log('Connected to the database')
      return
    } catch (error) {
      console.error(`Database not ready (${error.message}), trying again in 3 seconds`)
      await new Promise((resolve) => setTimeout(resolve, 3000))
    }
  }
}

const sendText = (res, status, text) => {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end(text)
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/healthz') {
    sendText(res, 200, 'ok\n')
    return
  }
  if (req.method === 'GET' && req.url === '/readyz') {
    if (!databaseReady) {
      sendText(res, 503, 'The database is not ready\n')
      return
    }
    try {
      await pool.query('SELECT 1')
      sendText(res, 200, 'ready\n')
    } catch (error) {
      sendText(res, 503, `The database does not answer: ${error.message}\n`)
    }
    return
  }
  try {
    if (!databaseReady) {
      sendText(res, 503, 'The database is not ready\n')
      return
    }
    if (req.method === 'GET' && req.url === '/') {
      // One statement adds 1 and returns the new value, so two requests at the
      // same time can never get the same number.
      const result = await pool.query('UPDATE pingpong SET counter = counter + 1 WHERE id = 1 RETURNING counter')
      sendText(res, 200, `pong ${result.rows[0].counter - 1}\n`)
      return
    }
    if (req.method === 'GET' && req.url === '/pings') {
      const result = await pool.query('SELECT counter FROM pingpong WHERE id = 1')
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ pings: result.rows[0].counter }))
      return
    }
    sendText(res, 404, 'Not found\n')
  } catch (error) {
    console.error(error.message)
    sendText(res, 500, 'Database error\n')
  }
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})
setUpDatabase()

process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))))
