// owlcrew app …: a private copy of the project's app, to use like a customer would.
import { affected, mapProblems, run } from "./features.mjs";
import { down, examine, restart, up } from "./copy.mjs";
import { drive, look } from "./browser.mjs";
import { loadApp } from "./load.mjs";

const HELP = `owlcrew app <command>:
  up                       start this folder's own copy (or keep the healthy one)
  doctor                   is it worth using? changes nothing
  look <path>              open a page, take a picture, collect errors [--as <person>|visitor] [--mobile] [--dark]
  drive <script.mjs>       export default async ({ page, web, url, shot, log }) => {}   [same options]
  affected [--base main]   which features the changes touch
  run <feature ...>        their end-to-end tests, against this copy (or --affected)
  map                      is the map of features true?
  restart <service>        stop and start one service
  down                     stop it and remove its data; the proof is kept`;

export function parse(args, base) {
  const rest = [];
  const options = { as: undefined, mobile: false, dark: false, affected: false, base };
  for (let i = 0; i < args.length; i++) {
    const name = args[i].slice(2);
    if (["--mobile", "--dark", "--affected"].includes(args[i])) options[name] = true;
    else if (["--as", "--base"].includes(args[i])) {
      if (!args[i + 1]) throw new Error(`${args[i]} needs a value`);
      options[name] = args[++i];
    } else if (args[i].startsWith("--")) throw new Error(`Unknown option ${args[i]}`);
    else rest.push(args[i]);
  }
  return { rest, options };
}

/** true when all is well. */
export async function app(root, config, [command, ...args]) {
  const { rest, options } = parse(args, config.base);
  const commands = {
    // set by `owlcrew repos`
    up: (a) => up(a, process.env.OWLCREW_OTHERS && JSON.parse(process.env.OWLCREW_OTHERS)),
    down: (a) => down(a),
    restart: (a) => restart(a, rest[0]),
    look: (a) => look(a, rest[0], options),
    drive: (a) => drive(a, rest[0], options),
    affected: (a) => affected(a, options.base),
    run: (a) => run(a, rest, { base: options.base, useAffected: options.affected }),
    async doctor(a) {
      const found = await examine(a);
      console.log(found.lines.join("\n"));
      return found.problems.length === 0;
    },
    map(a) {
      const problems = mapProblems(a);
      console.log(problems.length ? problems.join("\n") : "The map is true.");
      return problems.length === 0;
    },
  };
  if (!Object.hasOwn(commands, command ?? "")) {
    console.log(HELP);
    return command === undefined || command === "help";
  }
  return commands[command](await loadApp(root, config));
}
