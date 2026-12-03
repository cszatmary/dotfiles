// Makes this machine match the repo: packages, links, shell and editor setup. Safe to rerun:
// each step works out what is missing and only that is run.
//
//   node setup.ts            apply
//   node setup.ts --dry-run  print what it would do, change nothing

import * as childProcess from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as util from "node:util";
import * as packages from "./packages.ts";

// What every step is given: the facts about this machine.
type Context = {
  system: "mac" | "fedora" | "ubuntu";
  platform: "mac" | "linux";
  // The release name apt repositories are published under, such as "resolute". Ubuntu only.
  ubuntuCodename: string | undefined;
  repoDir: string;
  home: string;
  user: os.UserInfo<string>;
};

// A command and its arguments.
type Command = string[];

// A step looks at the machine and returns the commands that bring it up to date, in order.
// None means it already is. main runs them, or prints them on a dry run.
type Step = { name: string; commands: (ctx: Context) => Command[] };

const steps: Step[] = [
  { name: "Packages", commands: packageCommands },
  { name: "Docker", commands: dockerCommands },
  { name: "GitHub", commands: gitHubCommands },
  { name: "Clones", commands: cloneCommands },
  { name: "Links", commands: linkCommands },
  { name: "VS Code extensions", commands: vscodeExtensionCommands },
  { name: "Login shell", commands: loginShellCommands },
  { name: "vim plugins", commands: vimPluginCommands },
  { name: "Fonts", commands: fontCommands },
];

// Git repositories cloned once, relative to the home folder.
const clones = [
  { url: "https://github.com/ohmyzsh/ohmyzsh.git", home: ".oh-my-zsh" },
  { url: "https://github.com/VundleVim/Vundle.vim.git", home: ".vim/bundle/Vundle.vim" },
  {
    url: "https://github.com/spaceship-prompt/spaceship-prompt.git",
    home: ".dotfiles/zsh/themes/spaceship-prompt",
  },
  {
    url: "https://github.com/benniemosher/the-one-theme.git",
    home: ".dotfiles/.extras/the-one-theme",
  },
];

// Each file in this repo and where the machine reads it from, relative to the home folder.
const links: { repo: string; home: string | { mac: string; linux: string } }[] = [
  { repo: "git/gitconfig", home: ".gitconfig" },
  { repo: "ssh/config", home: ".ssh/config" },
  { repo: "tmux/tmux.conf", home: ".tmux.conf" },
  { repo: "vim/vimrc", home: ".vimrc" },
  { repo: "zsh/zshrc", home: ".zshrc" },
  {
    repo: "vscode/settings.json",
    home: {
      mac: "Library/Application Support/Code/User/settings.json",
      linux: ".config/Code/User/settings.json",
    },
  },
  // oh-my-zsh looks for the theme file directly in the themes folder.
  {
    repo: "zsh/themes/spaceship-prompt/spaceship.zsh-theme",
    home: ".dotfiles/zsh/themes/spaceship.zsh-theme",
  },
];

const dotfilesRemote = "git@github.com:cszatmary/dotfiles.git";
const fontsDir = { mac: "Library/Fonts", linux: ".local/share/fonts" };

// Where packages come from, in the order they are installed.
const sources = ["dnf", "apt", "brew", "cask", "flatpak", "snap"] as const;

function main() {
  const flags = util.parseArgs({ options: { "dry-run": { type: "boolean", default: false } } });
  const dryRun = flags.values["dry-run"];

  let system: Context["system"] = "mac";
  let ubuntuCodename: string | undefined;
  if (process.platform !== "darwin") {
    const osRelease = fs.readFileSync("/etc/os-release", "utf8");
    const id = /^ID=(.*)$/m.exec(osRelease)?.[1];
    if (id !== "fedora" && id !== "ubuntu") {
      throw new Error(`Unsupported system: ${id}`);
    }
    system = id;
    if (id === "ubuntu") {
      ubuntuCodename = /^VERSION_CODENAME=(.*)$/m.exec(osRelease)?.[1];
    }
  }

  const ctx: Context = {
    system,
    platform: system === "mac" ? "mac" : "linux",
    ubuntuCodename,
    repoDir: import.meta.dirname,
    home: os.homedir(),
    user: os.userInfo(),
  };

  for (const step of steps) {
    console.log(step.name);
    const commands = step.commands(ctx);
    if (commands.length === 0) {
      console.log("  nothing to do");
      continue;
    }
    for (const command of commands) {
      console.log(`  ${dryRun ? "would run" : "running"}: ${command.join(" ")}`);
      if (dryRun) {
        continue;
      }
      const result = childProcess.spawnSync(command[0], command.slice(1), { stdio: "inherit" });
      if (result.status !== 0) {
        throw new Error(`Failed: ${command.join(" ")}`);
      }
    }
  }
}

