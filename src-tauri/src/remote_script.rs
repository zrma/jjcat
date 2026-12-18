pub(crate) const SSH_PREAMBLE: &str = r#"set -eu
decode_hex() {
  encoded=$1
  decoded=''
  while [ -n "$encoded" ]; do
    rest=${encoded#??}
    byte=${encoded%"$rest"}
    encoded=$rest
    octal=$(printf '%03o' "0x$byte")
    decoded="$decoded$(printf "\\$octal")"
  done
  printf '%s' "$decoded"
}"#;

pub(crate) const FIND_JJ: &str = r#"find_jj() {
  if command -v jj >/dev/null 2>&1; then
    command -v jj
    return 0
  fi
  for candidate in "$HOME/.cargo/bin/jj" "$HOME/.local/bin/jj" "$HOME/.local/share/mise/shims/jj" "$HOME/.asdf/shims/jj" "$HOME/.proto/shims/jj" "$HOME/.local/share/aquaproj-aqua/bin/jj" "$HOME/.nix-profile/bin/jj" /opt/homebrew/bin/jj /home/linuxbrew/.linuxbrew/bin/jj /nix/var/nix/profiles/default/bin/jj /run/current-system/sw/bin/jj /opt/bin/jj /snap/bin/jj /usr/local/bin/jj /usr/bin/jj; do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 127
}
jj_bin=$(find_jj) || {
  printf '%s\n' 'jj executable was not found in the remote non-interactive environment' >&2
  exit 127
}"#;

pub(crate) fn encode_hex(value: &str) -> String {
    value
        .as_bytes()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}
