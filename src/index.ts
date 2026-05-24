import 'dotenv/config';
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { sql } from "drizzle-orm";
import { createServer, type Server } from "node:http";
import { pathToFileURL } from "node:url";
import { AppError } from "./shared/errors";
import { reqId, errorHandler } from "./shared/http/req-id";
import { db, pool } from "./shared/db/client";
import { connection } from "./shared/queue";
import { logger } from "./shared/logger";
import { createAuthRouter } from "./modules/auth/routes";
import { createAgentsRouter } from "./modules/agents/routes";
import { createInterviewRouter } from "./modules/interview/routes";
import { attachInterviewWebSocket } from "./modules/interview/ws";
import { createOrdersRouter } from "./modules/orders/routes";
import { createNotificationsRouter } from "./modules/notifications/routes";
import { createPaymentsRouter } from "./modules/payments/routes";
import { createUploadsRouter } from "./modules/uploads/routes";
import { createWorkspaceRouter } from "./modules/workspace/routes";
import { createUsersRouter } from "./modules/users/routes";
import { createAdminRouter, createDevelopersRouter } from "./modules/developers/routes";
import { createWorkbuddyGatewayRouter } from "./modules/providers/workbuddy-gateway";

export function buildApp(): express.Express {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(
    express.json({
      limit: "10mb",
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    }),
  );
  app.use(express.urlencoded({ limit: "10mb", extended: true }));
  app.use(reqId());

  app.get("/api/v1/health/live", (_req, res) => {
    res.json({ status: "live" });
  });

  app.get("/api/v1/health/ready", async (_req, res, next) => {
    try {
      await db.execute(sql`select 1`);
      const pong = await connection.ping();
      if (pong !== "PONG") throw new Error("redis not pong");
      res.json({ status: "ready", db: "ok", redis: "ok" });
    } catch (err) {
      next(err);
    }
  });

  app.use("/api/v1/auth", createAuthRouter());
  app.use("/api/v1", createAgentsRouter());
  app.use("/api/v1", createInterviewRouter());
  app.use("/api/v1", createOrdersRouter());
  app.use("/api/v1", createPaymentsRouter());
  app.use("/api/v1", createNotificationsRouter());
  app.use("/api/v1", createUploadsRouter());
  app.use("/api/v1", createWorkspaceRouter());
  app.use("/api/v1", createUsersRouter());
  app.use("/api/v1", createWorkbuddyGatewayRouter());
  app.use("/api/v1", createDevelopersRouter());
  app.use("/api/v1", createAdminRouter());

  app.use((req, _res, next) => {
    next(new AppError("NOT_FOUND", 404, `route ${req.method} ${req.path} not found`));
  });
  app.use(errorHandler());

  return app;
}

export function createHttpServer(): Server {
  const server = createServer(buildApp());
  attachInterviewWebSocket(server);
  return server;
}

export async function shutdown(): Promise<void> {
  await Promise.allSettled([pool.end(), connection.quit()]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 9091);
  const server = createHttpServer();
  server.listen(port, () => logger.info({ port }, "server started"));
}
