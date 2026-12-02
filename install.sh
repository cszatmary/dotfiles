#!/bin/sh

# Sets up a fresh macOS, Fedora or Ubuntu machine: installs what setup.ts needs (Homebrew, this
# repo and Node), then runs setup.ts, which does everything else.

set -eu

info() {
    printf '==> %s\n' "$1"
}

fail() {
    printf 'ERROR: %s\n' "$1" >&2
    exit 1
}

if [ "$(id -u)" -eq 0 ]; then
    fail "Don't run this script as root"
fi

dotfiles="$HOME/.dotfiles"

# shellcheck source=/dev/null
case "$(uname -s)" in
    Darwin) system=mac ;;
    Linux) system="$(. /etc/os-release && printf '%s' "$ID")" ;;
    *) system="$(uname -s)" ;;
esac

# Homebrew's own requirements. On macOS its installer brings them.
brewBin=/home/linuxbrew/.linuxbrew/bin/brew
case "$system" in
    mac)
        brewBin=/opt/homebrew/bin/brew
        ;;
    fedora)
        info "Installing Homebrew's requirements"
        sudo dnf group install -y development-tools
        sudo dnf install -y procps-ng curl file git
        ;;
    ubuntu)
        info "Installing Homebrew's requirements"
        sudo apt-get update
        sudo apt-get install -y build-essential procps curl file git
        ;;
    *)
        fail "Unsupported system: $system. Only macOS, Fedora and Ubuntu are supported."
        ;;
esac

if [ ! -x "$brewBin" ]; then
    info "Installing Homebrew"
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
fi
eval "$("$brewBin" shellenv)"

if [ ! -d "$dotfiles" ]; then
    info "Cloning dotfiles to $dotfiles"
    # Over HTTPS, because this machine has no SSH key yet. setup.ts switches the remote to SSH.
    git clone https://github.com/cszatmary/dotfiles.git "$dotfiles"
fi

# setup.ts is TypeScript that Node runs directly, which needs Node 22.18 or newer.
info "Installing Node"
brew install fnm
eval "$(fnm env --shell bash)"
fnm install --lts --use

info "Running setup.ts"
node "$dotfiles/setup.ts"

# Only here and not in setup.ts: it rebuilds the Dock from scratch, so it runs once.
if [ "$system" = mac ]; then
    info "Applying macOS defaults"
    "$dotfiles/macos/defaults.sh"
    info "Done. Open a new terminal to start using zsh."
else
    # The new login shell and the docker group only apply to a new login.
    info "Done. Log out and back in to start using zsh and docker."
fi
