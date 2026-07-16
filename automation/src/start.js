'use strict';

const { createApp } = require('./app');
const { createStore } = require('./store');

const port = process.env.PORT || 3000;
const app = createApp(createStore());

app.listen(port, () => {
  console.log(`mock SUT listening on http://localhost:${port}`);
});
