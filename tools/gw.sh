#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
parent="$(dirname "$ROOT")"
while true; do
    workspace="$parent/Oriel-UI-Workspace"
    [[ -f "$workspace/tools/new-day.sh" && -f "$workspace/tools/env.sh" ]] && break
    if [[ "$parent" == / ]]; then
        printf 'Oriel-UI-Workspace with tools/new-day.sh and tools/env.sh not found above %s\n' "$ROOT" >&2
        exit 1
    fi
    parent="$(dirname "$parent")"
done

# Share the workspace JDK and proxy, then run the Editor's pinned Gradle distribution.
source "$workspace/tools/env.sh"
cd "$ROOT"
if [[ "${GW_OFFLINE:-0}" == 1 ]]; then
    exec ./gradlew --offline --console=plain "$@"
fi
if ! curl -s -m 3 -x http://127.0.0.1:18080 -o /dev/null https://repo.maven.apache.org/ 2>/dev/null; then
    day="$(bash "$workspace/tools/new-day.sh")"
    (node "$workspace/tools/dev-proxy.mjs" 18080 > "$day/logs/dev-proxy.log" 2>&1 &)
    sleep 2
fi
workspace_windows="$(cd "$workspace" && pwd -W)"
source_mode=direct
[[ "${GW_MIRROR:-0}" == 1 ]] && source_mode=mirror
non_proxy_hosts='localhost|127.0.0.1|maven.aliyun.com|bmclapi2.bangbang93.com'
tries="${GW_TRIES:-4}"
result=1
for ((attempt = 1; attempt <= tries; attempt++)); do
    ./gradlew -I "$workspace_windows/tools/gradle-mirror.init.gradle" \
        "-Doriel.central=$source_mode" "-Doriel.mojang=$source_mode" --max-workers=2 \
        -Dhttps.proxyHost=127.0.0.1 -Dhttps.proxyPort=18080 -Dhttp.proxyHost=127.0.0.1 -Dhttp.proxyPort=18080 \
        "-Dhttp.nonProxyHosts=$non_proxy_hosts" "-Dhttps.nonProxyHosts=$non_proxy_hosts" --console=plain "$@" && exit 0
    result=$?
    if ((attempt < tries)); then
        echo "gw.sh: attempt $attempt failed (exit $result), retrying in 20s" >&2
        sleep 20
    fi
done
exit "$result"
