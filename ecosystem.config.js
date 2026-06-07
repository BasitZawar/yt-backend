module.exports = {
  apps: [
    {
      name: 'yt-downloader-api',
      script: 'dist/main.js',
      instances: 2,              // 2 workers (use 'max' for all CPU cores)
      exec_mode: 'cluster',      // load balance between instances
      watch: false,
      max_memory_restart: '500M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      // Auto-restart if crash
      restart_delay: 3000,
      max_restarts: 10,
    },
  ],
};
