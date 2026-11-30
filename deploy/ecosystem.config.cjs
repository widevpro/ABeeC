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
        // World map files (draft, published, history, admin-token). Outside the app
        // folder so deploys never delete them. See docs/WORLD_EDITOR_PLAN.md.
        DATA_DIR: '/var/www/play/abc-data',
      },
      max_memory_restart: '300M',
    },
  ],
};
