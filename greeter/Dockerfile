FROM node:22-alpine
WORKDIR /usr/src/app
# No npm packages: only Node's own http module.
COPY package.json app.js ./
USER node
CMD ["node", "app.js"]
