#!/bin/bash
# Kopiert Skript und Timer auf den Pi und startet einen Abruf.
set -euo pipefail
cd "$(dirname "$0")"
opts=(-o BatchMode=yes -o ConnectTimeout=8 -o HostKeyAlias=raspberry.local -o "HostName=$(tailscale ip -4 raspberry)")
scp -q "${opts[@]}" trainings_widget.py raspberry.local:.local/lib/trainings-widget/
scp -q "${opts[@]}" trainings-widget.service trainings-widget.timer raspberry.local:.config/systemd/user/
ssh -T "${opts[@]}" raspberry.local 'systemctl --user daemon-reload && systemctl --user start trainings-widget.service && systemctl --user show trainings-widget.service -p Result && systemctl --user is-active trainings-widget.timer'
