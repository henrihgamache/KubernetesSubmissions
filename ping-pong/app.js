// Ping-pong, exercise 3.4
// GET / answers "pong N" and adds 1 to N after each answer. The app no longer knows
// that the outside world reaches it at /pingpong: the HTTPRoute rewrites that to /.
// GET /pings answers with N alone, for the Log output app.
// GET /healthz answers 200 "ok" without counting. GKE's load balancer checks this path
// (see manifests/gke/healthcheckpolicy.yaml), so its checks don't add to N.
// N is saved in a Postgres database, so it survives restarts.
// The pg package reads the connection settings from the standard variables
// PGHOST, PGPORT, PGUSER, PGPASSWORD and PGDATABASE (set in the deployment).
const http = require('http')
const { Pool } = require('pg')

const PORT = process.env.PORT || 3000

const pool = new Pool()

// Makes the table and its one row if they don't exist yet. The database may
// still be starting when this pod starts, so it tries again every 3 seconds.
const setUpDatabase = async () => {
  for (;;) {
    try {
      await pool.query('CREATE TABLE IF NOT EXISTS pingpong (id INTEGER PRIMARY KEY, counter INTEGER NOT NULL)')
      await pool.query('INSERT INTO pingpong (id, counter) VALUES (1, 0) ON CONFLICT (id) DO NOTHING')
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
  try {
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

setUpDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`Server started in port ${PORT}`)
  })
})

process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))))
