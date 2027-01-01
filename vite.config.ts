import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { generateLabRecordPdf } from './server/pdfEngine.mjs';

function pdfApiPlugin(): Plugin {
  return {
    name: 'slrg-pdf-api',
    configureServer(server) {
      server.middlewares.use('/api/health', (req, res, next) => {
        if (req.method !== 'GET') return next();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'ok', engine: 'playwright-chromium' }));
      });

      server.middlewares.use('/api/generate-pdf', (req, res, next) => {
        if (req.method !== 'POST') return next();
        const chunks: Buffer[] = [];
        let size = 0;
        const maxBytes = 25 * 1024 * 1024;

        req.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Request payload too large.' }));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });

        req.on('end', async () => {
          try {
            const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            const pdfBuffer = await generateLabRecordPdf(payload.html, payload.borderOptions);
            const rawName =
              typeof payload.filename === 'string' && payload.filename.trim()
                ? payload.filename.trim()
                : 'lab-record.pdf';
            const cleanName = rawName.replace(/[^a-zA-Z0-9._-]+/g, '_');
            const finalName = cleanName.endsWith('.pdf') ? cleanName : `${cleanName}.pdf`;

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${finalName}"`);
            res.setHeader('Content-Length', String(pdfBuffer.length));
            res.setHeader('Cache-Control', 'no-store');
            res.end(pdfBuffer);
          } catch (err) {
            console.error('[PDF API Error]', err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error: err instanceof Error ? err.message : 'PDF generation failed.',
              }),
            );
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), pdfApiPlugin()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
});
