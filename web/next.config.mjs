import path from 'node:path';
import { fileURLToPath } from 'node:url';

const api = process.env.API_URL || 'http://127.0.0.1:4000';
export default {
  turbopack: { root: path.join(path.dirname(fileURLToPath(import.meta.url)), '..') },
  // The browser only talks to this site; API calls and product photos are passed on to the Node server.
  async rewrites() {
    return [
      // the built admin panel, so the whole site works from one address
      { source: '/admin', destination: `${api}/admin/` },
      { source: '/admin/:path*', destination: `${api}/admin/:path*` },
      { source: '/api/:path*', destination: `${api}/api/:path*` },
      { source: '/uploads/:path*', destination: `${api}/uploads/:path*` },
    ];
  },
};
