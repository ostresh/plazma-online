#!/bin/sh
set -eu

mode=${APP_MODE:-demo}
case "$mode" in
    demo|api) ;;
    *) printf 'Unsupported APP_MODE: %s\n' "$mode" >&2; exit 1 ;;
esac

printf "window.APP_MODE = '%s';\n" "$mode" > /usr/share/nginx/html/config.js
cp "/etc/nginx/plazma/$mode.conf" /etc/nginx/plazma/active.conf