function packageCommands(ctx: Context): Command[] {
  type Source = (typeof sources)[number];

  // Where each package comes from on this system.
  const wanted: {
    source: Source;
    name: string;
    link?: boolean;
    aptRepo?: packages.AptRepo;
    dnfRepo?: packages.DnfRepo;
    classic?: true;
  }[] = [];
  for (const list of [packages.tools, packages.apps]) {
    for (const pkg of list.packages) {
      const from = pkg[ctx.system] ?? list.defaults[ctx.system];
      if (from === false) {
        continue;
      }
      if (typeof from === "string") {
        wanted.push({ source: from, name: pkg.name });
      } else if ("brew" in from) {
        wanted.push({ source: "brew", name: from.brew, link: "link" in from });
      } else if ("cask" in from) {
        wanted.push({ source: "cask", name: from.cask });
      } else if ("dnf" in from) {
        wanted.push({ source: "dnf", name: from.dnf, dnfRepo: from.repo });
      } else if ("flatpak" in from) {
        wanted.push({ source: "flatpak", name: from.flatpak });
      } else if ("apt" in from) {
        wanted.push({ source: "apt", name: from.apt, aptRepo: from.repo });
      } else {
        wanted.push({ source: "snap", name: from.snap, classic: from.classic });
      }
    }
  }

  // One source at a time: list what it has installed, then install the rest.
  const commands: Command[] = [];
  for (const source of sources) {
    const fromSource = wanted.filter((pkg) => pkg.source === source);
    if (fromSource.length === 0) {
      continue;
    }

    let installed: string[] = [];
    switch (source) {
      case "dnf":
        installed = capture("rpm", "--query", "--all", "--queryformat", "%{NAME}\\n").lines;
        break;
      case "apt": {
        // One line per package: "<name> <status>".
        const format = "${Package} ${db:Status-Status}\\n";
        installed = capture("dpkg-query", "--show", `--showformat=${format}`)
          .lines.filter((line) => line.endsWith(" installed"))
          .map((line) => line.split(" ")[0]);
        break;
      }
      case "brew":
        installed = capture("brew", "list", "--formula", "-1").lines;
        break;
      case "cask":
        installed = capture("brew", "list", "--cask", "-1").lines;
        break;
      case "flatpak":
        installed = capture("flatpak", "list", "--app", "--columns=application").lines;
        break;
      case "snap":
        // A table with a header row. The name is the first column.
        installed = capture("snap", "list")
          .lines.slice(1)
          .map((line) => line.split(/\s+/)[0]);
        break;
    }

    const missing = fromSource.filter((pkg) => !installed.includes(pkg.name));
    if (missing.length === 0) {
      continue;
    }
    const names = missing.map((pkg) => pkg.name);

    switch (source) {
      case "dnf": {
        // A repository that isn't Fedora's own is added first, with its signing key. Fedora
        // ships some of these files switched off, so the install switches the repository on.
        const enable: string[] = [];
        for (const repo of new Set(missing.map((pkg) => pkg.dnfRepo))) {
          if (repo === undefined) {
            continue;
          }
          enable.push(`--enablerepo=${repo.id}`);
          const repoFile = `/etc/yum.repos.d/${repo.id}.repo`;
          if (fs.existsSync(repoFile)) {
            continue;
          }
          const lines = [
            `[${repo.id}]`,
            `name=${repo.name}`,
            `baseurl=${repo.url}`,
            "enabled=1",
            `gpgcheck=${repo.packageCheck ? 1 : 0}`,
            "repo_gpgcheck=1",
            `gpgkey=${repo.key}`,
          ];
          const quoted = lines.map((line) => `'${line}'`).join(" ");
          commands.push(["sudo", "rpm", "--import", repo.key]);
          commands.push(["sudo", "sh", "-c", `printf '%s\\n' ${quoted} > ${repoFile}`]);
        }
        commands.push(["sudo", "dnf", "install", "-y", ...enable, ...names]);
        break;
      }
      case "apt":
        // A repository that isn't Ubuntu's own is added first, with its signing key.
        for (const repo of new Set(missing.map((pkg) => pkg.aptRepo))) {
          if (repo === undefined) {
            continue;
          }
          const host = new URL(repo.url).hostname;
          const listFile = `/etc/apt/sources.list.d/${host}.list`;
          if (fs.existsSync(listFile)) {
            continue;
          }
          const keyFile = `/etc/apt/keyrings/${host}.asc`;
          const architecture = capture("dpkg", "--print-architecture").lines[0];
          const options = `arch=${architecture} signed-by=${keyFile}`;
          const entry = `deb [${options}] ${repo.url} ${ctx.ubuntuCodename} ${repo.component}`;
          commands.push(["sudo", "curl", "-fsSL", repo.key, "-o", keyFile]);
          commands.push(["sudo", "sh", "-c", `echo '${entry}' > ${listFile}`]);
        }
        commands.push(["sudo", "apt-get", "update"]);
        commands.push(["sudo", "apt-get", "install", "-y", ...names]);
        break;
      case "brew":
        commands.push(["brew", "install", ...names]);
        break;
      case "cask":
        commands.push(["brew", "install", "--cask", ...names]);
        break;
      case "flatpak": {
        const flathub = "https://dl.flathub.org/repo/flathub.flatpakrepo";
        commands.push(["sudo", "flatpak", "remote-add", "--if-not-exists", "flathub", flathub]);
        commands.push(["flatpak", "install", "-y", "flathub", ...names]);
        break;
      }
      case "snap":
        for (const pkg of missing) {
          if (pkg.classic) {
            commands.push(["sudo", "snap", "install", pkg.name, "--classic"]);
          } else {
            commands.push(["sudo", "snap", "install", pkg.name]);
          }
        }
        break;
    }
  }

  // A formula Homebrew installs without linking it is linked afterwards. Homebrew keeps one
  // entry per linked formula in var/homebrew/linked.
  for (const pkg of wanted) {
    if (!pkg.link) {
      continue;
    }
    const prefix = capture("brew", "--prefix").lines[0];
    if (!fs.existsSync(path.join(prefix, "var/homebrew/linked", pkg.name))) {
      commands.push(["brew", "link", "--force", pkg.name]);
    }
  }
  return commands;
}

