#!/bin/bash
# Isolated Docker bridge, no host ports or internet route. A transient HMAC
# key serves just this test. No passwords on the command line or in logs.
set -euo pipefail
umask 077
id="vsem-turn-$$"
tmp=$(mktemp -d)
cleanup() {
  docker rm -f "$id" >/dev/null 2>&1 || true
  docker network rm "$id" >/dev/null 2>&1 || true
  rm -f "$tmp/turnserver.conf" "$tmp/key"
  rmdir "$tmp"
}
trap cleanup EXIT
img=coturn/coturn@sha256:ccdbc51e6f072130b0fc9eebda21f8d026d0a25581746c52557e887818011a3f
docker pull "$img" >/dev/null
docker network create --internal --subnet 172.29.194.0/28 "$id" >/dev/null
openssl rand -hex 32 > "$tmp/key"
{
  echo 'realm=vsem.test'
  echo 'listening-ip=172.29.194.5'
  echo 'relay-ip=172.29.194.5'
  echo 'listening-port=3478'
  echo 'min-port=41000'
  echo 'max-port=41127'
  echo 'no-cli'
  echo 'no-dtls'
  echo 'no-tls'
  echo 'no-tcp-relay'
  echo 'fingerprint'
  echo 'use-auth-secret'
  echo 'denied-peer-ip=0.0.0.0-255.255.255.255'
  echo 'allowed-peer-ip=172.29.194.5'
  echo 'no-multicast-peers'
  printf 'static-auth-secret=%s\n' "$(cat "$tmp/key")"
} > "$tmp/turnserver.conf"
# Only the unprivileged service account in the container needs to read the mount.
chmod 444 "$tmp/turnserver.conf"
docker run --detach --name "$id" --network "$id" --ip 172.29.194.5 \
  --mount "type=bind,src=$tmp/turnserver.conf,dst=/etc/coturn/turnserver.conf,readonly" \
  "$img" -c /etc/coturn/turnserver.conf >/dev/null
sleep 2
test "$(docker inspect -f '{{.State.Running}}' "$id")" = true
for proto in udp tcp; do
  echo "Private coturn over $proto"
  VSEM_TEST_TURN_KEY="$tmp/key" VSEM_TEST_TURN_PROTO="$proto" node tests/call-recovery.js
done
