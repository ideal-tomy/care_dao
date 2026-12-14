FROM node:22-alpine
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0
ENV PORT=4175
EXPOSE 4175
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4175)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.mjs"]