// macOS gets Docker from OrbStack, which sets itself up. On Linux the service has to be
// started and this user allowed to use it.
function dockerCommands(ctx: Context): Command[] {
  if (ctx.platform === "mac") {
    return [];
  }
  const commands: Command[] = [];
  if (capture("systemctl", "is-enabled", "docker").lines[0] !== "enabled") {
    commands.push(["sudo", "systemctl", "enable", "--now", "docker"]);
  }
  // "docker:x:<id>:<member>,<member>"
  const group = capture("getent", "group", "docker").lines[0] ?? "";
  const members = (group.split(":")[3] ?? "").split(",");
  if (!members.includes(ctx.user.username)) {
    commands.push(["sudo", "usermod", "-aG", "docker", ctx.user.username]);
  }
  return commands;
}

// install.sh clones this repo over HTTPS. It is pointed at SSH so pushes work. The SSH key
// itself is created and added to GitHub by hand.
function gitHubCommands(ctx: Context): Command[] {
  const remote = capture("git", "-C", ctx.repoDir, "remote", "get-url", "origin").lines[0];
  if (remote !== dotfilesRemote) {
    return [["git", "-C", ctx.repoDir, "remote", "set-url", "origin", dotfilesRemote]];
  }
  return [];
}

function cloneCommands(ctx: Context): Command[] {
  const commands: Command[] = [];
  for (const clone of clones) {
    const target = path.join(ctx.home, clone.home);
    if (!fs.existsSync(target)) {
      commands.push(["git", "clone", "--depth=1", clone.url, target]);
    }
  }
  return commands;
}

