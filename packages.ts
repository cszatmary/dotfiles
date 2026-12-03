// What setup.ts installs.

export type Package = {
  name: string;
  // link: a formula Homebrew installs without linking it, so setup.ts links it.
  mac?: { brew: string; link?: true } | { cask: string } | false;
  fedora?: { dnf: string; repo?: DnfRepo } | { brew: string } | { flatpak: string } | false;
  ubuntu?:
    | { apt: string; repo?: AptRepo }
    | { brew: string }
    | { snap: string; classic?: true }
    | false;
};

// An apt repository that isn't Ubuntu's own. setup.ts adds it, for this Ubuntu release, before
// installing from it.
export type AptRepo = { url: string; key: string; component: string };

// A dnf repository that isn't Fedora's own. setup.ts adds it before installing from it.
// packageCheck: false for a repository that signs its package list but not the packages.
export type DnfRepo = { id: string; name: string; url: string; key: string; packageCheck: boolean };

export type PackageList = {
  // How `name` is installed on a system the package says nothing about. false: not installed.
  defaults: {
    mac: "brew" | "cask" | false;
    fedora: "dnf" | "brew" | "flatpak" | false;
    ubuntu: "apt" | "brew" | "snap" | false;
  };
  packages: Package[];
};

const dockerAptRepo: AptRepo = {
  url: "https://download.docker.com/linux/ubuntu",
  key: "https://download.docker.com/linux/ubuntu/gpg",
  component: "stable",
};

const onePasswordDnfRepo: DnfRepo = {
  id: "1password",
  name: "1Password Stable Channel",
  url: "https://downloads.1password.com/linux/rpm/stable/$basearch",
  key: "https://downloads.1password.com/linux/keys/1password.asc",
  packageCheck: true,
};

// The repository Slack's own rpm sets up for updates.
const slackDnfRepo: DnfRepo = {
  id: "slack",
  name: "slack",
  url: "https://packagecloud.io/slacktechnologies/slack/fedora/21/$basearch",
  key: "https://packagecloud.io/slacktechnologies/slack/gpgkey",
  packageCheck: false,
};

const chromeDnfRepo: DnfRepo = {
  id: "google-chrome",
  name: "google-chrome",
  url: "https://dl.google.com/linux/chrome/rpm/stable/$basearch",
  key: "https://dl.google.com/linux/linux_signing_key.pub",
  packageCheck: true,
};

export const tools: PackageList = {
  defaults: { mac: "brew", fedora: "dnf", ubuntu: "apt" },
  packages: [
    { name: "autojump", fedora: { dnf: "autojump-zsh" } },
    { name: "bat" },
    // macOS gets Docker from OrbStack. Ubuntu 26.04's own packages are Docker 27.5 and
    // Compose 2.40, so Ubuntu installs the latest from Docker's repository.
    {
      name: "docker",
      mac: false,
      fedora: { dnf: "moby-engine" },
      ubuntu: { apt: "docker-ce", repo: dockerAptRepo },
    },
    {
      name: "docker-compose",
      mac: false,
      ubuntu: { apt: "docker-compose-plugin", repo: dockerAptRepo },
    },
    { name: "dockutil", fedora: false, ubuntu: false },
    { name: "eza" },
    // Ubuntu installs the command as `fdfind`.
    { name: "fd", fedora: { dnf: "fd-find" }, ubuntu: { apt: "fd-find" } },
    { name: "fnm", fedora: { brew: "fnm" }, ubuntu: { brew: "fnm" } },
    { name: "fzf" },
    // Ubuntu 26.04 ships gh 2.46, far behind.
    { name: "gh", ubuntu: { brew: "gh" } },
    { name: "git-lfs" },
    { name: "glances" },
    { name: "go", fedora: { dnf: "golang" }, ubuntu: { apt: "golang-go" } },
    { name: "httpie" },
    { name: "jq" },
    { name: "lazydocker", fedora: { brew: "lazydocker" }, ubuntu: { brew: "lazydocker" } },
    // psql and the other Postgres client commands.
    {
      name: "libpq",
      mac: { brew: "libpq", link: true },
      fedora: { dnf: "postgresql" },
      ubuntu: { apt: "postgresql-client" },
    },
    { name: "ripgrep" },
    // On Linux the cargo package brings the compiler with it.
    { name: "rust", fedora: { dnf: "cargo" }, ubuntu: { apt: "cargo" } },
    { name: "shellcheck", fedora: { dnf: "ShellCheck" } },
    { name: "tlrc", fedora: { brew: "tlrc" }, ubuntu: { brew: "tlrc" } },
    { name: "tmux" },
    // The `trash` command, which macOS has built in.
    { name: "trash-cli", mac: false },
    { name: "tree" },
    { name: "vim", fedora: { dnf: "vim-enhanced" } },
    // Not in Fedora 45; Ubuntu 26.04 ships 4.9.0, years old.
    { name: "watchman", fedora: { brew: "watchman" }, ubuntu: { brew: "watchman" } },
    { name: "wget", fedora: { dnf: "wget2-wget" } },
    // wl-copy, which tmux copies to the clipboard with. macOS uses pbcopy.
    { name: "wl-clipboard", mac: false },
    // Ubuntu 26.04 ships a March 2026 build; yt-dlp breaks when it falls behind the sites.
    { name: "yt-dlp", ubuntu: { brew: "yt-dlp" } },
    { name: "zsh" },
    { name: "zsh-autosuggestions" },
    { name: "zsh-syntax-highlighting" },
  ],
};

