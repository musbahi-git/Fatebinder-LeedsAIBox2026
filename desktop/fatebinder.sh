#!/bin/sh
# Some distributions block the unprivileged namespaces Chromium's sandbox needs,
# and a downloaded zip cannot carry the setuid helper that replaces them. The
# game only ever loads its own files, so fall back rather than refuse to start.
here=$(dirname "$(readlink -f "$0")")
if unshare --user --map-root-user true 2>/dev/null; then
  exec "$here/fatebinder-bin" "$@"
fi
exec "$here/fatebinder-bin" --no-sandbox "$@"