function linkCommands(ctx: Context): Command[] {
  const commands: Command[] = [];
  for (const link of links) {
    const source = path.join(ctx.repoDir, link.repo);
    const relative = typeof link.home === "string" ? link.home : link.home[ctx.platform];
    const target = path.join(ctx.home, relative);

    const existing = fs.lstatSync(target, { throwIfNoEntry: false });
    if (existing?.isSymbolicLink() && fs.readlinkSync(target) === source) {
      continue;
    }

    if (!fs.existsSync(path.dirname(target))) {
      commands.push(["mkdir", "-p", path.dirname(target)]);
    }
    // A file already there is kept as `<name>.before-dotfiles`, unless it is the same file.
    if (existing?.isFile() && fs.readFileSync(target).equals(fs.readFileSync(source))) {
      commands.push(["rm", target]);
    } else if (existing) {
      commands.push(["mv", target, `${target}.before-dotfiles`]);
    }
    commands.push(["ln", "-s", source, target]);
  }
  return commands;
}

// Nothing where VS Code isn't installed.
function vscodeExtensionCommands(ctx: Context): Command[] {
  const listing = capture("code", "--list-extensions");
  if (!listing.ok) {
    return [];
  }
  const installed = listing.lines.map((id) => id.toLowerCase());
  const commands: Command[] = [];
  for (const extension of packages.vscodeExtensions) {
    if (!installed.includes(extension)) {
      commands.push(["code", "--install-extension", extension]);
    }
  }
  return commands;
}

// macOS ships zsh as /bin/zsh. On Linux, dnf and apt install it as /usr/bin/zsh.
function loginShellCommands(ctx: Context): Command[] {
  if (path.basename(ctx.user.shell ?? "") === "zsh") {
    return [];
  }
  if (ctx.platform === "mac") {
    return [["sudo", "chsh", "-s", "/bin/zsh", ctx.user.username]];
  }
  return [["sudo", "usermod", "--shell", "/usr/bin/zsh", ctx.user.username]];
}

// Installs the plugins vimrc names when any of them is missing.
function vimPluginCommands(ctx: Context): Command[] {
  const vimrc = fs.readFileSync(path.join(ctx.repoDir, "vim/vimrc"), "utf8");
  const plugins = vimrc.matchAll(/^\s*(?:Plugin|Bundle)\s+'([^']+)'(?:.*'name':\s*'([^']+)')?/gm);
  for (const [, repo, name] of plugins) {
    const folder = name ?? path.basename(repo, ".git");
    if (!fs.existsSync(path.join(ctx.home, ".vim/bundle", folder))) {
      return [["vim", "+PluginInstall", "+qall"]];
    }
  }
  return [];
}

// The Powerline fonts the vim status line draws its symbols with.
function fontCommands(ctx: Context): Command[] {
  const fonts = path.join(ctx.home, fontsDir[ctx.platform]);
  if (fs.existsSync(fonts) && fs.readdirSync(fonts).some((file) => file.includes("Powerline"))) {
    return [];
  }
  const checkout = path.join(os.tmpdir(), "powerline-fonts");
  return [
    ["git", "clone", "--depth=1", "https://github.com/powerline/fonts.git", checkout],
    [path.join(checkout, "install.sh")],
    ["rm", "-rf", checkout],
  ];
}

// Runs a command that only reads the machine and returns its output lines. ok is false, with
// no lines, when the command is missing or fails.
function capture(command: string, ...args: string[]): { ok: boolean; lines: string[] } {
  const result = childProcess.spawnSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  if (result.status !== 0) {
    return { ok: false, lines: [] };
  }
  return { ok: true, lines: result.stdout.split("\n").filter((line) => line !== "") };
}

main();