export const apps: PackageList = {
  defaults: { mac: "cask", fedora: false, ubuntu: false },
  packages: [
    {
      name: "1password",
      fedora: { dnf: "1password", repo: onePasswordDnfRepo },
      ubuntu: { snap: "1password" },
    },
    { name: "1password-cli" },
    { name: "adobe-acrobat-reader" },
    { name: "anki", fedora: { flatpak: "net.ankiweb.Anki" } },
    { name: "bruno", fedora: { flatpak: "com.usebruno.Bruno" }, ubuntu: { snap: "bruno" } },
    { name: "discord", fedora: { flatpak: "com.discordapp.Discord" }, ubuntu: { snap: "discord" } },
    // Fedora ships Firefox as a dnf package. A Flatpak beside it starts with an empty profile.
    { name: "firefox", fedora: { dnf: "firefox" }, ubuntu: { snap: "firefox" } },
    { name: "flux-app" },
    { name: "google-chrome", fedora: { dnf: "google-chrome-stable", repo: chromeDnfRepo } },
    { name: "iterm2" },
    { name: "mac-mouse-fix" },
    { name: "nordvpn", ubuntu: { snap: "nordvpn" } },
    { name: "obsidian", fedora: { flatpak: "md.obsidian.Obsidian" } },
    { name: "orbstack" },
    { name: "plex", fedora: { flatpak: "tv.plex.PlexDesktop" }, ubuntu: { snap: "plex-desktop" } },
    { name: "rocket" },
    { name: "slack", fedora: { dnf: "slack", repo: slackDnfRepo }, ubuntu: { snap: "slack" } },
    { name: "visual-studio-code", ubuntu: { snap: "code", classic: true } },
    { name: "xquartz" },
  ],
};

// Installed with `code --install-extension` on every system.
export const vscodeExtensions: string[] = [
  "42crunch.vscode-openapi",
  "bruno-api-client.bruno",
  "codezombiech.gitignore",
  "dbaeumer.vscode-eslint",
  "docker.docker",
  "golang.go",
  "llvm-vs-code-extensions.lldb-dap",
  "mechatroner.rainbow-csv",
  "ms-azuretools.vscode-containers",
  "ms-ossdata.vscode-pgsql",
  "ms-vscode-remote.remote-containers",
  "ms-vscode-remote.remote-ssh",
  "ms-vscode-remote.remote-ssh-edit",
  "ms-vscode.cpptools",
  "ms-vscode.remote-explorer",
  "oxc.oxc-vscode",
  "pkief.material-icon-theme",
  "redhat.vscode-yaml",
  "rust-lang.rust-analyzer",
  "swiftlang.swift-vscode",
  "tamasfe.even-better-toml",
  "timonwong.shellcheck",
  "typescriptteam.native-preview",
  "vitest.explorer",
  "vscodevim.vim",
  "yzane.markdown-pdf",
  "zhuangtongfa.material-theme",
];
