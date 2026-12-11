const app = require('./app');
const config = require('./config/env');

app.listen(config.port, () => {
  console.log(`[FirmFlow AI Backend] Running on http://localhost:${config.port} (${config.nodeEnv})`);
});
