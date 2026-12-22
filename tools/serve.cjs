'use strict';
// Static server for dist/: npm start, then open the printed address.
const { createServer } = require('../tests/test-support.cjs');
const port = Number(process.env.PORT || 8000);
createServer().listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/'));
