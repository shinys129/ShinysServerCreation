import { REST, Routes } from "discord.js";
import { registerCommands } from "./commands/index";
import { logger } from "../lib/logger";

export async function deployCommands() {
  const token = process.env.DISCORD_TOKEN;
  const clientId = process.env.DISCORD_CLIENT_ID;

  if (!token || !clientId) {
    logger.warn("DISCORD_TOKEN or DISCORD_CLIENT_ID not set, skipping command deployment");
    return;
  }

  const commands = registerCommands();
  const commandData = commands.map(c => c.data.toJSON());

  const rest = new REST().setToken(token);

  try {
    logger.info(`Deploying ${commandData.length} application commands globally...`);
    await rest.put(Routes.applicationCommands(clientId), { body: commandData });
    logger.info("Successfully deployed application commands.");
  } catch (err) {
    logger.error({ err }, "Error deploying commands");
  }
}
