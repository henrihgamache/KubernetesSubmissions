// Todo backend, exercise 2.6
// GET /todos answers with the list of todos as JSON.
// POST /todos makes a new todo. It takes JSON ({"content": "..."}) or the
// todo app's HTML form (todo=...). A form post is sent back to the page.
// The todos are kept in memory for now (exercise 2.8 moves them to a database).
const http = require('http')
const crypto = require('crypto')

// Every setting comes from an environment variable (exercise 2.6).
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

const todos = [
  { id: crypto.randomUUID(), content: 'Learn JavaScript' },
  { id: crypto.randomUUID(), content: 'Learn React' },
  { id: crypto.randomUUID(), content: 'Build a project' },
]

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

// Finds the todo text in a JSON body or a form body.
const parseContent = (req, body) => {
  const type = req.headers['content-type'] || ''
  if (type.includes('application/json')) {
    return JSON.parse(body).content
  }
  return new URLSearchParams(body).get('todo')
}

const sendJson = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/todos') {
    sendJson(res, 200, todos)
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
    const todo = { id: crypto.randomUUID(), content: content.trim() }
    todos.push(todo)
    if ((req.headers['content-type'] || '').includes('application/json')) {
      sendJson(res, 201, todo)
    } else {
      // The browser's form post: send the browser back to the todo page.
      res.writeHead(303, { Location: TODO_APP_URL })
      res.end()
    }
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
