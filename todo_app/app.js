// Todo app (the course project), exercise 2.2
// Answers GET / with an HTML page that shows a random picture from Lorem Picsum,
// a field and a button for a new todo, and the list of todos, which it gets
// from the todo-backend service. The form posts new todos to /todos, which
// the ingress sends to todo-backend.
// The picture is saved on a persistent volume and kept for 10 minutes, so a
// restart or a crash doesn't fetch a new one.
const fs = require('fs')
const http = require('http')
const path = require('path')

const PORT = process.env.PORT || 3000
const IMAGE_URL = process.env.IMAGE_URL || 'https://picsum.photos/1200'
// How long one picture is shown, in seconds. 600 seconds is 10 minutes.
const IMAGE_MAX_AGE_SECONDS = Number(process.env.IMAGE_MAX_AGE_SECONDS || 600)
const directory = process.env.FILES_DIR || path.join(__dirname, 'files')
// Where todo-backend answers inside the cluster (see todo_backend/manifests/service.yaml).
const TODO_BACKEND_URL = process.env.TODO_BACKEND_URL || 'http://todo-backend-svc:2345/todos'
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
    <form action="/todos" method="POST">
      <!-- maxlength stops the browser from taking more than 140 characters -->
      <input type="text" name="todo" maxlength="140" required placeholder="A todo, 140 characters at most">
      <button type="submit">Create todo</button>
    </form>
    ${
      todos === null
        ? '<p>The todos could not be loaded right now.</p>'
        : `<ul>
      ${todos.map((todo) => `<li>${escapeHtml(todo.content)}</li>`).join('\n      ')}
    </ul>`
    }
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
