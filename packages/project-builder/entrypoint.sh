#!/bin/sh
set -eu

echo '\n[registries.search]\nregistries = ["docker.io"]\n' >> /etc/containers/registries.conf

# WTF??? The nameserver specified in /etc/resolv.conf by k8s resolves the registry
# address to an ipv4 shared address space. It's not accessible either from the internet
# or from the container.
echo '95.174.95.55 ml-horizons-public.cr.cloud.ru' >> /etc/hosts
echo '185.71.64.201 id.cloud.ru' >> /etc/hosts

node /dist/index.mjs
