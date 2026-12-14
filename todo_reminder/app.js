// Todo reminder, exercise 2.9
// Runs once and stops: a Kubernetes CronJob starts it every hour.
// It asks Wikipedia's Special:Random page for a random article. That page answers
// with a redirect, and the redirect's Location header is the article's address.
// Then it posts the todo "Read <address>" to todo-backend.
const requireEnv = (name) => {
  const value = process.env[name]
  if (value === undefined || value === '') {
    console.error(`The environment variable ${name} is missing`)
    process.exit(1)
  }
  return value
}

const WIKIPEDIA_RANDOM_URL = requireEnv('WIKIPEDIA_RANDOM_URL')
const TODO_BACKEND_URL = requireEnv('TODO_BACKEND_URL')

const randomArticle = async () => {
  // redirect: 'manual' stops fetch from following the redirect, so we can read Location.
  const response = await fetch(WIKIPEDIA_RANDOM_URL, {
    redirect: 'manual',
    headers: { 'User-Agent': 'todo-reminder (DevOps with Kubernetes course exercise)' },
  })
  const location = response.headers.get('location')
  if (!location) {
    throw new Error(`Wikipedia answered with status ${response.status} and no Location header`)
  }
  // Location may be relative, so resolve it against the address we asked.
  return new URL(location, WIKIPEDIA_RANDOM_URL).href
}

const main = async () => {
  const article = await randomArticle()
  const response = await fetch(TODO_BACKEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: `Read ${article}` }),
  })
  if (!response.ok) {
    throw new Error(`todo-backend answered with status ${response.status}: ${await response.text()}`)
  }
  console.log(`Added the todo "Read ${article}"`)
}

main().catch((error) => {
  // A non-zero exit marks the Job as failed, so Kubernetes can try again.
  console.error(error.message)
  process.exit(1)
})
