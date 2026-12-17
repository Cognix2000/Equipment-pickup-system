# PWA estático servido pelo Nginx, que também repassa /api para a API .NET.
FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM nginx:1.31-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-cabecalhos.conf /etc/nginx/snippets/cabecalhos.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
