#!/usr/bin/env python3
"""pack.json 검사기. Notion에 쓰기 전에 돌린다.

사용법: python check_pack.py pack.json
종료 코드: 0 = 오류 없음, 1 = 오류 있음, 2 = 파일을 읽을 수 없음
개인정보로 의심되는 값은 화면에 다시 출력하지 않고 위치와 종류만 알린다.
"""
import json
import re
import sys

TYPES = {"상황 선택", "빈칸 채우기", "순서 맞추기", "실전", "보스"}
WHEN = {"첫 주", "첫 달", "시즌 업무"}
OPEN_TYPES = {"실전", "보스"}

SECRET = [
    ("주민등록번호", re.compile(r"(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)")),
    ("휴대전화 번호", re.compile(r"(?<!\d)01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)")),
    ("카드번호", re.compile(r"(?<!\d)(?:\d{4}[-\s]){3}\d{4}(?!\d)")),
    ("API 키", re.compile(r"\b(?:sk-|ntn_|secret_|ghp_|xox[bap]-|AKIA)[A-Za-z0-9_\-]{10,}")),
]
ACCOUNT = re.compile(r"(?<![\d-])\d{2,6}-\d{2,6}-\d{2,8}(?:-\d{1,3})?(?![\d-])")
DATE = re.compile(r"^(?:19|20)\d{2}-\d{1,2}-\d{1,2}$")
PASSWORD = re.compile(
    r"(?:비밀번호|비번|패스워드|password|passwd|\bpw)\s*(?:은|는|이|가)?\s*[:=]?\s*"
    r"([A-Za-z0-9!@#$%^&*_\-+.?]{4,})", re.I)
MANAGERS = {"1password", "lastpass", "bitwarden", "keepass", "dashlane", "notion"}
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")


def norm(s):
    """비교용: 공백·문장부호 제거, 숫자의 쉼표 제거, 소문자."""
    return re.sub(r"[^0-9a-z가-힣]", "", str(s).lower())


def contains(haystack, needle):
    """needle이 haystack에 그대로 들어 있는가. 숫자로 시작하는 답은 숫자 경계를 지킨다."""
    h, n = norm(haystack), norm(needle)
    if not n:
        return False
    left = r"(?<!\d)" if n[0].isdigit() else ""
    right = r"(?!\d)" if n[-1].isdigit() else ""
    return re.search(left + re.escape(n) + right, h) is not None


def walk(value, path=""):
    if isinstance(value, dict):
        for k, v in value.items():
            yield from walk(v, f"{path}.{k}" if path else k)
    elif isinstance(value, list):
        for i, v in enumerate(value, 1):
            yield from walk(v, f"{path}[{i}]")
    elif isinstance(value, str):
        yield path, value


