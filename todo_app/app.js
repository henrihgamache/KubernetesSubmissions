// Todo app (the course project), exercise 4.5
// Exercise 4.5: the page shows the todos in two lists, not done and done. Each todo
// that is not done has a "Mark as done" button, which sends PUT /todos/<id> to
// todo-backend (through the Gateway) and then reloads the page.
// Exercise 4.2: GET /healthz answers 200 for this app's probes, and the page has a
// "Break the app" button. It posts to /todos/break, which the Gateway sends to
// todo-backend; the backend then answers 500 until Kubernetes restarts it.
// Answers GET / with an HTML page that shows a random picture from Lorem Picsum,
// a field and a button for a new todo, and the list of todos, which it gets
// from the todo-backend service. The form posts new todos to /todos, which
// the ingress sends to todo-backend.
// The picture is saved on a persistent volume and kept for 10 minutes, so a
// restart or a crash doesn't fetch a new one.
const fs = require('fs')
const http = require('http')
const path = require('path')

// Every setting comes from an environment variable (exercise 2.6). In the cluster
// they are set by todo_app/manifests/configmap.yaml and deployment.yaml.
// The app stops at once with a clear message if one is missing.
const requireEnv = (name) => {
  const value = process.env[name]
  if (value === undefined || value === '') {
    console.error(`The environment variable ${name} is missing`)
    process.exit(1)
  }
  return value
}

const PORT = Number(requireEnv('PORT'))
const IMAGE_URL = requireEnv('IMAGE_URL')
// How long one picture is shown, in seconds (600 seconds is 10 minutes).
const IMAGE_MAX_AGE_SECONDS = Number(requireEnv('IMAGE_MAX_AGE_SECONDS'))
const directory = requireEnv('FILES_DIR')
// Where todo-backend answers inside the cluster (see todo_backend/manifests/service.yaml).
const TODO_BACKEND_URL = requireEnv('TODO_BACKEND_URL')
// Where the browser posts the form. The ingress sends this path to todo-backend.
const TODOS_FORM_ACTION = requireEnv('TODOS_FORM_ACTION')
// The longest todo, in characters. The browser won't take more.
const TODO_MAX_LENGTH = Number(requireEnv('TODO_MAX_LENGTH'))
const imagePath = path.join(directory, 'image.jpg')

fs.mkdirSync(directory, { recursive: true })

// While a download is running this holds its promise, so we never download twice at once.
let downloading = null

const downloadImage = async () => {
  const response = await fetch(IMAGE_URL) // fetch follows Picsum's redirect to the real picture
  if (!response.ok) {
    throw new Error(`Picture download failed with status ${response.status}`)
  }
  const picture = Buffer.from(await response.arrayBuffer())
  // Write to a temporary file first, then rename it, so a crash in the middle
  // never leaves a half-written picture behind.
  const temporaryPath = imagePath + '.tmp'
  fs.writeFileSync(temporaryPath, picture)
  fs.renameSync(temporaryPath, imagePath)
  console.log(`Saved a new picture at ${new Date().toISOString()}`)
}

const startDownload = () => {
  if (!downloading) {
    downloading = downloadImage()
      .catch((error) => console.error(error.message))
      .finally(() => {
        downloading = null
      })
  }
  return downloading
}

// Seconds since the saved picture was written, or null if there is no picture yet.
const imageAgeSeconds = () => {
  try {
    return (Date.now() - fs.statSync(imagePath).mtimeMs) / 1000
  } catch (error) {
    return null
  }
}

const sendImage = async (res) => {
  let age = imageAgeSeconds()
  if (age === null) {
    // No picture saved yet: wait for the first download.
    await startDownload()
    age = imageAgeSeconds()
  } else if (age > IMAGE_MAX_AGE_SECONDS) {
    // The picture is too old: show it this one last time and download a new
    // one in the background for the next request.
    startDownload()
  }
  if (age === null) {
    res.writeHead(503, { 'Content-Type': 'text/plain' })
    res.end('No picture available yet\n')
    return
  }
  res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' })
  fs.createReadStream(imagePath).pipe(res)
}

// Asks todo-backend for the list. If it can't be reached, the page still shows,
// with a note instead of the list.
const fetchTodos = async () => {
  try {
    const response = await fetch(TODO_BACKEND_URL, { signal: AbortSignal.timeout(3000) })
    if (!response.ok) {
      throw new Error(`todo-backend answered with status ${response.status}`)
    }
    return await response.json()
  } catch (error) {
    console.error(`Could not get the todos: ${error.message}`)
    return null
  }
}

// Makes text safe to put inside HTML, so a todo like "<b>" shows as text.
const escapeHtml = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

const page = (todos) => `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Todo app</title>
  </head>
  <body>
    <h1>The project App</h1>
    <img src="/image" alt="A random picture from Lorem Picsum" width="600">
    <form action="${escapeHtml(TODOS_FORM_ACTION)}" method="POST">
      <!-- maxlength stops the browser from taking more than TODO_MAX_LENGTH characters -->
      <input type="text" name="todo" maxlength="${TODO_MAX_LENGTH}" required placeholder="A todo, ${TODO_MAX_LENGTH} characters at most">
      <button type="submit">Create todo</button>
    </form>
    ${
      todos === null
        ? '<p>The todos could not be loaded right now. If the app was just broken, it restarts by itself in a few seconds.</p>'
        : `<h2>Todos</h2>
    <ul>
      ${todos
        .filter((todo) => !todo.done)
        .map(
          (todo) =>
            `<li>${escapeHtml(todo.content)} <button type="button" onclick="markDone(${Number(todo.id)})">Mark as done</button></li>`
        )
        .join('\n      ')}
    </ul>
    <h2>Done</h2>
    <ul>
      ${todos
        .filter((todo) => todo.done)
        .map((todo) => `<li>${escapeHtml(todo.content)}</li>`)
        .join('\n      ')}
    </ul>`
    }
    <script>
      // PUT /todos/<id> goes to todo-backend; then the page is loaded again.
      async function markDone(id) {
        const response = await fetch(${JSON.stringify(TODOS_FORM_ACTION)} + '/' + id, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ done: true }),
        })
        if (!response.ok) {
          alert('The todo could not be marked as done (status ' + response.status + ')')
        }
        window.location.reload()
      }
    </script>
    <form action="${escapeHtml(TODOS_FORM_ACTION)}/break" method="POST">
      <button type="submit">Break the app</button>
    </form>
    <p>DevOps with Kubernetes 2026</p>
  </body>
</html>
`

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    const todos = await fetchTodos()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(page(todos))
    return
  }
  if (req.method === 'GET' && req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: 'ok' }))
    return
  }
  if (req.method === 'GET' && req.url === '/image') {
    sendImage(res)
    return
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' })
  res.end('Not found\n')
})

server.listen(PORT, () => {
  console.log(`Server started in port ${PORT}`)
})

process.on('SIGTERM', () => server.close(() => process.exit(0)))
