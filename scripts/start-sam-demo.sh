#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Use the local adapter even if the machine has a configured AWS profile.
unset AWS_PROFILE AWS_DEFAULT_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
unset AWS_WEB_IDENTITY_TOKEN_FILE AWS_ROLE_ARN AWS_CONTAINER_CREDENTIALS_RELATIVE_URI AWS_CONTAINER_CREDENTIALS_FULL_URI
export AWS_CONFIG_FILE=/dev/null
export AWS_SHARED_CREDENTIALS_FILE=/dev/null
export AWS_EC2_METADATA_DISABLED=true
export SAM_CLI_TELEMETRY=0

# SAM needs the Docker socket explicitly when Docker Desktop uses a named context.
if [[ -z "${DOCKER_HOST:-}" ]]; then
  DOCKER_HOST="$(docker context inspect --format '{{.Endpoints.docker.Host}}')"
  export DOCKER_HOST
fi

sam build --template-file infra/template.local.yaml --build-dir .aws-sam/local-demo
exec sam local start-api --template-file .aws-sam/local-demo/template.yaml \
  --host 127.0.0.1 --port 4091 --warm-containers EAGER --region ap-south-1