def check(pack):
    err, warn = [], []

    for key in ("role", "senior", "successors", "approval", "manual", "quests"):
        if not pack.get(key):
            err.append(f"'{key}'가 비어 있음")
    if pack.get("approval") and pack["approval"] not in ("선배", "자동"):
        err.append("approval은 '선배' 또는 '자동'이어야 함")

    for i, m in enumerate(pack.get("manual") or [], 1):
        if not m.get("title") or not m.get("body"):
            err.append(f"매뉴얼 {i}: 제목이나 본문이 없음")
        if not m.get("source"):
            err.append(f"매뉴얼 {i} '{m.get('title', '')}': 출처가 없음")

    quests = pack.get("quests") or []
    if quests and not 3 <= len(quests) <= 10:
        warn.append(f"퀘스트가 {len(quests)}개. 5개가 기본, 10개를 넘으면 역할을 나누는 편이 좋음")
    if [q.get("no") for q in quests] != list(range(1, len(quests) + 1)):
        err.append("번호는 1부터 빠짐없이 순서대로여야 함")
    bosses = [i for i, q in enumerate(quests) if q.get("type") == "보스"]
    if quests and bosses != [len(quests) - 1]:
        err.append("보스는 정확히 하나, 맨 마지막이어야 함")
    if quests and not any(q.get("type") == "실전" for q in quests):
        warn.append("'실전' 퀘스트가 없음. 직접 해 보는 문제를 하나 넣기")

    positions, longest = [], []
    for q in quests:
        tag = f"퀘스트 {q.get('no')}"
        kind = q.get("type")
        mission = q.get("mission") or ""
        hints = q.get("hints") or []
        answer = q.get("answer")
        choices = q.get("choices") or []
        criteria = q.get("criteria") or []

        for label, value in (("문제", mission), ("보기", "\n".join(map(str, choices)))):
            if len(value) > 2000:
                err.append(f"{tag}: {label}이(가) 2,000자를 넘어 Notion 칸에 들어가지 않음")
        if kind not in TYPES:
            err.append(f"{tag}: 모르는 유형 '{kind}'")
        if q.get("when") not in WHEN:
            err.append(f"{tag}: when은 {', '.join(sorted(WHEN))} 중 하나")
        for key, label in (("title", "제목"), ("mission", "문제"), ("explain", "해설"), ("source", "출처")):
            if not q.get(key):
                err.append(f"{tag}: {label}이(가) 없음")
        if len([h for h in hints if str(h).strip()]) != 3:
            err.append(f"{tag}: 힌트는 3개여야 함 (지금 {len(hints)}개)")
        if not isinstance(q.get("xp"), (int, float)) or isinstance(q.get("xp"), bool) or q["xp"] <= 0:
            err.append(f"{tag}: xp는 0보다 큰 숫자여야 함")

        if kind == "상황 선택":
            if not 3 <= len(choices) <= 5:
                err.append(f"{tag}: 보기는 3~5개여야 함")
            if len({norm(c) for c in choices}) != len(choices):
                err.append(f"{tag}: 같은 보기가 두 번 나옴")
            if choices.count(answer) != 1:
                err.append(f"{tag}: 정답이 보기 중 하나와 정확히 같아야 함")
            else:
                positions.append(choices.index(answer))
                others = [len(c) for c in choices if c != answer]
                longest.append(len(answer) > max(others) * 1.15)
        elif choices:
            err.append(f"{tag}: '{kind}'에는 보기를 쓰지 않음")

        if kind in OPEN_TYPES:
            need = 3 if kind == "보스" else 2
            if len(criteria) < need:
                err.append(f"{tag}: '{kind}'는 합격 기준이 {need}개 이상 필요")
        elif not answer:
            err.append(f"{tag}: 정답이 없음")

        if kind == "순서 맞추기" and answer:
            if not isinstance(answer, list) or len(answer) < 3:
                err.append(f"{tag}: 순서 맞추기의 정답은 3단계 이상의 배열")
            else:
                found = [norm(mission).find(norm(a)) for a in answer]
                if -1 in found:
                    warn.append(f"{tag}: 문제에 모든 단계가 섞여서 나와 있는지 확인")
                elif found == sorted(found):
                    err.append(f"{tag}: 문제에 단계가 정답 순서 그대로 나옴")
                joined = [h for h in hints if all(contains(h, a) for a in answer)]
                if joined:
                    err.append(f"{tag}: 힌트에 전체 순서가 나옴")

        if isinstance(answer, str) and answer and kind not in OPEN_TYPES:
            forms = [answer]
            if kind == "빈칸 채우기":
                # "3일 전 / 사흘 전"처럼 인정할 표현을 나눠 적는다. 한 글자짜리는 우연히 겹치므로 뺀다.
                forms = [f for f in re.split(r"\s/\s", answer) if len(norm(f)) >= 2] or [answer]
            for n, h in enumerate(hints, 1):
                if any(contains(h, f) for f in forms):
                    err.append(f"{tag}: 힌트 {n}에 정답이 그대로 나옴")
            if any(contains(q.get("title") or "", f) for f in forms):
                err.append(f"{tag}: 제목에 정답이 나옴")
            if kind == "빈칸 채우기" and any(contains(mission, f) for f in forms):
                err.append(f"{tag}: 문제에 정답이 나옴")

    if len(positions) >= 3 and len(set(positions)) == 1:
        err.append(f"상황 선택의 정답이 모두 {positions[0] + 1}번. 위치를 섞기")
    if len(positions) == 2 and len(set(positions)) == 1:
        warn.append(f"상황 선택 두 문제의 정답이 모두 {positions[0] + 1}번")
    if longest and all(longest):
        warn.append("상황 선택의 정답이 항상 가장 김. 길이를 비슷하게 맞추기")

    for path, text in walk(pack):
        for label, rx in SECRET:
            if rx.search(text):
                err.append(f"{path}: {label}로 보이는 값이 있음. 값 대신 보관 위치를 쓰기")
        for m in PASSWORD.finditer(text):
            token = m.group(1).strip(".").lower()
            if token not in MANAGERS and re.search(r"[\d!@#$%^&*]", token):
                err.append(f"{path}: 비밀번호로 보이는 값이 있음. 값 대신 보관 위치를 쓰기")
        phones = [m.span() for _, rx in SECRET for m in rx.finditer(text)]
        for m in ACCOUNT.finditer(text):
            inside = any(a <= m.start() < b for a, b in phones)
            if not DATE.match(m.group()) and not inside:
                warn.append(f"{path}: 계좌번호나 전화번호로 보이는 값이 있음")
        if EMAIL.search(text):
            warn.append(f"{path}: 이메일 주소가 있음. 공용 주소가 맞는지 확인")
    return err, warn


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        return 2
    try:
        with open(sys.argv[1], encoding="utf-8") as f:
            pack = json.load(f)
    except (OSError, ValueError) as e:
        print(f"읽을 수 없음: {e}")
        return 2
    if not isinstance(pack, dict):
        print("읽을 수 없음: 최상위가 객체가 아님")
        return 2
    err, warn = check(pack)
    for e in err:
        print(f"오류  {e}")
    for w in warn:
        print(f"주의  {w}")
    total = sum(q.get("xp") or 0 for q in pack.get("quests") or [] if isinstance(q.get("xp"), (int, float)))
    print(f"\n퀘스트 {len(pack.get('quests') or [])}개, 총 {total} XP, 오류 {len(err)}건, 주의 {len(warn)}건")
    return 1 if err else 0


if __name__ == "__main__":
    sys.exit(main())
