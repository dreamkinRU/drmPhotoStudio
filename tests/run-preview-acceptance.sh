#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob
preview_dir="${1:?Preview directory required}"
selection="${2:-all}"
test -f "$preview_dir/index.html"
case "$selection" in
  all) fixtures=(baseline johnsnow_test1 kit_with_rose obama1);;
  baseline|johnsnow_test1|kit_with_rose|obama1) fixtures=("$selection");;
  *) echo "Invalid fixture: $selection" >&2; exit 2;;
esac
mkdir -p preview-evidence
npm install --no-save playwright@1.55.0
npx playwright install --with-deps chromium
python3 -m http.server 8767 --bind 127.0.0.1 --directory "$preview_dir" &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for i in {1..20}; do curl -fs http://127.0.0.1:8767/ >/dev/null && break; sleep 1; done
curl -fs http://127.0.0.1:8767/ >/dev/null
failed=0
for fixture in "${fixtures[@]}"; do
  name="$fixture"
  if [[ "$fixture" == baseline ]]; then name=alex_lacamoire1; fi
  mkdir -p "preview-evidence/$fixture"
  echo "::group::Portrait $fixture"
  neural_model=""; if [[ "$fixture" == baseline ]]; then neural_model="${D723_MODEL:-}"; fi
  if curl -fL --retry 2 "https://raw.githubusercontent.com/ageitgey/face_recognition/9f3061aaeed9a8756d2c970f5dfe066617a8281d/examples/knn_examples/test/${name}.jpg" -o preview-fixture.jpg && D800_TEST="$([[ "$fixture" == baseline ]] && echo 1 || echo 0)" D723_MODEL="$neural_model" node tests/preview-ui.cjs; then
    echo PASS > "preview-evidence/$fixture/status.txt"
  else
    echo FAIL > "preview-evidence/$fixture/status.txt"
    failed=1
  fi
  evidence=(preview-evidence/*.png preview-evidence/*.json)
  if (( ${#evidence[@]} )); then mv "${evidence[@]}" "preview-evidence/$fixture/"; fi
  echo "::endgroup::"
done
exit "$failed"
