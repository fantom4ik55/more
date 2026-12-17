import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Локально обрабатывает POST /api/order тем же кодом, что и на хостинге
function localApi(env) {
  return {
    name: 'local-api',
    configureServer(server) {
      Object.assign(process.env, env);

      server.middlewares.use('/api/order', async (req, res) => {
        const send = (code, data) => {
          res.statusCode = code;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(data));
        };

        try {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          try {
            req.body = raw ? JSON.parse(raw) : {};
          } catch {
            return send(400, { ok: false, error: 'Некорректные данные' });
          }

          const mod = await server.ssrLoadModule('/api/order.js');
          const shim = {
            status(code) {
              res.statusCode = code;
              return shim;
            },
            setHeader(k, v) {
              res.setHeader(k, v);
              return shim;
            },
            json(data) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.end(JSON.stringify(data));
            },
          };
          await mod.default(req, shim);
        } catch (err) {
          console.error(err);
          send(500, { ok: false, error: 'Ошибка сервера' });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return { plugins: [react(), localApi(env)] };
});