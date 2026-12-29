import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { CliGameSession } from './session.js';
import { DEFAULT_CLI_SAVE_DIR } from './storage.js';

export type CliBundleChoice = 'demo' | 'world';

export interface ParsedCliArgs {
  seed: number;
  playerName: string;
  bundle: CliBundleChoice;
  nonInteractive: boolean;
  commands: string[];
  saveDir: string;
  fixedTimeIso?: string;
  showHelp: boolean;
}

export function splitCommandScript(raw: string): string[] {
  return raw
    .split(/[;,\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function parseCliArgs(argv: readonly string[]): ParsedCliArgs {
  let seed = 20261227;
  let playerName = '陆沉';
  let bundle: CliBundleChoice = 'demo';
  let nonInteractive = false;
  const commands: string[] = [];
  let saveDir = DEFAULT_CLI_SAVE_DIR;
  let fixedTimeIso: string | undefined;
  let showHelp = false;

  const args = argv[0] === '--' ? argv.slice(1) : argv;
  for (let i = 0; i < args.length; i += 1) {
    const tok = args[i] ?? '';
    if (tok === '--help' || tok === '-h') {
      showHelp = true;
    } else if (tok === '--non-interactive') {
      nonInteractive = true;
    } else if (tok === '--bundle' && i + 1 < args.length) {
      const val = (args[i + 1] ?? '').toLowerCase();
      if (val === 'world' || val === 'demo') {
        bundle = val;
      }
      i += 1;
    } else if (tok === '--seed' && i + 1 < args.length) {
      const parsed = Number(args[i + 1]);
      if (Number.isFinite(parsed)) {
        seed = Math.floor(parsed);
      }
      i += 1;
    } else if (tok === '--name' && i + 1 < args.length) {
      playerName = args[i + 1] ?? playerName;
      i += 1;
    } else if ((tok === '--commands' || tok === '--script') && i + 1 < args.length) {
      commands.push(...splitCommandScript(args[i + 1] ?? ''));
      nonInteractive = true;
      i += 1;
    } else if (tok === '--save-dir' && i + 1 < args.length) {
      saveDir = args[i + 1] ?? saveDir;
      i += 1;
    } else if (tok === '--fixed-time' && i + 1 < args.length) {
      fixedTimeIso = args[i + 1];
      i += 1;
    }
  }

  return {
    seed,
    playerName,
    bundle,
    nonInteractive,
    commands,
    saveDir,
    ...(fixedTimeIso ? { fixedTimeIso } : {}),
    showHelp,
  };
}

export function renderCliUsage(): string {
  return [
    '用法：pnpm play:cli [-- --bundle <demo|world>] [--seed <N>] [--name <侠名>] [--non-interactive] [--commands <cmd1,cmd2>] [--script <cmd1;cmd2>] [--save-dir <dir>]',
    '示例：pnpm play:cli --non-interactive --bundle demo --seed 20261227 --commands look,map,quit',
  ].join('\n');
}

export async function runCli(argv: readonly string[]): Promise<number> {
  const parsed = parseCliArgs(argv);
  if (parsed.showHelp) {
    stdout.write(`${renderCliUsage()}\n`);
    return 0;
  }

  const session = new CliGameSession({
    bundle: parsed.bundle,
    seed: parsed.seed,
    playerName: parsed.playerName,
    saveDir: parsed.saveDir,
    ...(parsed.fixedTimeIso ? { clockIso: () => parsed.fixedTimeIso as string } : {}),
  });

  const opening = session.open();
  stdout.write(`${opening.output}\n`);

  for (const cmd of parsed.commands) {
    stdout.write(`\n> ${cmd}\n`);
    const turn = session.executeInput(cmd);
    if (turn.output) {
      stdout.write(`${turn.output}\n`);
    }
    if (turn.shouldExit) {
      return 0;
    }
  }

  if (parsed.nonInteractive) {
    return 0;
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    while (true) {
      let line: string;
      try {
        line = await rl.question('\n江湖指令> ');
      } catch {
        break;
      }
      const turn = session.executeInput(line);
      if (turn.output) {
        stdout.write(`${turn.output}\n`);
      }
      if (turn.shouldExit) {
        break;
      }
    }
  } finally {
    rl.close();
  }

  return 0;
}

// Execute when invoked as CLI entrypoint
const isDirectRun =
  process.argv[1] !== undefined &&
  (process.argv[1].endsWith('cli.ts') || process.argv[1].endsWith('cli.js'));

if (isDirectRun) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      process.stderr.write(`CLI 运行异常：${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
}
