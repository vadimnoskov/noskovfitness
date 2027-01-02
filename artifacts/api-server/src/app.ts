import express, { type Express } from "express";
import cors from "cors";
import compression from "compression";
import pinoHttp from "pino-http";
import router from "./routes";
import { webhook } from "./fitness/billing";
import { notice } from './fitness/ses-notices';
import { InputError } from "./fitness/logging";
import { logger } from "./lib/logger";

const app: Express = express();
app.disable("x-powered-by");
// The API answers with data only: never shown in a frame, never read as another kind of file.
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (process.env.NODE_ENV === "production") res.setHeader("Strict-Transport-Security", "max-age=31536000");
  next();
});

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(compression());
app.use(cors());
// Stripe signs the raw body, so its webhook is read before the JSON parser (decision 0034).
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
  try { res.json(await webhook(req.body as Buffer, req.headers['stripe-signature'] as string | undefined)); }
  catch (e) { const status = e instanceof InputError ? e.status : 500; req.log.error(e); res.status(status).json({ error: status === 500 ? 'Webhook failed.' : (e as Error).message }); }
});
// Amazon's notices about emails that didn't arrive are signed too, and come as plain text (decision 0082).
app.post('/api/fitness/e/notices', express.text({ type: '*/*', limit: '512kb' }), async (req, res) => {
  try { await notice(String(req.body)); res.json({ ok: true }); }
  catch (e) { const status = e instanceof InputError ? e.status : 500; req.log.warn({ err: String(e) }, 'email notice refused'); res.status(status).json({ error: 'Not accepted.' }); }
});
// A list of people can be long.
app.use('/api/fitness/coach-people/import', express.json({ limit: '6mb' }));
// A journal entry can carry six photos.
app.use(['/api/fitness/app/journal/entries', '/api/fitness/app/journal/entry'], express.json({ limit: '6mb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
