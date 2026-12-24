#!/bin/bash
# Makes the certificate that signs Anvil's Mac releases, checks its backup, and
# gives it to GitHub. Run it once: installed apps accept updates from this one only.
set -euo pipefail
cd "$(dirname "$0")/../.."
REPO=sjanney/Anvil
FINGERPRINT=apps/desktop/signing-certificate.sha1
ENVIRONMENT=repos/$REPO/environments/production

if [[ -e $FINGERPRINT ]]; then
  echo "Anvil already has a certificate ($FINGERPRINT). A new one would cut off every installed app." >&2
  exit 1
fi
gh auth status >/dev/null

umask 077
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"; pbcopy </dev/null' EXIT

cat > "$WORK/config" <<'CONFIG'
[req]
distinguished_name=name
x509_extensions=extensions
prompt=no
[name]
CN=Anvil Release Signing
[extensions]
basicConstraints=critical,CA:false
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
CONFIG
# macOS cannot import the .p12 files of newer OpenSSL versions, so use its own.
PASSWORD=$(/usr/bin/openssl rand -hex 24)
/usr/bin/openssl req -x509 -newkey rsa:3072 -nodes -days 10950 -config "$WORK/config" \
  -keyout "$WORK/key" -out "$WORK/certificate" 2>/dev/null
PASSWORD=$PASSWORD /usr/bin/openssl pkcs12 -export -inkey "$WORK/key" -in "$WORK/certificate" \
  -out "$WORK/p12" -passout env:PASSWORD
CERTIFICATE=$(base64 < "$WORK/p12" | tr -d '\n')
SHA1=$(/usr/bin/openssl x509 -in "$WORK/certificate" -noout -fingerprint -sha1 | sed 's/.*=//; s/://g')

ask() { read -r -p "$1 Then press Return. " _; }
copied_back() { [[ "$(pbpaste | tr -d '[:space:]')" == "$1" ]]; }

echo "Open the Passwords app and add a new password with the title \"Anvil release signing\"."
echo
printf '%s' "$PASSWORD" | pbcopy
ask "1. The password is copied. Paste it into the Password field."
printf '%s' "$CERTIFICATE" | pbcopy
ask "2. The certificate is copied. Paste it into the Notes field and save."
pbcopy </dev/null
echo
echo "Now check the backup. Open the saved entry."
until ask "3. Copy the Password field." && copied_back "$PASSWORD"; do echo "   That is not the password. Try again."; done
until ask "4. Copy all of the Notes field." && copied_back "$CERTIFICATE"; do echo "   That is not the whole certificate. Try again."; done

echo '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' |
  gh api --silent -X PUT "$ENVIRONMENT" --input -
if [[ "$(gh api "$ENVIRONMENT/deployment-branch-policies" --jq '[.branch_policies[].name] | join(",")')" != main ]]; then
  gh api --silent -X POST "$ENVIRONMENT/deployment-branch-policies" -f name=main -f type=branch
fi
[[ "$(gh api "$ENVIRONMENT/deployment-branch-policies" --jq '[.branch_policies[].name] | join(",")')" == main ]] || {
  echo "Other branches than main can read the production secrets. Nothing was uploaded." >&2
  exit 1
}
printf '%s' "$CERTIFICATE" | gh secret set ANVIL_SIGNING_CERTIFICATE --repo "$REPO" --env production
printf '%s' "$PASSWORD" | gh secret set ANVIL_SIGNING_CERTIFICATE_PASSWORD --repo "$REPO" --env production
echo "$SHA1" > "$FINGERPRINT"
chmod 644 "$FINGERPRINT"

echo
echo "Done. The backup is good and GitHub has the certificate."
echo "Commit $FINGERPRINT. It is public and holds no secret."
