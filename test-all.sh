#!/bin/bash
# IPA Translator - Test Runner
# Run from project root

status=0

run_test() {
    echo "========================================"
    echo "Running: $1"
    echo "----------------------------------------"
    if ! node "$1"; then
        status=1
    fi
    echo ""
}

if [ -z "$1" ]; then
    echo "Running all tests..."
    echo ""
    while IFS= read -r f; do
        run_test "$f"
    done < <(find test -name "*.test.js" -type f | sort)
elif [ -d "test/$1" ]; then
    echo "Running tests in test/$1/"
    echo ""
    while IFS= read -r f; do
        run_test "$f"
    done < <(find "test/$1" -name "*.test.js" -type f | sort)
elif [ -f "$1" ]; then
    run_test "$1"
else
    echo "Usage: ./test-all.sh [path]"
    echo "  No args    - Run all tests"
    echo "  zh         - Run test/zh/"
    echo "  yue        - Run test/yue/"
    echo "  file.js    - Run specific test"
    exit 1
fi

if [ "$status" -ne 0 ]; then
    echo "Test run failed"
    exit 1
fi
