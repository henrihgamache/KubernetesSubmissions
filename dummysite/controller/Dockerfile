FROM node:22-alpine
WORKDIR /usr/src/app
# No npm packages: the controller uses Node's own http and https modules.
COPY package.json app.js ./
USER node
CMD ["node", "app.js"]
