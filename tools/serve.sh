#!/bin/sh
# Shared preview server on port 5199, without live reload, so workers don't disturb each other.
cd "$(dirname "$0")/.." && NO_HMR=1 exec npx vite --port 5199
