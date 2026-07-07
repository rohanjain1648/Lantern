import { App, LogLevel } from "@slack/bolt";
import { getConfig } from "../config.js";
import { lanternAssistant } from "./assistant.js";
import { registerHome } from "./home.js";
import { registerActions } from "./actions.js";
import { registerCommands } from "./commands.js";

/**
 * Bolt app wired for Socket Mode — no public URL needed for local dev or a
 * hackathon sandbox. Swap `socketMode: false` + `receiver` for an HTTP
 * receiver in a production deployment behind a real endpoint.
 */
export function buildApp(): App {
  const { slack } = getConfig();

  const app = new App({
    token: slack.botToken,
    appToken: slack.appToken,
    signingSecret: slack.signingSecret,
    socketMode: true,
    logLevel: process.env.NODE_ENV === "production" ? LogLevel.WARN : LogLevel.INFO,
  });

  app.assistant(lanternAssistant);
  registerHome(app);
  registerActions(app);
  registerCommands(app);

  return app;
}
