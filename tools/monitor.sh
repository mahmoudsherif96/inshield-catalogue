#!/usr/bin/env bash
# فحص إن الموقع شغّال، من برّه كلاودفلير.
#
# الفكرة: مش «بيرد 200؟» وبس — ده فحص بيرد 200 وهو فاضي، وحصل مرتين النهاردة.
# كل فحص هنا بيسأل: الصفحة فيها محتواها؟ والحاجات اللي الجافاسكريبت بيبنيها؟
#
# الاستخدام:  ./tools/monitor.sh [base-url]
# الخروج: 0 = كله تمام، 1 = فيه حاجة واقعة (وبيطبع سطر واضح لكل حاجة).
set -uo pipefail
BASE="${1:-https://inshield-catalogue.inshield-eg.workers.dev}"
fail=0
say() { printf '%s\n' "$*"; }
bad() { printf 'FAIL  %s\n' "$*"; fail=1; }

check() { # name url needle...
  local name="$1" url="$2"; shift 2
  local body code
  body=$(curl -sS --max-time 20 -w '\n%{http_code}' "$BASE$url" 2>/dev/null)
  code=$(printf '%s' "$body" | tail -n1)
  body=$(printf '%s' "$body" | sed '$d')
  if [ "$code" != "200" ]; then bad "$name: HTTP $code ($url)"; return; fi
  local n
  for n in "$@"; do
    case "$body" in
      *"$n"*) : ;;
      *) bad "$name: 200 but missing «$n» ($url)"; return ;;
    esac
  done
  say "ok    $name ($code, $(printf '%s' "$body" | wc -c) bytes)"
}

# ١) الرئيسية: الاسم والعداد
check "home" "/" "إن شيلد" "موديل"
# ٢) صفحة موديل: العربية والكيت — الصفحة اللي الزائر بيشتري منها
check "model" "/brands/bmw/x3-2026-2027" "BMW X3" "قطعة"
# ٣) الكتالوج نفسه: العدد لازم يفضل في المئات، مش صفر ولا فاضي
cat_code=$(curl -sS --max-time 25 -o /tmp/monitor-cat.json -w '%{http_code}' "$BASE/assets/data/catalogue.json" 2>/dev/null)
if [ "$cat_code" != "200" ]; then
  bad "catalogue: HTTP $cat_code"
else
  models=$(node -e 'const d=require("/tmp/monitor-cat.json");let n=0;for(const b of d.brands||[])n+=(b.models||[]).length;console.log(n)' 2>/dev/null || echo 0)
  if [ "${models:-0}" -lt 600 ]; then bad "catalogue: only ${models:-0} models"; else say "ok    catalogue ($models models)"; fi
fi
# ٤) صفحة بيبنيها السيرفر: لو الـrouter بلعها أو الـshell وقع
check "about" "/about" "من نحن"
# ٥) الأصول: لو الـCSS وقع، الصفحة بتفتح عريانة
css=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "$BASE/assets/css/styles.css" 2>/dev/null)
[ "$css" = "200" ] && say "ok    styles.css" || bad "styles.css: HTTP $css"

if [ "$fail" -ne 0 ]; then
  say ""
  say "الموقع مش سليم — التفاصيل فوق. الوقت: $(date -u +%Y-%m-%dT%H:%MZ)"
  exit 1
fi
say ""
say "الموقع سليم. الوقت: $(date -u +%Y-%m-%dT%H:%MZ)"
