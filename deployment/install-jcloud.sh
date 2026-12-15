#!/usr/bin/env bash
# Install a prepared static release on the user's new Ubuntu JCloud instance.
# Run as root: bash install-jcloud.sh RELEASE_ID DIST_ARCHIVE NGINX_CONFIG
set -euo pipefail
test "$(id -u)" = 0
release_id=${1:?release id required}
archive=${2:?dist archive required}
configuration=${3:?nginx configuration required}
[[ "$release_id" =~ ^[0-9]{8}T[0-9]{6}Z$ ]]
test -f "$archive"
test -f "$configuration"
base=/var/www/galpi
release_dir="$base/releases/$release_id"
test ! -e "$release_dir"
install -d -m 755 "$release_dir"
tar -xzf "$archive" -C "$release_dir"
test -f "$release_dir/index.html"
test -d "$release_dir/assets"
find "$release_dir" -type d -exec chmod 755 {} +
find "$release_dir" -type f -exec chmod 644 {} +

previous=$(readlink "$base/current" || true)
ln -s "$release_dir" "$base/current.next"
mv -Tf "$base/current.next" "$base/current"
install -m 644 "$configuration" /etc/nginx/sites-available/galpi
ln -sfn /etc/nginx/sites-available/galpi /etc/nginx/sites-enabled/galpi
if test -L /etc/nginx/sites-enabled/default &&
   test "$(readlink -f /etc/nginx/sites-enabled/default)" = /etc/nginx/sites-available/default; then
    unlink /etc/nginx/sites-enabled/default
fi
if ! nginx -t; then
    if test -n "$previous"; then
        ln -s "$previous" "$base/current.rollback"
        mv -Tf "$base/current.rollback" "$base/current"
    fi
    exit 1
fi
systemctl enable --now nginx
systemctl reload nginx
curl --fail --silent --output /dev/null http://127.0.0.1/
printf 'Static release ready: %s\n' "$release_id"
