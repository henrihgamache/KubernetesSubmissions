FROM node:22-alpine
WORKDIR /usr/src/app
# Install the packages first, so Docker can reuse this layer when only app.js changes.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY app.js .
CMD ["node", "app.js"]
