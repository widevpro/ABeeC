// pm2 config used on the server (play.widev.pro). Copied next to server.cjs on deploy.
module.exports = {
  apps: [
    {
      name: 'abc',
      script: './server.cjs',
      cwd: __dirname,
      env: {
        NODE_ENV: 'production',
        PORT: 3106,
      },
      max_memory_restart: '300M',
    },
  ],
};
