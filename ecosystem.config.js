module.exports = {
  apps: [{
    name: 'carepulse-backend',
    script: 'src/server.js',
    cwd: '/var/www/carepulse/backend',
    instances: 1,
    exec_mode: 'fork',
    env_production: {
      NODE_ENV: 'production',
      PORT: 5001
    },
    max_memory_restart: '300M',
    restart_delay: 3000,
    max_restarts: 10,
    min_uptime: '10s',
    error_file: './logs/error.log',
    out_file: './logs/out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss'
  }]
}
