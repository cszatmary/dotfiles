# cszatmary's dotfiles
My dotfiles for macOS, Fedora and Ubuntu.

## Disclaimer
This is my customized setup. You are free to use it if you want, but use it at your own risk.
Please note that the git config has my git username and email, so you will need to modify these yourself.

## Usage

### Install

On a fresh machine. It installs Homebrew, clones this repo to `~/.dotfiles` and runs `setup.ts`.

```sh
/bin/sh -c "$(curl -fsSL https://raw.githubusercontent.com/cszatmary/dotfiles/main/install.sh)"
```

Ubuntu ships without curl, so there:

```sh
/bin/sh -c "$(wget -qO- https://raw.githubusercontent.com/cszatmary/dotfiles/main/install.sh)"
```

### Update

`setup.ts` makes the machine match the repo and is safe to rerun: it only does what is missing.

```sh
git -C ~/.dotfiles pull
node ~/.dotfiles/setup.ts
```

`update_dotfiles` in the shell does both. `node ~/.dotfiles/setup.ts --dry-run` prints what a run would change.

What gets installed is in `packages.ts`.
