# The example's game server, as an image (S58). Built from the root of the repository:
#
#   docker build -f apps/example/Dockerfile -t vg-server .
#   docker run -p 8787:8787 vg-server --mode arena --ai 2
#
# What goes in front of it (TLS, a proxy that passes WebSockets, a stop that drains) is in docs/multiplayer.md.

# the server bundled, the engine with it: what the bundle leaves out is the navigation's WebAssembly, in its packages
FROM node:22.12-slim AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/engine/package.json packages/engine/
COPY packages/client/package.json packages/client/
COPY apps/example/package.json apps/example/
COPY apps/desktop/package.json apps/desktop/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY packages packages
COPY apps/example apps/example
RUN cd apps/example && npx vite build --ssr src/examples/server/main.ts --outDir dist-server --emptyOutDir --logLevel warn
# the worker thread its navigations are built in, next to the server (S37)
RUN cd apps/example && npx vite build --ssr ../../packages/engine/src/server/navigation-worker.ts --outDir dist-server --emptyOutDir=false --logLevel warn

# the bundle and the navigation's packages, nothing more
FROM node:22.12-slim
ENV NODE_ENV=production
WORKDIR /server
COPY --from=build /repo/apps/example/dist-server/main.js ./main.js
COPY --from=build /repo/apps/example/dist-server/navigation-worker.js ./navigation-worker.js
COPY --from=build /repo/node_modules/@recast-navigation ./node_modules/@recast-navigation
RUN echo '{ "type": "module" }' > package.json
USER node
EXPOSE 8787
# /health is 200 while it takes games, 503 once it stops taking them
HEALTHCHECK --interval=10s --timeout=3s CMD node -e "fetch('http://localhost:8787/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
# SIGTERM: no new games, the running one has --drain seconds (30) to end; give docker stop at least as long (-t 40)
STOPSIGNAL SIGTERM
ENTRYPOINT ["node", "main.js"]
CMD ["--mode", "arena"]
