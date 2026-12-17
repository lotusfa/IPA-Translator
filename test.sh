#!/bin/bash
# IPA Translator - Quick Test Runner
# Usage: ./test.sh [path]

status=0

run_one() {
    local f="$1"
    local code=0
    local output
    echo "--- $f ---"
    output=$(node "$f" 2>&1) || code=$?
    printf '%s\n' "$output" | grep -E '^(✓|✗|===|Results|Test Results|  ✓|  ✗)' || true
    if [ "$code" -ne 0 ]; then
        echo "FAILED ($code): $f"
        printf '%s\n' "$output" | tail -n 30
        status=1
    fi
    echo ""
}

case "$1" in
    "")
        echo "=== Running All Tests ==="
        while IFS= read -r f; do
            run_one "$f"
        done < <(find test -name "*.test.js" -type f | sort)
        ;;
    test/*)
        if [ -f "$1" ]; then
            run_one "$1"
        else
            echo "Usage: ./test.sh [path]"
            exit 1
        fi
        ;;
    *)
        if [ -d "test/$1" ]; then
            echo "=== Tests in test/$1/ ==="
            while IFS= read -r f; do
                run_one "$f"
            done < <(find "test/$1" -name "*.test.js" -type f | sort)
        else
            echo "Usage: ./test.sh [path]"
            echo "  No args     - Run all tests"
            echo "  zh          - Run test/zh/"
            echo "  yue         - Run test/yue/"
            echo "  file.js     - Run specific test file"
            exit 1
        fi
        ;;
esac

exit "$status"
