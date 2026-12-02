if [[ "$OSTYPE" == "darwin"* ]]; then
    # Toggles visibility of hidden files on macOS
    toggleHidden() {
        DOMAIN="com.apple.finder"
        KEY="AppleShowAllFiles"

        if [[ "$(defaults read $DOMAIN $KEY)" == "true" ]]; then
            VALUE=false
        else
            VALUE=true
        fi

        defaults write $DOMAIN $KEY $VALUE
        killall Finder

        echo "Hidden files visible: $VALUE"
    }

    # Opens the given resource in Xcode
    xcode() {
        if [[ "$1" == "-v" ]]; then
            open $3 -a "/Applications/Xcode_$2.app"
        else
            open $1 -a "/Applications/Xcode.app"
        fi
    }
fi
