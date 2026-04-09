import { commands } from "../client";
import { createCategory, deleteCategory, syncCategory, cloneCategory, lockdown, unlock, slowmodeCategory } from "./category";
import { serverHealth, serverStats } from "./health";
import { embedCommand } from "./embed";
import { purge, auditLog, invites, bulkCreateRoles, autorole } from "./moderation";
import { giveaway } from "./giveaway";
import { tag } from "./tags";
import { logCommand } from "./logging";
import { verify } from "./verify";
import { remind } from "./remind";
import { backup } from "./backup";
import { birthday } from "./birthday";
import { buttonRole } from "./buttonroles";
import { reactionRole } from "./reactionroles";
import { welcome } from "./welcome";
import { sticky } from "./sticky";
import { poll } from "./poll";
import { schedule } from "./schedule";
import { counter } from "./counter";
import { timedRole } from "./timedrole";
import { tempVc } from "./tempvc";
import { automod } from "./automod";
import { template } from "./template";
import { serverClone } from "./serverclone";

export function registerCommands() {
  const allCommands = [
    createCategory,
    deleteCategory,
    syncCategory,
    cloneCategory,
    lockdown,
    unlock,
    slowmodeCategory,
    serverHealth,
    serverStats,
    embedCommand,
    purge,
    auditLog,
    invites,
    bulkCreateRoles,
    autorole,
    giveaway,
    tag,
    logCommand,
    verify,
    remind,
    backup,
    birthday,
    buttonRole,
    reactionRole,
    welcome,
    sticky,
    poll,
    schedule,
    counter,
    timedRole,
    tempVc,
    automod,
    template,
    serverClone,
  ];

  for (const command of allCommands) {
    commands.set(command.data.name, command);
  }

  return allCommands;
}
