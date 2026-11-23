#!/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# waze-styles: where the phone's map goes on the cluster (cli.js has the commands).
#   sh /var/opt/waze-styles/current/waze-styles.sh status
exec /usr/bin/node "$(dirname "$0")/cli.js" "$@"
