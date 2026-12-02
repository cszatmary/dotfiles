if [[ "$OSTYPE" == linux* ]]; then
    # The macOS clipboard and open commands, so the same ones work everywhere.
    alias pbcopy='wl-copy'
    alias pbpaste='wl-paste --no-newline'
    alias open='xdg-open'

    # Ubuntu installs bat and fd under other names.
    (( $+commands[batcat] )) && alias bat='batcat'
    (( $+commands[fdfind] )) && alias fd='fdfind'

    # KDE: ssh gets key passphrases from ksshaskpass, which remembers them in the wallet,
    # instead of asking in the terminal.
    if (( $+commands[ksshaskpass] )); then
        export SSH_ASKPASS="$commands[ksshaskpass]"
        export SSH_ASKPASS_REQUIRE=prefer
    fi
fi
