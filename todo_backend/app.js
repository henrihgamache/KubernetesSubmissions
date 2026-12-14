// Todo backend, exercise 2.8
// GET /todos answers with the list of todos as JSON.
// POST /todos makes a new todo. It takes JSON ({"content": "..."}) or the
// todo app's HTML form (todo=...). A form post is sent back to the page.
// The todos are saved in a Postgres database.
const http = require('http')
const { Pool } = require('pg')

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

const pool = new Pool({
  host: requireEnv('PGHOST'),
  port: Number(requireEnv('PGPORT')),
  user: requireEnv('PGUSER'),
  password: requireEnv('PGPASSWORD'),
  database: requireEnv('PGDATABASE'),
})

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

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/todos') {
      const result = await pool.query('SELECT id, content FROM todos ORDER BY id')
      sendJson(res, 200, result.rows)
      return
    }
    if (req.method === 'POST' && req.url === '/todos') {
      let content
      try {
        content = parseContent(req, await readBody(req))
      } catch (error) {
        sendJson(res, 400, { error: 'The body is not valid JSON' })
        return
      }
      if (typeof content !== 'string' || content.trim() === '') {
        sendJson(res, 400, { error: 'A todo needs some text' })
        return
      }
      // $1 is a parameter: pg sends the text apart from the SQL, so a todo can't change the query.
      const result = await pool.query('INSERT INTO todos (content) VALUES ($1) RETURNING id, content', [content.trim()])
      if (isJson(req)) {
        sendJson(res, 201, result.rows[0])
      } else {
        // The browser's form post: send the browser back to the todo page.
        res.writeHead(303, { Location: TODO_APP_URL })
        res.end()
      }
      return
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found\n')
  } catch (error) {
    console.error(error.message)
    sendJson(res, 500, { error: 'Database error' })
  }
})

setUpDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`Server started in port ${PORT}`)
  })
})

process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))))
