module.exports = {
  apps: [
    {
      name: 'wa-gateway-api',
      cwd: './backend',
      script: 'npm',
      args: 'run start:api',
      env: { NODE_ENV: 'production' },
      watch: false,
      autorestart: true,
      max_restarts: 10,
      restart_delay: 3000,
    },
    {
      name: 'wa-gateway-worker',
      cwd: './backend',
      script: 'npm',
      args: 'run start:worker',
      env: { NODE_ENV: 'production' },
      watch: false,
      autorestart: true,
      max_restarts: 20,
      restart_delay: 5000,
    },
  ],
}
