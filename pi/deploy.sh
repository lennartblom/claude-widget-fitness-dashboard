#!/bin/bash
# Kopiert Skript und systemd-Dateien auf den Pi, schaltet den Dienst ein und macht eine Testanfrage.
set -euo pipefail
cd "$(dirname "$0")"
opts=(-o BatchMode=yes -o ConnectTimeout=8 -o HostKeyAlias=raspberry.local -o "HostName=$(tailscale ip -4 raspberry)")
scp -q "${opts[@]}" trainings_widget.py raspberry.local:.local/lib/trainings-widget/
scp -q "${opts[@]}" trainings-widget.socket trainings-widget@.service raspberry.local:.config/systemd/user/
ssh -T "${opts[@]}" raspberry.local 'systemctl --user daemon-reload && systemctl --user enable trainings-widget.socket && systemctl --user restart trainings-widget.socket && curl -sS -m 10 -o /dev/null -w "HTTP %{http_code}, %{size_download} Bytes, %{time_total} s\n" http://127.0.0.1:8791/'
